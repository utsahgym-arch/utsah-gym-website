/* Utsah Gym — Super Admin panel (Worker C)
 * window.Admin + registers window.Screens.admin
 * PIN gate FIRST: Auth.verifyAdminPin(pin) AND Auth.isSuperAdmin() must
 * both pass. The panel never shows gym data without the PIN.
 * Store contract (Worker A, app/js/store.js): Store.listGyms(),
 * Store.trialState(gymId), Store.getGymUsage(gymId), Store.setPlan(gymId, plan, billing),
 * Store.extendTrial(gymId) — 7-day extension, ONE time only, and ONLY for
 * gyms that actually used the trial (members added, fees collected);
 * Store.setFeature(gymId, key, on), Store.getFeatures(gymId),
 * Store.listActivity(filter), Store.requestSupportConsent(gymId).
 * Store.deleteGym(gymId) — deletes the gym DOC only (Super Admin only,
 * rules-enforced); the owner's Auth account stays, and subcollections
 * stay stored as orphans (see Store.deleteGym).
 * Announcements: Store.listAnnouncements / Store.saveAnnouncement /
 * Store.deleteAnnouncement if Worker A provides them; otherwise a clearly
 * marked local fallback (see Admin._announceStore) until Store adds them.
 * Amounts in paise. Dates shown DD-MM-YYYY.
 *
 * THE 12 FEATURE SWITCHES — each switch gates that section's nav visibility:
 *   memberApp, dietPlans, workoutPlans, fitnessReports, multiBranch,
 *   gstInvoices, onlinePayments, autoWhatsapp, bookings, proShop,
 *   whiteLabel, chainDashboard.
 * INTEGRATION (done): app.js refreshNav() reads Admin.features' nav map
 * and hides a nav item when Admin.featureEnabled(gymId, key) is false.
 * featureEnabled returns the cached flag, and true (visible) until the
 * flags load, so nothing hides by mistake before the data arrives.
 * app.js loads the flags (Admin.loadFeatures) once the gym resolves.
 * Only gstInvoices has a Phase 1 nav item today; the rest gate Phase 2
 * screens when they arrive. (The localStorage announcement fallback is
 * also gone — announcements are Firestore-backed now.)
 */
(function () {
  'use strict';

  var KEYS = {
    mr: {
      'admin.title': 'सुपर ॲडमिन',
      'admin.subtitle': 'सगळ्या जिम, त्यांचे प्लॅन, ट्रायल आणि वापर — एकाच ठिकाणी.',
      'admin.pinTitle': 'ॲडमिन पिन टाका',
      'admin.pinNote': 'हा पॅनल फक्त सुपर ॲडमिनसाठी आहे. पिनशिवाय जिमची माहिती दिसणार नाही.',
      'admin.pin': 'पिन',
      'admin.unlock': 'उघडा',
      'admin.wrongPin': 'चुकीचा पिन. पुन्हा प्रयत्न करा.',
      'admin.notSuper': 'तुमच्याकडे सुपर ॲडमिनचा अधिकार नाही.',
      'admin.authMissing': 'ॲडमिन लॉगिन अजून उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',
      'admin.gyms': 'सगळ्या जिम',
      'admin.gym': 'जिम',
      'admin.city': 'शहर',
      'admin.plan': 'प्लॅन',
      'admin.trialStart': 'ट्रायल सुरू',
      'admin.trialEnd': 'ट्रायल संपते',
      'admin.state': 'स्थिती',
      'admin.daysLeft': 'उरलेले दिवस',
      'admin.members': 'मेंबर',
      'admin.fees': 'फी जमा',
      'admin.lastActive': 'शेवटचं वापर',
      'admin.stTrial': 'ट्रायल',
      'admin.stActive': 'सक्रिय',
      'admin.stGrace': 'सवलत कालावधी',
      'admin.stReadonly': 'फक्त वाचायला',
      'admin.setPlan': 'प्लॅन बदला',
      'admin.billing': 'बिलिंग',
      'admin.monthly': 'मासिक',
      'admin.yearly': 'वार्षिक',
      'admin.extendTrial': 'ट्रायल ७ दिवस वाढवा',
      'admin.extendNote': 'फक्त एकदाच वाढवता येते — आणि फक्त ज्या जिमने ट्रायल खरंच वापरली आहे (मेंबर जोडले, फी घेतली).',
      'admin.extendBlocked': 'ट्रायल वाढवता आली नाही: जिमने ट्रायलमध्ये मेंबर जोडले नाहीत किंवा फी घेतली नाही, किंवा वाढ आधीच वापरली आहे.',
      'admin.extendDone': 'ट्रायल ७ दिवसांनी वाढवली.',
      'admin.setReadonly': 'फक्त वाचायला करा',
      'admin.removeReadonly': 'फक्त वाचायला काढा',
      'admin.readonlyDone': 'बदल जतन झाला.',
      'admin.planDone': 'प्लॅन बदलला.',
      'admin.features': 'फीचर चालू / बंद',
      'admin.featuresNote': 'हे फीचर बंद केलं की त्या जिमच्या ॲपमध्ये तो भाग दिसणार नाही.',
      'admin.fMemberApp': 'मेंबर ॲप',
      'admin.fDiet': 'आहार योजना',
      'admin.fWorkout': 'व्यायाम योजना',
      'admin.fReports': 'फिटनेस रिपोर्ट',
      'admin.fBranch': 'अनेक शाखा',
      'admin.fGst': 'जीएसटी इनव्हॉइस',
      'admin.fPay': 'ऑनलाईन पेमेंट',
      'admin.fWa': 'ऑटोमॅटिक व्हॉट्सॲप',
      'admin.fBookings': 'बुकिंग',
      'admin.fShop': 'प्रो शॉप',
      'admin.fWhite': 'व्हाइट-लेबल',
      'admin.fChain': 'चेन डॅशबोर्ड',
      'admin.announce': 'घोषणा',
      'admin.announceNote': 'घोषणा तीनही भाषांत लिहा. जिमच्या ॲपमध्ये ती बॅनर म्हणून दिसेल.',
      'admin.announceText': 'घोषणेचा मजकूर',
      'admin.announceAdd': 'घोषणा जोडा',
      'admin.announceDel': 'काढा',
      'admin.announceFallback': 'घोषणा अजून फक्त या ब्राउझरमध्ये जतन होतात — ॲपच्या माहितीत घोषणा जोडल्यावर त्या सगळ्या जिमना दिसतील.',
      'admin.support': 'मदत — जिमची माहिती पहा',
      'admin.consentYes': 'परवानगी आहे',
      'admin.consentNo': 'परवानगी नाही',
      'admin.requestConsent': 'परवानगी मागा',
      'admin.consentRequested': 'परवानगी मागितली आहे — जिम मालकाने हो म्हटलं की माहिती पाहता येईल.',
      'admin.consentDenied': 'या जिमच्या मालकाने माहिती पाहायची परवानगी दिलेली नाही. त्यांच्या परवानगीशिवाय माहिती उघडता येणार नाही.',
      'admin.supportView': 'जिमची माहिती पहा',
      'admin.activity': 'प्लॅटफॉर्मवरील हालचाली',
      'admin.noGyms': 'अजून एकही जिम नाही.',
      'admin.noActivity': 'अजून हालचाली नाहीत.',
      'admin.storeMissing': 'ॲडमिनची माहिती अजून उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',
      'admin.saved': 'जतन झालं.',
      'admin.back': 'मागे',
      'admin.totalGyms': 'एकूण जिम',
      'admin.totalMembers': 'एकूण मेंबर',
      'admin.totalFees': 'एकूण फी जमा',
      'admin.trialsEnding': 'ट्रायल संपत आलेली जिम'
    },
    hi: {
      'admin.title': 'सुपर एडमिन',
      'admin.subtitle': 'सभी जिम, उनके प्लान, ट्रायल और उपयोग — एक जगह।',
      'admin.pinTitle': 'एडमिन पिन डालें',
      'admin.pinNote': 'यह पैनल सिर्फ सुपर एडमिन के लिए है। पिन के बिना जिम की जानकारी नहीं दिखेगी।',
      'admin.pin': 'पिन',
      'admin.unlock': 'खोलें',
      'admin.wrongPin': 'गलत पिन। फिर से कोशिश करें।',
      'admin.notSuper': 'आपके पास सुपर एडमिन का अधिकार नहीं है।',
      'admin.authMissing': 'एडमिन लॉगिन अभी उपलब्ध नहीं है। कृपया थोड़ी देर में फिर से कोशिश करें।',
      'admin.gyms': 'सभी जिम',
      'admin.gym': 'जिम',
      'admin.city': 'शहर',
      'admin.plan': 'प्लान',
      'admin.trialStart': 'ट्रायल शुरू',
      'admin.trialEnd': 'ट्रायल खत्म',
      'admin.state': 'स्थिति',
      'admin.daysLeft': 'बचे दिन',
      'admin.members': 'मेंबर',
      'admin.fees': 'फीस जमा',
      'admin.lastActive': 'आखिरी उपयोग',
      'admin.stTrial': 'ट्रायल',
      'admin.stActive': 'सक्रिय',
      'admin.stGrace': 'छूट अवधि',
      'admin.stReadonly': 'सिर्फ पढ़ने के लिए',
      'admin.setPlan': 'प्लान बदलें',
      'admin.billing': 'बिलिंग',
      'admin.monthly': 'मासिक',
      'admin.yearly': 'वार्षिक',
      'admin.extendTrial': 'ट्रायल ७ दिन बढ़ाएँ',
      'admin.extendNote': 'सिर्फ एक बार बढ़ाया जा सकता है — और सिर्फ उस जिम के लिए जिसने ट्रायल सच में इस्तेमाल की है (मेंबर जोड़े, फीस ली)।',
      'admin.extendBlocked': 'ट्रायल नहीं बढ़ाई जा सकी: जिम ने ट्रायल में मेंबर नहीं जोड़े या फीस नहीं ली, या बढ़ोतरी पहले ही इस्तेमाल हो चुकी है।',
      'admin.extendDone': 'ट्रायल ७ दिन बढ़ाई गई।',
      'admin.setReadonly': 'सिर्फ पढ़ने के लिए करें',
      'admin.removeReadonly': 'सिर्फ पढ़ने के लिए हटाएँ',
      'admin.readonlyDone': 'बदलाव सहेजा गया।',
      'admin.planDone': 'प्लान बदला गया।',
      'admin.features': 'फीचर चालू / बंद',
      'admin.featuresNote': 'फीचर बंद करते ही उस जिम के ऐप में वह हिस्सा नहीं दिखेगा।',
      'admin.fMemberApp': 'मेंबर ऐप',
      'admin.fDiet': 'आहार योजना',
      'admin.fWorkout': 'व्यायाम योजना',
      'admin.fReports': 'फिटनेस रिपोर्ट',
      'admin.fBranch': 'कई शाखाएँ',
      'admin.fGst': 'जीएसटी इनवॉइस',
      'admin.fPay': 'ऑनलाइन पेमेंट',
      'admin.fWa': 'ऑटोमैटिक व्हाट्सएप',
      'admin.fBookings': 'बुकिंग',
      'admin.fShop': 'प्रो शॉप',
      'admin.fWhite': 'व्हाइट-लेबल',
      'admin.fChain': 'चेन डैशबोर्ड',
      'admin.announce': 'घोषणाएँ',
      'admin.announceNote': 'घोषणा तीनों भाषाओं में लिखें। जिम के ऐप में यह बैनर के रूप में दिखेगी।',
      'admin.announceText': 'घोषणा का पाठ',
      'admin.announceAdd': 'घोषणा जोड़ें',
      'admin.announceDel': 'हटाएँ',
      'admin.announceFallback': 'घोषणाएँ अभी सिर्फ इस ब्राउज़र में सहेजी जाती हैं — ऐप की जानकारी में घोषणा जुड़ते ही वे सभी जिम को दिखेंगी।',
      'admin.support': 'मदद — जिम की जानकारी देखें',
      'admin.consentYes': 'अनुमति है',
      'admin.consentNo': 'अनुमति नहीं है',
      'admin.requestConsent': 'अनुमति माँगें',
      'admin.consentRequested': 'अनुमति माँगी गई है — जिम मालिक के हाँ कहते ही जानकारी देखी जा सकेगी।',
      'admin.consentDenied': 'इस जिम के मालिक ने जानकारी देखने की अनुमति नहीं दी है। उनकी अनुमति के बिना जानकारी नहीं खोली जा सकती।',
      'admin.supportView': 'जिम की जानकारी देखें',
      'admin.activity': 'प्लेटफ़ॉर्म की गतिविधियाँ',
      'admin.noGyms': 'अभी कोई जिम नहीं है।',
      'admin.noActivity': 'अभी कोई गतिविधि नहीं है।',
      'admin.storeMissing': 'एडमिन की जानकारी अभी उपलब्ध नहीं है। कृपया थोड़ी देर में फिर से कोशिश करें।',
      'admin.saved': 'सहेजा गया।',
      'admin.back': 'वापस',
      'admin.totalGyms': 'कुल जिम',
      'admin.totalMembers': 'कुल मेंबर',
      'admin.totalFees': 'कुल फीस जमा',
      'admin.trialsEnding': 'ट्रायल खत्म होने वाली जिम'
    },
    en: {
      'admin.title': 'Super Admin',
      'admin.subtitle': 'All gyms, their plans, trials and usage — in one place.',
      'admin.pinTitle': 'Enter admin PIN',
      'admin.pinNote': 'This panel is for Super Admin only. No gym data is shown without the PIN.',
      'admin.pin': 'PIN',
      'admin.unlock': 'Unlock',
      'admin.wrongPin': 'Wrong PIN. Please try again.',
      'admin.notSuper': 'You do not have Super Admin rights.',
      'admin.authMissing': 'Admin login is not available yet. Please try again in a little while.',
      'admin.gyms': 'All gyms',
      'admin.gym': 'Gym',
      'admin.city': 'City',
      'admin.plan': 'Plan',
      'admin.trialStart': 'Trial start',
      'admin.trialEnd': 'Trial end',
      'admin.state': 'State',
      'admin.daysLeft': 'Days left',
      'admin.members': 'Members',
      'admin.fees': 'Fees collected',
      'admin.lastActive': 'Last active',
      'admin.stTrial': 'Trial',
      'admin.stActive': 'Active',
      'admin.stGrace': 'Grace',
      'admin.stReadonly': 'Read-only',
      'admin.setPlan': 'Change plan',
      'admin.billing': 'Billing',
      'admin.monthly': 'Monthly',
      'admin.yearly': 'Yearly',
      'admin.extendTrial': 'Extend trial 7 days',
      'admin.extendNote': 'Only once — and only for a gym that actually used the trial (added members, collected fees).',
      'admin.extendBlocked': 'Trial could not be extended: the gym added no members or collected no fees in the trial, or the extension was already used.',
      'admin.extendDone': 'Trial extended by 7 days.',
      'admin.setReadonly': 'Set read-only',
      'admin.removeReadonly': 'Remove read-only',
      'admin.readonlyDone': 'Change saved.',
      'admin.planDone': 'Plan changed.',
      'admin.features': 'Features on / off',
      'admin.featuresNote': 'Turning a feature off hides that section in the gym app.',
      'admin.fMemberApp': 'Member app',
      'admin.fDiet': 'Diet plans',
      'admin.fWorkout': 'Workout plans',
      'admin.fReports': 'Fitness reports',
      'admin.fBranch': 'Multi-branch',
      'admin.fGst': 'GST invoices',
      'admin.fPay': 'Online payments',
      'admin.fWa': 'Automatic WhatsApp',
      'admin.fBookings': 'Bookings',
      'admin.fShop': 'Pro shop',
      'admin.fWhite': 'White-label',
      'admin.fChain': 'Chain dashboard',
      'admin.announce': 'Announcements',
      'admin.announceNote': 'Write the announcement in all three languages. It shows as a banner in the gym app.',
      'admin.announceText': 'Announcement text',
      'admin.announceAdd': 'Add announcement',
      'admin.announceDel': 'Remove',
      'admin.announceFallback': 'Announcements are saved only in this browser for now — once announcements are added to the Store, all gyms will see them.',
      'admin.support': 'Support — view a gym’s data',
      'admin.consentYes': 'Consent given',
      'admin.consentNo': 'No consent',
      'admin.requestConsent': 'Request consent',
      'admin.consentRequested': 'Consent requested — the gym owner’s data can be viewed once they agree.',
      'admin.consentDenied': 'This gym’s owner has not given consent to view their data. It cannot be opened without their consent.',
      'admin.supportView': 'View gym data',
      'admin.activity': 'Platform activity',
      'admin.noGyms': 'No gyms yet.',
      'admin.noActivity': 'No activity yet.',
      'admin.storeMissing': 'Admin data is not available yet. Please try again in a little while.',
      'admin.saved': 'Saved.',
      'admin.back': 'Back',
      'admin.totalGyms': 'Total gyms',
      'admin.totalMembers': 'Total members',
      'admin.totalFees': 'Total fees collected',
      'admin.trialsEnding': 'Trials ending soon'
    }
  };

  /* The 12 feature switches. `nav` names the shell section each one gates.
   * NOTE: memberApp gates the Phase 2 member-facing app, NOT the core
   * members screen — its nav name must not collide with a Phase 1 nav
   * item, or the shell would hide the members screen when the switch is
   * off. Only gstInvoices has a Phase 1 nav item today ('gst'). */
  var FEATURES = [
    { key: 'memberApp', label: 'admin.fMemberApp', nav: 'memberApp' },
    { key: 'dietPlans', label: 'admin.fDiet', nav: 'diet' },
    { key: 'workoutPlans', label: 'admin.fWorkout', nav: 'workouts' },
    { key: 'fitnessReports', label: 'admin.fReports', nav: 'reports' },
    { key: 'multiBranch', label: 'admin.fBranch', nav: 'branches' },
    { key: 'gstInvoices', label: 'admin.fGst', nav: 'gst' },
    { key: 'onlinePayments', label: 'admin.fPay', nav: 'payments' },
    { key: 'autoWhatsapp', label: 'admin.fWa', nav: 'messages' },
    { key: 'bookings', label: 'admin.fBookings', nav: 'bookings' },
    { key: 'proShop', label: 'admin.fShop', nav: 'shop' },
    { key: 'whiteLabel', label: 'admin.fWhite', nav: 'branding' },
    { key: 'chainDashboard', label: 'admin.fChain', nav: 'chain' }
  ];
  var PLANS = ['starter', 'growth', 'pro'];

  /* ---------- pure helpers (also exported for node tests) ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtINR(paise) {
    var n = Math.round((paise || 0) / 100);
    return '₹' + n.toLocaleString('en-IN');
  }
  function fmtDate(d) {
    if (!d) return '';
    // A Firestore Timestamp is not a Date: new Date(timestamp) is
    // Invalid Date (blank). Read it via toMillis() first.
    var dt = d instanceof Date ? d : (typeof d.toMillis === 'function' ? new Date(d.toMillis()) : new Date(d));
    if (isNaN(dt.getTime())) return '';
    var dd = String(dt.getDate()).padStart(2, '0');
    var mm = String(dt.getMonth() + 1).padStart(2, '0');
    return dd + '-' + mm + '-' + dt.getFullYear();
  }
  function fmtDateTime(d) {
    if (!d) return '';
    var dt = d instanceof Date ? d : (typeof d.toMillis === 'function' ? new Date(d.toMillis()) : new Date(d));
    if (isNaN(dt.getTime())) return '';
    var hh = String(dt.getHours()).padStart(2, '0');
    var mi = String(dt.getMinutes()).padStart(2, '0');
    return fmtDate(dt) + ' ' + hh + ':' + mi;
  }
  // Whole days left until end (inclusive of today). Past end => 0 or negative.
  function daysLeft(endDate, now) {
    if (!endDate) return null;
    var end = new Date(endDate);
    var ref = now ? new Date(now) : new Date();
    if (isNaN(end.getTime())) return null;
    var startOfRef = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    var startOfEnd = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    return Math.round((startOfEnd - startOfRef) / 86400000);
  }
  // Derive the subscription state shown in THE RECORD.
  function deriveState(trial, now) {
    if (!trial) return 'trial';
    if (trial.state) return trial.state; // Store.trialState is authoritative
    if (trial.readOnly) return 'read-only';
    if (trial.trialEnd) {
      var left = daysLeft(trial.trialEnd, now);
      if (left != null && left < 0) return 'read-only';
      if (trial.plan && trial.plan !== 'trial') return 'active';
      return 'trial';
    }
    return trial.plan ? 'active' : 'trial';
  }
  function trialUsed(usage) {
    if (!usage) return false;
    return (usage.membersAdded || usage.members || 0) > 0 ||
      (usage.feesCollectedPaise || usage.feesCollected || 0) > 0;
  }
  // Trial dates, normalised to epoch ms: the live gym doc stores them
  // as Firestore Timestamps, and Store.trialState only converts the
  // END (trialEnd) — the start had no such conversion, so the
  // All-gyms list showed a blank trial-start cell (live bug, 3 Dec
  // 2026). The mock stores plain numbers, which is why tests never
  // caught it.
  function panelTrialDates(trial, gym) {
    var g = gym || {};
    var t = trial || {};
    return {
      trialStart: toMs((t.trialStart || t.startDate) || g.trialStart),
      trialEnd: toMs((t.trialEnd || t.endDate) || g.trialEnd)
    };
  }
  // Usage display (consent rule): the panel must NOT read a gym's
  // member/fee detail without the owner's in-app consent, so when
  // getGymUsage could not be read the counts are UNKNOWN — shown as
  // '—', never as 0 (0 would pretend the gym has no members or fees).
  // This changes only the display; the consent privacy design is
  // untouched.
  function memberCountCell(known, members) {
    return known ? String(members || 0) : '—';
  }
  function feeAmountCell(known, feesPaise) {
    return known ? fmtINR(feesPaise || 0) : '—';
  }
  function allUsageKnown(rows) {
    return (rows || []).every(function (r) { return r.usage != null; });
  }
  // The row a Manage view re-opens after a save, or null when the gym
  // is gone from the fresh data (e.g. just deleted) — then there is no
  // Manage view to re-open.
  function manageRowFor(rows, gymId) {
    var list = rows || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].gym && String(list[i].gym.id) === String(gymId)) return list[i];
    }
    return null;
  }

  /* ---------- New gym (Super Admin panel, 3 Dec 2026) ---------- */
  var APP_URL = 'https://utsahgym.com/app/';
  // Normalise a Firestore Timestamp / Date / epoch-ms to epoch ms.
  function toMs(v) {
    if (v == null) return null;
    if (typeof v === 'number') return v;
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (v instanceof Date) return v.getTime();
    return Number(v);
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  // Validate the New-gym form. Returns { ok, errors } where errors maps
  // the field to the i18n key of its message (shown inline, per field).
  function validateNewGym(name, email, password) {
    var errors = {};
    if (!String(name || '').trim()) errors.name = 'adminErrGymName';
    if (!EMAIL_RE.test(String(email || '').trim())) errors.email = 'adminErrEmail';
    if (String(password || '').length < 6) errors.password = 'adminErrPassword';
    return { ok: Object.keys(errors).length === 0, errors: errors };
  }
  // Map a createOwnerAccount failure to the i18n key of its message.
  // Firebase errors carry .code ('auth/email-already-in-use'); fall back
  // to matching the code inside .message for plain Errors.
  function createErrorKey(err) {
    var hay = ((err && (err.code || '')) || '') + ' ' + String((err && err.message) || '');
    if (/email-already-in-use/.test(hay)) return 'adminEmailInUse';
    if (/invalid-email/.test(hay)) return 'adminErrEmail';
    if (/weak-password/.test(hay)) return 'adminErrPassword';
    if (/network-request-failed|network error|Failed to fetch|NetworkError/.test(hay)) return 'adminNoInternet';
    if (/OWNER_ACCOUNT_NEEDS_GYM_NAME/.test(hay)) return 'adminErrGymName';
    if (/OWNER_ACCOUNT_NEEDS_EMAIL_PASSWORD/.test(hay)) return 'adminErrEmail';
    return 'adminCreateFailed';
  }
  // Plain-text block the owner shares on WhatsApp: gym ID + sign-in email
  // + temporary password + app link. Labels come from t() (current
  // language); the values (ID, email, password, URL) are literal.
  function buildShareText(d, t) {
    var tr = typeof t === 'function' ? t : function (k) { return k; };
    return [
      tr('adminShareIntro'),
      tr('adminShareApp') + ': ' + APP_URL,
      tr('adminShareGymId') + ': ' + (d.gymId || ''),
      tr('adminShareEmail') + ': ' + (d.email || ''),
      tr('adminSharePassword') + ': ' + (d.password || ''),
      tr('adminShareNote')
    ].join('\n');
  }

  // Delete-gym confirm text (Super Admin panel, 3 Dec 2026). d: { gymName }.
  // Labels come from t() (current language); the gym name is literal. The
  // text says plainly what happens — and what does NOT happen (the owner's
  // Auth account itself is not deleted; the client SDK cannot delete it).
  function buildDeleteGymText(d, t) {
    var tr = typeof t === 'function' ? t : function (k) { return k; };
    var lines = [];
    if (d && d.gymName) lines.push(tr('adminGymName') + ': ' + d.gymName);
    lines.push(tr('adminDeleteGymWarn1'));
    lines.push(tr('adminDeleteGymWarn2'));
    lines.push(tr('adminDeleteGymWarn3'));
    lines.push(tr('adminDeleteGymWarn4'));
    return lines.join('\n');
  }

  /* ---------- Trial-end payment flow (Super Admin panel, 3 Dec 2026) --- */
  // '₹ 499' / '499' / '499.50' / '1,000' -> paise (integer) or null
  // (empty or not a number). Used for the custom-price and amount inputs.
  function parseRupeesToPaise(str) {
    if (str == null) return null;
    var s = String(str).replace(/[₹\s,]/g, '').trim();
    if (!s) return null;
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    var paise = Math.round(parseFloat(s) * 100);
    return paise > 0 ? paise : null;
  }
  // Local 'YYYY-MM-DD' for <input type="date"> (defaults to today).
  function todayDateInput(nowMs) {
    var d = nowMs != null ? new Date(nowMs) : new Date();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }
  // 'YYYY-MM-DD' (local date input) -> epoch ms at local midnight, or null.
  function dateInputToMs(str) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || '').trim());
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  var PAY_DETAILS_FIELDS = ['payeeName', 'upiId', 'bankAccountName', 'bankAccountNumber', 'bankIfsc'];
  // Stored JSON (localStorage) -> the five payment-detail fields as
  // trimmed strings; garbage or missing -> all empty.
  function parsePaymentDetails(raw) {
    var out = { payeeName: '', upiId: '', bankAccountName: '', bankAccountNumber: '', bankIfsc: '' };
    if (!raw) return out;
    var obj = null;
    try { obj = JSON.parse(raw); } catch (e) { return out; }
    if (!obj || typeof obj !== 'object') return out;
    PAY_DETAILS_FIELDS.forEach(function (f) {
      if (typeof obj[f] === 'string') out[f] = obj[f].trim();
    });
    return out;
  }
  // At least one payment route must be present (UPI ID or bank account
  // number) — otherwise the reminder message has nothing to say.
  function validatePaymentDetails(d) {
    var det = d || {};
    if (!String(det.upiId || '').trim() && !String(det.bankAccountNumber || '').trim()) {
      return { ok: false, error: 'adminPayDetailsNeedOne' };
    }
    return { ok: true, error: null };
  }
  // Pre-trial-end WhatsApp message for one gym. d: { gymName,
  // amountPaise (effective price, may be null), trialEndMs (may be
  // null), details: { payeeName, upiId, bankAccountName,
  // bankAccountNumber, bankIfsc }, contactEmail }. Labels come from t()
  // (current language); the values (amount, date, UPI ID, bank details,
  // email) are literal. When no payment details are set, the message
  // falls back to "contact us" — never a fake UPI ID.
  function buildPaymentReminderText(d, t) {
    var tr = typeof t === 'function' ? t : function (k) { return k; };
    var det = d.details || {};
    var lines = [tr('adminPayMsgIntro')];
    if (d.gymName) lines.push(tr('adminGymName') + ': ' + d.gymName);
    if (d.amountPaise != null) lines.push(tr('amount') + ': ' + fmtINR(d.amountPaise));
    if (d.trialEndMs != null) lines.push(tr('adminPayMsgDue') + ': ' + fmtDate(d.trialEndMs));
    if (det.upiId) {
      lines.push(tr('adminUpiId') + ': ' + det.upiId + (det.payeeName ? ' (' + det.payeeName + ')' : ''));
    }
    if (det.bankAccountNumber) {
      var bankParts = [];
      if (det.bankAccountName) bankParts.push(det.bankAccountName);
      bankParts.push(det.bankAccountNumber);
      if (det.bankIfsc) bankParts.push(det.bankIfsc);
      lines.push(tr('adminPayMsgBank') + ': ' + bankParts.join(', '));
    }
    if (!det.upiId && !det.bankAccountNumber) {
      lines.push(tr('adminPayMsgContact') + ': ' + (d.contactEmail || 'utsahgym@gmail.com'));
    }
    lines.push(tr('adminPayMsgNote'));
    return lines.join('\n');
  }
  // Super Admin PIN lockout (member-app pattern: 5 wrong tries lock
  // 15 minutes). rec: { attempts, lockedUntil } (epoch ms, 0 = not
  // locked). Stored in localStorage, keyed by the admin's uid.
  var PIN_LOCK_MAX_ATTEMPTS = 5;
  var PIN_LOCK_MS = 15 * 60 * 1000;
  function pinLockAfterFail(rec, nowMs) {
    var now = nowMs != null ? nowMs : Date.now();
    var attempts = ((rec && rec.attempts) || 0) + 1;
    var lockedUntil = (rec && rec.lockedUntil) || 0;
    if (attempts >= PIN_LOCK_MAX_ATTEMPTS) lockedUntil = now + PIN_LOCK_MS;
    return { attempts: attempts, lockedUntil: lockedUntil };
  }
  function pinLockStatus(rec, nowMs) {
    var now = nowMs != null ? nowMs : Date.now();
    var lockedUntil = (rec && rec.lockedUntil) || 0;
    if (lockedUntil > now) return { locked: true, remainingMs: lockedUntil - now };
    return { locked: false, remainingMs: 0 };
  }

  var pure = {
    esc: esc, fmtINR: fmtINR, fmtDate: fmtDate, fmtDateTime: fmtDateTime,
    daysLeft: daysLeft, deriveState: deriveState, trialUsed: trialUsed,
    toMs: toMs, validateNewGym: validateNewGym, createErrorKey: createErrorKey,
    buildShareText: buildShareText, buildDeleteGymText: buildDeleteGymText, appUrl: APP_URL,
    parseRupeesToPaise: parseRupeesToPaise, todayDateInput: todayDateInput,
    dateInputToMs: dateInputToMs, parsePaymentDetails: parsePaymentDetails,
    validatePaymentDetails: validatePaymentDetails,
    buildPaymentReminderText: buildPaymentReminderText,
    pinLockAfterFail: pinLockAfterFail, pinLockStatus: pinLockStatus,
    pinLockMaxAttempts: PIN_LOCK_MAX_ATTEMPTS, pinLockMs: PIN_LOCK_MS,
    panelTrialDates: panelTrialDates, memberCountCell: memberCountCell,
    feeAmountCell: feeAmountCell, allUsageKnown: allUsageKnown,
    manageRowFor: manageRowFor,
    features: FEATURES.map(function (f) { return f.key; })
  };

  /* ---------- browser wiring ---------- */
  if (typeof window !== 'undefined') {
    if (window.I18N && typeof window.I18N.add === 'function') window.I18N.add(KEYS);
    var T = function (k) {
      if (window.I18N && typeof window.I18N.t === 'function') return window.I18N.t(k);
      return (KEYS.en && KEYS.en[k]) || k;
    };
    function storeFn(name) {
      var s = window.Store;
      if (!s || typeof s[name] !== 'function') return null;
      return s[name].bind(s);
    }
    async function callStore(name) {
      var fn = storeFn(name);
      if (!fn) throw new Error('Store.' + name + ' unavailable');
      var args = Array.prototype.slice.call(arguments, 1);
      return await fn.apply(null, args);
    }
    function screenEl() { return document.getElementById('screen'); }
    function toast(msg) {
      if (window.App && typeof window.App.toast === 'function') window.App.toast(msg);
      else alert(msg);
    }

    var unlocked = false; // in-memory only; PIN is asked again on reload
    var lastPanel = null; // cached panel data — a language switch re-renders from this, instantly
    var lastPanelAt = 0;
    var PANEL_CACHE_MS = 60000; // 1 minute: revisits after that refetch, so the record stays fresh
    var featureCache = {}; // gymId -> {key: bool}; default true until loaded
    var selectedGymId = null;
    var newGymFormOpen = false; // the "New gym" form is showing
    var lastCreated = null; // {gymId, email, password, trialStart, trialEnd} of the gym just created
    var refreshPayReminder = null; // set by showManage while the reminder is open

    /* Payment details (business UPI ID + bank account) live in this
     * browser's localStorage, not Firestore: no top-level collection is
     * writable by a Super Admin under the current firestore.rules (only
     * announcements are), and a new collection would need a rules
     * redeploy. The owner enters them once per browser/device; the
     * reminder message reads them from the same browser. If they are
     * not set, the message falls back to "contact us" with
     * utsahgym@gmail.com — never a fake UPI ID. */
    var PAY_DETAILS_KEY = 'utsah-gym-payment-details';
    function readPaymentDetails() {
      var raw = null;
      try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem) raw = localStorage.getItem(PAY_DETAILS_KEY);
      } catch (e) { raw = null; }
      return parsePaymentDetails(raw);
    }
    function savePaymentDetails(d) {
      try {
        if (typeof localStorage !== 'undefined' && localStorage.setItem) {
          localStorage.setItem(PAY_DETAILS_KEY, JSON.stringify(d));
        }
      } catch (e) { /* storage unavailable — the form still shows the values */ }
    }
    /* PIN lockout state: localStorage, keyed by the signed-in admin's
     * uid (falls back to 'anon' when Auth cannot say). The lock itself
     * is just { attempts, lockedUntil } — no PIN, no hash, ever. */
    var PIN_LOCK_KEY_PREFIX = 'utsah-gym-admin-pin-lock:';
    function pinLockUid() {
      try {
        var u = window.Auth && typeof window.Auth.current === 'function' ? window.Auth.current() : null;
        return (u && u.uid) || 'anon';
      } catch (e) { return 'anon'; }
    }
    function readPinLock() {
      var raw = null;
      try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem) raw = localStorage.getItem(PIN_LOCK_KEY_PREFIX + pinLockUid());
      } catch (e) { raw = null; }
      if (!raw) return { attempts: 0, lockedUntil: 0 };
      try {
        var obj = JSON.parse(raw);
        return { attempts: Number(obj.attempts) || 0, lockedUntil: Number(obj.lockedUntil) || 0 };
      } catch (e) { return { attempts: 0, lockedUntil: 0 }; }
    }
    function savePinLock(rec) {
      try {
        if (typeof localStorage !== 'undefined' && localStorage.setItem) {
          localStorage.setItem(PIN_LOCK_KEY_PREFIX + pinLockUid(), JSON.stringify(rec));
        }
      } catch (e) { /* ignore */ }
    }
    function clearPinLock() {
      try {
        if (typeof localStorage !== 'undefined' && localStorage.removeItem) {
          localStorage.removeItem(PIN_LOCK_KEY_PREFIX + pinLockUid());
        }
      } catch (e) { /* ignore */ }
    }

    function featureEnabled(gymId, key) {
      var flags = featureCache[gymId];
      if (!flags) return true; // visible until flags load — never hide by mistake
      if (flags[key] === undefined) return true;
      return !!flags[key];
    }
    async function loadFeatures(gymId) {
      try {
        var flags = await callStore('getFeatures', gymId);
        if (flags) { featureCache[gymId] = flags; return flags; }
      } catch (e) { /* fall through to per-key reads */ }
      var out = {};
      for (var i = 0; i < FEATURES.length; i++) {
        try {
          var v = await callStore('getFeature', gymId, FEATURES[i].key);
          out[FEATURES[i].key] = v !== false;
        } catch (err) { out[FEATURES[i].key] = true; }
      }
      featureCache[gymId] = out;
      return out;
    }

    /* Announcements — Firestore-backed (Store.list/save/deleteAnnouncement,
     * top-level `announcements` collection). The earlier localStorage
     * fallback was removed in integration: announcements are platform
     * data and must live in Firestore so every gym owner sees them. If
     * the Store functions are missing, the calls throw and the panel shows
     * the store-missing note instead of silently going local. */
    var announceStore = {
      useFallback: function () { return false; },
      list: async function () {
        return (await callStore('listAnnouncements')) || [];
      },
      save: async function (a) {
        return await callStore('saveAnnouncement', a);
      },
      remove: async function (id) {
        return await callStore('deleteAnnouncement', id);
      }
    };

    function stateLabel(st) {
      return st === 'active' ? T('admin.stActive')
        : st === 'grace' ? T('admin.stGrace')
        : st === 'read-only' ? T('admin.stReadonly')
        : T('admin.stTrial');
    }

    function renderPin() {
      var el = screenEl();
      if (!el) return;
      // PIN lockout (member-app pattern): 5 wrong tries lock the PIN
      // screen for 15 minutes. The count resets on a correct PIN.
      var lock = pinLockStatus(readPinLock(), Date.now());
      if (lock.locked) {
        el.innerHTML = '<div class="card"><h2>' + esc(T('admin.pinTitle')) + '</h2>' +
          '<p class="notice">' + esc(T('adminPinLocked')) + '</p>' +
          '<p class="muted">' + esc(T('adminPinLockedUntil')) + ' ' + esc(fmtDateTime(new Date(Date.now() + lock.remainingMs))) + '</p></div>';
        return;
      }
      el.innerHTML = '<div class="card"><h2>' + esc(T('admin.pinTitle')) + '</h2>' +
        '<p class="muted">' + esc(T('admin.pinNote')) + '</p>' +
        '<form id="admin-pin-form"><label class="field"><span>' + esc(T('admin.pin')) + '</span>' +
        '<input name="pin" type="password" inputmode="numeric" autocomplete="off" required></label>' +
        '<button type="submit" class="btn primary">' + esc(T('admin.unlock')) + '</button></form></div>';
      el.querySelector('#admin-pin-form').addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var pin = new FormData(ev.target).get('pin');
        if (!window.Auth || typeof window.Auth.verifyAdminPin !== 'function' ||
            typeof window.Auth.isSuperAdmin !== 'function') {
          toast(T('admin.authMissing'));
          return;
        }
        var okPin = await window.Auth.verifyAdminPin(String(pin || ''));
        if (!okPin) {
          var rec = pinLockAfterFail(readPinLock(), Date.now());
          savePinLock(rec);
          if (pinLockStatus(rec, Date.now()).locked) renderPin(); // shows the lock message
          else toast(T('admin.wrongPin'));
          return;
        }
        var superOk = await window.Auth.isSuperAdmin();
        if (!superOk) { toast(T('admin.notSuper')); return; }
        clearPinLock();
        unlocked = true;
        render();
      });
    }

    /* loadPanelData() — fetches everything the panel shows (gyms, trial
     * state + usage per gym, announcements, platform activity). Kept
     * separate from render() so a language switch can rebuild the panel
     * instantly from the cached copy instead of waiting on Firestore
     * again — that wait is why the panel used to stay in the old language
     * for a moment after switching. */
    async function loadPanelData() {
      var gyms = [];
      var listFn = storeFn('listGyms') || storeFn('listAllGyms');
      if (!listFn) throw new Error('Store.listGyms unavailable');
      gyms = await listFn() || [];
      // Load trial state + usage for every gym (THE RECORD).
      var rows = [];
      var totals = { gyms: gyms.length, members: 0, feesPaise: 0, trialsEnding: 0, allUsageKnown: true };
      for (var gi = 0; gi < gyms.length; gi++) {
        var g = gyms[gi];
        var trial = null, usage = null;
        try { trial = await callStore('trialState', g); } catch (e) { trial = null; }
        try { usage = await callStore('getGymUsage', g.id); } catch (e) { usage = null; }
        var dates = panelTrialDates(trial, g);
        var trialEnd = dates.trialEnd;
        var trialStart = dates.trialStart;
        var state = deriveState(trial || g, new Date());
        var left = daysLeft(trialEnd, new Date());
        // Days left shows the grace window for a paid gym in grace (the
        // trial end is long past, so the trial-based count would be a
        // large negative number); a paid gym past grace shows 0. Trial
        // gyms keep the trial-end-based count above (trialsEnding uses
        // it, and the trial behaviour must not change).
        if (trial && typeof trial.daysLeft === 'number' && isFinite(trial.daysLeft)) {
          if (state === 'grace') left = trial.daysLeft;
          else if (state === 'read-only') left = 0;
        }
        var members = (usage && (usage.membersAdded != null ? usage.membersAdded : usage.members)) || 0;
        var fees = (usage && (usage.feesCollectedPaise != null ? usage.feesCollectedPaise : usage.feesCollected)) || 0;
        var lastActive = (usage && (usage.lastActive || usage.lastActiveAt)) || g.lastActive || null;
        // Totals only sum gyms whose usage was actually read. A gym
        // whose owner never granted support consent contributes
        // nothing — its counts are unknown, not zero (see the '—'
        // cells in render()).
        if (usage != null) {
          totals.members += members;
          totals.feesPaise += fees;
        }
        if (state === 'trial' && left != null && left <= 3) totals.trialsEnding++;
        rows.push({
          gym: g, trial: trial, usage: usage, state: state, left: left,
          trialStart: trialStart, trialEnd: trialEnd,
          members: members, fees: fees, lastActive: lastActive
        });
      }
      totals.allUsageKnown = allUsageKnown(rows);
      var announcements = [];
      try { announcements = await announceStore.list(); } catch (e) { announcements = []; }
      // Platform activity: listActivity is per-gym (Store takes gymId
      // first — there is no platform-wide list), so aggregate the latest
      // entries across gyms, newest first. A gym whose owner has not
      // granted support consent contributes nothing (rules deny the read).
      var activity = [];
      for (var ai = 0; ai < gyms.length; ai++) {
        try {
          var ga = await callStore('listActivity', gyms[ai].id, { limit: 10 }) || [];
          ga.forEach(function (a) { a.gymName = gyms[ai].name || gyms[ai].gymName || ''; activity.push(a); });
        } catch (e) { /* no consent or no Store — skip this gym */ }
      }
      activity.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      return { gyms: gyms, rows: rows, totals: totals, announcements: announcements, activity: activity };
    }

    /* ---------- New gym (Super Admin panel, 3 Dec 2026) ----------
     * The "New gym" button lives on the gym list card. The form collects
     * gym name + owner email + temporary password, validates inline, then
     * calls Auth.createOwnerAccount (secondary Firebase app, so the admin
     * stays signed in). The gym ID is auto-generated by Firestore — it is
     * shown, never typed. After creation the panel refetches (render(true))
     * so the new gym appears in the list at once. */
    function newGymHtml() {
      if (lastCreated) {
        var c = lastCreated;
        var shareText = buildShareText(c, T);
        return '<div class="card"><h3>' + esc(T('adminNewGymDone')) + '</h3>' +
          '<label>' + esc(T('adminGymId')) + '</label>' +
          '<input id="admin-newgym-id" readonly value="' + esc(c.gymId) + '">' +
          '<button class="btn small" id="admin-copy-gymid" type="button">' + esc(T('adminCopy')) + '</button>' +
          '<div class="stat-row"><span>' + esc(T('adminOwnerEmail')) + '</span><span>' + esc(c.email) + '</span></div>' +
          '<div class="stat-row"><span>' + esc(T('admin.trialStart')) + '</span><span>' + esc(fmtDate(c.trialStart)) + '</span></div>' +
          '<div class="stat-row"><span>' + esc(T('admin.trialEnd')) + '</span><span>' + esc(fmtDate(c.trialEnd)) + '</span></div>' +
          '<h4>' + esc(T('adminShareDetails')) + '</h4>' +
          '<textarea id="admin-share-text" readonly>' + esc(shareText) + '</textarea>' +
          '<button class="btn small" id="admin-copy-share" type="button">' + esc(T('adminCopy')) + '</button> ' +
          '<button class="btn small secondary" id="admin-newgym-close" type="button">' + esc(T('close')) + '</button></div>';
      }
      if (!newGymFormOpen) return '';
      return '<div class="card"><h3>' + esc(T('adminNewGymTitle')) + '</h3>' +
        '<form id="admin-newgym-form">' +
        '<label>' + esc(T('adminGymName')) + '</label><input name="gymName" required autocomplete="off">' +
        '<p class="small" data-err="name" style="color:#f87171;display:none"></p>' +
        '<label>' + esc(T('adminOwnerEmail')) + '</label><input name="email" type="email" required autocomplete="off">' +
        '<p class="small" data-err="email" style="color:#f87171;display:none"></p>' +
        '<label>' + esc(T('adminTempPassword')) + '</label>' +
        '<div style="display:flex;gap:10px;align-items:center"><input name="password" type="password" required autocomplete="new-password" style="flex:1;min-width:0">' +
        '<button class="btn small secondary" id="admin-toggle-pw" type="button" style="flex:none">' + esc(T('adminShowPassword')) + '</button></div>' +
        '<p class="small" data-err="password" style="color:#f87171;display:none"></p>' +
        '<div class="row"><button type="submit" class="btn primary">' + esc(T('adminCreateGym')) + '</button>' +
        '<button type="button" class="btn secondary" id="admin-newgym-cancel">' + esc(T('cancel')) + '</button></div>' +
        '</form></div>';
    }

    function copyTextFallback(inputId, done) {
      try {
        var input = document.getElementById(inputId);
        if (input) { input.select(); document.execCommand('copy'); }
      } catch (e) { /* clipboard unavailable — the text stays selectable */ }
      done();
    }
    function copyText(text, inputId) {
      var done = function () { toast(T('adminCopied')); };
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(done, function () { copyTextFallback(inputId, done); });
      } else {
        copyTextFallback(inputId, done);
      }
    }

    async function submitNewGym(formEl) {
      var fd = new FormData(formEl);
      var name = String(fd.get('gymName') || '').trim();
      var email = String(fd.get('email') || '').trim();
      var password = String(fd.get('password') || '');
      var v = validateNewGym(name, email, password);
      ['name', 'email', 'password'].forEach(function (f) {
        var p = formEl.querySelector('[data-err="' + f + '"]');
        if (p) { p.textContent = v.errors[f] ? T(v.errors[f]) : ''; p.style.display = v.errors[f] ? '' : 'none'; }
      });
      if (!v.ok) return;
      if (!window.Auth || typeof window.Auth.createOwnerAccount !== 'function') { toast(T('admin.authMissing')); return; }
      var submitBtn = formEl.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        var res = await window.Auth.createOwnerAccount(email, password, { name: name });
        var gymId = res && res.gymId;
        if (!gymId) throw new Error('NO_GYM_ID');
        // Trial dates, read back from the gym doc just created
        // (authoritative — the doc carries trialStart/trialEnd).
        var trialStart = null, trialEnd = null;
        try {
          var gym = await callStore('getGym', gymId);
          if (gym) { trialStart = toMs(gym.trialStart); trialEnd = toMs(gym.trialEnd); }
        } catch (e) { /* dates stay blank — the list below shows them */ }
        lastCreated = { gymId: gymId, email: email, password: password, trialStart: trialStart, trialEnd: trialEnd };
        newGymFormOpen = false;
        toast(T('adminNewGymDone'));
        render(true); // force fresh data — the new gym must appear in the list
        var host = document.getElementById('admin-newgym');
        if (host) host.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        // Panel pattern: failures surface as a toast in the user's language.
        toast(T(createErrorKey(err)));
        if (submitBtn) submitBtn.disabled = false;
      }
    }

    async function render(force) {
      var el = screenEl();
      if (!el) return;
      refreshPayReminder = null; // the Manage view is rebuilt fresh below
      if (!unlocked) { renderPin(); return; }
      var data;
      if (!force && lastPanel && (Date.now() - lastPanelAt) < PANEL_CACHE_MS) {
        // Language switch / quick revisit: rebuild the labels from the
        // cached data, instantly, in the current language.
        data = lastPanel;
      } else {
        try {
          data = await loadPanelData();
          lastPanel = data;
          lastPanelAt = Date.now();
        } catch (e) {
          el.innerHTML = '<div class="card"><h2>' + esc(T('admin.title')) + '</h2><p>' + esc(T('admin.storeMissing')) + '</p></div>';
          return;
        }
      }
      var gyms = data.gyms, rows = data.rows, totals = data.totals,
          announcements = data.announcements, activity = data.activity;
      var payDet = readPaymentDetails(); // business UPI ID + bank details (this browser)

      var gymRows = rows.length ? rows.map(function (r) {
        var g = r.gym;
        // Plan + billing live on the gym doc (subscription.plan/billing,
        // lowercase keys); trialState carries no plan. Display capitalised.
        var sub = g.subscription || {};
        var plan = sub.plan ? sub.plan.charAt(0).toUpperCase() + sub.plan.slice(1) : '—';
        var billing = sub.billing || '';
        // Paid-until (trial-end payment flow): the date the gym paid up
        // to, plus the last payment amount when there is one.
        var paidCell = '—';
        if (sub.paidUntil) {
          paidCell = fmtDate(toMs(sub.paidUntil));
          if (sub.lastPayment && sub.lastPayment.amountPaise) {
            paidCell += ' · ' + fmtINR(sub.lastPayment.amountPaise);
          }
        }
        return '<tr data-gym="' + esc(g.id || '') + '">' +
          '<td><strong>' + esc(g.name || g.gymName || '') + '</strong></td>' +
          '<td>' + esc(g.city || '—') + '</td>' +
          '<td>' + esc(plan) + (billing ? ' · ' + esc(billing === 'yearly' ? T('admin.yearly') : T('admin.monthly')) : '') + '</td>' +
          '<td>' + esc(fmtDate(r.trialStart)) + '</td>' +
          '<td>' + esc(fmtDate(r.trialEnd)) + '</td>' +
          '<td>' + esc(stateLabel(r.state)) + '</td>' +
          '<td>' + esc(paidCell) + '</td>' +
          '<td>' + (r.left == null ? '—' : r.left) + '</td>' +
          '<td>' + esc(memberCountCell(r.usage != null, r.members)) + '</td>' +
          '<td>' + esc(feeAmountCell(r.usage != null, r.fees)) + '</td>' +
          '<td>' + esc(fmtDateTime(r.lastActive)) + '</td>' +
          '<td><button class="btn small" data-manage="' + esc(g.id || '') + '">' + esc(T('admin.setPlan')) + '</button></td></tr>';
      }).join('') : '<tr><td colspan="12">' + esc(T('admin.noGyms')) + '</td></tr>';

      var announceHtml = announcements.length ? announcements.map(function (a) {
        var lang = (window.I18N && typeof window.I18N.getLang === 'function') ? window.I18N.getLang() : 'mr';
        var text = (a.text && (a.text[lang] || a.text.mr || a.text.en)) || a.text || '';
        return '<div class="list-row"><div>' + esc(text) + '<br><span class="muted">' + esc(fmtDate(a.createdAt)) + '</span></div>' +
          '<div class="row-actions"><button class="btn small" data-ann-del="' + esc(a.id || '') + '">' + esc(T('admin.announceDel')) + '</button></div></div>';
      }).join('') : '<p class="muted">—</p>';

      var actHtml = activity.length ? activity.slice(0, 50).map(function (a) {
        // Activity rows carry section/action/details/createdAt (Store
        // writeLog), not text/type/at.
        return '<div class="list-row"><div>' + esc(a.details || ((a.section || '') + ' — ' + (a.action || ''))) + '<br><span class="muted">' +
          esc(fmtDateTime(a.createdAt)) + (a.gymName ? ' · ' + esc(a.gymName) : '') + '</span></div></div>';
      }).join('') : '<p class="muted">' + esc(T('admin.noActivity')) + '</p>';

      el.innerHTML =
        '<div class="card"><h2>' + esc(T('admin.title')) + '</h2><p class="muted">' + esc(T('admin.subtitle')) + '</p>' +
        '<div class="stat-grid">' +
        '<div class="stat"><div class="num">' + totals.gyms + '</div><div class="lbl">' + esc(T('admin.totalGyms')) + '</div></div>' +
        '<div class="stat"><div class="num">' + esc(memberCountCell(totals.allUsageKnown, totals.members)) + '</div><div class="lbl">' + esc(T('admin.totalMembers')) + '</div></div>' +
        '<div class="stat"><div class="num">' + esc(feeAmountCell(totals.allUsageKnown, totals.feesPaise)) + '</div><div class="lbl">' + esc(T('admin.totalFees')) + '</div></div>' +
        '<div class="stat"><div class="num">' + totals.trialsEnding + '</div><div class="lbl">' + esc(T('admin.trialsEnding')) + '</div></div></div></div>' +

        '<div class="card"><h3>' + esc(T('admin.gyms')) + '</h3>' +
        '<button class="btn small" id="admin-new-gym" type="button">' + esc(T('adminNewGym')) + '</button>' +
        '<div class="table-wrap"><table class="data-table">' +
        '<thead><tr><th>' + esc(T('admin.gym')) + '</th><th>' + esc(T('admin.city')) + '</th><th>' + esc(T('admin.plan')) + '</th>' +
        '<th>' + esc(T('admin.trialStart')) + '</th><th>' + esc(T('admin.trialEnd')) + '</th><th>' + esc(T('admin.state')) + '</th>' +
        '<th>' + esc(T('adminPaidUntil')) + '</th>' +
        '<th>' + esc(T('admin.daysLeft')) + '</th><th>' + esc(T('admin.members')) + '</th><th>' + esc(T('admin.fees')) + '</th>' +
        '<th>' + esc(T('admin.lastActive')) + '</th><th></th></tr></thead><tbody>' + gymRows + '</tbody></table></div></div>' +

        '<div class="card"><h3>' + esc(T('adminPayDetails')) + '</h3><p class="muted">' + esc(T('adminPayDetailsNote')) + '</p>' +
        '<form id="admin-paydetails-form">' +
        '<label>' + esc(T('adminPayeeName')) + '</label><input name="payeeName" value="' + esc(payDet.payeeName) + '" autocomplete="off">' +
        '<label>' + esc(T('adminUpiId')) + '</label><input name="upiId" value="' + esc(payDet.upiId) + '" autocomplete="off">' +
        '<label>' + esc(T('adminBankAccountName')) + '</label><input name="bankAccountName" value="' + esc(payDet.bankAccountName) + '" autocomplete="off">' +
        '<label>' + esc(T('adminBankAccountNumber')) + '</label><input name="bankAccountNumber" value="' + esc(payDet.bankAccountNumber) + '" autocomplete="off" inputmode="numeric">' +
        '<label>' + esc(T('adminBankIfsc')) + '</label><input name="bankIfsc" value="' + esc(payDet.bankIfsc) + '" autocomplete="off">' +
        '<p class="small" data-paydetails-err style="color:#f87171;display:none"></p>' +
        '<button type="submit" class="btn primary">' + esc(T('save')) + '</button></form></div>' +

        '<div id="admin-newgym">' + newGymHtml() + '</div>' +

        '<div id="admin-manage"></div>' +

        '<div class="card"><h3>' + esc(T('admin.announce')) + '</h3><p class="muted">' + esc(T('admin.announceNote')) + '</p>' +
        '<div class="list">' + announceHtml + '</div>' +
        '<form id="admin-ann-form">' +
        '<label class="field"><span>मराठी</span><textarea name="mr" required></textarea></label>' +
        '<label class="field"><span>हिन्दी</span><textarea name="hi" required></textarea></label>' +
        '<label class="field"><span>English</span><textarea name="en" required></textarea></label>' +
        '<button type="submit" class="btn primary">' + esc(T('admin.announceAdd')) + '</button></form></div>' +

        '<div class="card"><h3>' + esc(T('admin.support')) + '</h3>' +
        rows.map(function (r) {
          var g = r.gym;
          var consent = g.supportConsent === true;
          return '<div class="list-row"><div><strong>' + esc(g.name || g.gymName || '') + '</strong><br>' +
            '<span class="muted">' + esc(consent ? T('admin.consentYes') : T('admin.consentNo')) + '</span></div>' +
            '<div class="row-actions">' +
            (consent
              ? '<button class="btn small" data-support="' + esc(g.id || '') + '">' + esc(T('admin.supportView')) + '</button>'
              : '<button class="btn small" data-consent="' + esc(g.id || '') + '">' + esc(T('admin.requestConsent')) + '</button>') +
            '</div></div>';
        }).join('') + '<div id="admin-support-view"></div></div>' +

        '<div class="card"><h3>' + esc(T('admin.activity')) + '</h3><div class="list">' + actHtml + '</div></div>';

      el.querySelectorAll('[data-manage]').forEach(function (b) {
        b.addEventListener('click', function () { showManage(b.getAttribute('data-manage'), rows); });
      });
      el.querySelectorAll('[data-ann-del]').forEach(function (b) {
        b.addEventListener('click', async function () {
          await announceStore.remove(b.getAttribute('data-ann-del'));
          render(true); // force fresh data — the list just changed
        });
      });
      el.querySelector('#admin-ann-form').addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var fd = new FormData(ev.target);
        await announceStore.save({
          text: { mr: String(fd.get('mr') || '').trim(), hi: String(fd.get('hi') || '').trim(), en: String(fd.get('en') || '').trim() },
          createdAt: new Date().toISOString()
        });
        toast(T('admin.saved'));
        render(true); // force fresh data — a new announcement was added
      });
      el.querySelectorAll('[data-consent]').forEach(function (b) {
        b.addEventListener('click', async function () {
          var id = b.getAttribute('data-consent');
          try { await callStore('requestSupportConsent', id); } catch (e) { /* note shown anyway */ }
          toast(T('admin.consentRequested'));
        });
      });
      el.querySelectorAll('[data-support]').forEach(function (b) {
        b.addEventListener('click', function () { showSupportView(b.getAttribute('data-support'), rows); });
      });
      // Payment details (business UPI ID + bank account): saved in this
      // browser; the pre-trial-end message reads them from here.
      var pdForm = el.querySelector('#admin-paydetails-form');
      if (pdForm) pdForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var fd = new FormData(pdForm);
        var det = {
          payeeName: String(fd.get('payeeName') || '').trim(),
          upiId: String(fd.get('upiId') || '').trim(),
          bankAccountName: String(fd.get('bankAccountName') || '').trim(),
          bankAccountNumber: String(fd.get('bankAccountNumber') || '').trim(),
          bankIfsc: String(fd.get('bankIfsc') || '').trim()
        };
        var v = validatePaymentDetails(det);
        var errP = pdForm.querySelector('[data-paydetails-err]');
        if (!v.ok) {
          if (errP) { errP.textContent = T(v.error); errP.style.display = ''; }
          return;
        }
        if (errP) { errP.textContent = ''; errP.style.display = 'none'; }
        savePaymentDetails(det);
        toast(T('adminPayDetailsSaved'));
        // If a Manage screen with the reminder message is open, the
        // message now has the new details.
        if (typeof refreshPayReminder === 'function') refreshPayReminder();
      });
      // New gym: button opens the form; the form and the success card wire
      // themselves up when render() rebuilds them (see newGymHtml).
      var newGymBtn = el.querySelector('#admin-new-gym');
      if (newGymBtn) newGymBtn.addEventListener('click', function () {
        newGymFormOpen = true; lastCreated = null; render();
        var host = document.getElementById('admin-newgym');
        if (host) host.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      var ngForm = el.querySelector('#admin-newgym-form');
      if (ngForm) {
        ngForm.addEventListener('submit', function (ev) { ev.preventDefault(); submitNewGym(ngForm); });
        var togglePw = ngForm.querySelector('#admin-toggle-pw');
        if (togglePw) togglePw.addEventListener('click', function () {
          var pw = ngForm.querySelector('[name="password"]');
          if (!pw) return;
          var show = pw.type === 'password';
          pw.type = show ? 'text' : 'password';
          togglePw.textContent = show ? T('adminHidePassword') : T('adminShowPassword');
        });
        var cancelBtn = ngForm.querySelector('#admin-newgym-cancel');
        if (cancelBtn) cancelBtn.addEventListener('click', function () { newGymFormOpen = false; render(); });
      }
      var copyIdBtn = el.querySelector('#admin-copy-gymid');
      if (copyIdBtn) copyIdBtn.addEventListener('click', function () { if (lastCreated) copyText(lastCreated.gymId, 'admin-newgym-id'); });
      var copyShareBtn = el.querySelector('#admin-copy-share');
      if (copyShareBtn) copyShareBtn.addEventListener('click', function () {
        var ta = document.getElementById('admin-share-text');
        copyText(ta ? ta.value : '', 'admin-share-text');
      });
      var closeCreatedBtn = el.querySelector('#admin-newgym-close');
      if (closeCreatedBtn) closeCreatedBtn.addEventListener('click', function () { lastCreated = null; render(); });
      return data;
    }

    // After a Manage-screen save, render(true) rebuilds the whole panel
    // and empties the Manage host — the view the user was working in is
    // gone, and the only confirmation is a 3-second toast. That is the
    // bug the live payment test found (3 Dec 2026): after Mark paid the
    // panel kept showing the old Trial state until the user navigated
    // away and back. Re-open the Manage view with the fresh rows so the
    // new state (paid-until, plan, trial) shows immediately, in place.
    // Returns true when the view was re-opened, false when the gym is
    // gone from the fresh data (e.g. just deleted) — then the refreshed
    // list alone is the confirmation. Never throws: a failed refresh
    // must not mask a save that already succeeded.
    async function refreshManage(gymId) {
      var data = null;
      try { data = await render(true); } catch (e) { data = null; }
      if (!data || !data.rows) return false;
      if (!manageRowFor(data.rows, gymId)) return false;
      try { await showManage(gymId, data.rows); } catch (e) { return false; }
      return true;
    }

    async function showManage(gymId, rows) {
      var host = document.getElementById('admin-manage');
      if (!host) return;
      var row = rows.find(function (r) { return String(r.gym.id) === String(gymId); });
      if (!row) return;
      var g = row.gym;
      var flags = await loadFeatures(gymId);
      var plan = (g.subscription && g.subscription.plan) || 'starter';
      var billing = (g.subscription && g.subscription.billing) || 'monthly';
      var isReadonly = row.state === 'read-only';

      // PLANS are lowercase keys (Store.setPlan validates them); the label
      // is capitalised for display. (The original 'Starter'/'Growth'/'Pro'
      // values were rejected by setPlan with UNKNOWN_PLAN.)
      var planOpts = PLANS.map(function (p) {
        var label = p.charAt(0).toUpperCase() + p.slice(1);
        return '<option value="' + p + '"' + (p === plan ? ' selected' : '') + '>' + label + '</option>';
      }).join('');
      var featHtml = FEATURES.map(function (f) {
        return '<label class="field check"><input type="checkbox" data-feature="' + f.key + '"' +
          (flags[f.key] !== false ? ' checked' : '') + '> ' + esc(T(f.label)) + '</label>';
      }).join('');

      // --- Payment (trial-end payment flow, 3 Dec 2026) ---
      var sub = g.subscription || {};
      var planNow = sub.plan && sub.plan !== 'trial' ? sub.plan : 'starter';
      var billingNow = sub.billing || 'monthly';
      var customNow = sub.customPricePaise != null ? String(Math.round(Number(sub.customPricePaise) / 100)) : '';
      var effFn = storeFn('effectivePricePaise');
      var effNow = effFn ? effFn({ plan: planNow, billing: billingNow, customPricePaise: sub.customPricePaise }) : null;
      var paidUntilCell = sub.paidUntil ? fmtDate(toMs(sub.paidUntil)) : '—';
      var lastPayParts = [];
      if (sub.lastPayment && sub.lastPayment.amountPaise) {
        lastPayParts.push(fmtINR(sub.lastPayment.amountPaise));
        lastPayParts.push(sub.lastPayment.method === 'bank' ? T('adminPayBank') : T('adminPayUpi'));
        if (sub.lastPayment.paidAt) lastPayParts.push(fmtDate(toMs(sub.lastPayment.paidAt)));
        if (sub.lastPayment.reference) lastPayParts.push(esc(sub.lastPayment.reference));
      }
      var lastPayCell = lastPayParts.length ? lastPayParts.join(' · ') : '—';
      var payPlanOpts = PLANS.map(function (p) {
        var label = p.charAt(0).toUpperCase() + p.slice(1);
        return '<option value="' + p + '"' + (p === planNow ? ' selected' : '') + '>' + label + '</option>';
      }).join('');
      // Pre-trial-end WhatsApp message: shown while the gym is not paid
      // (trial ending, or already read-only / grace) so the owner can
      // copy it and send it to the owner before the trial runs out.
      var reminderHtml = '';
      if (row.state !== 'active') {
        reminderHtml = '<h4>' + esc(T('adminPayMsgTitle')) + '</h4>' +
          '<textarea id="admin-pay-msg" readonly></textarea>' +
          '<button class="btn small" id="admin-copy-pay-msg" type="button">' + esc(T('adminCopy')) + '</button>';
      }

      host.innerHTML = '<div class="card"><h3>' + esc(g.name || g.gymName || '') + ' — ' + esc(g.city || '') + '</h3>' +
        '<form id="admin-plan-form"><div class="toolbar">' +
        '<label>' + esc(T('admin.plan')) + ' <select name="plan">' + planOpts + '</select></label>' +
        '<label>' + esc(T('admin.billing')) + ' <select name="billing">' +
        '<option value="monthly"' + (billing === 'monthly' ? ' selected' : '') + '>' + esc(T('admin.monthly')) + '</option>' +
        '<option value="yearly"' + (billing === 'yearly' ? ' selected' : '') + '>' + esc(T('admin.yearly')) + '</option></select></label>' +
        '<button type="submit" class="btn primary">' + esc(T('admin.setPlan')) + '</button></div></form>' +
        '<p class="muted">' + esc(T('admin.extendNote')) + '</p>' +
        '<div class="toolbar"><button class="btn" id="admin-extend">' + esc(T('admin.extendTrial')) + '</button> ' +
        '<button class="btn" id="admin-readonly">' + esc(isReadonly ? T('admin.removeReadonly') : T('admin.setReadonly')) + '</button></div>' +
        '<h4>' + esc(T('adminPayTitle')) + '</h4>' +
        '<div class="stat-row"><span>' + esc(T('adminPaidUntil')) + '</span><span>' + esc(paidUntilCell) + '</span></div>' +
        '<div class="stat-row"><span>' + esc(T('adminLastPayment')) + '</span><span>' + lastPayCell + '</span></div>' +
        '<form id="admin-pay-form">' +
        '<div class="toolbar">' +
        '<label>' + esc(T('admin.plan')) + ' <select name="plan">' + payPlanOpts + '</select></label>' +
        '<label>' + esc(T('admin.billing')) + ' <select name="billing">' +
        '<option value="monthly"' + (billingNow === 'monthly' ? ' selected' : '') + '>' + esc(T('admin.monthly')) + '</option>' +
        '<option value="yearly"' + (billingNow === 'yearly' ? ' selected' : '') + '>' + esc(T('admin.yearly')) + '</option></select></label>' +
        '</div>' +
        '<label>' + esc(T('adminPayCustomPrice')) + '</label><input name="customPrice" inputmode="decimal" value="' + esc(customNow) + '" autocomplete="off">' +
        '<p class="muted">' + esc(T('adminPayCustomHint')) + '</p>' +
        '<label>' + esc(T('adminPayAmount')) + '</label><input name="amount" inputmode="decimal" required value="' + (effNow != null ? esc(String(Math.round(effNow / 100))) : '') + '" autocomplete="off">' +
        '<label>' + esc(T('adminPayMethod')) + '</label>' +
        '<label class="field check"><input type="radio" name="method" value="upi" checked> ' + esc(T('adminPayUpi')) + '</label>' +
        '<label class="field check"><input type="radio" name="method" value="bank"> ' + esc(T('adminPayBank')) + '</label>' +
        '<label>' + esc(T('adminPayReference')) + '</label><input name="reference" autocomplete="off">' +
        '<label>' + esc(T('adminPayDate')) + '</label><input name="paidDate" type="date" value="' + esc(todayDateInput(Date.now())) + '">' +
        '<p class="small" data-pay-err style="color:#f87171;display:none"></p>' +
        '<button type="submit" class="btn primary">' + esc(T('adminMarkPaid')) + '</button></form>' +
        reminderHtml +
        '<h4>' + esc(T('admin.features')) + '</h4><p class="muted">' + esc(T('admin.featuresNote')) + '</p>' +
        '<div class="feature-grid">' + featHtml + '</div>' +
        // Delete gym (Super Admin panel, 3 Dec 2026): two steps — this
        // button only OPENS the confirm block below; nothing is deleted
        // until "Yes, delete the gym" is tapped. The Manage screen is
        // PIN-gated Super Admin only, and firestore.rules allows the
        // delete for Super Admin only.
        '<h4>' + esc(T('adminDeleteGymTitle')) + '</h4>' +
        '<p class="muted">' + esc(T('adminDeleteGymNote')) + '</p>' +
        '<button class="btn danger" id="admin-delete-gym" type="button">' + esc(T('adminDeleteGym')) + '</button>' +
        '<div id="admin-delete-confirm" style="display:none"></div></div>';

      host.querySelector('#admin-plan-form').addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var fd = new FormData(ev.target);
        try {
          await callStore('setPlan', gymId, fd.get('plan'), fd.get('billing'));
          toast(T('admin.planDone'));
          await refreshManage(gymId); // re-open Manage with the fresh data
        } catch (err) { toast(T('admin.storeMissing')); }
      });
      host.querySelector('#admin-extend').addEventListener('click', async function () {
        try {
          await callStore('extendTrial', gymId);
          toast(T('admin.extendDone'));
          await refreshManage(gymId); // re-open Manage with the fresh data
        } catch (err) {
          // Surface the usage-gate error honestly — do not pretend it worked.
          toast(T('admin.extendBlocked'));
        }
      });
      host.querySelector('#admin-readonly').addEventListener('click', async function () {
        var fn = storeFn('setReadOnly') || storeFn('setGymReadOnly');
        if (!fn) { toast(T('admin.storeMissing')); return; }
        try {
          await fn(gymId, !isReadonly);
          toast(T('admin.readonlyDone'));
          await refreshManage(gymId); // re-open Manage with the fresh data
        } catch (err) { toast(T('admin.storeMissing')); }
      });
      host.querySelectorAll('[data-feature]').forEach(function (cb) {
        cb.addEventListener('change', async function () {
          var key = cb.getAttribute('data-feature');
          try {
            await callStore('setFeature', gymId, key, cb.checked);
            featureCache[gymId] = featureCache[gymId] || {};
            featureCache[gymId][key] = cb.checked;
          } catch (err) {
            cb.checked = !cb.checked;
            toast(T('admin.storeMissing'));
          }
        });
      });
      // --- Payment form + reminder (trial-end payment flow) ---
      var payForm = host.querySelector('#admin-pay-form');
      var refreshReminder = function () {
        var ta = host.querySelector('#admin-pay-msg');
        if (!ta) return;
        var planSel = planNow, billingSel = billingNow;
        var customSel = sub.customPricePaise != null ? Number(sub.customPricePaise) : null;
        var amtSel = null;
        if (payForm) {
          var fd = new FormData(payForm);
          planSel = String(fd.get('plan') || planNow);
          billingSel = String(fd.get('billing') || billingNow);
          if (String(fd.get('customPrice') || '').trim()) customSel = parseRupeesToPaise(fd.get('customPrice'));
          amtSel = parseRupeesToPaise(fd.get('amount'));
        }
        var fn = storeFn('effectivePricePaise');
        var eff = amtSel != null ? amtSel : (fn ? fn({ plan: planSel, billing: billingSel, customPricePaise: customSel }) : null);
        ta.value = buildPaymentReminderText({
          gymName: g.name || g.gymName || '',
          amountPaise: eff,
          trialEndMs: toMs(r.trialEnd),
          details: readPaymentDetails(),
          contactEmail: 'utsahgym@gmail.com'
        }, T);
      };
      refreshPayReminder = refreshReminder;
      if (payForm) {
        var recomputeAmount = function () {
          var fd = new FormData(payForm);
          var planSel = String(fd.get('plan') || planNow);
          var billingSel = String(fd.get('billing') || billingNow);
          var customSel = String(fd.get('customPrice') || '').trim() ? parseRupeesToPaise(fd.get('customPrice')) : null;
          var fn = storeFn('effectivePricePaise');
          if (!fn) return;
          var eff = fn({ plan: planSel, billing: billingSel, customPricePaise: customSel });
          var amt = payForm.querySelector('[name="amount"]');
          if (amt && eff != null) amt.value = String(Math.round(eff / 100));
        };
        ['plan', 'billing', 'customPrice'].forEach(function (n) {
          var inp = payForm.querySelector('[name="' + n + '"]');
          if (inp) inp.addEventListener('change', function () { recomputeAmount(); refreshReminder(); });
        });
        payForm.addEventListener('submit', async function (ev) {
          ev.preventDefault();
          var fd = new FormData(payForm);
          var errP = payForm.querySelector('[data-pay-err]');
          var showErr = function (key) { if (errP) { errP.textContent = key ? T(key) : ''; errP.style.display = key ? '' : 'none'; } };
          var customPaise = parseRupeesToPaise(fd.get('customPrice'));
          if (String(fd.get('customPrice') || '').trim() && customPaise == null) { showErr('adminPayInvalidPrice'); return; }
          var amountPaise = parseRupeesToPaise(fd.get('amount'));
          if (amountPaise == null) { showErr('adminPayInvalidAmount'); return; }
          var paidAtMs = dateInputToMs(fd.get('paidDate'));
          if (paidAtMs == null) paidAtMs = Date.now();
          var submitBtn = payForm.querySelector('[type="submit"]');
          if (submitBtn) submitBtn.disabled = true;
          try {
            // Custom price first, so the payment record matches the
            // price on the gym; then the payment itself.
            var setCustom = storeFn('setCustomPrice');
            if (setCustom) await setCustom(gymId, customPaise);
            var markPaid = storeFn('markPaid');
            if (!markPaid) throw new Error('Store.markPaid unavailable');
            await markPaid(gymId, {
              plan: String(fd.get('plan') || planNow),
              billing: String(fd.get('billing') || billingNow),
              amountPaise: amountPaise,
              method: String(fd.get('method') || 'upi'),
              reference: String(fd.get('reference') || ''),
              paidAtMs: paidAtMs
            });
            showErr(null);
            toast(T('adminPayDone'));
            await refreshManage(gymId); // re-open Manage — paid-until + last payment show at once
          } catch (err) {
            toast(T('admin.storeMissing'));
            if (submitBtn) submitBtn.disabled = false;
          }
        });
      }
      var copyMsgBtn = host.querySelector('#admin-copy-pay-msg');
      if (copyMsgBtn) copyMsgBtn.addEventListener('click', function () {
        var ta = document.getElementById('admin-pay-msg');
        copyText(ta ? ta.value : '', 'admin-pay-msg');
      });
      // --- Delete gym (two-step confirm; see the section above) ---
      var delBtn = host.querySelector('#admin-delete-gym');
      var delConfirm = host.querySelector('#admin-delete-confirm');
      if (delBtn && delConfirm) {
        delBtn.addEventListener('click', function () {
          delConfirm.innerHTML =
            '<p>' + esc(buildDeleteGymText({ gymName: g.name || g.gymName || '' }, T)).replace(/\n/g, '<br>') + '</p>' +
            '<div class="toolbar"><button class="btn danger" id="admin-delete-confirm-yes" type="button">' + esc(T('adminDeleteGymYes')) + '</button> ' +
            '<button class="btn" id="admin-delete-confirm-no" type="button">' + esc(T('cancel')) + '</button></div>';
          delConfirm.style.display = '';
          var yesBtn = delConfirm.querySelector('#admin-delete-confirm-yes');
          var noBtn = delConfirm.querySelector('#admin-delete-confirm-no');
          if (noBtn) noBtn.addEventListener('click', function () { delConfirm.style.display = 'none'; delConfirm.innerHTML = ''; });
          if (yesBtn) yesBtn.addEventListener('click', async function () {
            yesBtn.disabled = true;
            try {
              await callStore('deleteGym', gymId);
              toast(T('adminDeleteGymDone'));
              await refreshManage(gymId); // list refreshes; no Manage to re-open
            } catch (err) {
              toast(T('adminDeleteGymFailed'));
              yesBtn.disabled = false;
            }
          });
        });
      }
      refreshReminder();
      host.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    async function showSupportView(gymId, rows) {
      var host = document.getElementById('admin-support-view');
      if (!host) return;
      var row = rows.find(function (r) { return String(r.gym.id) === String(gymId); });
      if (!row) return;
      var g = row.gym;
      if (g.supportConsent !== true) {
        host.innerHTML = '<p class="notice">' + esc(T('admin.consentDenied')) + '</p>';
        return;
      }
      // Consent given — but the Firestore rules enforce this too; the data
      // call below will fail closed if consent was withdrawn.
      var data = null;
      try {
        var fn = storeFn('getGymData') || storeFn('getGymSupportData');
        if (!fn) throw new Error('Store.getGymData unavailable');
        data = await fn(gymId);
      } catch (e) {
        host.innerHTML = '<p class="notice">' + esc(T('admin.storeMissing')) + '</p>';
        return;
      }
      var u = row.usage || {};
      host.innerHTML = '<div class="card"><h4>' + esc(g.name || g.gymName || '') + ' — ' + esc(T('admin.supportView')) + '</h4>' +
        '<div class="stat-row"><span>' + esc(T('admin.plan')) + '</span><span>' + esc((g.subscription && g.subscription.plan) ? g.subscription.plan.charAt(0).toUpperCase() + g.subscription.plan.slice(1) : '—') + '</span></div>' +
        '<div class="stat-row"><span>' + esc(T('admin.state')) + '</span><span>' + esc(stateLabel(row.state)) + '</span></div>' +
        '<div class="stat-row"><span>' + esc(T('admin.members')) + '</span><span>' + esc(memberCountCell(row.usage != null, row.members)) + '</span></div>' +
        '<div class="stat-row"><span>' + esc(T('admin.fees')) + '</span><span>' + esc(feeAmountCell(row.usage != null, row.fees)) + '</span></div>' +
        '<div class="stat-row"><span>' + esc(T('admin.lastActive')) + '</span><span>' + esc(fmtDateTime(row.lastActive)) + '</span></div>' +
        (data && data.summary ? '<p>' + esc(data.summary) + '</p>' : '') +
        '<p class="muted">' + esc(T('admin.consentYes')) + '</p></div>';
    }

    window.Admin = {
      render: render, showManage: showManage, showSupportView: showSupportView,
      featureEnabled: featureEnabled, loadFeatures: loadFeatures,
      features: FEATURES, _pure: pure, _announceStore: announceStore
    };
    window.Screens = window.Screens || {};
    window.Screens.admin = function () { render(); };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = pure;
  }
})();
