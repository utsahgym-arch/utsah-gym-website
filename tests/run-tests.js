// ============================================================================
// Utsah Gym — LIVE app: Store tests (no Firebase project needed)
// File: tests/run-tests.js
// Run:  node tests/run-tests.js        (from the deliverable root)
// Exercises the REAL store.js logic against the in-memory mock in mock.js:
// trial transitions, fee math, receipt numbering, duplicate check-in,
// expired-plan warning, receipt cancel, duplicate-mobile detection,
// trial extension gate, CSV export shape.
// ============================================================================

import { createMockFirestore } from "./mock.js";
import { createStore, trialState, isReadOnly, formatDateIN, planPricePaise, effectivePricePaise, paidUntilFor } from "../app/js/store.js";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const __testDir = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// admin.js / i18n.js are plain scripts (module.exports) — required for the
// delete-gym confirm-text and i18n-key tests below. Neither touches the
// DOM at require time (browser wiring is guarded by typeof window).

const DAY = 86400000;
const T0 = Date.UTC(2026, 11, 1, 10, 0, 0); // 01 Dec 2026 10:00 UTC (mock "now")
let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  FAIL  ${name} ${extra}`);
  }
}
function eq(name, actual, expected) {
  check(name, actual === expected, `(got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`);
}

const mock = createMockFirestore(T0);
const Store = createStore(mock, () => ({ uid: "admin-1", role: "superadmin", name: "Test Admin" }));

// Seed a gym on trial starting T0 (trialEnd = T0 + 14 days), as
// Auth.createOwnerAccount would create it.
const GYM = "gym_test";
mock._seed(`gyms/${GYM}`, {
  name: "Power Fitness Gym",
  ownerUid: "owner-1",
  trialStart: T0,
  trialEnd: T0 + 14 * DAY,
  trialExtensionUsed: false,
  supportConsent: false,
  subscription: { plan: "trial", status: "trial", billing: "monthly" },
  createdAt: T0,
  updatedAt: T0,
});

console.log("\n== Trial state transitions (mocked dates) ==");
{
  const gym = await Store.getGym(GYM);
  eq("day 0: state is trial", trialState(gym, T0).state, "trial");
  eq("day 0: 14 days left", trialState(gym, T0).daysLeft, 14);
  eq("day 14 (exact end): still trial", trialState(gym, T0 + 14 * DAY).state, "trial");
  eq("day 14: 0 days left", trialState(gym, T0 + 14 * DAY).daysLeft, 0);
  eq("day 15: read-only", trialState(gym, T0 + 15 * DAY).state, "read-only");
  check("day 15: isReadOnly true", isReadOnly(gym, T0 + 15 * DAY));
  check("day 14: isReadOnly false", !isReadOnly(gym, T0 + 14 * DAY));
  const paid = { ...gym, subscription: { plan: "starter", status: "active" } };
  eq("paid plan: state active", trialState(paid, T0 + 30 * DAY).state, "active");
  check("paid plan: never read-only", !isReadOnly(paid, T0 + 365 * DAY));
}

console.log("\n== Paid-until grace window (7 days, derived) ==");
{
  const PU = T0 + 45 * DAY; // paid until day 45
  const paidGym = { trialEnd: T0 + 14 * DAY, subscription: { plan: "starter", status: "active", billing: "monthly", paidUntil: PU } };
  eq("paid, before paid-until: active", trialState(paidGym, T0 + 30 * DAY).state, "active");
  eq("paid, exactly at paid-until: still active", trialState(paidGym, PU).state, "active");
  eq("paid, 1 hour past paid-until: grace", trialState(paidGym, PU + 3600000).state, "grace");
  eq("paid, 1 hour past paid-until: 7 grace days left", trialState(paidGym, PU + 3600000).daysLeft, 7);
  eq("paid, 3 days past paid-until: grace", trialState(paidGym, PU + 3 * DAY).state, "grace");
  eq("paid, 3 days past paid-until: 4 grace days left", trialState(paidGym, PU + 3 * DAY).daysLeft, 4);
  eq("paid, exactly at grace end: still grace", trialState(paidGym, PU + 7 * DAY).state, "grace");
  eq("paid, exactly at grace end: 0 grace days left", trialState(paidGym, PU + 7 * DAY).daysLeft, 0);
  eq("paid, 1ms past grace end: read-only", trialState(paidGym, PU + 7 * DAY + 1).state, "read-only");
  eq("paid, 1ms past grace end: 0 days left", trialState(paidGym, PU + 7 * DAY + 1).daysLeft, 0);
  check("paid, past grace: isReadOnly true", isReadOnly(paidGym, PU + 7 * DAY + 1));
  check("paid, in grace: isReadOnly false", !isReadOnly(paidGym, PU + 3 * DAY));
  const noUntil = { trialEnd: T0 + 14 * DAY, subscription: { plan: "starter", status: "active", billing: "monthly" } };
  eq("paid, no paid-until: active indefinitely", trialState(noUntil, T0 + 365 * DAY).state, "active");
  check("paid, no paid-until: never read-only", !isReadOnly(noUntil, T0 + 365 * DAY));
  const nullUntil = { trialEnd: T0 + 14 * DAY, subscription: { plan: "starter", status: "active", billing: "monthly", paidUntil: null } };
  eq("paid, paid-until null: active indefinitely", trialState(nullUntil, T0 + 365 * DAY).state, "active");
  // Trial logic untouched by the grace change.
  const trialGym = { trialEnd: T0 + 14 * DAY, subscription: { plan: "trial", status: "trial", billing: "monthly" } };
  eq("trial, day 14: still trial", trialState(trialGym, T0 + 14 * DAY).state, "trial");
  eq("trial, day 15: read-only", trialState(trialGym, T0 + 15 * DAY).state, "read-only");
  check("trial, day 15: isReadOnly true", isReadOnly(trialGym, T0 + 15 * DAY));
  // Stored 'grace' status (from setReadOnly lift) keeps its old meaning.
  const storedGrace = { trialEnd: T0 + 14 * DAY, graceEnd: T0 + 21 * DAY, subscription: { plan: "trial", status: "grace", billing: "monthly" } };
  eq("stored grace: state grace", trialState(storedGrace, T0 + 15 * DAY).state, "grace");
  check("stored grace: isReadOnly false", !isReadOnly(storedGrace, T0 + 15 * DAY));
}

console.log("\n== Plans, members, duplicate mobile ==");
let planMonthly, memberA;
{
  planMonthly = await Store.savePlan(GYM, { name: "Monthly", durationDays: 30, pricePaise: 200000, joiningFeePaise: 0, includesPT: false });
  check("plan saved with id", typeof planMonthly === "string" && planMonthly.length > 0);
  memberA = await Store.addMember(GYM, { name: "Test Member", mobile: "9876543210", goal: "fitness" });
  check("member added with id", typeof memberA === "string");
  const m = await Store.getMember(GYM, memberA);
  eq("member number assigned", m.memberNo, "UG1001");
  let dupErr = null;
  try {
    await Store.addMember(GYM, { name: "Copy", mobile: "+91 98765 43210" });
  } catch (e) {
    dupErr = e.message;
  }
  check("duplicate mobile refused (same number, different formatting)", dupErr && dupErr.startsWith("DUPLICATE_MOBILE"));
  const found = await Store.listMembers(GYM, { search: "9876543210" });
  eq("search by mobile finds 1 member", found.length, 1);
}

console.log("\n== Fee math, part payments, receipt numbering ==");
let r1, r2;
{
  // ₹2,000 plan − ₹1,200 paid = ₹800 due
  r1 = await Store.collectFee(GYM, { memberId: memberA, planId: planMonthly, amountPaise: 200000, discountPaise: 0, paidPaise: 120000, mode: "UPI" });
  eq("receipt 1 number", r1.receiptNo, "UG-0001");
  eq("receipt 1 due = ₹800 (80000 paise)", r1.payment.duePaise, 80000);
  const dues = await Store.listDues(GYM);
  eq("dues list has 1 member", dues.length, 1);
  eq("dues amount ₹800", dues[0].duePaise, 80000);
  // Part payment of ₹500 against the same due
  r2 = await Store.collectFee(GYM, { memberId: memberA, planId: planMonthly, amountPaise: 80000, discountPaise: 0, paidPaise: 50000, mode: "Cash", settlesPaymentId: r1.payment.id });
  eq("receipt 2 number", r2.receiptNo, "UG-0002");
  const dues2 = await Store.listDues(GYM);
  eq("after part payment, remaining due ₹300", dues2[0].duePaise, 30000);
  // Discount math: ₹2,000 − ₹200 discount − ₹1,800 paid = ₹0 due
  const r3 = await Store.collectFee(GYM, { memberId: memberA, planId: planMonthly, amountPaise: 200000, discountPaise: 20000, paidPaise: 180000, mode: "Cash" });
  eq("receipt 3 number", r3.receiptNo, "UG-0003");
  eq("discounted fee fully paid, due 0", r3.payment.duePaise, 0);
  let overErr = null;
  try {
    await Store.collectFee(GYM, { memberId: memberA, planId: planMonthly, amountPaise: 100000, discountPaise: 0, paidPaise: 100001, mode: "Cash" });
  } catch (e) {
    overErr = e.message;
  }
  check("overpayment refused", overErr === "FEE_PAID_PLUS_DISCOUNT_EXCEEDS_AMOUNT");
}

console.log("\n== Joining fee — first payment only (Rajendra, 3 Dec 2026) ==");
{
  const planJoin = await Store.savePlan(GYM, { name: "Monthly + Joining", durationDays: 30, pricePaise: 100000, joiningFeePaise: 50000, includesPT: false });
  // 1. First payment includes the joining fee: plan ₹1,000 + joining ₹500.
  const memJ = await Store.addMember(GYM, { name: "Joining Member", mobile: "9811111111", goal: "fitness" });
  const f1 = await Store.collectFee(GYM, { memberId: memJ, planId: planJoin, amountPaise: 100000, discountPaise: 0, paidPaise: 150000, mode: "UPI" });
  eq("first payment: joining fee recorded", f1.payment.joiningFeePaise, 50000);
  eq("first payment: amount = plan + joining fee", f1.payment.amountPaise, 150000);
  eq("first payment: fully paid, due 0", f1.payment.duePaise, 0);
  // 2. Second payment (renewal) excludes it — same plan, same member.
  const f2 = await Store.collectFee(GYM, { memberId: memJ, planId: planJoin, amountPaise: 100000, discountPaise: 0, paidPaise: 100000, mode: "Cash" });
  eq("renewal: no joining fee", f2.payment.joiningFeePaise, 0);
  eq("renewal: amount = plan only", f2.payment.amountPaise, 100000);
  // 3. Zero joining fee: unchanged.
  const memZ = await Store.addMember(GYM, { name: "No Joining Member", mobile: "9811222222", goal: "fitness" });
  const fz = await Store.collectFee(GYM, { memberId: memZ, planId: planMonthly, amountPaise: 200000, discountPaise: 0, paidPaise: 200000, mode: "UPI" });
  eq("zero joining fee: joining 0", fz.payment.joiningFeePaise, 0);
  eq("zero joining fee: amount = plan", fz.payment.amountPaise, 200000);
  // 4. Part payment on a first payment: the remainder stays due on this
  // receipt through the existing due system (no separate tracker).
  const memP = await Store.addMember(GYM, { name: "Part Pay Member", mobile: "9811333333", goal: "fitness" });
  const fp = await Store.collectFee(GYM, { memberId: memP, planId: planJoin, amountPaise: 100000, discountPaise: 0, paidPaise: 100000, mode: "UPI" });
  eq("part payment: joining fee recorded", fp.payment.joiningFeePaise, 50000);
  eq("part payment: amount = plan + joining fee", fp.payment.amountPaise, 150000);
  eq("part payment: due = total - paid", fp.payment.duePaise, 50000);
  // 5. A member whose only prior receipt was cancelled pays the joining
  // fee again — a cancelled receipt is not a payment.
  const memC = await Store.addMember(GYM, { name: "Cancelled Member", mobile: "9811444444", goal: "fitness" });
  const fc1 = await Store.collectFee(GYM, { memberId: memC, planId: planJoin, amountPaise: 100000, discountPaise: 0, paidPaise: 150000, mode: "UPI" });
  await Store.cancelReceipt(GYM, fc1.payment.id, "test cancel");
  const fc2 = await Store.collectFee(GYM, { memberId: memC, planId: planJoin, amountPaise: 100000, discountPaise: 0, paidPaise: 150000, mode: "Cash" });
  eq("after cancelled receipt: joining fee applies again", fc2.payment.joiningFeePaise, 50000);
  // 6. GST: the tax invoice is built from the receipt's amountPaise — the
  // value the GST screen prefills from the receipt — so the taxable value
  // includes the joining fee with no GST change.
  await Store.saveSettings(GYM, { gstin: "27AAAAA0000A1Z5" });
  const invJ = await Store.createInvoice(GYM, { memberName: "Joining Member", receiptId: f1.payment.id, totalPaise: f1.payment.amountPaise, taxRate: 18, branchCode: "MAIN", description: "Gym membership fee", reverseCharge: false });
  const invJdoc = (await Store.listInvoices(GYM, {})).find((i) => i.id === invJ.id);
  eq("invoice from first-payment receipt totals plan + joining fee", invJdoc.totalPaise, 150000);
  // Tax is computed on the full receipt total: 18% of ₹1,500 = ₹228.81
  // (CGST + SGST). On the plan price alone it would be ₹152.54 — so the
  // joining fee is inside the taxable value.
  eq("invoice tax is computed on plan + joining fee", invJdoc.cgstPaise + invJdoc.sgstPaise, 22881);
  eq("invoice from first-payment receipt has no IGST", invJdoc.igstPaise, 0);
  // 7. CSV export carries the joining fee column.
  const csvJ = await Store.exportCSV(GYM, "payments");
  check("CSV header has joiningFeePaise", csvJ.split("\n")[0].includes("joiningFeePaise"));
  check("CSV row carries the joining fee value", csvJ.includes("50000"));
}

console.log("\n== Receipt cancel ==");
{
  await Store.cancelReceipt(GYM, r2.payment.id, "Wrong amount entered");
  const pays = await Store.listPayments(GYM, { memberId: memberA });
  const cancelled = pays.find((p) => p.id === r2.payment.id);
  eq("cancelled receipt status", cancelled.status, "cancelled");
  eq("cancel reason stored", cancelled.cancelReason, "Wrong amount entered");
  let againErr = null;
  try {
    await Store.cancelReceipt(GYM, r2.payment.id, "again");
  } catch (e) {
    againErr = e.message;
  }
  check("double cancel refused", againErr === "RECEIPT_ALREADY_CANCELLED");
}

console.log("\n== Attendance: duplicate check-in refused, expired warning ==");
{
  const in1 = await Store.checkIn(GYM, { memberId: memberA, source: "QR" });
  check("first check-in ok", in1.duplicate === false && !!in1.attendance.id);
  const in2 = await Store.checkIn(GYM, { memberId: memberA, source: "QR" });
  check("second check-in refused as duplicate", in2.duplicate === true);
  eq("duplicate returns same session", in2.attendance.id, in1.attendance.id);
  const inside = await Store.listInsideNow(GYM);
  eq("inside-now has 1 member", inside.length, 1);
  await Store.checkOut(GYM, in1.attendance.id);
  eq("inside-now empty after check-out", (await Store.listInsideNow(GYM)).length, 0);

  // Expired-plan member: plan ended yesterday
  const expiredId = await Store.addMember(GYM, {
    name: "Expired Member", mobile: "9811100099",
    planId: planMonthly, planStart: T0 - 40 * DAY, planEnd: T0 - 1 * DAY,
  });
  const in3 = await Store.checkIn(GYM, { memberId: expiredId, source: "manual", allowExpiredReason: "Owner allowed, will renew today" });
  check("expired-plan warning flag set", in3.expiredWarning === true);
  check("expired check-in still recorded (with reason)", in3.duplicate === false);
  const att = await Store.listAttendance(GYM, { memberId: expiredId });
  eq("expired warning stored on record", att[0].expiredWarning, true);
  await Store.checkOutAll(GYM, { dateMs: T0 });
  eq("check-out-all closes open sessions", (await Store.listInsideNow(GYM)).length, 0);
}

console.log("\n== Trial auto-close blocks fees (day 15) ==");
{
  mock.setNow(T0 + 15 * DAY);
  let roErr = null;
  try {
    await Store.collectFee(GYM, { memberId: memberA, planId: planMonthly, amountPaise: 200000, discountPaise: 0, paidPaise: 200000, mode: "Cash" });
  } catch (e) {
    roErr = e.message;
  }
  eq("fee collection refused on day 15", roErr, "GYM_READ_ONLY_TRIAL_ENDED");
  mock.setNow(T0); // back to trial window
}

console.log("\n== Trial extension gate ==");
{
  // Fresh gym with no members / no fees: extension must be blocked.
  const GYM2 = "gym_empty";
  mock._seed(`gyms/${GYM2}`, {
    name: "Empty Gym", ownerUid: "owner-2",
    trialStart: T0, trialEnd: T0 + 14 * DAY, trialExtensionUsed: false,
    subscription: { plan: "trial", status: "trial" }, createdAt: T0, updatedAt: T0,
  });
  let gateErr = null;
  try {
    await Store.extendTrial(GYM2, 7);
  } catch (e) {
    gateErr = e.message;
  }
  eq("extension blocked with 0 members", gateErr, "TRIAL_EXTENSION_BLOCKED_NO_MEMBERS");

  // Main gym has members + fees collected: extension allowed, once, max 7 days.
  const ext = await Store.extendTrial(GYM, 7);
  eq("extension adds 7 days", ext.daysAdded, 7);
  const gymAfter = await Store.getGym(GYM);
  eq("trialEnd moved to day 21", gymAfter.trialEnd, T0 + 21 * DAY);
  check("day 15 now still trial after extension", trialState(gymAfter, T0 + 15 * DAY).state === "trial");
  let twiceErr = null;
  try {
    await Store.extendTrial(GYM, 7);
  } catch (e) {
    twiceErr = e.message;
  }
  eq("second extension refused", twiceErr, "TRIAL_EXTENSION_ALREADY_USED");
}

console.log("\n== Enquiry -> member conversion, CSV export, misc ==");
{
  const { id: enqId } = await Store.addEnquiry(GYM, { name: "Walk-in Lead", mobile: "9811100055", goal: "weight loss", source: "walk-in" });
  const newMemberId = await Store.convertEnquiry(GYM, enqId);
  check("conversion returns a member id", typeof newMemberId === "string");
  const conv = await Store.getMember(GYM, newMemberId);
  eq("converted member keeps enquiry name", conv.name, "Walk-in Lead");
  eq("converted member keeps mobile", conv.mobile, "9811100055");

  const csv = await Store.exportCSV(GYM, "payments");
  const lines = csv.split("\n");
  check("CSV has header + rows", lines.length > 2);
  check("CSV header has receiptNo", lines[0].includes("receiptNo"));
  check("CSV contains UG-0001", csv.includes("UG-0001"));
  check("CSV uses DD-MM-YYYY dates", /\d{2}-\d{2}-\d{4}/.test(csv));
  let csvErr = null;
  try {
    await Store.exportCSV(GYM, "nope");
  } catch (e) {
    csvErr = e.message;
  }
  check("unknown CSV collection refused", csvErr && csvErr.startsWith("CSV_UNKNOWN_COLLECTION"));

  // Import: one good row, one duplicate mobile, one missing mobile
  const imp = await Store.importMembers(GYM, [
    { name: "Imported One", mobile: "9811100077" },
    { name: "Dup", mobile: "9876543210" },
    { name: "No Mobile", mobile: "" },
  ]);
  eq("import: 1 imported", imp.imported.length, 1);
  eq("import: 2 skipped", imp.skipped.length, 2);

  // Activity log got rows from all the mutations above
  const log = await Store.listActivity(GYM, {});
  check("activity log has entries", log.length > 10);
  check("activity log has a fee entry", log.some((e) => e.section === "fees"));
  check("activity log has a member entry", log.some((e) => e.section === "members"));

  // Soft delete + restore
  await Store.deleteMember(GYM, memberA);
  check("deleted member hidden from list", (await Store.listMembers(GYM)).every((m) => m.id !== memberA));
  await Store.restoreMember(GYM, memberA);
  check("restored member visible again", (await Store.listMembers(GYM)).some((m) => m.id === memberA));

  // Usage record (what Super Admin sees)
  const usage = await Store.getGymUsage(GYM);
  check("usage: members > 0", usage.members > 0);
  check("usage: fees collected > 0", usage.feesCollectedPaise > 0);
  check("usage: lastActiveAt set", usage.lastActiveAt > 0);
  eq("usage: state trial (after extension)", usage.state, "trial");

  // formatDateIN
  eq("DD-MM-YYYY format", formatDateIN(Date.UTC(2026, 11, 5)), "05-12-2026");

  // Sample data load + clear (sample-only delete)
  const GYM3 = "gym_sample";
  mock._seed(`gyms/${GYM3}`, {
    name: "Sample Gym", ownerUid: "owner-3",
    trialStart: T0, trialEnd: T0 + 14 * DAY, trialExtensionUsed: false,
    subscription: { plan: "trial", status: "trial" }, createdAt: T0, updatedAt: T0,
  });
  await Store.loadSample(GYM3);
  check("sample members loaded", (await Store.listMembers(GYM3)).length >= 6);
  let sampleBlockErr = null;
  try {
    await Store.loadSample(GYM3);
  } catch (e) {
    sampleBlockErr = e.message;
  }
  eq("sample load blocked when data exists", sampleBlockErr, "SAMPLE_LOAD_BLOCKED_REAL_DATA_EXISTS");
  const cleared = await Store.clearSample(GYM3);
  check("clearSample removed sample records", cleared.deleted > 0);
  eq("no members left after clearSample", (await Store.listMembers(GYM3)).length, 0);
}

console.log("\n== Integration additions: updateGym, getGymForOwner, CRM helpers, templates, receipts, GST series, Super Admin ==");
{
  // Fresh gym for the integration tests (trial open at T0).
  const GYM4 = "gym_integration";
  mock._seed(`gyms/${GYM4}`, {
    name: "Integration Gym", ownerUid: "owner-4",
    trialStart: T0, trialEnd: T0 + 14 * DAY, trialExtensionUsed: false,
    supportConsent: false, features: {},
    subscription: { plan: "trial", status: "trial", billing: "monthly" },
    createdAt: T0, updatedAt: T0,
  });

  // updateGym: profile fields change; subscription/trial fields stripped.
  const updated = await Store.updateGym(GYM4, {
    name: "Integration Gym Renamed",
    subscription: { plan: "pro", status: "active" },
    trialEnd: 999,
    ownerUid: "someone-else",
  });
  eq("updateGym renames the gym", updated.name, "Integration Gym Renamed");
  eq("updateGym strips subscription change", updated.subscription.plan, "trial");
  eq("updateGym strips trialEnd change", updated.trialEnd, T0 + 14 * DAY);
  eq("updateGym strips ownerUid change", updated.ownerUid, "owner-4");

  // getGymForOwner: the where(ownerUid == uid) query path.
  const byOwner = await Store.getGymForOwner("owner-4");
  eq("getGymForOwner finds the gym", byOwner && byOwner.id, GYM4);
  eq("getGymForOwner returns null for unknown uid", await Store.getGymForOwner("nobody"), null);

  // CRM helpers: find / save / merge by mobile.
  const enqA = await Store.addEnquiry(GYM4, { name: "Lead One", mobile: "9811100101", goal: "fitness", source: "walk-in" });
  const found = await Store.findEnquiryByMobile(GYM4, "+91 98111 00101");
  eq("findEnquiryByMobile matches +91 variant", found && found.id, enqA.id);
  eq("findEnquiryByMobile returns null for unknown", await Store.findEnquiryByMobile(GYM4, "9800000000"), null);
  const savedId = await Store.saveEnquiry(GYM4, { id: enqA.id, goal: "weight loss" });
  eq("saveEnquiry updates by id", savedId, enqA.id);
  const afterSave = (await Store.listEnquiries(GYM4, "all")).find((e) => e.id === enqA.id);
  eq("saveEnquiry goal updated", afterSave.goal, "weight loss");
  const enqB = await Store.addEnquiry(GYM4, { name: "Lead Two", mobile: "9811100102", goal: "yoga", source: "Instagram" });
  const merged = await Store.mergeEnquiries(GYM4, enqA.id, enqB.id);
  check("mergeEnquiries merges a real duplicate", merged.merged === true);
  check("merged duplicate hidden from list", (await Store.listEnquiries(GYM4, "all")).every((e) => e.id !== enqB.id));
  const noop = await Store.mergeEnquiries(GYM4, enqA.id, null);
  check("mergeEnquiries with null dupId is a no-op", noop.merged === false);

  // Templates: save by type+lang dedupes (no second doc), nested map read.
  const tplId1 = await Store.saveTemplate(GYM4, { type: "feeReminder", lang: "mr", text: "नमस्कार {name}" });
  const tplId2 = await Store.saveTemplate(GYM4, { type: "feeReminder", lang: "mr", text: "नमस्कार {name}, फी बाकी आहे" });
  eq("saveTemplate dedupes by type+lang", tplId2, tplId1);
  eq("one template doc after two saves", (await Store.listTemplates(GYM4)).length, 1);
  const tplMap = await Store.getTemplates(GYM4);
  eq("getTemplates nested map", tplMap.feeReminder.mr, "नमस्कार {name}, फी बाकी आहे");

  // Receipts + GST series: fee -> receipt -> invoice (branch+FY number).
  const plan4 = await Store.savePlan(GYM4, { name: "Monthly", durationDays: 30, pricePaise: 100000, joiningFeePaise: 0, includesPT: false });
  const mem4 = await Store.addMember(GYM4, { name: "Fee Payer", mobile: "9811100201", goal: "fitness" });
  const fee = await Store.collectFee(GYM4, { memberId: mem4, planId: plan4, amountPaise: 100000, discountPaise: 0, paidPaise: 100000, mode: "UPI" });
  const feeDisc = await Store.collectFee(GYM4, { memberId: mem4, planId: plan4, amountPaise: 100000, discountPaise: 10000, discountReason: "Opening offer", paidPaise: 90000, mode: "Cash" });
  eq("discount reason is stored on the payment", feeDisc.payment.discountReason, "Opening offer");
  const receiptsBefore = await Store.listReceipts(GYM4, { invoiced: false });
  check("listReceipts finds the uninvoiced receipt", receiptsBefore.some((r) => r.id === fee.payment.id));
  // GSTIN gate: no GSTIN set -> a tax invoice is refused (GSTIN_NOT_SET).
  // Fee receipts are NOT tax invoices: collectFee above already worked
  // on GYM4 with no GSTIN set, and still works here.
  const GYM5 = "gym_no_gstin";
  mock._seed(`gyms/${GYM5}`, {
    name: "No GSTIN Gym", ownerUid: "owner-5",
    trialStart: T0, trialEnd: T0 + 14 * DAY, trialExtensionUsed: false,
    supportConsent: false, features: {},
    subscription: { plan: "trial", status: "trial", billing: "monthly" },
    createdAt: T0, updatedAt: T0,
  });
  let gstinBlocked = null;
  try { await Store.createInvoice(GYM5, { memberName: "No GSTIN", totalPaise: 118000, taxRate: 18, branchCode: "MAIN" }); } catch (e) { gstinBlocked = e && e.message; }
  eq("createInvoice without GSTIN throws GSTIN_NOT_SET", gstinBlocked, "GSTIN_NOT_SET");
  const plan5 = await Store.savePlan(GYM5, { name: "Monthly", durationDays: 30, pricePaise: 100000, joiningFeePaise: 0, includesPT: false });
  const feeNoGstin = await Store.collectFee(GYM5, { memberId: (await Store.addMember(GYM5, { name: "No GSTIN Member", mobile: "9811100999", goal: "fitness" })), planId: plan5, amountPaise: 100000, discountPaise: 0, paidPaise: 100000, mode: "UPI" });
  check("collectFee works with no GSTIN (fee receipt is not a tax invoice)", !!feeNoGstin.payment);
  // GSTIN set for GYM4 (test value only, not a real GSTIN) so the invoice
  // series below can run.
  await Store.saveSettings(GYM4, { gstin: "27AAAAA0000A1Z5" });
  const inv1 = await Store.createInvoice(GYM4, { memberName: "Fee Payer", receiptId: fee.payment.id, totalPaise: 118000, taxRate: 18, branchCode: "MAIN", description: "Gym membership fee", recipientAddress: "12, MG Road, Nashik, Maharashtra", reverseCharge: false });
  eq("invoice 1 number is branch+FY series", inv1.invoiceNo, "UG/MAIN/26/0001");
  check("invoice number is within the 16-char Rule 46(b) limit", inv1.invoiceNo.length <= 16);
  const inv1doc = (await Store.listInvoices(GYM4, {})).find((i) => i.id === inv1.id);
  eq("invoice carries the recipient address", inv1doc.recipientAddress, "12, MG Road, Nashik, Maharashtra");
  eq("invoice records reverse charge as No", inv1doc.reverseCharge, false);
  eq("same-state invoice splits CGST+SGST", inv1doc.cgstPaise + inv1doc.sgstPaise, 18000);
  eq("same-state invoice has no IGST", inv1doc.igstPaise, 0);
  const inv2 = await Store.createInvoice(GYM4, { memberName: "Fee Payer", totalPaise: 118000, taxRate: 18, isInterState: true, branchCode: "MAIN" });
  eq("invoice 2 number increments", inv2.invoiceNo, "UG/MAIN/26/0002");
  const inv2doc = (await Store.listInvoices(GYM4, {})).find((i) => i.id === inv2.id);
  eq("inter-state invoice is IGST only", inv2doc.igstPaise, 18000);
  eq("inter-state invoice has no CGST", inv2doc.cgstPaise, 0);
  const invOther = await Store.createInvoice(GYM4, { memberName: "Fee Payer", totalPaise: 118000, taxRate: 18, branchCode: "PUNE" });
  eq("other branch starts its own series", invOther.invoiceNo, "UG/PUNE/26/0001");
  // CA-confirmed 4 Dec 2026: default GST rate is 5% (no ITC). An invoice
  // with no explicit taxRate must use 5%: ₹1,050 inclusive carries ₹50 tax
  // (CGST ₹25 + SGST ₹25). Own branch so the series stays undisturbed.
  const inv5 = await Store.createInvoice(GYM4, { memberName: "Default Rate", totalPaise: 105000, branchCode: "TEST", description: "Gym membership fee" });
  const inv5doc = (await Store.listInvoices(GYM4, {})).find((i) => i.id === inv5.id);
  eq("invoice without taxRate defaults to 5%", inv5doc.taxRate, 5);
  eq("default 5% invoice splits CGST+SGST", inv5doc.cgstPaise + inv5doc.sgstPaise, 5000);
  eq("default 5% invoice has no IGST", inv5doc.igstPaise, 0);
  const receiptsAfter = await Store.listReceipts(GYM4, { invoiced: false });
  check("invoiced receipt leaves the uninvoiced list", receiptsAfter.every((r) => r.id !== fee.payment.id));
  await Store.createCreditNote(GYM4, inv1.id, { amountPaise: 50000, reason: "Partial refund" });
  const cns = await Store.listCreditNotes(GYM4);
  eq("listCreditNotes has 1 row", cns.length, 1);
  eq("credit note carries the invoice number", cns[0].invoiceNo, "UG/MAIN/26/0001");
  eq("credit note amount", cns[0].amountPaise, 50000);
  // Round 2: the credit note has its own Rule 53 number series.
  eq("credit note 1 number is UG/CN series", cns[0].creditNoteNo, "UG/CN/26/0001");
  check("credit note number is within the 16-char limit", cns[0].creditNoteNo.length <= 16);
  const reg = await Store.salesRegister(GYM4, "2026-12");
  check("salesRegister returns an object with invoices", reg && Array.isArray(reg.invoices));
  // 4 invoices: the 3 above at 18% (₹1,18,000 each) + the 5%-default test
  // invoice (₹1,05,000) added above.
  eq("salesRegister has 4 invoices", reg.invoices.length, 4);
  eq("salesRegister total", reg.totalPaise, 459000);

  // Super Admin: read-only toggle, features, consent, support data.
  await Store.setReadOnly(GYM4, true);
  eq("setReadOnly true -> read-only", trialState(await Store.getGym(GYM4), T0).state, "read-only");
  await Store.setReadOnly(GYM4, false);
  eq("setReadOnly false in trial -> trial again", trialState(await Store.getGym(GYM4), T0).state, "trial");
  eq("feature default is on", await Store.getFeature(GYM4, "gstInvoices"), true);
  await Store.setFeature(GYM4, "gstInvoices", false);
  eq("feature off after setFeature false", await Store.getFeature(GYM4, "gstInvoices"), false);
  const flags = await Store.getFeatures(GYM4);
  eq("getFeatures returns the map", flags.gstInvoices, false);
  const consent = await Store.requestSupportConsent(GYM4);
  check("requestSupportConsent stamps the request", consent.requestedAt > 0);
  eq("supportConsentRequestedAt stored", (await Store.getGym(GYM4)).supportConsentRequestedAt, consent.requestedAt);
  const support = await Store.getGymData(GYM4);
  check("getGymData has gym + usage + summary", !!support.gym && !!support.usage && typeof support.summary === "string");
  check("getGymData summary names members", support.summary.includes("member"));

  // Announcements: top-level collection CRUD.
  const annId = await Store.saveAnnouncement({ text: { mr: "नमस्कार", hi: "नमस्ते", en: "Hello" } });
  check("announcement saved with id", typeof annId === "string" && annId.length > 0);
  eq("listAnnouncements has 1", (await Store.listAnnouncements()).length, 1);
  await Store.deleteAnnouncement(annId);
  eq("listAnnouncements empty after delete", (await Store.listAnnouncements()).length, 0);
}

console.log("\n== Round 2: credit-note series + tax fields, WhatsApp sent-log, plan archive, member fields ==");
{
  const GYM4 = "gym_integration"; // same gym as the integration block above
  const inv2 = (await Store.listInvoices(GYM4, {})).find((i) => i.invoiceNo === "UG/MAIN/26/0002");
  // Second credit note: the series increments (the first was UG/CN/26/0001).
  const cn2 = await Store.createCreditNote(GYM4, inv2.id, {
    amountPaise: 30000, reason: "refund",
    taxable: 25424, cgst: 2288, sgst: 2288, igst: 0,
  });
  eq("credit note 2 number increments", cn2.creditNoteNo, "UG/CN/26/0002");
  check("credit note 2 number within 16 chars", cn2.creditNoteNo.length <= 16);
  eq("credit note stores the tax split", cn2.taxablePaise, 25424);
  eq("credit note stores CGST", cn2.cgstPaise, 2288);
  eq("credit note stores the member name", cn2.memberName, "Fee Payer");
  const cns2 = await Store.listCreditNotes(GYM4);
  eq("listCreditNotes now has 2 rows", cns2.length, 2);
  const cn2row = cns2.find((c) => c.creditNoteNo === "UG/CN/26/0002");
  eq("listCreditNotes row carries the original invoice number", cn2row.invoiceNo, "UG/MAIN/26/0002");
  eq("listCreditNotes row carries the invoice date", typeof cn2row.invoiceDate, "number");

  // WhatsApp sent-log: logMessage then listMessages (full log + filter).
  const msgId = await Store.logMessage(GYM4, { type: "receipt", name: "Fee Payer", mobile: "9811100201", status: "sent", sentAt: T0, channel: "whatsapp-tap-to-send" });
  check("logMessage returns an id", typeof msgId === "string" && msgId.length > 0);
  const msgs = await Store.listMessages(GYM4);
  check("listMessages returns the logged message", msgs.some((m) => m.id === msgId));
  check("listMessages newest first", (msgs[0].sentAt || msgs[0].createdAt) >= (msgs[msgs.length - 1].sentAt || msgs[msgs.length - 1].createdAt));
  const sentOnly = await Store.listMessages(GYM4, { status: "sent" });
  check("listMessages status filter keeps sent rows", sentOnly.some((m) => m.id === msgId));
  const todayMsgs = await Store.listMessagesToday(GYM4);
  check("listMessagesToday includes today's sent message", todayMsgs.some((m) => m.id === msgId));

  // Plan archive: archived plans are excluded by default, included with
  // activeOnly:false, and keep their joining fee / PT / description.
  const archId = await Store.savePlan(GYM4, { name: "Archived Plan", durationDays: 30, pricePaise: 50000, joiningFeePaise: 10000, includesPT: true, description: "Old plan" });
  await Store.savePlan(GYM4, { id: archId, active: false });
  const activePlans = await Store.listPlans(GYM4);
  check("archived plan excluded from default listPlans", activePlans.every((p) => p.id !== archId));
  const allPlans = await Store.listPlans(GYM4, { activeOnly: false });
  const arch = allPlans.find((p) => p.id === archId);
  check("archived plan included with activeOnly:false", !!arch);
  eq("archived plan keeps its joining fee", arch.joiningFeePaise, 10000);
  eq("archived plan keeps includesPT", arch.includesPT, true);
  eq("archived plan keeps its description", arch.description, "Old plan");

  // Member full fields: round-trip, and edit patches without touching
  // the member number, plan window or payment history.
  const memFull = await Store.addMember(GYM4, {
    name: "Full Fields", mobile: "9811100301", gender: "female", dob: "2000-01-15",
    address: "1, Main Road", emergencyContact: { name: "Mother", number: "9811100302" },
    healthNotes: "Asthma", trainerId: "t1", source: "instagram",
    joiningDate: T0, notes: "Prefers evenings",
  });
  const full = await Store.getMember(GYM4, memFull);
  eq("member gender stored", full.gender, "female");
  eq("member dob stored", full.dob, "2000-01-15");
  eq("member address stored", full.address, "1, Main Road");
  eq("member emergency contact stored", full.emergencyContact && full.emergencyContact.number, "9811100302");
  eq("member health notes stored", full.healthNotes, "Asthma");
  eq("member trainer stored", full.trainerId, "t1");
  eq("member source stored", full.source, "instagram");
  eq("member notes stored", full.notes, "Prefers evenings");
  const mem4 = (await Store.listMembers(GYM4)).find((m) => m.name === "Fee Payer");
  const beforeNo = mem4.memberNo;
  const beforeEnd = mem4.planEnd;
  await Store.updateMember(GYM4, mem4.id, { notes: "Updated note" });
  const afterEdit = await Store.getMember(GYM4, mem4.id);
  eq("edit keeps the member number", afterEdit.memberNo, beforeNo);
  eq("edit keeps the plan window", afterEdit.planEnd, beforeEnd);
  eq("edit updates only the given field", afterEdit.notes, "Updated note");
}

console.log("\n== Trial-end payment flow (3 Dec 2026): prices, custom price, mark paid ==");
{
  // Standard prices (config.js, confirmed 29 Nov 2026).
  eq("starter monthly is 49900", planPricePaise("starter", "monthly"), 49900);
  eq("starter yearly is 499000 (10 months)", planPricePaise("starter", "yearly"), 499000);
  eq("growth monthly is 99900", planPricePaise("growth", "monthly"), 99900);
  eq("pro monthly is 199900", planPricePaise("pro", "monthly"), 199900);
  eq("trial plan has no price", planPricePaise("trial", "monthly"), null);
  eq("unknown plan has no price", planPricePaise("nope", "monthly"), null);
  // Effective price: custom monthly wins; yearly bills 10x the custom.
  eq("effective: standard starter monthly", effectivePricePaise({ plan: "starter", billing: "monthly" }), 49900);
  eq("effective: standard growth yearly", effectivePricePaise({ plan: "growth", billing: "yearly" }), 999000);
  eq("effective: custom monthly wins", effectivePricePaise({ plan: "starter", billing: "monthly", customPricePaise: 39900 }), 39900);
  eq("effective: custom yearly is 10x custom monthly", effectivePricePaise({ plan: "starter", billing: "yearly", customPricePaise: 39900 }), 399000);
  eq("effective: custom 0 falls back to standard", effectivePricePaise({ plan: "starter", billing: "monthly", customPricePaise: 0 }), 49900);
  eq("effective: trial with no custom has no price", effectivePricePaise({ plan: "trial", billing: "monthly" }), null);
  eq("effective: no subscription has no price", effectivePricePaise(null), null);
  // Paid-until: one cycle from the payment date.
  eq("paid-until monthly is +30 days", paidUntilFor(T0, "monthly", null), T0 + 30 * DAY);
  eq("paid-until yearly is +365 days", paidUntilFor(T0, "yearly", null), T0 + 365 * DAY);
  eq("paid-until extends from a later paid-until (early renewal)", paidUntilFor(T0, "monthly", T0 + 20 * DAY), T0 + 50 * DAY);
  eq("paid-until ignores a past paid-until", paidUntilFor(T0, "monthly", T0 - 5 * DAY), T0 + 30 * DAY);
  eq("paid-until with bad date is null", paidUntilFor(null, "monthly", null), null);
}
// Custom price + mark paid, on a fresh trial gym (GYM5).
const GYM5 = "gym_pay";
mock._seed(`gyms/${GYM5}`, {
  name: "Pay Test Gym",
  ownerUid: "owner-5",
  trialStart: T0,
  trialEnd: T0 + 14 * DAY,
  trialExtensionUsed: false,
  supportConsent: false,
  subscription: { plan: "trial", status: "trial", billing: "monthly" },
  createdAt: T0,
  updatedAt: T0,
});
{
  // Custom price: set, read back, clear.
  const sub1 = await Store.setCustomPrice(GYM5, 39900);
  eq("custom price stored on subscription", sub1.customPricePaise, 39900);
  eq("effective price follows the custom price", effectivePricePaise((await Store.getGym(GYM5)).subscription), 39900);
  const sub2 = await Store.setCustomPrice(GYM5, null);
  check("custom price clears", sub2.customPricePaise === undefined);
  eq("effective price is null for a trial plan after clear", effectivePricePaise((await Store.getGym(GYM5)).subscription), null);
  await Store.setCustomPrice(GYM5, 39900);
  let badPrice = null;
  try { await Store.setCustomPrice(GYM5, 0); } catch (e) { badPrice = e.message; }
  eq("custom price 0 rejected", badPrice, "INVALID_CUSTOM_PRICE");
  badPrice = null;
  try { await Store.setCustomPrice(GYM5, -100); } catch (e) { badPrice = e.message; }
  eq("negative custom price rejected", badPrice, "INVALID_CUSTOM_PRICE");
  badPrice = null;
  try { await Store.setCustomPrice("gym_nope", 39900); } catch (e) { badPrice = e.message; }
  eq("custom price on missing gym rejected", badPrice, "GYM_NOT_FOUND");
  // Mark paid (UPI, custom price still set): trial -> active, paid-until
  // +30 days from the payment date, last payment recorded.
  const paid = await Store.markPaid(GYM5, { plan: "starter", billing: "monthly", amountPaise: 39900, method: "upi", reference: "UPI/123", paidAtMs: T0 + 15 * DAY });
  eq("mark paid sets status active", paid.subscription.status, "active");
  eq("mark paid sets the plan", paid.subscription.plan, "starter");
  eq("mark paid paid-until is payment + 30 days", paid.paidUntil, T0 + 45 * DAY);
  eq("mark paid keeps the custom price", paid.subscription.customPricePaise, 39900);
  eq("mark paid records the amount", paid.subscription.lastPayment.amountPaise, 39900);
  eq("mark paid records the method", paid.subscription.lastPayment.method, "upi");
  eq("mark paid records the reference", paid.subscription.lastPayment.reference, "UPI/123");
  const gymAfterPay = await Store.getGym(GYM5);
  check("paid gym is active on day 20 (was read-only)", trialState(gymAfterPay, T0 + 20 * DAY).state === "active");
  check("paid gym is not read-only", !isReadOnly(gymAfterPay, T0 + 20 * DAY));
  // Early renewal extends from the current paid-until, never shortens.
  const renewed = await Store.markPaid(GYM5, { plan: "starter", billing: "monthly", amountPaise: 39900, method: "bank", reference: "", paidAtMs: T0 + 40 * DAY });
  eq("early renewal extends from paid-until", renewed.paidUntil, T0 + 75 * DAY);
  eq("renewal records the new method", renewed.subscription.lastPayment.method, "bank");
  // setPlan must NOT wipe the payment record.
  await Store.setPlan(GYM5, "growth", "monthly");
  const afterPlan = await Store.getGym(GYM5);
  eq("setPlan keeps the custom price", afterPlan.subscription.customPricePaise, 39900);
  eq("setPlan keeps paid-until", afterPlan.subscription.paidUntil, T0 + 75 * DAY);
  eq("setPlan keeps the last payment", afterPlan.subscription.lastPayment.amountPaise, 39900);
  eq("setPlan changes the plan", afterPlan.subscription.plan, "growth");
  // markPaid validation.
  let payErr = null;
  try { await Store.markPaid(GYM5, { plan: "trial", billing: "monthly", amountPaise: 49900, method: "upi" }); } catch (e) { payErr = e.message; }
  eq("mark paid rejects a trial plan", payErr, "UNKNOWN_PLAN");
  payErr = null;
  try { await Store.markPaid(GYM5, { plan: "starter", billing: "monthly", amountPaise: 0, method: "upi" }); } catch (e) { payErr = e.message; }
  eq("mark paid rejects a zero amount", payErr, "INVALID_PAYMENT_AMOUNT");
  payErr = null;
  try { await Store.markPaid(GYM5, { plan: "starter", billing: "monthly", amountPaise: 49900, method: "cash" }); } catch (e) { payErr = e.message; }
  eq("mark paid rejects an unknown method", payErr, "UNKNOWN_PAYMENT_METHOD");
  payErr = null;
  try { await Store.markPaid("gym_nope", { plan: "starter", billing: "monthly", amountPaise: 49900, method: "upi" }); } catch (e) { payErr = e.message; }
  eq("mark paid on a missing gym rejected", payErr, "GYM_NOT_FOUND");
  // Yearly mark paid: paid-until is +365 days.
  const yearly = await Store.markPaid(GYM5, { plan: "pro", billing: "yearly", amountPaise: 1999000, method: "upi", paidAtMs: T0 + 100 * DAY });
  eq("yearly mark paid is +365 days", yearly.paidUntil, T0 + 465 * DAY);
  // Mark paid clears a stale stored graceEnd (a re-paid gym never shows
  // stale grace): seed a gym stuck in stored 'grace' with a graceEnd,
  // pay it, and confirm the field is gone and the gym is active.
  const GYM6 = "gym_grace";
  mock._seed(`gyms/${GYM6}`, {
    name: "Grace Gym",
    ownerUid: "owner-6",
    trialStart: T0,
    trialEnd: T0 + 14 * DAY,
    trialExtensionUsed: false,
    supportConsent: false,
    graceEnd: T0 + 10 * DAY,
    subscription: { plan: "trial", status: "grace", billing: "monthly" },
    createdAt: T0,
    updatedAt: T0,
  });
  await Store.markPaid(GYM6, { plan: "starter", billing: "monthly", amountPaise: 49900, method: "upi", paidAtMs: T0 + 20 * DAY });
  const graceCleared = await Store.getGym(GYM6);
  eq("mark paid clears stale graceEnd", graceCleared.graceEnd, null);
  eq("re-paid gym from grace is active", trialState(graceCleared, T0 + 21 * DAY).state, "active");
  check("re-paid gym from grace is not read-only", !isReadOnly(graceCleared, T0 + 21 * DAY));
}

console.log("\n== Delete gym (Super Admin panel, 3 Dec 2026) ==");
{
  // Fresh gym with a member + a fee, so the delete is exercised on a
  // gym that actually has data.
  const GYM7 = "gym_delete";
  mock._seed(`gyms/${GYM7}`, {
    name: "Delete Me Gym", ownerUid: "owner-7",
    trialStart: T0, trialEnd: T0 + 14 * DAY, trialExtensionUsed: false,
    supportConsent: false,
    subscription: { plan: "trial", status: "trial", billing: "monthly" },
    createdAt: T0, updatedAt: T0,
  });
  const plan7 = await Store.savePlan(GYM7, { name: "Monthly", durationDays: 30, pricePaise: 100000, joiningFeePaise: 0, includesPT: false });
  const mem7 = await Store.addMember(GYM7, { name: "Doomed Member", mobile: "9811100707", goal: "fitness" });
  await Store.collectFee(GYM7, { memberId: mem7, planId: plan7, amountPaise: 100000, discountPaise: 0, paidPaise: 100000, mode: "UPI" });
  check("gym listed before delete", (await Store.listGyms()).some((g) => g.id === GYM7));
  const delId = await Store.deleteGym(GYM7);
  eq("deleteGym returns the gym id", delId, GYM7);
  eq("getGym returns null after delete", await Store.getGym(GYM7), null);
  check("gym gone from listGyms after delete", !(await Store.listGyms()).some((g) => g.id === GYM7));
  eq("getGymForOwner returns null after delete", await Store.getGymForOwner("owner-7"), null);
  // Firestore does NOT cascade-delete: the member + payment docs are
  // still stored under the deleted gym (orphans). They are unreachable
  // through the app once the parent doc is gone — the rules need it —
  // but only the console's recursive delete truly purges them.
  check("member doc still stored after parent delete (orphan)", mock._get(`gyms/${GYM7}/members/${mem7}`) !== undefined);
  check("payment doc still stored after parent delete (orphan)", mock._count(`gyms/${GYM7}/payments`) > 0);
  // Deleting again / deleting a missing gym is refused.
  let delErr = null;
  try { await Store.deleteGym(GYM7); } catch (e) { delErr = e.message; }
  eq("second delete refused", delErr, "GYM_NOT_FOUND");
  delErr = null;
  try { await Store.deleteGym("gym_nope"); } catch (e) { delErr = e.message; }
  eq("delete of missing gym refused", delErr, "GYM_NOT_FOUND");
  // Other gyms are untouched.
  check("main gym still listed after another gym's delete", (await Store.listGyms()).some((g) => g.id === GYM));
}

console.log("\n== Delete-gym confirm text (two-step, Super Admin panel) ==");
{
  // The confirm step is UI, but the text it shows is a pure helper:
  // it must name the gym and warn plainly — and must never claim the
  // owner's account is deleted.
  const AdminPure = require("../app/js/admin.js");
  check("admin pure exports buildDeleteGymText", typeof AdminPure.buildDeleteGymText === "function");
  const fakeT = (k) => ({ adminGymName: "Gym name", adminDeleteGymWarn1: "W1", adminDeleteGymWarn2: "W2", adminDeleteGymWarn3: "W3", adminDeleteGymWarn4: "W4" }[k] || k);
  const delText = AdminPure.buildDeleteGymText({ gymName: "Delete Me Gym" }, fakeT);
  check("confirm text names the gym", delText.includes("Delete Me Gym"));
  check("confirm text warns the gym leaves the panel", delText.includes("W1"));
  check("confirm text warns members/fees vanish from the app", delText.includes("W2"));
  check("confirm text warns the owner login opens no gym", delText.includes("W3"));
  check("confirm text says the owner account is NOT deleted", delText.includes("W4"));
  check("confirm text with no gym name still warns", AdminPure.buildDeleteGymText({}, fakeT).includes("W1"));
  // i18n keys: present in all three languages (test-i18n.js also checks
  // parity + no Latin in mr/hi for every key; this pins the new keys).
  const I18N = require("../app/js/i18n.js");
  const delKeys = ["adminDeleteGym", "adminDeleteGymTitle", "adminDeleteGymNote", "adminDeleteGymWarn1", "adminDeleteGymWarn2", "adminDeleteGymWarn3", "adminDeleteGymWarn4", "adminDeleteGymYes", "adminDeleteGymDone", "adminDeleteGymFailed"];
  for (const k of delKeys) {
    const e = I18N._dict[k];
    check("i18n " + k + " present in mr/hi/en", !!e && ["mr", "hi", "en"].every((l) => typeof e[l] === "string" && e[l].length > 0));
  }
  // The real Marathi text never claims the account is deleted: it says
  // the owner can still sign in (warn3) and the account is not deleted (warn4).
  check("real mr warn3 says owner can still sign in", I18N._dict.adminDeleteGymWarn3.mr.includes("साइन इन करू शकेल"));
  check("real mr warn4 says account is not deleted", I18N._dict.adminDeleteGymWarn4.mr.includes("खातं काढलं जाणार नाही"));
  check("real en warn4 says account is not deleted", I18N._dict.adminDeleteGymWarn4.en.includes("not deleted"));
}

console.log("\n== Panel refresh + usage display + trial dates (live-test fixes, 3 Dec 2026) ==");
{
  const AdminPure = require("../app/js/admin.js");
  const ts = (ms) => ({ toMillis: () => ms }); // Firestore Timestamp-like
  const localDay = new Date(2026, 11, 1, 10, 30).getTime(); // local time — TZ-safe
  // Issue 3: fmtDate/fmtDateTime must read Firestore Timestamps. The
  // live gym doc stores trial dates as Timestamps; new Date(timestamp)
  // is Invalid Date, so the All-gyms list showed a blank trial start.
  eq("fmtDate reads a Firestore Timestamp", AdminPure.fmtDate(ts(localDay)), "01-12-2026");
  eq("fmtDateTime reads a Firestore Timestamp", AdminPure.fmtDateTime(ts(localDay)), "01-12-2026 10:30");
  eq("fmtDate still reads epoch ms", AdminPure.fmtDate(localDay), "01-12-2026");
  eq("fmtDate still reads a Date object", AdminPure.fmtDate(new Date(2026, 11, 3)), "03-12-2026");
  eq("fmtDate still reads an ISO string", AdminPure.fmtDate("2026-12-03"), "03-12-2026");
  // panelTrialDates normalises both trial dates to epoch ms.
  const d1 = AdminPure.panelTrialDates(null, { trialStart: ts(T0), trialEnd: ts(T0 + 14 * DAY) });
  eq("panelTrialDates converts Timestamp trialStart to ms", d1.trialStart, T0);
  eq("panelTrialDates converts Timestamp trialEnd to ms", d1.trialEnd, T0 + 14 * DAY);
  const d2 = AdminPure.panelTrialDates({ trialEnd: T0 + 14 * DAY }, { trialStart: T0 });
  eq("panelTrialDates prefers the trial-state end", d2.trialEnd, T0 + 14 * DAY);
  eq("panelTrialDates falls back to the gym doc start", d2.trialStart, T0);
  const d3 = AdminPure.panelTrialDates(null, {});
  check("panelTrialDates is null when nothing is stored", d3.trialStart === null && d3.trialEnd === null);
  // Issue 2: unknown usage shows '—', never 0. The consent privacy
  // design is untouched — only the display changes.
  eq("member count shows the number when usage was read", AdminPure.memberCountCell(true, 3), "3");
  eq("member count shows — when usage was not read", AdminPure.memberCountCell(false, 0), "—");
  eq("member count shows 0 for a read gym with no members", AdminPure.memberCountCell(true, 0), "0");
  eq("fee amount shows the amount when usage was read", AdminPure.feeAmountCell(true, 100000), "₹1,000");
  eq("fee amount shows — when usage was not read", AdminPure.feeAmountCell(false, 0), "—");
  check("allUsageKnown is true when every row was read", AdminPure.allUsageKnown([{ usage: {} }, { usage: {} }]));
  check("allUsageKnown is false when one row was not read", !AdminPure.allUsageKnown([{ usage: {} }, { usage: null }]));
  check("allUsageKnown is true with no gyms", AdminPure.allUsageKnown([]));
  // Issue 1: the Manage view is re-opened only for a gym that still
  // exists in the fresh data.
  const mrows = [{ gym: { id: "g1" } }, { gym: { id: "g2" } }];
  check("manageRowFor finds the gym row", AdminPure.manageRowFor(mrows, "g2") === mrows[1]);
  check("manageRowFor returns null for a deleted gym", AdminPure.manageRowFor(mrows, "g9") === null);
  check("manageRowFor returns null with no rows", AdminPure.manageRowFor([], "g1") === null);
  // Wiring (source-level, same as the existing Admin source checks):
  // the Manage handlers re-open the view after a save instead of
  // leaving the rebuilt panel with an empty Manage host.
  const adminSrc = fs.readFileSync(path.join(__testDir, "..", "app", "js", "admin.js"), "utf8");
  check("render() returns its loaded data", adminSrc.includes("return data;"));
  check("Manage refresh helper exists", adminSrc.includes("async function refreshManage(gymId)"));
  check("Manage refresh re-opens with fresh rows", adminSrc.includes("showManage(gymId, data.rows)"));
  const refreshCalls = adminSrc.split("await refreshManage(gymId)").length - 1;
  check("all five Manage save handlers refresh the view (found " + refreshCalls + ")", refreshCalls === 5);
  check("loadPanelData normalises trial dates via panelTrialDates", adminSrc.includes("panelTrialDates(trial, g)"));
  check("list uses the unknown-usage member cell", adminSrc.includes("memberCountCell(r.usage != null, r.members)"));
  check("list uses the unknown-usage fee cell", adminSrc.includes("feeAmountCell(r.usage != null, r.fees)"));
  check("totals use the unknown-usage cells", adminSrc.includes("memberCountCell(totals.allUsageKnown, totals.members)") && adminSrc.includes("feeAmountCell(totals.allUsageKnown, totals.feesPaise)"));
  // Issue 4: the member/plan forms clear immediately after a save.
  // RETIRED 3 Dec 2026: these were source-count checks (counting
  // `box.innerHTML = '';` occurrences). They passed while the live app
  // still failed — the with-plan add-member branch never cleared the
  // form, and the count was satisfied by other branches. The flows are
  // now executed for real in test/test-member-save.js (save -> form
  // cleared, toast shown, no navigation); that file is the guard.
  check(
    "member-save executing tests exist",
    fs.existsSync(path.join(__testDir, "..", "test", "test-member-save.js"))
  );
}

console.log(`\n${passed} passed, ${failed} failed.`);
if (failed > 0) {
  console.log("Failures:", failures.join("; "));
  process.exit(1);
}
console.log("ALL TESTS PASSED");
