// ============================================================================
// Utsah Gym — LIVE app: the ONLY data-access layer
// File: app/js/store.js
//
// HOW TO USE (frontend workers):
//   import { Auth, Store } from './js/firebase.js';   // NOT from this file
//   const gym = await Store.getGym(gymId);
//   const members = await Store.listMembers(gymId, { status: 'due' });
//
// Every Store function takes gymId FIRST (multi-tenant: no function can
// ever touch another gym's data). Amounts are stored in PAISE (integers).
// Dates are displayed DD-MM-YYYY (see formatDateIN). Soft delete everywhere:
// delete*() only sets deletedAt; restore is possible for 7 days. Every
// mutating function writes a row to the activity log automatically.
//
// TESTING WITHOUT FIREBASE:
//   This file has NO Firebase import. createStore(adapter) takes a small
//   adapter object (see the interface below); tests/mock.js implements the
//   same interface in memory, so `node tests/run-tests.js` exercises the
//   real Store logic with no Firebase project. firebase.js wires the live
//   adapter; index.html must never import this file directly.
//
// HONEST LIMITS (free Spark plan — no Cloud Functions):
//   * Trial auto-close is DERIVED, not a background job: Store.trialState()
//     / Store.isReadOnly() compute it from trialEnd, the UI blocks fee
//     collection, and firestore.rules deny payment creates past trialEnd.
//   * Paid auto-cut is DERIVED the same way (3 Dec 2026): a paid gym
//     stays 'active' until paidUntil, then gets a 7-day grace window
//     (PAID_GRACE_DAYS), then computes as read-only. The Firestore
//     payment-create rule still covers trial expiry ONLY — the paid-expiry
//     extension is written out in DATA_MODEL.md and NOT yet deployed
//     (firestore.rules is untouched by this build).
//   * List filtering/search is client-side in Phase 1 (whole collection is
//     read, then filtered in JS). Fine for a single gym's data volume;
//     server-side queries/pagination are a later optimisation.
//   * Receipt numbers use a Firestore transaction on a per-gym counter doc.
//     Two tabs collecting a fee at the exact same millisecond can still
//     retry; the transaction guarantees no duplicate number is committed.
// ============================================================================

import {
  TRIAL_DAYS,
  TRIAL_EXTENSION_DAYS,
  CLOSING_TIME,
  RECEIPT_PREFIX,
  INVOICE_PREFIX,
  RESTORE_WINDOW_DAYS,
  PRICES,
} from "./config.js";

export const DAY_MS = 86400000;
export const PAID_GRACE_DAYS = 7;
// Paid-until grace window (3 Dec 2026): a paid gym whose paidUntil has
// passed stays usable for 7 more days (same length as the one 7-day
// trial extension), then auto-cuts to read-only. Derived, never stored,
// no background job — same pattern as the trial auto-close.
// One billing cycle, in ms. Monthly = 30 days, yearly = 365 days — the
// paid-until date a "Mark paid" records (see markPaid / paidUntilFor).
export const BILLING_CYCLE_MS = { monthly: 30 * DAY_MS, yearly: 365 * DAY_MS };

// --- Pure helpers (no adapter needed; unit-tested in tests/run-tests.js) ----

/** Epoch-ms -> "DD-MM-YYYY" (Indian display format). */
export function formatDateIN(ms) {
  if (ms == null) return "";
  const d = new Date(Number(ms));
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
}

/** Epoch-ms -> "YYYY-MM-DD" (for month keys / date comparisons, Asia/Kolkata). */
export function dateKeyIST(ms) {
  return new Date(Number(ms)).toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
}

/**
 * Financial year for a date (Indian FY: April–March), "YYYY-YY".
 * Mirrors the UI helper in app/js/gst.js (fyFor) — keep them in sync.
 */
export function fyFor(ms) {
  const d = new Date(Number(ms));
  const y = d.getFullYear();
  const m = d.getMonth(); // 0-based; April = 3
  if (m >= 3) return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  return `${y - 1}-${String(y % 100).padStart(2, "0")}`;
}

/**
 * Two-digit financial-year start, e.g. "26" for FY 2026-27.
 * Mirrors the UI helper in app/js/gst.js (fyShort) — keep them in sync.
 */
export function fyShort(ms) {
  return fyFor(ms).slice(2, 4);
}

export function paiseToRupees(paise) {
  return Math.round((Number(paise) || 0) / 100);
}

/** Normalise an Indian mobile to its last 10 digits (duplicate detection). */
export function normaliseMobile(mobile) {
  const digits = String(mobile || "").replace(/\D/g, "");
  return digits.slice(-10);
}

function toMs(v) {
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (typeof v.toMillis === "function") return v.toMillis();
  if (v instanceof Date) return v.getTime();
  return Number(v);
}

/**
 * Trial state machine. `gym` is a gym doc (subscription + trialEnd).
 * nowMs defaults to Date.now(); tests pass mocked dates.
 *   trial  : status 'trial' and now <= trialEnd
 *   active : status 'active' and (no paidUntil, or now <= paidUntil)
 *   grace  : status 'active' and paidUntil < now <= paidUntil + 7 days
 *            (derived from paidUntil — never stored), or status 'grace'
 *            (payment failed / lapsed, stored grace window running)
 *   read-only: status 'active' and now > paidUntil + 7 days (paid auto-cut),
 *            or status 'trial' and now > trialEnd (day 15+), or status 'read-only'
 * daysLeft counts whole days remaining in the current window (0 when over).
 * During grace the gym is still usable (isReadOnly is false); after grace
 * it is read-only exactly like a trial that ended.
 */
export function trialState(gym, nowMs = Date.now()) {
  if (!gym) return { state: "read-only", daysLeft: 0, trialEnd: null };
  const sub = gym.subscription || {};
  const trialEnd = toMs(gym.trialEnd);
  const graceEnd = toMs(gym.graceEnd);
  const daysLeft = (end) =>
    end == null ? 0 : Math.max(0, Math.ceil((end - nowMs) / DAY_MS));
  if (sub.status === "active") {
    // Paid plan: cut off 7 days after paidUntil (derived grace window).
    // No paidUntil (e.g. set active via setPlan without a payment) means
    // active indefinitely — the safe default, preserves old behaviour.
    const paidUntil = toMs(sub.paidUntil);
    if (paidUntil == null) {
      return { state: "active", daysLeft: Infinity, trialEnd };
    }
    if (nowMs <= paidUntil) {
      return { state: "active", daysLeft: Infinity, trialEnd };
    }
    const paidGraceEnd = paidUntil + PAID_GRACE_DAYS * DAY_MS;
    if (nowMs <= paidGraceEnd) {
      return { state: "grace", daysLeft: daysLeft(paidGraceEnd), trialEnd };
    }
    return { state: "read-only", daysLeft: 0, trialEnd };
  }
  if (sub.status === "grace") {
    return { state: "grace", daysLeft: daysLeft(graceEnd || trialEnd), trialEnd };
  }
  if (sub.status === "read-only") {
    return { state: "read-only", daysLeft: 0, trialEnd };
  }
  // status 'trial' (default)
  if (trialEnd != null && nowMs > trialEnd) {
    return { state: "read-only", daysLeft: 0, trialEnd };
  }
  return { state: "trial", daysLeft: daysLeft(trialEnd), trialEnd };
}

/** True when the gym may not take fees / make changes (derived, no job). */
export function isReadOnly(gym, nowMs = Date.now()) {
  return trialState(gym, nowMs).state === "read-only";
}

/**
 * Platform subscription pricing (trial-end payment flow, 3 Dec 2026).
 * All amounts in paise; null means "no price" (trial plan / unknown plan).
 *
 * planPricePaise(plan, billing) — the standard price from config.js
 * (Starter ₹499 / Growth ₹999 / Pro ₹1,999 monthly; yearly = 10 months).
 * effectivePricePaise(sub) — what a gym actually owes for one billing
 * cycle: the Super Admin's custom monthly price wins when set (yearly
 * bills 10x the custom monthly price, same "pay 10, get 2 free" rule);
 * otherwise the standard price for the plan + billing.
 * paidUntilFor(paidAtMs, billing, existingPaidUntilMs) — the paid-until
 * date for a payment: one cycle from the payment date, or from the
 * current paid-until when that is still in the future (an early renewal
 * extends the paid period instead of cutting it short).
 */
export function planPricePaise(plan, billing) {
  const p = PRICES[plan];
  if (!p) return null;
  return billing === "yearly" ? p.yearlyPaise : p.monthlyPaise;
}
export function effectivePricePaise(sub) {
  if (!sub) return null;
  const custom = Number(sub.customPricePaise);
  if (Number.isFinite(custom) && custom > 0) {
    return sub.billing === "yearly" ? Math.round(custom * 10) : Math.round(custom);
  }
  return planPricePaise(sub.plan, sub.billing);
}
export function paidUntilFor(paidAtMs, billing, existingPaidUntilMs) {
  const paidAt = Number(paidAtMs);
  if (!Number.isFinite(paidAt) || paidAt <= 0) return null;
  const cycle = BILLING_CYCLE_MS[billing === "yearly" ? "yearly" : "monthly"];
  const existing = Number(existingPaidUntilMs);
  const base = Number.isFinite(existing) && existing > paidAt ? existing : paidAt;
  return base + cycle;
}

/** Member status derived from plan dates + due balance (spec §6.3). */
export function memberStatus(member, duePaise = 0, expiringSoonDays = 7, nowMs = Date.now()) {
  if (!member) return "inactive";
  if (member.frozen) return "frozen";
  if (!member.planId || !member.planEnd) return "inactive";
  if (toMs(member.planEnd) < nowMs) return duePaise > 0 ? "due" : "expired";
  if (toMs(member.planEnd) - nowMs <= expiringSoonDays * DAY_MS) return "expiring";
  return duePaise > 0 ? "due" : "active";
}

// --- Store factory ----------------------------------------------------------
//
// Adapter interface `f` (implemented by firebase.js for live Firestore and
// by tests/mock.js for the in-memory mock):
//   f.now() -> epoch ms
//   f.timestamp(ms) -> storable timestamp value
//   f.toMillis(v) -> epoch ms
//   f.collection(...pathSegments) -> collection ref
//   f.doc(...pathSegments) -> doc ref ({ id, path })
//   f.getDoc(ref) -> { exists(), data(), id }
//   f.getDocs(colRef) -> { docs: [{ id, data(), ref }] }
//   f.query(colRef, ...constraints) -> query ref (for getGymForOwner)
//   f.where(field, op, value) -> query constraint ("==" only, Phase 1)
//   f.setDoc(ref, data) / f.updateDoc(ref, data) / f.addDoc(colRef, data)
//   f.deleteDoc(ref)
//   f.runTransaction(fn) — fn(tx) with tx.get(ref)/tx.set(ref,data)/tx.update(ref,data)
//
// getActor() returns { uid, role, name } for the activity log.

export function createStore(f, getActor) {
  const actor = () =>
    typeof getActor === "function"
      ? getActor()
      : { uid: "unknown", role: "unknown", name: "" };

  // -- internal helpers ------------------------------------------------------
  const gymDocRef = (gymId) => f.doc("gyms", gymId);
  const col = (gymId, name) => f.collection("gyms", gymId, name);
  const metaDoc = (gymId) => f.doc("gyms", gymId, "meta", "counters");
  const snapData = (snap) =>
    snap && snap.exists() ? { ...snap.data(), id: snap.id } : null;
  const allDocs = async (colRef) => {
    const snap = await f.getDocs(colRef);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  };
  const visible = (rows) => rows.filter((r) => !r.deletedAt);
  const notDeleted = (rows, includeDeleted = false) =>
    includeDeleted ? rows : visible(rows);

  async function writeLog(gymId, section, action, details, before, after) {
    const a = actor();
    // Best-effort: the activity log is auxiliary — a denied log write
    // (e.g. a Super Admin action: firestore.rules deny superadmin writes
    // to a gym's subcollections) must never break the mutation itself.
    try {
      await f.addDoc(col(gymId, "activity"), {
        actorUid: a.uid,
        actorRole: a.role,
        actorName: a.name || "",
        section,
        action,
        details: details || "",
        before: before || null,
        after: after || null,
        createdAt: f.now(),
        gymId,
      });
    } catch (e) {
      if (typeof console !== "undefined" && console.warn) {
        console.warn("[Utsah Gym] activity log write failed (ignored):", e && e.message);
      }
    }
  }

  async function requireWritableGym(gymId, nowMs) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    if (isReadOnly(gym, nowMs === undefined ? f.now() : nowMs)) throw new Error("GYM_READ_ONLY_TRIAL_ENDED");
    return gym;
  }

  // ==========================================================================
  // Gym
  // ==========================================================================
  async function getGym(gymId) {
    return snapData(await f.getDoc(gymDocRef(gymId)));
  }

  /**
   * The gym owned by a Firebase Auth uid (owner login -> gym resolution).
   * Uses a where() query on ownerUid; needs the adapter query/where
   * support (firebase.js live adapter, tests/mock.js). Returns the gym
   * doc or null. Prefer this over listGyms() + client-side filtering:
   * the Firestore rules allow an owner to LIST only their own gym doc.
   */
  async function getGymForOwner(uid) {
    if (!uid) return null;
    const snap = await f.getDocs(
      f.query(f.collection("gyms"), f.where("ownerUid", "==", uid))
    );
    const rows = snap.docs
      .map((d) => ({ ...d.data(), id: d.id }))
      .filter((g) => !g.deletedAt);
    return rows.length ? rows[0] : null;
  }

  // Fields an owner may NEVER change on their own gym doc (Super Admin
  // only — enforced server-side by firestore.rules too). updateGym strips
  // them silently so a form that passes a whole gym object cannot smuggle
  // a plan/trial change through.
  const GYM_OWNER_FORBIDDEN_FIELDS = [
    "subscription",
    "trialStart",
    "trialEnd",
    "trialExtensionUsed",
    "graceEnd",
    "ownerUid",
    "ownerEmail",
    "createdAt",
    "id",
    "deletedAt",
  ];

  /**
   * Update the gym's own profile fields (name, logoUrl, city, address,
   * supportConsent, …). Owner-side; subscription/trial fields are stripped
   * (see above) and must go through setPlan/extendTrial/setFeature.
   * Profile/consent changes are allowed even when the gym is read-only —
   * read-only blocks fee collection, not the gym's own profile.
   * Returns the updated gym doc.
   */
  async function updateGym(gymId, patch) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    const clean = {};
    for (const key of Object.keys(patch || {})) {
      if (!GYM_OWNER_FORBIDDEN_FIELDS.includes(key)) clean[key] = patch[key];
    }
    await f.updateDoc(gymDocRef(gymId), { ...clean, updatedAt: f.now() });
    await writeLog(gymId, "settings", "edit-gym", "Gym profile updated", gym, clean);
    return getGym(gymId);
  }

  /**
   * Delete a gym document (Super Admin panel, "Delete gym", 3 Dec 2026).
   * Deletes ONLY the gym doc at gyms/{gymId}. The Firebase client SDK
   * cannot delete the owner's Auth account, so the account stays — but
   * with no gym linked, the owner's sign-in lands on the link-gym screen
   * (getGymForOwner returns null). Firestore does NOT cascade-delete
   * subcollections: the gym's members / fees / payments docs stay stored
   * as orphans. They become unreachable through the app (every
   * subcollection rule needs the parent doc — isOwner and the
   * supportConsent check both get() it), but a true purge needs the
   * Firebase Console's recursive delete. No activity log is written: a
   * log entry under the deleted gym would be an invisible orphan too.
   * Throws GYM_NOT_FOUND when the gym does not exist. Server-side,
   * firestore.rules allows this delete for Super Admin only.
   * Returns the deleted gym id.
   */
  async function deleteGym(gymId) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    await f.deleteDoc(f.doc("gyms", gymId));
    return gymId;
  }

  // ==========================================================================
  // Members
  // ==========================================================================
  async function listMembers(gymId, opts = {}) {
    const rows = notDeleted(await allDocs(col(gymId, "members")));
    const nowMs = opts.nowMs || f.now();
    const dues = await memberDueMap(gymId);
    let out = rows.map((m) => ({
      ...m,
      duePaise: dues[m.id] || 0,
      status: memberStatus(m, dues[m.id] || 0, opts.expiringSoonDays || 7, nowMs),
    }));
    if (opts.search) {
      const q = opts.search.toLowerCase();
      out = out.filter(
        (m) =>
          (m.name || "").toLowerCase().includes(q) ||
          normaliseMobile(m.mobile).includes(q.replace(/\D/g, "")) ||
          (m.memberNo || "").toLowerCase().includes(q)
      );
    }
    if (opts.status) out = out.filter((m) => m.status === opts.status);
    if (opts.planId) out = out.filter((m) => m.planId === opts.planId);
    if (opts.trainerId) out = out.filter((m) => m.trainerId === opts.trainerId);
    if (opts.branchId) out = out.filter((m) => m.branchId === opts.branchId);
    out.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    if (opts.limit) out = out.slice(0, opts.limit);
    return out;
  }

  async function getMember(gymId, memberId) {
    const m = snapData(await f.getDoc(f.doc("gyms", gymId, "members", memberId)));
    if (!m || m.deletedAt) return null;
    const dues = await memberDueMap(gymId);
    return { ...m, duePaise: dues[m.id] || 0 };
  }

  /** Sums unpaid balances (active payments only) per member. */
  async function memberDueMap(gymId) {
    const payments = notDeleted(await allDocs(col(gymId, "payments")));
    const map = {};
    for (const p of payments) {
      if (p.status !== "cancelled" && (p.duePaise || 0) > 0) {
        map[p.memberId] = (map[p.memberId] || 0) + p.duePaise;
      }
    }
    return map;
  }

  async function addMember(gymId, data) {
    await requireWritableGym(gymId);
    if (!data.name || !data.mobile) throw new Error("MEMBER_NEEDS_NAME_AND_MOBILE");
    const dup = await findMemberByMobile(gymId, data.mobile);
    if (dup) throw new Error("DUPLICATE_MOBILE:" + dup.id);
    const now = f.now();
    // Member number: sequential per gym via the counters doc.
    const memberNo = await f.runTransaction(async (tx) => {
      const cRef = metaDoc(gymId);
      const cSnap = await tx.get(cRef);
      const seq = (cSnap.exists() ? cSnap.data().memberSeq || 0 : 0) + 1;
      tx.set(cRef, { memberSeq: seq }, { merge: true });
      return `UG${String(1000 + seq)}`;
    });
    const ref = await f.addDoc(col(gymId, "members"), {
      ...data,
      memberNo,
      mobile: normaliseMobile(data.mobile),
      joiningDate: data.joiningDate || now,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      isSample: !!data.isSample,
    });
    await writeLog(gymId, "members", "add", `Member ${data.name} (${memberNo}) added`, null, { id: ref.id, memberNo });
    return ref.id;
  }

  async function findMemberByMobile(gymId, mobile) {
    const target = normaliseMobile(mobile);
    const rows = notDeleted(await allDocs(col(gymId, "members")));
    return rows.find((m) => normaliseMobile(m.mobile) === target) || null;
  }

  async function updateMember(gymId, memberId, patch) {
    await requireWritableGym(gymId);
    const before = await getMember(gymId, memberId);
    if (!before) throw new Error("MEMBER_NOT_FOUND");
    if (patch.mobile && normaliseMobile(patch.mobile) !== normaliseMobile(before.mobile)) {
      const dup = await findMemberByMobile(gymId, patch.mobile);
      if (dup && dup.id !== memberId) throw new Error("DUPLICATE_MOBILE:" + dup.id);
      patch.mobile = normaliseMobile(patch.mobile);
    }
    await f.updateDoc(f.doc("gyms", gymId, "members", memberId), {
      ...patch,
      updatedAt: f.now(),
    });
    await writeLog(gymId, "members", "edit", `Member ${before.name} updated`, before, patch);
  }

  async function deleteMember(gymId, memberId) {
    await requireWritableGym(gymId);
    const before = await getMember(gymId, memberId);
    if (!before) throw new Error("MEMBER_NOT_FOUND");
    await f.updateDoc(f.doc("gyms", gymId, "members", memberId), {
      deletedAt: f.now(),
      updatedAt: f.now(),
    });
    await writeLog(gymId, "members", "delete", `Member ${before.name} deleted (soft, restorable 7 days)`, before, null);
  }

  async function restoreMember(gymId, memberId) {
    const snap = await f.getDoc(f.doc("gyms", gymId, "members", memberId));
    const m = snapData(snap);
    if (!m || !m.deletedAt) throw new Error("MEMBER_NOT_DELETED");
    if (f.now() - m.deletedAt > RESTORE_WINDOW_DAYS * DAY_MS) {
      throw new Error("RESTORE_WINDOW_EXPIRED");
    }
    await f.updateDoc(f.doc("gyms", gymId, "members", memberId), {
      deletedAt: null,
      updatedAt: f.now(),
    });
    await writeLog(gymId, "members", "restore", `Member ${m.name} restored`, null, m);
  }

  // ==========================================================================
  // Plans
  // ==========================================================================
  async function listPlans(gymId, opts = {}) {
    const rows = notDeleted(await allDocs(col(gymId, "plans")));
    let out = opts.activeOnly === false ? rows : rows.filter((p) => p.active !== false);
    out.sort((a, b) => (a.pricePaise || 0) - (b.pricePaise || 0));
    return out;
  }

  async function savePlan(gymId, plan) {
    await requireWritableGym(gymId);
    const now = f.now();
    if (plan.id) {
      const before = snapData(await f.getDoc(f.doc("gyms", gymId, "plans", plan.id)));
      const { id, ...patch } = plan;
      await f.updateDoc(f.doc("gyms", gymId, "plans", id), { ...patch, updatedAt: now });
      await writeLog(gymId, "plans", "edit", `Plan ${plan.name} updated`, before, patch);
      return id;
    }
    const ref = await f.addDoc(col(gymId, "plans"), {
      ...plan,
      active: plan.active !== false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      isSample: !!plan.isSample,
    });
    await writeLog(gymId, "plans", "add", `Plan ${plan.name} added`, null, { id: ref.id });
    return ref.id;
  }

  // ==========================================================================
  // Fees / payments / receipts
  // ==========================================================================
  /**
   * Collect a fee. Amounts in paise.
   * { memberId, planId, amountPaise, discountPaise, paidPaise, mode,
   *   startDate, settlesPaymentId? }
   * amountPaise is the PLAN price. The joining fee is NOT in the input:
   * the Store adds the plan's joiningFeePaise on the member's FIRST
   * payment only (no prior non-cancelled payment) and stores the receipt
   * total as amountPaise = plan price + joining fee, with the fee itself
   * in joiningFeePaise. Renewals and later payments never pay it again,
   * even if the plan changed. The GST screen builds a tax invoice from
   * the receipt's amountPaise, so the joining fee flows into the taxable
   * value automatically (no GST change).
   * Returns { payment, receiptNo }. Receipt numbers UG-0001... are
   * sequential per gym via a transaction on the counters doc.
   * Throws GYM_READ_ONLY_TRIAL_ENDED when the trial has auto-closed.
   */
  async function collectFee(gymId, input) {
    const gym = await requireWritableGym(gymId);
    const member = await getMember(gymId, input.memberId);
    if (!member) throw new Error("MEMBER_NOT_FOUND");
    const plan = input.planId
      ? snapData(await f.getDoc(f.doc("gyms", gymId, "plans", input.planId)))
      : null;
    const planPricePaise = Number(input.amountPaise) || 0;
    const discountPaise = Number(input.discountPaise) || 0;
    const paidPaise = Number(input.paidPaise) || 0;
    // Joining fee — first payment only (Rajendra, 3 Dec 2026). The Store
    // is the authority: the form shows the same rule for display, but the
    // record is decided here. A due-settling payment (settlesPaymentId)
    // has no plan, so it never carries a joining fee either.
    const priorPayments = input.settlesPaymentId
      ? []
      : await listPayments(gymId, { memberId: input.memberId });
    const hasPriorPayment = priorPayments.some((p) => p.status !== "cancelled");
    const joiningFeePaise =
      !input.settlesPaymentId && plan && !hasPriorPayment
        ? Number(plan.joiningFeePaise || 0)
        : 0;
    const amountPaise = planPricePaise + joiningFeePaise;
    if (amountPaise <= 0) throw new Error("FEE_AMOUNT_MUST_BE_POSITIVE");
    if (paidPaise < 0 || discountPaise < 0) throw new Error("FEE_NEGATIVE_VALUE");
    if (discountPaise + paidPaise > amountPaise) {
      throw new Error("FEE_PAID_PLUS_DISCOUNT_EXCEEDS_AMOUNT");
    }
    const duePaise = input.settlesPaymentId
      ? 0 // Part payment against an earlier due: the remaining balance stays
      // on the original receipt (reduced below); this receipt owes nothing.
      : amountPaise - discountPaise - paidPaise;
    const startDate = input.startDate || f.now();
    const durationDays = plan ? Number(plan.durationDays) || 0 : 0;
    const endDate = durationDays ? startDate + durationDays * DAY_MS : null;
    const now = f.now();

    const { receiptNo, paymentId } = await f.runTransaction(async (tx) => {
      const cRef = metaDoc(gymId);
      const cSnap = await tx.get(cRef);
      const seq = (cSnap.exists() ? cSnap.data().receiptSeq || 0 : 0) + 1;
      tx.set(cRef, { receiptSeq: seq }, { merge: true });
      const receiptNo = `${RECEIPT_PREFIX}${String(seq).padStart(4, "0")}`;
      const payRef = f.doc("gyms", gymId, "payments", `pay_${now}_${seq}`);
      tx.set(payRef, {
        receiptNo,
        gymId,
        memberId: input.memberId,
        memberName: member.name,
        planId: input.planId || null,
        planName: plan ? plan.name : "",
        amountPaise,
        joiningFeePaise,
        discountPaise,
        discountReason: input.discountReason || "",
        paidPaise,
        duePaise,
        mode: input.mode || "Cash",
        startDate,
        endDate,
        status: "active",
        settlesPaymentId: input.settlesPaymentId || null,
        createdAt: now,
        createdBy: actor().uid,
        isSample: !!input.isSample,
      });
      return { receiptNo, paymentId: payRef.id };
    });

    // Part payment against an earlier due: reduce that receipt's balance.
    if (input.settlesPaymentId) {
      const old = snapData(await f.getDoc(f.doc("gyms", gymId, "payments", input.settlesPaymentId)));
      if (old && old.status !== "cancelled") {
        await f.updateDoc(f.doc("gyms", gymId, "payments", input.settlesPaymentId), {
          duePaise: Math.max(0, (old.duePaise || 0) - paidPaise),
          updatedAt: now,
        });
      }
    }
    // Extend the member's plan window from this payment.
    if (plan && endDate) {
      await f.updateDoc(f.doc("gyms", gymId, "members", input.memberId), {
        planId: input.planId,
        planStart: startDate,
        planEnd: endDate,
        updatedAt: now,
      });
    }
    const payment = snapData(await f.getDoc(f.doc("gyms", gymId, "payments", paymentId)));
    await writeLog(gymId, "fees", "collect", `Fee ${receiptNo}: ${member.name} paid ₹${paiseToRupees(paidPaise)} (${input.mode || "Cash"}), due ₹${paiseToRupees(duePaise)}`, null, payment);
    return { payment, receiptNo };
  }

  async function cancelReceipt(gymId, paymentId, reason) {
    await requireWritableGym(gymId);
    if (!reason) throw new Error("CANCEL_NEEDS_REASON");
    const before = snapData(await f.getDoc(f.doc("gyms", gymId, "payments", paymentId)));
    if (!before) throw new Error("PAYMENT_NOT_FOUND");
    if (before.status === "cancelled") throw new Error("RECEIPT_ALREADY_CANCELLED");
    await f.updateDoc(f.doc("gyms", gymId, "payments", paymentId), {
      status: "cancelled",
      cancelReason: reason,
      cancelledAt: f.now(),
      updatedAt: f.now(),
    });
    await writeLog(gymId, "fees", "cancel", `Receipt ${before.receiptNo} cancelled: ${reason}`, before, { status: "cancelled" });
  }

  async function listPayments(gymId, opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "payments")));
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (opts.memberId) rows = rows.filter((p) => p.memberId === opts.memberId);
    if (opts.status) rows = rows.filter((p) => p.status === opts.status);
    if (opts.mode) rows = rows.filter((p) => p.mode === opts.mode);
    if (opts.from) rows = rows.filter((p) => (p.createdAt || 0) >= opts.from);
    if (opts.to) rows = rows.filter((p) => (p.createdAt || 0) <= opts.to);
    if (opts.limit) rows = rows.slice(0, opts.limit);
    return rows;
  }

  /**
   * Receipts are payments: same rows as listPayments, plus the GST
   * screen's { invoiced: false } filter — receipts not yet turned into a
   * tax invoice. An invoice records the receipt it came from in
   * receiptId, so "not invoiced" = no invoice references this payment.
   */
  async function listReceipts(gymId, opts = {}) {
    let rows = await listPayments(gymId, opts);
    if (opts.invoiced === false) {
      const invoices = notDeleted(await allDocs(col(gymId, "invoices")));
      const invoicedIds = new Set(
        invoices
          .map((i) => i.receiptId || i.paymentId || null)
          .filter(Boolean)
      );
      rows = rows.filter((p) => !invoicedIds.has(p.id));
    }
    return rows;
  }

  async function listDues(gymId) {
    const dues = await memberDueMap(gymId);
    const members = notDeleted(await allDocs(col(gymId, "members")));
    const payments = notDeleted(await allDocs(col(gymId, "payments")));
    const oldestDue = {};
    for (const p of payments) {
      if (p.status !== "cancelled" && (p.duePaise || 0) > 0) {
        oldestDue[p.memberId] = Math.min(oldestDue[p.memberId] ?? Infinity, p.createdAt || 0);
      }
    }
    return members
      .filter((m) => (dues[m.id] || 0) > 0)
      .map((m) => ({ ...m, duePaise: dues[m.id], oldestDueAt: oldestDue[m.id] || 0 }))
      .sort((a, b) => (a.oldestDueAt || 0) - (b.oldestDueAt || 0));
  }

  // ==========================================================================
  // Attendance
  // ==========================================================================
  async function listAttendance(gymId, opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "attendance")));
    rows.sort((a, b) => (b.checkInAt || 0) - (a.checkInAt || 0));
    if (opts.memberId) rows = rows.filter((a) => a.memberId === opts.memberId);
    if (opts.from) rows = rows.filter((a) => (a.checkInAt || 0) >= opts.from);
    if (opts.to) rows = rows.filter((a) => (a.checkInAt || 0) <= opts.to);
    if (opts.openOnly) rows = rows.filter((a) => !a.checkOutAt);
    if (opts.limit) rows = rows.slice(0, opts.limit);
    return rows;
  }

  async function listInsideNow(gymId) {
    const open = (await listAttendance(gymId, { openOnly: true })).sort(
      (a, b) => (a.checkInAt || 0) - (b.checkInAt || 0)
    );
    const members = notDeleted(await allDocs(col(gymId, "members")));
    const byId = Object.fromEntries(members.map((m) => [m.id, m]));
    return open.map((a) => ({
      ...a,
      memberName: (byId[a.memberId] || {}).name || "",
      minutesInside: Math.max(0, Math.round((f.now() - (a.checkInAt || 0)) / 60000)),
    }));
  }

  /**
   * Check a member in. Refuses duplicates: one open session per member —
   * a second check-in returns { duplicate: true, attendance } instead of
   * creating a row. Sets expiredWarning when the member's plan has ended;
   * staff may still allow entry (pass opts.allowExpiredReason).
   */
  async function checkIn(gymId, { memberId, source, branchId, allowExpiredReason }) {
    await requireWritableGym(gymId);
    const member = await getMember(gymId, memberId);
    if (!member) throw new Error("MEMBER_NOT_FOUND");
    const open = (await listAttendance(gymId, { memberId, openOnly: true }))[0];
    if (open) return { duplicate: true, attendance: open };
    const now = f.now();
    const expiredWarning = !!(member.planEnd && toMs(member.planEnd) < now);
    if (expiredWarning && !allowExpiredReason && source !== "biometric") {
      // Warning only — the UI shows it and asks staff to confirm with a
      // reason; the API still records the check-in when a reason is given
      // or when the caller passes { warnOnly: false }. To keep the call
      // simple, a warning is returned alongside the record.
    }
    const ref = await f.addDoc(col(gymId, "attendance"), {
      gymId,
      memberId,
      memberName: member.name,
      branchId: branchId || member.branchId || null,
      checkInAt: now,
      checkOutAt: null,
      source: source || "manual", // QR | manual | biometric
      expiredWarning,
      allowExpiredReason: allowExpiredReason || null,
      autoClosed: false,
      createdAt: now,
      createdBy: actor().uid,
      isSample: !!member.isSample,
    });
    const attendance = snapData(await f.getDoc(ref));
    await writeLog(gymId, "attendance", "check-in",
      `Check-in: ${member.name}${expiredWarning ? " (EXPIRED PLAN — allowed: " + (allowExpiredReason || "no reason given") + ")" : ""}`,
      null, attendance);
    return { duplicate: false, attendance, expiredWarning };
  }

  async function checkOut(gymId, attendanceId) {
    await requireWritableGym(gymId);
    const before = snapData(await f.getDoc(f.doc("gyms", gymId, "attendance", attendanceId)));
    if (!before) throw new Error("ATTENDANCE_NOT_FOUND");
    if (before.checkOutAt) return before; // already closed — idempotent
    await f.updateDoc(f.doc("gyms", gymId, "attendance", attendanceId), {
      checkOutAt: f.now(),
      updatedAt: f.now(),
    });
    const after = snapData(await f.getDoc(f.doc("gyms", gymId, "attendance", attendanceId)));
    await writeLog(gymId, "attendance", "check-out", `Check-out: ${before.memberName}`, before, after);
    return after;
  }

  /**
   * Close every open session at gym closing time (CLOSING_TIME, default
   * 22:00). Sessions are flagged autoClosed so the owner can see they were
   * not closed by hand. Pass opts.dateMs to close as of a given day.
   */
  async function checkOutAll(gymId, opts = {}) {
    await requireWritableGym(gymId);
    const open = await listAttendance(gymId, { openOnly: true });
    const [hh, mm] = (opts.closingTime || CLOSING_TIME).split(":").map(Number);
    const base = new Date(opts.dateMs || f.now());
    base.setHours(hh, mm, 0, 0);
    const closeAt = base.getTime();
    let closed = 0;
    for (const a of open) {
      await f.updateDoc(f.doc("gyms", gymId, "attendance", a.id), {
        checkOutAt: closeAt,
        autoClosed: true,
        updatedAt: f.now(),
      });
      closed++;
    }
    await writeLog(gymId, "attendance", "check-out-all",
      `Check-out all: ${closed} open session(s) auto-closed at ${opts.closingTime || CLOSING_TIME}`, null, { closed, closeAt });
    return { closed, closeAt };
  }

  // ==========================================================================
  // Enquiry CRM
  // ==========================================================================
  async function listEnquiries(gymId, tab = "all", opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "enquiries")));
    const now = f.now();
    const today = dateKeyIST(now);
    const isToday = (ms) => ms && dateKeyIST(ms) === today;
    if (tab === "today") rows = rows.filter((e) => isToday(e.followUpAt));
    if (tab === "overdue") rows = rows.filter((e) => e.followUpAt && e.followUpAt < now && !isToday(e.followUpAt) && e.status !== "Joined" && e.status !== "Lost");
    if (tab === "tocall") rows = rows.filter((e) => (e.status === "New" || e.status === "Contacted") && e.followUpAt);
    if (tab === "upcoming") rows = rows.filter((e) => e.followUpAt && e.followUpAt > now && !isToday(e.followUpAt));
    if (opts.status) rows = rows.filter((e) => e.status === opts.status);
    if (opts.staffId) rows = rows.filter((e) => e.assignedStaffId === opts.staffId);
    rows.sort((a, b) => (a.followUpAt || 0) - (b.followUpAt || 0));
    return rows;
  }

  async function addEnquiry(gymId, data) {
    await requireWritableGym(gymId);
    if (!data.name || !data.mobile) throw new Error("ENQUIRY_NEEDS_NAME_AND_MOBILE");
    const now = f.now();
    const existing = notDeleted(await allDocs(col(gymId, "enquiries"))).find(
      (e) => normaliseMobile(e.mobile) === normaliseMobile(data.mobile) && e.status !== "Joined" && e.status !== "Lost"
    );
    const ref = await f.addDoc(col(gymId, "enquiries"), {
      ...data,
      mobile: normaliseMobile(data.mobile),
      status: data.status || "New",
      temperature: data.temperature || "Warm",
      duplicateOf: existing ? existing.id : null,
      convertedMemberId: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      isSample: !!data.isSample,
    });
    await writeLog(gymId, "enquiries", "add",
      `Enquiry: ${data.name}${existing ? " (duplicate mobile — see " + existing.id + ")" : ""}`, null, { id: ref.id });
    return { id: ref.id, duplicateOf: existing ? existing.id : null };
  }

  async function updateEnquiry(gymId, enquiryId, patch) {
    await requireWritableGym(gymId);
    const before = snapData(await f.getDoc(f.doc("gyms", gymId, "enquiries", enquiryId)));
    if (!before) throw new Error("ENQUIRY_NOT_FOUND");
    await f.updateDoc(f.doc("gyms", gymId, "enquiries", enquiryId), {
      ...patch,
      updatedAt: f.now(),
    });
    await writeLog(gymId, "enquiries", "edit", `Enquiry ${before.name} updated`, before, patch);
  }

  /** One tap: enquiry -> member. Name, mobile and goal carry over. */
  async function convertEnquiry(gymId, enquiryId) {
    await requireWritableGym(gymId);
    const enq = snapData(await f.getDoc(f.doc("gyms", gymId, "enquiries", enquiryId)));
    if (!enq) throw new Error("ENQUIRY_NOT_FOUND");
    if (enq.convertedMemberId) return enq.convertedMemberId;
    const memberId = await addMember(gymId, {
      name: enq.name,
      mobile: enq.mobile,
      goal: enq.goal || "",
      source: enq.source || "enquiry",
      notes: enq.notes || "",
    });
    await f.updateDoc(f.doc("gyms", gymId, "enquiries", enquiryId), {
      status: "Joined",
      convertedMemberId: memberId,
      updatedAt: f.now(),
    });
    await writeLog(gymId, "enquiries", "convert", `Enquiry ${enq.name} converted to member`, enq, { convertedMemberId: memberId });
    return memberId;
  }

  /**
   * Add-or-update wrapper for the CRM form: no id -> addEnquiry, id ->
   * updateEnquiry. Mobile is normalised to its last 10 digits (same as
   * addEnquiry) so an edit cannot store a differently-formatted number.
   * Returns the enquiry id.
   */
  async function saveEnquiry(gymId, data) {
    if (!data) throw new Error("ENQUIRY_NEEDS_NAME_AND_MOBILE");
    if (data.id) {
      const { id, ...patch } = data;
      if (patch.mobile) patch.mobile = normaliseMobile(patch.mobile);
      await updateEnquiry(gymId, id, patch);
      return id;
    }
    const { id } = await addEnquiry(gymId, data);
    return id;
  }

  /** First open (not Joined/Lost) enquiry with this mobile, or null. */
  async function findEnquiryByMobile(gymId, mobile) {
    const needle = normaliseMobile(mobile);
    if (!needle) return null;
    const rows = notDeleted(await allDocs(col(gymId, "enquiries")));
    return (
      rows.find(
        (e) =>
          normaliseMobile(e.mobile) === needle &&
          e.status !== "Joined" &&
          e.status !== "Lost"
      ) || null
    );
  }

  /**
   * Merge a duplicate enquiry into the one being kept.
   * mergeEnquiries(gymId, keepId, dupId): when dupId is given, the
   * duplicate is soft-deleted with mergedInto = keepId. When dupId is
   * null (the CRM form's flow — it then overwrites keepId via
   * saveEnquiry), nothing is deleted; the call just records the merge.
   * Returns { merged, keepId }.
   */
  async function mergeEnquiries(gymId, keepId, dupId) {
    const keep = snapData(await f.getDoc(f.doc("gyms", gymId, "enquiries", keepId)));
    if (!keep) throw new Error("ENQUIRY_NOT_FOUND");
    if (!dupId) {
      await writeLog(gymId, "enquiries", "merge", `Enquiry ${keep.name} kept (duplicate merged into it)`, keep, null);
      return { merged: false, keepId };
    }
    if (String(dupId) === String(keepId)) return { merged: false, keepId };
    const dup = snapData(await f.getDoc(f.doc("gyms", gymId, "enquiries", dupId)));
    if (!dup) throw new Error("ENQUIRY_NOT_FOUND");
    await f.updateDoc(f.doc("gyms", gymId, "enquiries", dupId), {
      deletedAt: f.now(),
      mergedInto: keepId,
      updatedAt: f.now(),
    });
    await writeLog(gymId, "enquiries", "merge", `Enquiry ${dup.name} merged into ${keep.name}`, dup, { mergedInto: keepId });
    return { merged: true, keepId };
  }

  // ==========================================================================
  // Expenses
  // ==========================================================================
  async function listExpenses(gymId, opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "expenses")));
    rows.sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0));
    if (opts.category) rows = rows.filter((e) => e.category === opts.category);
    if (opts.from) rows = rows.filter((e) => (e.date || 0) >= opts.from);
    if (opts.to) rows = rows.filter((e) => (e.date || 0) <= opts.to);
    return rows;
  }

  async function addExpense(gymId, data) {
    await requireWritableGym(gymId);
    if (!data.amountPaise || data.amountPaise <= 0) throw new Error("EXPENSE_NEEDS_AMOUNT");
    const now = f.now();
    const ref = await f.addDoc(col(gymId, "expenses"), {
      ...data,
      date: data.date || now,
      category: data.category || "other",
      mode: data.mode || "Cash",
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      isSample: !!data.isSample,
    });
    await writeLog(gymId, "expenses", "add", `Expense ₹${paiseToRupees(data.amountPaise)} (${data.category || "other"})`, null, { id: ref.id });
    return ref.id;
  }

  // ==========================================================================
  // Staff & permissions (Phase 1: permission checks are UI-level — see
  // DATA_MODEL.md. The owner can switch any permission off instantly here.)
  // ==========================================================================
  async function listStaff(gymId, opts = {}) {
    const rows = notDeleted(await allDocs(col(gymId, "staff")));
    let out = opts.activeOnly === false ? rows : rows.filter((s) => s.active !== false);
    out.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    return out;
  }

  async function saveStaff(gymId, staff) {
    await requireWritableGym(gymId);
    const now = f.now();
    if (staff.id) {
      const before = snapData(await f.getDoc(f.doc("gyms", gymId, "staff", staff.id)));
      const { id, ...patch } = staff;
      await f.updateDoc(f.doc("gyms", gymId, "staff", id), { ...patch, updatedAt: now });
      await writeLog(gymId, "staff", "edit", `Staff ${staff.name} updated`, before, patch);
      return id;
    }
    const ref = await f.addDoc(col(gymId, "staff"), {
      ...staff,
      permissions: staff.permissions || {},
      active: staff.active !== false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      isSample: !!staff.isSample,
    });
    await writeLog(gymId, "staff", "add", `Staff ${staff.name} (${staff.role || "staff"}) added`, null, { id: ref.id });
    return ref.id;
  }

  async function setPermission(gymId, staffId, key, value) {
    await requireWritableGym(gymId);
    const before = snapData(await f.getDoc(f.doc("gyms", gymId, "staff", staffId)));
    if (!before) throw new Error("STAFF_NOT_FOUND");
    const permissions = { ...(before.permissions || {}), [key]: !!value };
    await f.updateDoc(f.doc("gyms", gymId, "staff", staffId), {
      permissions,
      updatedAt: f.now(),
    });
    await writeLog(gymId, "staff", "permission",
      `Permission ${key} = ${value ? "ON" : "OFF"} for ${before.name}`, before.permissions, permissions);
  }

  // ==========================================================================
  // Activity log
  // ==========================================================================
  async function listActivity(gymId, opts = {}) {
    let rows = await allDocs(col(gymId, "activity"));
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (opts.section) rows = rows.filter((a) => a.section === opts.section);
    if (opts.actorUid) rows = rows.filter((a) => a.actorUid === opts.actorUid);
    if (opts.from) rows = rows.filter((a) => (a.createdAt || 0) >= opts.from);
    if (opts.to) rows = rows.filter((a) => (a.createdAt || 0) <= opts.to);
    if (opts.limit) rows = rows.slice(0, opts.limit);
    return rows;
  }

  async function logActivity(gymId, section, action, details, before, after) {
    await writeLog(gymId, section, action, details, before, after);
  }

  // ==========================================================================
  // Settings / templates / messages
  // ==========================================================================
  async function getSettings(gymId) {
    return snapData(await f.getDoc(f.doc("gyms", gymId, "settings", "general")));
  }

  async function saveSettings(gymId, patch) {
    await requireWritableGym(gymId);
    const ref = f.doc("gyms", gymId, "settings", "general");
    const before = snapData(await f.getDoc(ref));
    await f.setDoc(ref, { ...patch, updatedAt: f.now() }, { merge: true });
    await writeLog(gymId, "settings", "edit", "Settings updated", before, patch);
  }

  async function listTemplates(gymId, opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "templates")));
    if (opts.type) rows = rows.filter((t) => t.type === opts.type);
    if (opts.lang) rows = rows.filter((t) => t.lang === opts.lang);
    return rows;
  }

  async function saveTemplate(gymId, template) {
    await requireWritableGym(gymId);
    const now = f.now();
    if (template.id) {
      const { id, ...patch } = template;
      await f.updateDoc(f.doc("gyms", gymId, "templates", id), { ...patch, updatedAt: now });
      await writeLog(gymId, "templates", "edit", `Template ${template.type}/${template.lang} updated`, null, patch);
      return id;
    }
    // No id: editing a template means updating the existing doc for that
    // (type, lang) — never create a second one. The CRM edits templates
    // by type+lang and has no id to pass.
    const existing = notDeleted(await allDocs(col(gymId, "templates"))).find(
      (t) => t.type === template.type && t.lang === template.lang
    );
    if (existing) {
      await f.updateDoc(f.doc("gyms", gymId, "templates", existing.id), {
        text: template.text,
        updatedAt: now,
      });
      await writeLog(gymId, "templates", "edit", `Template ${template.type}/${template.lang} updated`, existing, { text: template.text });
      return existing.id;
    }
    const ref = await f.addDoc(col(gymId, "templates"), {
      ...template,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await writeLog(gymId, "templates", "add", `Template ${template.type}/${template.lang} added`, null, { id: ref.id });
    return ref.id;
  }

  /**
   * Templates as a nested map { type: { lang: text } } — the shape the
   * CRM screen reads (it falls back to built-in defaults per type/lang).
   * When several docs exist for one (type, lang), the latest wins.
   */
  async function getTemplates(gymId) {
    const rows = notDeleted(await allDocs(col(gymId, "templates")));
    rows.sort((a, b) => (a.updatedAt || a.createdAt || 0) - (b.updatedAt || b.createdAt || 0));
    const out = {};
    for (const t of rows) {
      if (!t.type || !t.lang) continue;
      out[t.type] = out[t.type] || {};
      out[t.type][t.lang] = t.text || "";
    }
    return out;
  }

  async function listMessagesToday(gymId) {
    const today = dateKeyIST(f.now());
    const rows = notDeleted(await allDocs(col(gymId, "messages")));
    return rows
      .filter((m) => m.dateKey === today)
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }

  // Full WhatsApp sent-log (round 2): every tap-to-send message the owner
  // sent from the app, newest first. listMessagesToday covers today only
  // (the CRM's "today's messages"); this one powers the activity screen's
  // sent-log section. Optional opts.status filters 'sent'/'prepared'.
  async function listMessages(gymId, opts = {}) {
    const rows = notDeleted(await allDocs(col(gymId, "messages")));
    const out = opts.status ? rows.filter((m) => m.status === opts.status) : rows;
    out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return out;
  }

  async function logMessage(gymId, data) {
    const now = f.now();
    const ref = await f.addDoc(col(gymId, "messages"), {
      ...data,
      dateKey: dateKeyIST(now),
      status: data.status || "prepared", // prepared | sent (tap-to-send, Phase 1)
      sentAt: data.sentAt || null,
      createdAt: now,
      isSample: !!data.isSample,
    });
    return ref.id;
  }

  // ==========================================================================
  // Subscription & Super Admin
  // (Super Admin-only is enforced server-side by firestore.rules: owners
  // cannot change subscription / trial fields on their own gym doc. The
  // extension gate below is enforced in this function as well.)
  // ==========================================================================
  async function getSubscription(gymId) {
    const gym = await getGym(gymId);
    if (!gym) return null;
    return { ...(gym.subscription || { plan: "trial", status: "trial" }), trialStart: gym.trialStart, trialEnd: gym.trialEnd, trialExtensionUsed: !!gym.trialExtensionUsed };
  }

  /**
   * ONE 7-day trial extension only, Super Admin only.
   * Gate: allowed ONLY when the gym has members > 0 AND fees collected > 0
   * (i.e. the trial was actually used). Returns an error otherwise.
   * Days are capped at TRIAL_EXTENSION_DAYS (7).
   */
  async function extendTrial(gymId, days) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    if (gym.trialExtensionUsed) throw new Error("TRIAL_EXTENSION_ALREADY_USED");
    const usage = await getGymUsage(gymId);
    if (usage.members <= 0) throw new Error("TRIAL_EXTENSION_BLOCKED_NO_MEMBERS");
    if (usage.feesCollectedPaise <= 0) throw new Error("TRIAL_EXTENSION_BLOCKED_NO_FEES");
    const addDays = Math.min(Number(days) || TRIAL_EXTENSION_DAYS, TRIAL_EXTENSION_DAYS);
    const currentEnd = toMs(gym.trialEnd) || f.now();
    const newEnd = currentEnd + addDays * DAY_MS;
    await f.updateDoc(gymDocRef(gymId), {
      trialEnd: f.timestamp(newEnd),
      trialExtensionUsed: true,
      updatedAt: f.now(),
    });
    await writeLog(gymId, "subscription", "extend-trial",
      `Trial extended by ${addDays} day(s) to ${formatDateIN(newEnd)}`, { trialEnd: gym.trialEnd }, { trialEnd: newEnd });
    return { trialEnd: newEnd, daysAdded: addDays };
  }

  async function setPlan(gymId, plan, billing) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    if (!["starter", "growth", "pro"].includes(plan)) throw new Error("UNKNOWN_PLAN");
    // Preserve the payment record (custom price, paid-until, last
    // payment): setPlan only changes plan/billing/status — it must never
    // wipe what was already paid. (Before 3 Dec 2026 it replaced the
    // whole subscription map.)
    const sub = { ...(gym.subscription || {}), plan, status: "active", billing: billing || "monthly" };
    await f.updateDoc(gymDocRef(gymId), {
      subscription: sub,
      updatedAt: f.now(),
    });
    await writeLog(gymId, "subscription", "set-plan", `Plan set to ${plan} (${billing || "monthly"})`, gym.subscription, { plan, status: "active" });
  }

  /**
   * Custom monthly price for ONE gym (area-wise flexibility, Super Admin
   * only). customPricePaise is integer paise, or null/empty to clear it
   * and go back to the plan's standard price. Stored as
   * subscription.customPricePaise — inside the subscription map, so the
   * Firestore owner-update rule (whole-map equality) keeps owners from
   * changing it, and no rules change is needed. Returns the new
   * subscription map.
   */
  async function setCustomPrice(gymId, customPricePaise) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    let custom = null;
    if (customPricePaise != null && customPricePaise !== "") {
      custom = Number(customPricePaise);
      if (!Number.isInteger(custom) || custom <= 0) throw new Error("INVALID_CUSTOM_PRICE");
    }
    const sub = { ...(gym.subscription || {}) };
    if (custom == null) delete sub.customPricePaise;
    else sub.customPricePaise = custom;
    await f.updateDoc(gymDocRef(gymId), { subscription: sub, updatedAt: f.now() });
    await writeLog(gymId, "subscription", "set-custom-price",
      custom == null
        ? "Custom price cleared (standard plan price applies)"
        : `Custom monthly price set: ₹${paiseToRupees(custom)}`,
      gym.subscription, sub);
    return sub;
  }

  /**
   * Record a manual platform payment (UPI / bank transfer — the only two
   * methods for now; Razorpay comes later, with KYC). Super Admin only.
   * opts: { plan, billing, amountPaise, method: 'upi'|'bank',
   *         reference (optional), paidAtMs (optional, defaults to now) }.
   * Sets subscription to 'active' with paidUntil = one billing cycle
   * from the payment date (or from the current paid-until when that is
   * still in the future — an early renewal extends, never shortens), and
   * stores the payment itself as subscription.lastPayment
   * { amountPaise, method, reference, paidAt }. The custom price, if
   * any, is preserved. This is what lifts a read-only gym back to
   * active after its trial ended. It also clears any stored top-level
   * graceEnd, so a re-paid gym never shows stale grace (the derived
   * grace window for status 'active' is computed from paidUntil and
   * ignores graceEnd, but the field must not linger).
   */
  async function markPaid(gymId, opts) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    const o = opts || {};
    if (!["starter", "growth", "pro"].includes(o.plan)) throw new Error("UNKNOWN_PLAN");
    const billing = o.billing === "yearly" ? "yearly" : "monthly";
    if (!["upi", "bank"].includes(o.method)) throw new Error("UNKNOWN_PAYMENT_METHOD");
    const amount = Number(o.amountPaise);
    if (!Number.isInteger(amount) || amount <= 0) throw new Error("INVALID_PAYMENT_AMOUNT");
    const paidAtRaw = Number(o.paidAtMs);
    const paidAtMs = Number.isFinite(paidAtRaw) && paidAtRaw > 0 ? paidAtRaw : f.now();
    const existingUntil = toMs((gym.subscription || {}).paidUntil);
    const paidUntil = paidUntilFor(paidAtMs, billing, existingUntil);
    const sub = {
      ...(gym.subscription || {}),
      plan: o.plan,
      billing,
      status: "active",
      paidUntil: f.timestamp(paidUntil),
      lastPayment: {
        amountPaise: amount,
        method: o.method,
        reference: String(o.reference || "").trim(),
        paidAt: f.timestamp(paidAtMs),
      },
    };
    await f.updateDoc(gymDocRef(gymId), { subscription: sub, graceEnd: null, updatedAt: f.now() });
    await writeLog(gymId, "subscription", "mark-paid",
      `Payment recorded: ₹${paiseToRupees(amount)} via ${o.method}, paid until ${formatDateIN(paidUntil)}`,
      gym.subscription, sub);
    return { subscription: sub, paidUntil };
  }

  async function setFeature(gymId, key, value) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    const features = { ...(gym.features || {}), [key]: value };
    await f.updateDoc(gymDocRef(gymId), { features, updatedAt: f.now() });
    await writeLog(gymId, "subscription", "set-feature", `Feature ${key} = ${JSON.stringify(value)}`, gym.features, features);
  }

  /** Feature flags for a gym (raw map; unset keys read as ON — see below). */
  async function getFeatures(gymId) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    return { ...(gym.features || {}) };
  }

  /**
   * One feature flag. Unset = true (visible/ON until the Super Admin
   * switches it off) — the same default the admin panel's
   * featureEnabled() uses, so the shell never hides a section by mistake
   * before the flags load.
   */
  async function getFeature(gymId, key) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    const features = gym.features || {};
    return features[key] !== false;
  }

  /**
   * Force a gym read-only (Super Admin), or lift it. Lifting restores
   * 'trial' when the trial window is still open, otherwise 'grace' — the
   * admin then extends the trial or sets a paid plan. (Setting a plan
   * also lifts read-only: setPlan writes status 'active'.)
   */
  async function setReadOnly(gymId, value) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    const on = value !== false;
    let status;
    if (on) {
      status = "read-only";
    } else {
      const end = toMs(gym.trialEnd);
      status = end != null && f.now() <= end ? "trial" : "grace";
    }
    await f.updateDoc(gymDocRef(gymId), {
      subscription: { ...(gym.subscription || {}), status },
      updatedAt: f.now(),
    });
    await writeLog(gymId, "subscription", on ? "set-read-only" : "remove-read-only", `Read-only ${on ? "set" : "removed"} (status -> ${status})`, gym.subscription, { status });
    return { status };
  }

  /**
   * Support view: the gym doc + its usage record, for the Super Admin
   * panel's per-gym detail (shown only when supportConsent == true —
   * enforced server-side by firestore.rules too). The summary string is
   * a one-line human-readable version of the usage record.
   */
  async function getGymData(gymId) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    const usage = await getGymUsage(gymId);
    const lastActive = usage.lastActiveAt ? formatDateIN(usage.lastActiveAt) : "—";
    return {
      gym,
      usage,
      summary: `${usage.members} member(s) · ₹${paiseToRupees(usage.feesCollectedPaise)} collected · last active ${lastActive}`,
    };
  }

  /**
   * Ask a gym for support-view consent. Sets supportConsentRequestedAt;
   * the owner grants it from Settings (updateGym { supportConsent: true }).
   * The log write is best-effort (writeLog already swallows a denied
   * write — a superadmin cannot write to a gym's activity subcollection).
   */
  async function requestSupportConsent(gymId) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    const now = f.now();
    await f.updateDoc(gymDocRef(gymId), {
      supportConsentRequestedAt: now,
      updatedAt: now,
    });
    await writeLog(gymId, "settings", "request-support-consent", "Super Admin requested support-view consent", gym, { supportConsentRequestedAt: now });
    return { requestedAt: now };
  }

  async function listGyms() {
    const rows = await allDocs(f.collection("gyms"));
    return rows.filter((g) => !g.deletedAt).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  async function getGymUsage(gymId) {
    const gym = await getGym(gymId);
    if (!gym) throw new Error("GYM_NOT_FOUND");
    const members = notDeleted(await allDocs(col(gymId, "members")));
    const payments = notDeleted(await allDocs(col(gymId, "payments")));
    const attendance = notDeleted(await allDocs(col(gymId, "attendance")));
    const feesCollectedPaise = payments
      .filter((p) => p.status !== "cancelled")
      .reduce((s, p) => s + (Number(p.paidPaise) || 0), 0);
    const lastActiveAt = Math.max(
      0,
      ...members.map((m) => m.updatedAt || m.createdAt || 0),
      ...payments.map((p) => p.createdAt || 0),
      ...attendance.map((a) => a.checkInAt || 0)
    );
    const state = trialState(gym, f.now());
    return {
      members: members.length,
      feesCollectedPaise,
      lastActiveAt: lastActiveAt || null,
      trialStart: gym.trialStart || null,
      trialEnd: gym.trialEnd || null,
      daysLeft: state.daysLeft,
      state: state.state,
    };
  }

  // ==========================================================================
  // GST invoices & credit notes (Phase 3 format — CA confirmation still
  // pending; see DATA_MODEL.md. Phase 1 only records the numbers.)
  // ==========================================================================
  async function listInvoices(gymId, opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "invoices")));
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (opts.memberId) rows = rows.filter((i) => i.memberId === opts.memberId);
    if (opts.month) rows = rows.filter((i) => (i.monthKey || "") === opts.month);
    return rows;
  }

  async function createInvoice(gymId, data) {
    await requireWritableGym(gymId);
    // No GSTIN yet: a tax invoice without a GSTIN is not a valid tax
    // invoice (CA's instruction — registration is pending until the
    // business reaches the prescribed turnover limit). Plain fee receipts
    // are unaffected: they go through collectFee, not here.
    const settings = (await getSettings(gymId)) || {};
    if (!String(settings.gstin || "").trim()) throw new Error("GSTIN_NOT_SET");
    const now = f.now();
    const totalPaise = Number(data.totalPaise) || 0;
    const taxRate = Number(data.taxRate) || 5; // CA 4 Dec 2026: gym services 5% without ITC
    const isInterState = !!data.isInterState;
    const taxPaise = Math.round((totalPaise * taxRate) / (100 + taxRate));
    // Invoice number series per branch + financial year, as the GST screen
    // shows it: UG/<BRANCH max 4>/<YY>/NNNN (e.g. UG/MAIN/26/0001, max 15
    // characters — inside Rule 46(b)'s 16-character limit). The counter is
    // per branch + FY inside meta/counters, so two branches (or two FYs)
    // never share a sequence. Mirrors invoiceNumber() in app/js/gst.js —
    // keep them in sync.
    const branchCode = String(data.branchCode || "MAIN")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 4) || "MAIN";
    const fy = fyShort(now);
    const counterField = `invoiceSeq_${branchCode}_${fy}`;
    const invoiceNo = await f.runTransaction(async (tx) => {
      const cRef = metaDoc(gymId);
      const cSnap = await tx.get(cRef);
      const seq = (cSnap.exists() ? cSnap.data()[counterField] || 0 : 0) + 1;
      tx.set(cRef, { [counterField]: seq }, { merge: true });
      return `${INVOICE_PREFIX}${branchCode}/${fy}/${String(seq).padStart(4, "0")}`;
    });
    const ref = await f.addDoc(col(gymId, "invoices"), {
      ...data,
      invoiceNo,
      totalPaise,
      taxRate,
      cgstPaise: isInterState ? 0 : Math.round(taxPaise / 2),
      sgstPaise: isInterState ? 0 : taxPaise - Math.round(taxPaise / 2),
      igstPaise: isInterState ? taxPaise : 0,
      reverseCharge: data.reverseCharge === true,
      monthKey: dateKeyIST(now).slice(0, 7), // IST month, like the register filter
      status: "issued",
      creditNotes: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      isSample: !!data.isSample,
    });
    await writeLog(gymId, "invoices", "add", `Invoice ${invoiceNo} issued (₹${paiseToRupees(totalPaise)})`, null, { id: ref.id });
    return { id: ref.id, invoiceNo };
  }

  async function createCreditNote(gymId, invoiceId, data) {
    await requireWritableGym(gymId);
    if (!data.amountPaise || data.amountPaise <= 0) throw new Error("CREDIT_NOTE_NEEDS_AMOUNT");
    const inv = snapData(await f.getDoc(f.doc("gyms", gymId, "invoices", invoiceId)));
    if (!inv) throw new Error("INVOICE_NOT_FOUND");
    const now = f.now();
    // Credit-note number series (Rule 53): UG/CN/<YY>/NNNN, e.g.
    // UG/CN/26/0001 — 13 characters, inside Rule 46(b)'s 16-character
    // limit, same discipline as the invoice series. One series per gym
    // per financial year (no branch slot in the pattern), counted in
    // meta/counters so two credit notes never share a number. Mirrors
    // creditNoteNumber() in app/js/gst.js — keep them in sync.
    const fy = fyShort(now);
    const counterField = `creditNoteSeq_${fy}`;
    const creditNoteNo = await f.runTransaction(async (tx) => {
      const cRef = metaDoc(gymId);
      const cSnap = await tx.get(cRef);
      const seq = (cSnap.exists() ? cSnap.data()[counterField] || 0 : 0) + 1;
      tx.set(cRef, { [counterField]: seq }, { merge: true });
      return `UG/CN/${fy}/${String(seq).padStart(4, "0")}`;
    });
    const note = {
      id: `cn_${now}`,
      creditNoteNo,
      amountPaise: Number(data.amountPaise),
      reason: data.reason || "",
      // Tax split of the corrected amount, when the caller supplies it
      // (the GST screen does) — the credit-note PDF shows it. Accepts both
      // the Store-style keys (taxablePaise) and the form's keys (taxable).
      taxablePaise: Number(data.taxablePaise != null ? data.taxablePaise : data.taxable) || 0,
      cgstPaise: Number(data.cgstPaise != null ? data.cgstPaise : data.cgst) || 0,
      sgstPaise: Number(data.sgstPaise != null ? data.sgstPaise : data.sgst) || 0,
      igstPaise: Number(data.igstPaise != null ? data.igstPaise : data.igst) || 0,
      memberName: inv.memberName || data.memberName || "",
      createdAt: now,
      createdBy: actor().uid,
    };
    await f.updateDoc(f.doc("gyms", gymId, "invoices", invoiceId), {
      creditNotes: [...(inv.creditNotes || []), note],
      status: "credit-noted",
      updatedAt: now,
    });
    await writeLog(gymId, "invoices", "credit-note", `Credit note ${creditNoteNo} ₹${paiseToRupees(data.amountPaise)} on ${inv.invoiceNo}: ${data.reason || ""}`, inv, note);
    return note;
  }

  /**
   * Credit notes as a flat list (the GST screen shows them beside the
   * invoices). Stored inside each invoice's creditNotes[] array, so this
   * flattens them and enriches each row with the invoice it belongs to.
   * Every note carries its own creditNoteNo (Rule 53) since round 2;
   * notes written before that have no number, so the UI falls back to
   * showing the invoice number.
   */
  async function listCreditNotes(gymId) {
    const invoices = notDeleted(await allDocs(col(gymId, "invoices")));
    const out = [];
    for (const inv of invoices) {
      for (const note of inv.creditNotes || []) {
        out.push({
          ...note,
          creditNoteNo: note.creditNoteNo || null,
          invoiceId: inv.id,
          invoiceNo: inv.invoiceNo || "",
          invoiceDate: inv.createdAt || null,
          memberName: note.memberName || inv.memberName || "",
          date: note.createdAt || inv.createdAt || null,
          totalPaise: note.amountPaise || 0,
        });
      }
    }
    out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return out;
  }

  async function salesRegister(gymId, month) {
    const invoices = await listInvoices(gymId, { month });
    const totalPaise = invoices.reduce((s, i) => s + (Number(i.totalPaise) || 0), 0);
    const creditPaise = invoices.reduce(
      (s, i) => s + (i.creditNotes || []).reduce((a, c) => a + (Number(c.amountPaise) || 0), 0),
      0
    );
    const cgst = invoices.reduce((s, i) => s + (i.cgstPaise || 0), 0);
    const sgst = invoices.reduce((s, i) => s + (i.sgstPaise || 0), 0);
    const igst = invoices.reduce((s, i) => s + (i.igstPaise || 0), 0);
    return { month, invoices, totalPaise, creditPaise, netPaise: totalPaise - creditPaise, cgstPaise: cgst, sgstPaise: sgst, igstPaise: igst };
  }

  // ==========================================================================
  // Offers / media / trainers / reviews / website
  // ==========================================================================
  async function listOffers(gymId, opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "offers")));
    if (opts.activeOnly !== false) {
      const now = f.now();
      rows = rows.filter((o) => o.active !== false && (!o.validTo || o.validTo >= now));
    }
    rows.sort((a, b) => (a.validTo || 0) - (b.validTo || 0));
    return rows;
  }

  async function saveOffer(gymId, offer) {
    await requireWritableGym(gymId);
    const now = f.now();
    if (offer.id) {
      const { id, ...patch } = offer;
      await f.updateDoc(f.doc("gyms", gymId, "offers", id), { ...patch, updatedAt: now });
      await writeLog(gymId, "offers", "edit", `Offer ${offer.title} updated`, null, patch);
      return id;
    }
    const ref = await f.addDoc(col(gymId, "offers"), { ...offer, active: offer.active !== false, createdAt: now, updatedAt: now, deletedAt: null, isSample: !!offer.isSample });
    await writeLog(gymId, "offers", "add", `Offer ${offer.title} added`, null, { id: ref.id });
    return ref.id;
  }

  async function listMedia(gymId, opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "media")));
    if (opts.type) rows = rows.filter((m) => m.type === opts.type);
    rows.sort((a, b) => (a.order || 0) - (b.order || 0));
    return rows;
  }

  async function addMedia(gymId, data) {
    await requireWritableGym(gymId);
    const now = f.now();
    const ref = await f.addDoc(col(gymId, "media"), { ...data, createdAt: now, updatedAt: now, deletedAt: null, isSample: !!data.isSample });
    await writeLog(gymId, "media", "add", `Media added (${data.type || "photo"})`, null, { id: ref.id });
    return ref.id;
  }

  async function listTrainers(gymId, opts = {}) {
    const rows = notDeleted(await allDocs(col(gymId, "trainers")));
    let out = opts.activeOnly === false ? rows : rows.filter((t) => t.active !== false);
    out.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    return out;
  }

  async function saveTrainer(gymId, trainer) {
    await requireWritableGym(gymId);
    const now = f.now();
    if (trainer.id) {
      const { id, ...patch } = trainer;
      await f.updateDoc(f.doc("gyms", gymId, "trainers", id), { ...patch, updatedAt: now });
      await writeLog(gymId, "trainers", "edit", `Trainer ${trainer.name} updated`, null, patch);
      return id;
    }
    const ref = await f.addDoc(col(gymId, "trainers"), { ...trainer, active: trainer.active !== false, createdAt: now, updatedAt: now, deletedAt: null, isSample: !!trainer.isSample });
    await writeLog(gymId, "trainers", "add", `Trainer ${trainer.name} added`, null, { id: ref.id });
    return ref.id;
  }

  async function listReviews(gymId, opts = {}) {
    let rows = notDeleted(await allDocs(col(gymId, "reviews")));
    if (opts.approvedOnly) rows = rows.filter((r) => r.approved === true);
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return rows;
  }

  async function approveReview(gymId, reviewId, approved) {
    await requireWritableGym(gymId);
    const before = snapData(await f.getDoc(f.doc("gyms", gymId, "reviews", reviewId)));
    if (!before) throw new Error("REVIEW_NOT_FOUND");
    await f.updateDoc(f.doc("gyms", gymId, "reviews", reviewId), { approved: !!approved, updatedAt: f.now() });
    await writeLog(gymId, "reviews", approved ? "approve" : "unapprove", `Review by ${before.memberName || "member"} ${approved ? "approved" : "hidden"}`, before, { approved: !!approved });
  }

  async function getWebsiteSettings(gymId) {
    return snapData(await f.getDoc(f.doc("gyms", gymId, "website", "main")));
  }

  async function saveWebsiteSettings(gymId, patch) {
    await requireWritableGym(gymId);
    const ref = f.doc("gyms", gymId, "website", "main");
    const before = snapData(await f.getDoc(ref));
    await f.setDoc(ref, { ...patch, updatedAt: f.now() }, { merge: true });
    await writeLog(gymId, "website", "edit", "Website settings updated", before, patch);
  }

  // ==========================================================================
  // CSV export / member import / sample data
  // ==========================================================================
  const CSV_DEFS = {
    members: { headers: ["memberNo", "name", "mobile", "planName", "planEnd", "duePaise"], row: (m, ctx) => [m.memberNo || "", m.name || "", m.mobile || "", m.planName || "", m.planEnd ? formatDateIN(m.planEnd) : "", String(ctx.dues[m.id] || 0)] },
    payments: { headers: ["receiptNo", "memberName", "planName", "amountPaise", "joiningFeePaise", "discountPaise", "paidPaise", "duePaise", "mode", "date", "status"], row: (p) => [p.receiptNo || "", p.memberName || "", p.planName || "", String(p.amountPaise || 0), String(p.joiningFeePaise || 0), String(p.discountPaise || 0), String(p.paidPaise || 0), String(p.duePaise || 0), p.mode || "", p.createdAt ? formatDateIN(p.createdAt) : "", p.status || ""] },
    attendance: { headers: ["memberName", "checkIn", "checkOut", "source", "autoClosed"], row: (a) => [a.memberName || "", a.checkInAt ? formatDateIN(a.checkInAt) : "", a.checkOutAt ? formatDateIN(a.checkOutAt) : "", a.source || "", a.autoClosed ? "yes" : "no"] },
    enquiries: { headers: ["name", "mobile", "goal", "source", "temperature", "status", "followUpDate"], row: (e) => [e.name || "", e.mobile || "", e.goal || "", e.source || "", e.temperature || "", e.status || "", e.followUpAt ? formatDateIN(e.followUpAt) : ""] },
  };

  async function exportCSV(gymId, collectionName) {
    const def = CSV_DEFS[collectionName];
    if (!def) throw new Error("CSV_UNKNOWN_COLLECTION:" + collectionName);
    let rows = [];
    let ctx = {};
    if (collectionName === "members") {
      rows = await listMembers(gymId);
      ctx.dues = await memberDueMap(gymId);
      // listMembers already attaches duePaise; add planName for the sheet
      const plans = await listPlans(gymId, { activeOnly: false });
      const byId = Object.fromEntries(plans.map((p) => [p.id, p.name]));
      rows = rows.map((m) => ({ ...m, planName: byId[m.planId] || "" }));
    } else if (collectionName === "payments") rows = await listPayments(gymId);
    else if (collectionName === "attendance") rows = await listAttendance(gymId);
    else if (collectionName === "enquiries") rows = await listEnquiries(gymId, "all");
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [def.headers.map(esc).join(",")];
    for (const r of rows) lines.push(def.row(r, ctx).map(esc).join(","));
    return lines.join("\n");
  }

  /**
   * Import members from parsed rows (e.g. from an Excel/CSV upload).
   * Each row: { name, mobile, planName?, goal?, ... }. Duplicate mobiles
   * are skipped (not overwritten). Returns { imported, skipped, errors }.
   */
  async function importMembers(gymId, rows) {
    await requireWritableGym(gymId);
    const result = { imported: [], skipped: [], errors: [] };
    const plans = await listPlans(gymId, { activeOnly: false });
    const planByName = Object.fromEntries(plans.map((p) => [(p.name || "").toLowerCase(), p]));
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      try {
        if (!row.name || !row.mobile) {
          result.skipped.push({ row: i + 1, reason: "missing name or mobile" });
          continue;
        }
        if (await findMemberByMobile(gymId, row.mobile)) {
          result.skipped.push({ row: i + 1, reason: "duplicate mobile " + normaliseMobile(row.mobile) });
          continue;
        }
        const plan = row.planName ? planByName[String(row.planName).toLowerCase()] : null;
        const id = await addMember(gymId, {
          name: row.name,
          mobile: row.mobile,
          goal: row.goal || "",
          source: row.source || "import",
          planId: plan ? plan.id : null,
          planStart: plan ? f.now() : null,
          planEnd: plan ? f.now() + Number(plan.durationDays || 0) * DAY_MS : null,
        });
        result.imported.push(id);
      } catch (e) {
        result.errors.push({ row: i + 1, error: e.message });
      }
    }
    await writeLog(gymId, "members", "import", `Import: ${result.imported.length} added, ${result.skipped.length} skipped, ${result.errors.length} errors`, null, result);
    return result;
  }

  // Demo gym data for "Load sample data" (demo gym: "Power Fitness Gym").
  async function loadSample(gymId) {
    await requireWritableGym(gymId);
    const existing = notDeleted(await allDocs(col(gymId, "members")));
    if (existing.length > 0) throw new Error("SAMPLE_LOAD_BLOCKED_REAL_DATA_EXISTS");
    const now = f.now();
    const planIds = {};
    for (const p of [
      { name: "Monthly", durationDays: 30, pricePaise: 150000, joiningFeePaise: 0, includesPT: false, description: "1 month, all equipment" },
      { name: "Quarterly", durationDays: 90, pricePaise: 400000, joiningFeePaise: 0, includesPT: false, description: "3 months, all equipment" },
      { name: "Half Yearly", durationDays: 180, pricePaise: 700000, joiningFeePaise: 0, includesPT: false, description: "6 months, all equipment" },
      { name: "Yearly + PT", durationDays: 365, pricePaise: 1500000, joiningFeePaise: 0, includesPT: true, description: "12 months with personal training" },
    ]) {
      planIds[p.name] = await savePlan(gymId, { ...p, isSample: true });
    }
    for (const s of [
      { name: "Rahul (Sample)", mobile: "9876500001", role: "manager", permissions: { members: true, fees: true, attendance: true } },
      { name: "Sneha (Sample)", mobile: "9876500002", role: "receptionist", permissions: { members: true, fees: true, attendance: true } },
      { name: "Amit (Sample)", mobile: "9876500003", role: "trainer", permissions: { members: true, attendance: true } },
    ]) {
      await saveStaff(gymId, { ...s, isSample: true });
    }
    const sampleMembers = [
      { name: "Rahul Sharma (Sample)", mobile: "9811100001", plan: "Quarterly", daysLeft: 60, paid: true },
      { name: "Sneha Patil (Sample)", mobile: "9811100002", plan: "Monthly", daysLeft: 4, paid: true },
      { name: "Amit Verma (Sample)", mobile: "9811100003", plan: "Monthly", daysLeft: -5, paid: false },
      { name: "Priya Nair (Sample)", mobile: "9811100004", plan: "Half Yearly", daysLeft: 120, paid: true },
      { name: "Vikram Singh (Sample)", mobile: "9811100005", plan: null, daysLeft: null, paid: false },
      { name: "Anjali Desai (Sample)", mobile: "9811100006", plan: "Yearly + PT", daysLeft: 300, paid: true },
    ];
    for (const sm of sampleMembers) {
      const planId = sm.plan ? planIds[sm.plan] : null;
      const plan = sm.plan ? (await listPlans(gymId, { activeOnly: false })).find((p) => p.id === planId) : null;
      const planEnd = sm.daysLeft == null ? null : now + sm.daysLeft * DAY_MS;
      const memberId = await addMember(gymId, {
        name: sm.name,
        mobile: sm.mobile,
        planId,
        planStart: planEnd ? planEnd - Number(plan.durationDays) * DAY_MS : null,
        planEnd,
        goal: "fitness",
        source: "walk-in",
        isSample: true,
      });
      if (sm.paid && plan) {
        await collectFee(gymId, {
          memberId,
          planId,
          amountPaise: plan.pricePaise,
          discountPaise: 0,
          paidPaise: plan.pricePaise,
          mode: "UPI",
          startDate: planEnd - Number(plan.durationDays) * DAY_MS,
          isSample: true,
        });
      }
    }
    for (const e of [
      { name: "Karan (Sample)", mobile: "9811100011", goal: "weight loss", source: "Instagram", temperature: "Hot", status: "New", followUpAt: now + 3600000 },
      { name: "Meera (Sample)", mobile: "9811100012", goal: "muscle gain", source: "walk-in", temperature: "Warm", status: "Contacted", followUpAt: now - 86400000 },
    ]) {
      await addEnquiry(gymId, { ...e, isSample: true });
    }
    await addExpense(gymId, { date: now, category: "electricity", amountPaise: 850000, mode: "Bank transfer", note: "Monthly electricity bill (Sample)", isSample: true });
    await saveOffer(gymId, { title: "Joining offer — 10% off Yearly", discount: "10% off", validFrom: now, validTo: now + 30 * DAY_MS, plans: [], isSample: true });
    await saveTrainer(gymId, { name: "Amit (Sample)", speciality: "Strength training", bio: "Certified trainer (Sample)", isSample: true });
    await writeLog(gymId, "settings", "load-sample", "Sample data loaded (demo gym)", null, null);
    return { ok: true };
  }

  /** Deletes ONLY records flagged isSample:true, across all collections. */
  async function clearSample(gymId) {
    await requireWritableGym(gymId);
    const collections = ["members", "plans", "payments", "attendance", "enquiries", "expenses", "staff", "templates", "messages", "invoices", "offers", "media", "trainers", "reviews"];
    let deleted = 0;
    for (const name of collections) {
      const rows = await allDocs(col(gymId, name));
      for (const r of rows) {
        if (r.isSample) {
          await f.deleteDoc(f.doc("gyms", gymId, name, r.id));
          deleted++;
        }
      }
    }
    await writeLog(gymId, "settings", "clear-sample", `Sample data cleared (${deleted} record(s))`, null, { deleted });
    return { deleted };
  }

  // ==========================================================================
  // Platform announcements (top-level collection — NOT under a gym).
  // Super Admin writes them; every signed-in owner reads them (see
  // firestore.rules). The admin panel replaced its localStorage fallback
  // with these functions.
  // ==========================================================================
  async function listAnnouncements() {
    const rows = await allDocs(f.collection("announcements"));
    rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return rows;
  }

  async function saveAnnouncement(announcement) {
    const now = f.now();
    if (announcement.id) {
      const { id, ...patch } = announcement;
      await f.updateDoc(f.doc("announcements", id), { ...patch, updatedAt: now });
      return id;
    }
    const ref = await f.addDoc(f.collection("announcements"), {
      ...announcement,
      createdAt: now,
      updatedAt: now,
    });
    return ref.id;
  }

  async function deleteAnnouncement(announcementId) {
    await f.deleteDoc(f.doc("announcements", announcementId));
  }

  // ==========================================================================
  // Public Store API
  // ==========================================================================
  return {
    // gym
    getGym, updateGym, deleteGym, getGymForOwner,
    // members
    listMembers, getMember, addMember, updateMember, deleteMember, restoreMember,
    // plans & fees
    listPlans, savePlan, collectFee, cancelReceipt, listPayments, listReceipts, listDues,
    // attendance
    checkIn, checkOut, checkOutAll, listInsideNow, listAttendance,
    // enquiries
    listEnquiries, addEnquiry, updateEnquiry, convertEnquiry,
    saveEnquiry, findEnquiryByMobile, mergeEnquiries,
    // expenses / staff
    listExpenses, addExpense, listStaff, saveStaff, setPermission,
    // activity / settings / messages
    listActivity, logActivity, getSettings, saveSettings,
    listTemplates, saveTemplate, getTemplates, listMessagesToday, logMessage, listMessages,
    // subscription & Super Admin
    getSubscription, extendTrial, setPlan, setFeature,
    getFeatures, getFeature, setReadOnly, setGymReadOnly: setReadOnly,
    setCustomPrice, markPaid, planPricePaise, effectivePricePaise, paidUntilFor,
    listGyms, getGymUsage, getGymData, getGymSupportData: getGymData,
    requestSupportConsent,
    // platform announcements
    listAnnouncements, saveAnnouncement, deleteAnnouncement,
    // invoices
    listInvoices, createInvoice, createCreditNote, listCreditNotes, salesRegister,
    // website content
    listOffers, saveOffer, listMedia, addMedia, listTrainers, saveTrainer,
    listReviews, approveReview, getWebsiteSettings, saveWebsiteSettings,
    // import / export / sample
    exportCSV, importMembers, loadSample, clearSample,
    // trial state (pure — also exported at module level)
    trialState: (gym, nowMs) => trialState(gym, nowMs === undefined ? f.now() : nowMs),
    isReadOnly: (gym, nowMs) => isReadOnly(gym, nowMs === undefined ? f.now() : nowMs),
  };
}
