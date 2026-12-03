// ============================================================================
// Utsah Gym — LIVE app: Firebase init + Auth
// File: app/js/firebase.js
//
// MODULE APPROACH (frontend workers, read this first):
//   * ES modules + an importmap. index.html MUST include, BEFORE any module
//     script, an importmap like:
//         <script type="importmap">
//         {"imports":{
//           "firebase/app": "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js",
//           "firebase/auth": "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js",
//           "firebase/firestore": "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
//         }}
//         </script>
//     (Firebase JS SDK v10 modular CDN builds. No compat build, no bundler.)
//   * index.html / app.js import from THIS file only:
//         import { Auth, Store } from './js/firebase.js';
//     Do NOT import './js/store.js' directly from UI code: store.js exports
//     only the createStore(adapter) factory; this file wires it to the live
//     Firestore adapter and re-exports it as `Store`.
//   * There are NO window.Auth / window.Store globals.
//   * firebase.js never talks to Firestore directly except for the small
//     Auth/support reads below; ALL gym data access goes through Store
//     (store.js), the only data-access layer.
//
// AUTH MODEL (Phase 1):
//   * Owners sign in with email + password (Firebase Auth, Email/Password
//     provider). There is NO self-signup: owner accounts are created by a
//     Super Admin through Auth.createOwnerAccount(), which uses a SECONDARY
//     Firebase app instance so creating the account does NOT sign the admin
//     out of the main app.
//   * Staff log in with mobile + PIN inside the app (Phase 1: PIN check is
//     UI-level only — see DATA_MODEL.md; server-side per-role enforcement
//     needs custom claims / Cloud Functions later).
//   * Super Admins are the UIDs listed in the `superadmins` collection.
//     No custom claims exist yet (see firestore.rules header).
// ============================================================================

import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  runTransaction,
  Timestamp,
} from "firebase/firestore";
import { FIREBASE_CONFIG, HAS_REAL_FIREBASE_CONFIG, TRIAL_DAYS } from "./config.js";
import { createStore } from "./store.js";

if (!HAS_REAL_FIREBASE_CONFIG) {
  console.warn(
    "[Utsah Gym] FIREBASE_CONFIG is still the placeholder. " +
      "Paste the real web-app config into app/js/config.js " +
      "(see FIREBASE_SETUP.md). Auth and Firestore will not work until then."
  );
}

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
export const db = getFirestore(app);

// --- SHA-256 helper (PIN hashing; never store a PIN in plaintext) -----------
export async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(String(text))
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// --- Auth -------------------------------------------------------------------
export const Auth = {
  /** Sign an owner in with email + password. Resolves to the Firebase user. */
  async signInOwner(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return cred.user;
  },

  /** Sign the current user out. */
  async signOut() {
    await firebaseSignOut(auth);
  },

  /** Subscribe to auth-state changes. Returns the unsubscribe function. */
  onChange(callback) {
    return onAuthStateChanged(auth, callback);
  },

  /** The currently signed-in Firebase user, or null. */
  current() {
    return auth.currentUser;
  },

  /**
   * Create an owner account + its gym. SUPER ADMIN ONLY (call from the
   * Super Admin panel while signed in as a superadmin).
   * Uses a SECONDARY Firebase app instance so the admin stays signed in
   * on the main app. Creates the Auth user, then the gym doc with
   * ownerUid, trialStart = now, trialEnd = now + TRIAL_DAYS, and
   * subscription { plan: 'trial', status: 'trial' }.
   * Returns { uid, gymId }.
   */
  async createOwnerAccount(email, password, gymData) {
    if (!email || !password) throw new Error("OWNER_ACCOUNT_NEEDS_EMAIL_PASSWORD");
    if (!gymData || !gymData.name) throw new Error("OWNER_ACCOUNT_NEEDS_GYM_NAME");

    const secondaryApp = initializeApp(FIREBASE_CONFIG, "utsah-gym-secondary");
    try {
      const secondaryAuth = getAuth(secondaryApp);
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        email,
        password
      );
      const uid = cred.user.uid;
      const now = Date.now();
      const gymRef = doc(collection(db, "gyms"));
      const gymId = gymRef.id;
      await setDoc(gymRef, {
        ...gymData,
        ownerUid: uid,
        ownerEmail: email,
        trialStart: Timestamp.fromMillis(now),
        trialEnd: Timestamp.fromMillis(now + TRIAL_DAYS * 86400000),
        trialExtensionUsed: false,
        supportConsent: false,
        features: {},
        subscription: { plan: "trial", status: "trial", billing: "monthly" },
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        isSample: false,
      });
      await firebaseSignOut(secondaryAuth);
      return { uid, gymId };
    } finally {
      await deleteApp(secondaryApp);
    }
  },

  /** True when uid has a document in superadmins/{uid}. When uid is
   * omitted, checks the currently signed-in user (the Admin panel calls
   * it with no argument — previously that always returned false, so the
   * panel could never unlock even with the right PIN). */
  async isSuperAdmin(uid) {
    const id = uid || (auth.currentUser && auth.currentUser.uid);
    if (!id) return false;
    const snap = await getDoc(doc(db, "superadmins", id));
    return snap.exists();
  },

  /**
   * Verify the signed-in superadmin's PIN against the SHA-256 hash stored
   * in superadmins/{uid}.pinHash. Never compares or stores plaintext.
   * Returns true/false. (Phase 1: this check runs client-side; the PIN
   * hash itself is only readable by that superadmin — see firestore.rules.)
   */
  async verifyAdminPin(pin) {
    const user = auth.currentUser;
    if (!user) return false;
    const snap = await getDoc(doc(db, "superadmins", user.uid));
    if (!snap.exists()) return false;
    const stored = snap.data().pinHash;
    if (!stored) return false;
    const hash = await sha256Hex(pin);
    return hash === stored;
  },
};

// --- Live Firestore adapter for store.js ------------------------------------
// Maps the small adapter interface createStore() expects onto the real
// Firebase v10 modular SDK. All timestamps are stored as Firestore
// Timestamps for trial fields (so firestore.rules can compare them with
// request.time) and as epoch-ms numbers everywhere else.
const liveAdapter = {
  now: () => Date.now(),
  timestamp: (ms) => Timestamp.fromMillis(ms),
  toMillis: (v) =>
    v && typeof v.toMillis === "function" ? v.toMillis() : v,
  collection: (...segments) => collection(db, ...segments),
  doc: (...segments) => doc(db, ...segments),
  getDoc,
  getDocs,
  // Query support (Store.getGymForOwner): where() is "==" only in Phase 1.
  query: (colRef, ...constraints) => query(colRef, ...constraints),
  where: (field, op, value) => where(field, op, value),
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  runTransaction: (fn) => runTransaction(db, fn),
};

/** The Store — the ONLY data-access layer. Import it from this file. */
export const Store = createStore(liveAdapter, () => {
  const user = auth.currentUser;
  return user
    ? { uid: user.uid, role: "owner", name: user.email || user.uid }
    : { uid: "anonymous", role: "unknown", name: "" };
});
