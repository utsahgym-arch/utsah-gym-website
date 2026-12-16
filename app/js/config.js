// Utsah Gym — LIVE app configuration
// File: app/js/config.js
//
// Firebase project "Utsah Gym" (projectId: utsah-gym), created 2 Dec 2026
// via Firebase Console (account utsahgym@gmail.com). Firestore: production
// mode, asia-south1 (Mumbai). Auth: Email/Password. Rules published from
// firestore.rules. Web app "Utsah Gym Web" — config copied verbatim from
// Console -> Project settings -> Your apps.
// ============================================================================

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCDC0Jx3uItUkaO_hWfOBB_VITr0-4BpyU",
  authDomain: "utsah-gym.firebaseapp.com",
  projectId: "utsah-gym",
  storageBucket: "utsah-gym.firebasestorage.app",
  messagingSenderId: "475401294181",
  appId: "1:475401294181:web:9f245bb184321454aa118c",
};

// True when the real config has been pasted in (used by firebase.js to fail
// loudly instead of silently talking to a fake project).
export const HAS_REAL_FIREBASE_CONFIG = Object.values(FIREBASE_CONFIG).every(
  (v) => v && v !== "PASTE-FROM-FIREBASE-CONSOLE"
);

// --- Trial & business constants (confirmed by the owner) ---------------------
export const TRIAL_DAYS = 14; // 14-day free trial, no card. Day 15 = read-only.
export const TRIAL_EXTENSION_DAYS = 7; // ONE 7-day extension only, and only
// for gyms that actually used the trial (members added AND fees collected).
export const CLOSING_TIME = "22:00"; // Open attendance sessions auto-close
// at this time (see Store.checkOutAll).
export const LANG_KEY = "utsah-gym-lang"; // localStorage key; Marathi default.
export const DEFAULT_LANG = "mr";
export const SUPPORTED_LANGS = ["mr", "hi", "en"];

// --- Subscription prices (confirmed 29 Nov 2026; stored/used in paise) -----
// Monthly prices. Yearly = pay 10 months, 2 months free.
export const PRICES = {
  starter: { monthlyPaise: 49900, yearlyPaise: 499000, label: "Starter" },
  growth: { monthlyPaise: 99900, yearlyPaise: 999000, label: "Growth" },
  pro: { monthlyPaise: 199900, yearlyPaise: 1999000, label: "Pro" },
};
export const PLANS = ["starter", "growth", "pro"];

// --- Brand / contact (ONLY these — no phone number anywhere) ----------------
export const BRAND = {
  name: "Utsah Gym",
  email: "utsahgym@gmail.com",
  website: "https://utsahgym.com",
  demoGymName: "Power Fitness Gym", // demo gym; no city in the name
};
export const CONTACT = { email: "utsahgym@gmail.com", website: "utsahgym.com" };

// --- Misc -------------------------------------------------------------------
export const RECEIPT_PREFIX = "UG-"; // Receipt numbers: UG-0001, UG-0002, ...
export const INVOICE_PREFIX = "UG/"; // GST invoice numbers: UG/<BRANCH>/<FY>/NNNN
// (e.g. UG/MAIN/2026-27/0001 — per-branch + financial-year series, see
// Store.createInvoice; CA confirmation of the format is still pending.)
export const RESTORE_WINDOW_DAYS = 7; // Soft-deleted records restorable 7 days.
export const MEMBER_PIN_LOCKOUT_ATTEMPTS = 5; // Phase 2 member app (not Phase 1).
export const TIMEZONE = "Asia/Kolkata";
