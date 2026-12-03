/* Utsah Gym Live App — Demo mode (logged-out "Try the demo")
 * window.Demo: enter(), exit(), isActive(), sampleGym(), list(kind),
 *   add(kind, rec), update(kind, id, patch), loadSample(gymId),
 *   clearSample(gymId).
 * Sample gym: "Power Fitness Gym" (no city), with sample members, plans,
 * fees, attendance and enquiries. Clearly bannered in the UI
 * (I18N 'demoBanner'): "Demo mode — sample data, nothing is saved."
 * loadSample/clearSample go through Store when it exists (sample-flagged
 * records only — real data is never touched); the in-memory lists below are
 * the fallback until Store lands, and the live path in app.js.
 */
(function (global) {
  'use strict';

  var active = false;

  function isoDaysFromNow(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString();
  }

  // Today's date in IST (YYYY-MM-DD), for the demo messages' dateKey —
  // the CRM's "today's messages" filters on it.
  function istToday() {
    return new Date(Date.now() + (5 * 60 + 30) * 60000).toISOString().slice(0, 10);
  }

  function buildSample() {
    // Sample shapes mirror the real DATA_MODEL.md shapes: member planId /
    // planEnd (ms), status derived, payment receiptNo / createdAt (ms) /
    // status, attendance checkInAt/checkOutAt (ms).
    return {
      gym: {
        id: 'demo-gym', name: 'Power Fitness Gym', email: 'utsahgym@gmail.com',
        closingTime: '22:00', expiringSoonDays: 7,
        receiptFooter: 'Thank you! - Powered by Utsah Gym',
        trialEndsAt: isoDaysFromNow(14), trialEnd: Date.now() + 14 * 86400000,
        subscription: { plan: 'trial', status: 'trial' }, sample: true,
        // Monthly collection target (round 2): Rs 50,000. Demo fees
        // collected this month are Rs 7,700, so the demo shows 15%.
        monthTargetPaise: 5000000
      },
      members: [
        { id: 'dm1', memberNo: 'UG1001', name: 'Amit Sharma', mobile: '9876500001', planId: 'dp1', planName: 'Monthly', batch: '6-7 AM', goal: 'Weight loss', joiningDate: Date.now() - 60 * 86400000, planEnd: Date.now() + 25 * 86400000, status: 'active', duePaise: 0, photoUrl: null, gender: 'male', dob: '1998-05-12', address: '12, MG Road, Nashik', emergencyContact: { name: 'Sunita Sharma', number: '9876500011' }, healthNotes: 'Knee pain — avoid heavy squats', trainerId: 'ds1', source: 'walk-in', notes: 'Prefers morning batch' },
        { id: 'dm2', memberNo: 'UG1002', name: 'Priya Nair', mobile: '9876500002', planId: 'dp2', planName: 'Quarterly', batch: '7-8 AM', goal: 'Fitness', joiningDate: Date.now() - 40 * 86400000, planEnd: Date.now() + 5 * 86400000, status: 'expiring', duePaise: 50000, photoUrl: null, gender: 'female', dob: '2001-11-03', address: '8, College Road, Nashik', emergencyContact: { name: 'Ramesh Nair', number: '9876500012' }, healthNotes: '', trainerId: 'ds1', source: 'instagram', notes: '' },
        { id: 'dm3', memberNo: 'UG1003', name: 'Rahul Verma', mobile: '9876500003', planId: 'dp1', planName: 'Monthly', batch: '6-7 PM', goal: 'Muscle gain', joiningDate: Date.now() - 90 * 86400000, planEnd: Date.now() - 4 * 86400000, status: 'expired', duePaise: 100000, photoUrl: null },
        { id: 'dm4', memberNo: 'UG1004', name: 'Sneha Patil', mobile: '9876500004', planId: 'dp3', planName: 'Half Yearly', batch: '8-9 AM', goal: 'General Fitness', joiningDate: Date.now() - 20 * 86400000, planEnd: Date.now() + 160 * 86400000, status: 'active', duePaise: 0, photoUrl: null },
        { id: 'dm5', memberNo: 'UG1005', name: 'Vikram Singh', mobile: '9876500005', planId: 'dp1', planName: 'Monthly', batch: '5-6 PM', goal: 'Strength', joiningDate: Date.now() - 10 * 86400000, planEnd: Date.now() + 3 * 86400000, status: 'frozen', duePaise: 0, photoUrl: null, frozen: true, freezeReason: 'Out of town', freezeTill: isoDaysFromNow(10) }
      ],
      plans: [
        { id: 'dp1', name: 'Monthly', pricePaise: 100000, durationDays: 30, joiningFeePaise: 50000, includesPT: false, description: 'Full gym access, all batches', active: true },
        { id: 'dp2', name: 'Quarterly', pricePaise: 270000, durationDays: 90, joiningFeePaise: 0, includesPT: false, description: 'Three months, one payment', active: true },
        { id: 'dp3', name: 'Half Yearly', pricePaise: 450000, durationDays: 180, joiningFeePaise: 0, includesPT: true, description: 'Six months with personal training', active: true },
        { id: 'dp4', name: 'Yearly', pricePaise: 800000, durationDays: 365, joiningFeePaise: 0, includesPT: true, description: 'Full year with personal training', active: true }
      ],
      payments: [
        { id: 'dpy1', receiptNo: 'UG-0001', createdAt: Date.now() - 2 * 3600000, memberId: 'dm1', memberName: 'Amit Sharma', memberNo: 'UG1001', planId: 'dp1', planName: 'Monthly', amountPaise: 100000, discountPaise: 0, paidPaise: 100000, duePaise: 0, mode: 'UPI', status: 'active' },
        { id: 'dpy2', receiptNo: 'UG-0002', createdAt: Date.now() - 1 * 3600000, memberId: 'dm4', memberName: 'Sneha Patil', memberNo: 'UG1004', planId: 'dp3', planName: 'Half Yearly', amountPaise: 450000, discountPaise: 0, paidPaise: 450000, duePaise: 0, mode: 'Cash', status: 'active' },
        // Backing receipts for the two members who owe money (their
        // member-level duePaise comes from these receipts). Without them
        // the "Pay pending due" form finds no due receipt and hides the
        // due box — the form then prefills the full plan price instead
        // of the due (e.g. Priya: Rs 2,700 plan vs Rs 500 due).
        { id: 'dpy3', receiptNo: 'UG-0003', createdAt: Date.now() - 3 * 3600000, memberId: 'dm2', memberName: 'Priya Nair', memberNo: 'UG1002', planId: 'dp2', planName: 'Quarterly', amountPaise: 270000, discountPaise: 0, paidPaise: 220000, duePaise: 50000, mode: 'UPI', status: 'active' },
        { id: 'dpy4', receiptNo: 'UG-0004', createdAt: Date.now() - 4 * 3600000, memberId: 'dm3', memberName: 'Rahul Verma', memberNo: 'UG1003', planId: 'dp1', planName: 'Monthly', amountPaise: 100000, discountPaise: 0, paidPaise: 0, duePaise: 100000, mode: 'Cash', status: 'active' }
      ],
      attendance: [
        { id: 'da1', memberId: 'dm1', memberName: 'Amit Sharma', checkInAt: Date.now() - 2 * 3600000, checkOutAt: Date.now() - 1 * 3600000, source: 'manual' },
        { id: 'da2', memberId: 'dm2', memberName: 'Priya Nair', checkInAt: Date.now() - 3600000, checkOutAt: null, source: 'manual' },
        { id: 'da3', memberId: 'dm5', memberName: 'Vikram Singh', checkInAt: Date.now() - 1800000, checkOutAt: null, source: 'manual' }
      ],
      expenses: [
        { id: 'de1', note: 'Cleaning', amountPaise: 50000, category: 'maintenance', date: Date.now(), mode: 'Cash' }
      ],
      enquiries: [
        { id: 'deq1', name: 'Karan Joshi', mobile: '9876500010', goal: 'Weight loss', notes: 'Fees?', createdAt: Date.now(), followUpAt: Date.now(), status: 'New' }
      ],
      // Round 2 sample data: staff, activity log, WhatsApp sent log.
      staff: [
        { id: 'ds1', name: 'Ravi Kumar', mobile: '9876500011', role: 'trainer', active: true, permissions: { 'members.view': true, 'daily.attendance': true, 'plans.view': true } },
        { id: 'ds2', name: 'Meena Shah', mobile: '9876500012', role: 'receptionist', active: true, permissions: { 'members.view': true, 'members.add': true, 'members.contact': true, 'daily.fees': true, 'daily.attendance': true, 'reports.view': true } }
      ],
      activity: [
        { id: 'da1', section: 'members', action: 'add', details: 'Member Amit Sharma (UG1001) added', actorName: 'Owner', createdAt: Date.now() - 60 * 86400000 },
        { id: 'da2', section: 'fees', action: 'collect', details: 'Fee collected Rs 1,000 from Amit Sharma (UG-0001)', actorName: 'Owner', createdAt: Date.now() - 2 * 3600000 },
        { id: 'da3', section: 'attendance', action: 'check-in', details: 'Priya Nair checked in', actorName: 'Owner', createdAt: Date.now() - 3600000 },
        { id: 'da4', section: 'enquiries', action: 'add', details: 'Enquiry from Karan Joshi', actorName: 'Owner', createdAt: Date.now() - 1800000 }
      ],
      messages: [
        { id: 'dmsg1', type: 'receipt', name: 'Amit Sharma', mobile: '9876500001', status: 'sent', sentAt: Date.now() - 2 * 3600000, createdAt: Date.now() - 2 * 3600000, channel: 'whatsapp-tap-to-send', dateKey: istToday() },
        { id: 'dmsg2', type: 'reminder', name: 'Priya Nair', mobile: '9876500002', status: 'sent', sentAt: Date.now() - 3600000, createdAt: Date.now() - 3600000, channel: 'whatsapp-tap-to-send', dateKey: istToday() }
      ],
      offers: [
        { id: 'do1', title: 'Join now — first month 10% off', active: true }
      ],
      gallery: [],
      trainers: [
        { id: 'dt1', name: 'Ravi Kumar', speciality: 'Strength training', photoUrl: null }
      ],
      reviews: [
        { id: 'dr1', name: 'Amit Sharma', text: 'Best gym, great trainers!', approved: true }
      ],
      timetable: [
        { day: 'Monday', activity: 'Cardio + Strength', time: '6-7 AM' },
        { day: 'Tuesday', activity: 'Yoga', time: '7-8 AM' },
        { day: 'Wednesday', activity: 'CrossFit', time: '6-7 PM' },
        { day: 'Thursday', activity: 'Zumba', time: '7-8 AM' },
        { day: 'Friday', activity: 'Weight training', time: '6-7 PM' },
        { day: 'Saturday', activity: 'Functional training', time: '8-9 AM' }
      ]
    };
  }

  var sample = buildSample();

  /* Demo settings (in-memory only): the App Settings screen (app.js) and
   * the GST screen (gst.js) both read/write settings in demo mode, and
   * they must share ONE object. The real Store needs a signed-in owner,
   * so in demo mode settings live here. (Bug, 3 Dec 2026: the Settings
   * save went to the real Store, failed silently without auth, showed
   * "saved" anyway, and the GSTIN was empty again on re-render — so the
   * GST invoice form stayed blocked in demo.) */
  var demoSettings = null;
  function getSettings() { return Object.assign({}, demoSettings || {}); }
  function saveSettings(patch) { demoSettings = Object.assign({}, demoSettings || {}, patch || {}); return true; }

  function sampleGym() { return sample.gym; }
  function list(kind) { return (sample[kind] || []).slice(); }
  function add(kind, rec) {
    if (!sample[kind]) sample[kind] = [];
    var r = Object.assign({ sample: true }, rec || {});
    sample[kind].push(r);
    return r;
  }
  function update(kind, id, patch) {
    var arr = sample[kind] || [];
    var rec = arr.find(function (x) { return String(x.id) === String(id); });
    if (rec) Object.assign(rec, patch || {});
    return rec || null;
  }
  function remove(kind, id) {
    sample[kind] = (sample[kind] || []).filter(function (x) { return String(x.id) !== String(id); });
  }

  /* loadSample(gymId)/clearSample(gymId) via Store when available.
   * Store.loadSample is expected to write sample-flagged records only. */
  function loadSample(gymId) {
    if (global.Store && typeof global.Store.loadSample === 'function') {
      return Promise.resolve(global.Store.loadSample(gymId));
    }
    sample = buildSample();
    return Promise.resolve(sample);
  }
  function clearSample(gymId) {
    if (global.Store && typeof global.Store.clearSample === 'function') {
      return Promise.resolve(global.Store.clearSample(gymId));
    }
    sample = buildSample();
    return Promise.resolve(true);
  }

  function enter() {
    // Logged-out demo is ALWAYS in-memory sample data. Store.loadSample is
    // for an owner demoing inside their own (empty) gym, never for the
    // logged-out demo — a 'demo-gym' doc does not exist in Firestore.
    active = true;
    sample = buildSample();
    if (global.App) global.App.setDemo(true);
    if (global.App) {
      global.App.renderBanners(sampleGym());
      global.App.showScreen('home');
    }
  }
  function exit() {
    active = false;
    sample = buildSample();
    demoSettings = null; // fresh demo starts with blank settings
    if (global.App) global.App.setDemo(false);
    if (global.App) global.App.showScreen('login');
  }

  global.Demo = {
    enter: enter, exit: exit,
    isActive: function () { return active; },
    sampleGym: sampleGym,
    list: list, add: add, update: update, remove: remove,
    getSettings: getSettings, saveSettings: saveSettings,
    loadSample: loadSample, clearSample: clearSample
  };
})(typeof window !== 'undefined' ? window : globalThis);
