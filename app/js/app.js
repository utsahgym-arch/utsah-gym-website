/* Utsah Gym Live App — shell / dispatcher
 * window.App: showScreen(name), download(filename, text), toast(msg),
 *   store(name, args, fallback), storeAsync(name, args, fallback),
 *   getGym(), resolveGymId(), setGymId(id), trialState(gym), isReadOnly(gym),
 *   isDemo(), boot().
 * window.Screens: registry. Core screens register themselves (home/settings/
 * login/linkgym here; members/fees/attendance/money in members.js; website
 * in website.js). Worker C registers crm/gst/admin. showScreen() is GUARDED:
 * it only calls a screen if window.Screens[name] exists.
 *
 * FIREBASE / STORE CONTRACT (Worker A, app/js/firebase.js + store.js):
 * ES modules + importmap. index.html imports { Auth, Store } from
 * './js/firebase.js' in a module bridge and exposes them as window.Auth /
 * window.Store for these classic-script modules (and Worker C's).
 * There are NO window globals from firebase.js itself.
 * EVERY Store function takes gymId FIRST: Store.getGym(gymId),
 * Store.listMembers(gymId, opts), Store.collectFee(gymId, input), etc.
 * Auth: signInOwner(email, password), signOut(), current() -> user|null,
 * onChange(cb), isSuperAdmin(uid) -> Promise<boolean> (async, takes uid).
 * isReadOnly/trialState are Store methods taking the gym object.
 *
 * GYM RESOLUTION — Store.getGymForOwner(uid) (added in integration; a
 * where(ownerUid == uid) query) is tried first, then Store.listGyms()
 * filtered by ownerUid === signed-in uid. Resolution order:
 *   1. localStorage 'utsah-gym-id' (cached from a previous session), then
 *   2. getGymForOwner(uid), then listGyms() ownerUid match,
 *   3. otherwise the owner pastes the gym ID once on the link-gym screen
 *      (the ID comes from whoever created the gym account) and it is cached.
 * If resolution fails, the app shows the link-gym screen instead of home.
 * (The firestore.rules gym list rule allows an owner to list only their
 * own doc, so both query paths work for plain owners.)
 */
(function (global) {
  'use strict';

  var Screens = global.Screens || {};
  global.Screens = Screens;

  var GYM_ID_KEY = 'utsah-gym-id';

  function t(k) { return (global.I18N ? global.I18N.t(k) : k); }
  function fmtINR(p) { return global.I18N ? global.I18N.fmtINR(p) : ('Rs. ' + (Number(p || 0) / 100)); }
  function fmtDate(d) { return global.I18N ? global.I18N.fmtDate(d) : String(d || ''); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toMs(v) {
    if (v == null) return null;
    if (typeof v === 'number') return v;
    if (typeof v === 'object' && typeof v.toMillis === 'function') return v.toMillis();
    var m = new Date(v).getTime();
    return isNaN(m) ? null : m;
  }

  /* App theme (round 2): light/dark, persisted in localStorage, applied
   * to the whole app via <html data-theme="..."> (see app.css). Default
   * is DARK — that is the app's current look, so nothing changes for
   * existing users until they pick Light in Settings. Brand colours
   * (orange) are untouched; only surface/text colours switch. */
  var THEME_KEY = 'utsah-gym-theme';
  function getTheme() {
    try {
      var saved = global.localStorage && global.localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (e) {}
    return 'dark';
  }
  function applyTheme() {
    if (!global.document || !global.document.documentElement) return;
    global.document.documentElement.setAttribute('data-theme', getTheme());
  }
  function setTheme(next) {
    if (next !== 'light' && next !== 'dark') return false;
    try { if (global.localStorage) global.localStorage.setItem(THEME_KEY, next); } catch (e) {}
    applyTheme();
    return true;
  }
  applyTheme();

  var missingStoreFns = [];
  function noteMissing(name) {
    if (missingStoreFns.indexOf(name) === -1) missingStoreFns.push(name);
    if (global.console) global.console.warn('[Utsah] Store.' + name + ' not available');
  }

  /* store(name, args, fallback): sync call, guarded. Returns fallback when
   * Store or the function is missing, or when the call throws or is async. */
  function store(name, args, fallback) {
    var S = global.Store;
    if (!S || typeof S[name] !== 'function') { noteMissing(name); return fallback; }
    try {
      var r = S[name].apply(S, args || []);
      if (r && typeof r.then === 'function') return fallback; // async: use storeAsync
      return (r === undefined ? fallback : r);
    } catch (e) { noteMissing(name); return fallback; }
  }

  /* storeAsync(name, args, fallback): always returns a Promise.
   * Demo mode: the real Store needs a signed-in owner and there is no
   * 'demo-gym' doc in Firestore, so settings read/write go to Demo's
   * in-memory settings instead. Without this the Settings save fails
   * silently in demo (the catch below swallows it) while the screen
   * still shows "saved" — live bug, 3 Dec 2026. */
  function storeAsync(name, args, fallback) {
    if (demoMode) {
      if (name === 'getSettings') {
        var D = global.Demo;
        if (D && typeof D.getSettings === 'function') {
          try { return Promise.resolve(D.getSettings() || {}); } catch (e) { return Promise.resolve({}); }
        }
        return Promise.resolve({});
      }
      if (name === 'saveSettings') {
        var D2 = global.Demo;
        if (D2 && typeof D2.saveSettings === 'function') {
          try { D2.saveSettings((args && args[1]) || {}); } catch (e) {}
        }
        return Promise.resolve(true);
      }
      if (name === 'updateGym') {
        var g = (global.Demo && typeof global.Demo.sampleGym === 'function') ? global.Demo.sampleGym() : null;
        if (g) Object.assign(g, (args && args[1]) || {});
        return Promise.resolve(true);
      }
    }
    var S = global.Store;
    if (!S || typeof S[name] !== 'function') { noteMissing(name); return Promise.resolve(fallback); }
    try {
      return Promise.resolve(S[name].apply(S, args || [])).catch(function (e) {
        if (global.console) global.console.warn('[Utsah] Store.' + name + ' failed', e && e.message);
        return fallback;
      });
    } catch (e) { noteMissing(name); return Promise.resolve(fallback); }
  }

  var demoMode = false;
  var currentGym = null; // cached gym object for this session
  var cachedGymId = null;
  try { cachedGymId = global.localStorage && global.localStorage.getItem(GYM_ID_KEY); } catch (e) {}

  function isDemo() { return demoMode; }
  function setDemo(v) { demoMode = !!v; }

  function setGymId(id) {
    cachedGymId = id || null;
    currentGym = null;
    try {
      if (global.localStorage) {
        if (id) global.localStorage.setItem(GYM_ID_KEY, id);
        else global.localStorage.removeItem(GYM_ID_KEY);
      }
    } catch (e) {}
  }

  function currentUser() {
    try {
      if (global.Auth && typeof global.Auth.current === 'function') return global.Auth.current();
    } catch (e) {}
    return null;
  }

  /* resolveGymId(): cached id -> getGymForOwner(uid) -> listGyms ownerUid
   * match -> null. getGymForOwner is the direct query (ownerUid == uid);
   * listGyms is the fallback for a Store without it. */
  function resolveGymId() {
    if (cachedGymId) return Promise.resolve(cachedGymId);
    var user = currentUser();
    if (!user) return Promise.resolve(null);
    return storeAsync('getGymForOwner', [user.uid], null).then(function (g) {
      if (g && g.id) { setGymId(g.id); return g.id; }
      return storeAsync('listGyms', [], []).then(function (gyms) {
        var mine = (gyms || []).find(function (x) { return x && x.ownerUid === user.uid; });
        if (mine && mine.id) { setGymId(mine.id); return mine.id; }
        return null;
      });
    });
  }

  /* Load the gym's feature flags once per gym id (Admin.loadFeatures),
   * then refresh the nav so switched-off sections hide. Defensive:
   * Admin may not be loaded yet, or the Store may lack the function. */
  var flagsLoadedFor = null;
  function loadFeatureFlags() {
    if (!global.Admin || typeof global.Admin.loadFeatures !== 'function') return;
    resolveGymId().then(function (id) {
      if (!id || flagsLoadedFor === id) return;
      flagsLoadedFor = id;
      Promise.resolve(global.Admin.loadFeatures(id)).then(function () {
        refreshNav(currentScreen);
      }).catch(function () { flagsLoadedFor = null; });
    }).catch(function () {});
  }

  /* getGym(): demo gym in demo mode, else the resolved owner gym. */
  function getGym() {
    if (demoMode && global.Demo) return Promise.resolve(global.Demo.sampleGym());
    if (currentGym) return Promise.resolve(currentGym);
    return resolveGymId().then(function (id) {
      if (!id) return null;
      return storeAsync('getGym', [id], null).then(function (g) {
        if (g) { currentGym = g; if (!g.id) g.id = id; }
        return g;
      });
    });
  }

  /* trialState(gym): Store.trialState when available, else a local
   * derivation from subscription.status + trialEnd (Timestamp or ms).
   * The local path mirrors Store's paid grace window: status 'active'
   * with a paidUntil gets 7 days of grace past paidUntil, then
   * read-only (7 * 86400000 mirrors Store.PAID_GRACE_DAYS — keep in sync).
   * No paidUntil means active indefinitely, as Store does. */
  function trialState(gym) {
    if (!gym) return { state: 'read-only', daysLeft: 0, trialEnd: null };
    var r = store('trialState', [gym], null);
    if (r) return r;
    var sub = gym.subscription || {};
    var end = toMs(gym.trialEnd);
    var daysLeft = end == null ? 0 : Math.max(0, Math.ceil((end - Date.now()) / 86400000));
    if (sub.status === 'active') {
      var paidUntil = toMs(sub.paidUntil);
      if (paidUntil != null) {
        var now = Date.now();
        var graceEnd = paidUntil + 7 * 86400000;
        if (now > graceEnd) return { state: 'read-only', daysLeft: 0, trialEnd: end };
        if (now > paidUntil) return { state: 'grace', daysLeft: Math.max(0, Math.ceil((graceEnd - now) / 86400000)), trialEnd: end };
      }
      return { state: 'active', daysLeft: Infinity, trialEnd: end };
    }
    if (sub.status === 'read-only') return { state: 'read-only', daysLeft: 0, trialEnd: end };
    if (end != null && Date.now() > end) return { state: 'read-only', daysLeft: 0, trialEnd: end };
    return { state: sub.status || 'trial', daysLeft: daysLeft, trialEnd: end };
  }

  function isReadOnly(gym) {
    if (!gym) return false;
    var r = store('isReadOnly', [gym], null);
    if (r !== null && r !== undefined) return !!r;
    return trialState(gym).state === 'read-only';
  }

  function toast(msg) {
    var el = global.document && global.document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    global.setTimeout(function () { el.style.display = 'none'; }, 3000);
  }

  /* download(filename, text): Worker C uses this for CSV/PDF exports. */
  function download(filename, text) {
    try {
      var blob = new global.Blob([text], { type: 'text/plain;charset=utf-8' });
      var url = global.URL.createObjectURL(blob);
      var a = global.document.createElement('a');
      a.href = url;
      a.download = filename;
      global.document.body.appendChild(a);
      a.click();
      global.setTimeout(function () { global.URL.revokeObjectURL(url); a.remove(); }, 500);
      return true;
    } catch (e) { return false; }
  }

  function downloadBlob(filename, blob) {
    try {
      var url = global.URL.createObjectURL(blob);
      var a = global.document.createElement('a');
      a.href = url; a.download = filename;
      global.document.body.appendChild(a); a.click();
      global.setTimeout(function () { global.URL.revokeObjectURL(url); a.remove(); }, 500);
      return true;
    } catch (e) { return false; }
  }

  /* ---------- banners ---------- */
  function renderBanners(gym) {
    var box = global.document.getElementById('banners');
    if (!box) return;
    var html = '';
    if (demoMode) {
      html += '<div class="banner demo">' + esc(t('demoBanner')) +
        ' <button type="button" class="btn small secondary" id="exitDemoBtn">' + esc(t('exitDemo')) + '</button></div>';
    }
    if (gym && isReadOnly(gym)) {
      // Trial ended and unpaid: show what is due and whom to contact.
      // The amount is the gym's effective price (custom price wins);
      // when there is no price yet (trial plan, nothing set), only the
      // contact shows — never an invented amount. No UPI ID here; it
      // lives in the Super Admin's WhatsApp reminder message.
      var due = store('effectivePricePaise', [gym.subscription || {}], null);
      var bannerText = t('readOnlyBanner');
      if (typeof due === 'number' && due > 0) {
        bannerText += ' ' + t('readOnlyBannerDue') + ': ' + fmtINR(due) + '.';
      }
      bannerText += ' ' + t('readOnlyBannerContact') + ' utsahgym@gmail.com.';
      html += '<div class="banner readonly">' + esc(bannerText) + '</div>';
    } else if (gym) {
      // Paid grace window (paidUntil passed, within 7 days): the app
      // still works, but warn that payment is due — amount, grace days
      // left, and whom to contact. No UPI ID here either.
      var ts = trialState(gym);
      if (ts && ts.state === 'grace') {
        var dueG = store('effectivePricePaise', [gym.subscription || {}], null);
        var graceText = t('graceBanner');
        if (typeof dueG === 'number' && dueG > 0) {
          graceText += ' ' + t('readOnlyBannerDue') + ': ' + fmtINR(dueG) + '.';
        }
        if (typeof ts.daysLeft === 'number') {
          graceText += ' ' + t('graceBannerDays') + ': ' + ts.daysLeft + ' ' + t('days') + '.';
        }
        graceText += ' ' + t('readOnlyBannerContact') + ' utsahgym@gmail.com.';
        html += '<div class="banner grace">' + esc(graceText) + '</div>';
      }
    }
    box.innerHTML = html;
    var ex = global.document.getElementById('exitDemoBtn');
    if (ex) ex.addEventListener('click', function () { if (global.Demo) global.Demo.exit(); });
  }

  /* ---------- nav ---------- */
  var superAdmin = false;
  function checkSuperAdmin() {
    var user = currentUser();
    if (!user || !global.Auth || typeof global.Auth.isSuperAdmin !== 'function') {
      superAdmin = false;
      refreshNav(currentScreen);
      return Promise.resolve(false);
    }
    return Promise.resolve(global.Auth.isSuperAdmin(user.uid)).then(function (ok) {
      superAdmin = !!ok;
      refreshNav(currentScreen);
      return superAdmin;
    }).catch(function () { superAdmin = false; refreshNav(currentScreen); return false; });
  }

  /* Feature gating (integration): Admin.features maps each switch to the
   * nav section it gates (nav name). A section hides only when its flag
   * is explicitly false — featureEnabled() returns true until the flags
   * load, so nothing vanishes before the data arrives. Only 'gst' has a
   * Phase 1 nav item today; the rest gate Phase 2 screens when they
   * arrive. 'members' is deliberately NOT gated (memberApp is the Phase 2
   * member app, not the core members screen). */
  function featureForNav(screenName) {
    if (!global.Admin || !global.Admin.features) return null;
    var found = null;
    global.Admin.features.forEach(function (f) {
      if (f && f.nav === screenName) found = f.key;
    });
    return found;
  }
  function refreshNav(active) {
    var btns = global.document.querySelectorAll('#bottomNav [data-screen]');
    btns.forEach(function (b) {
      var name = b.getAttribute('data-screen');
      b.classList.toggle('active', name === active);
      if (name === 'admin') b.classList.toggle('hidden', !superAdmin);
      var feat = featureForNav(name);
      if (feat && global.Admin && typeof global.Admin.featureEnabled === 'function') {
        var show = true;
        try { show = global.Admin.featureEnabled(cachedGymId, feat); } catch (e) { show = true; }
        b.classList.toggle('hidden', !show);
      }
    });
    // Nav labels through i18n (no hard-coded strings in HTML).
    global.document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    // Language switcher active state.
    var lang = global.I18N ? global.I18N.getLang() : 'mr';
    global.document.querySelectorAll('.lang-switch [data-lang]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-lang') === lang);
    });
    var top = global.document.getElementById('gymNameTop');
    if (top) getGym().then(function (g) { top.textContent = g ? (g.name || '') : ''; });
  }

  /* ---------- screens ---------- */
  var currentScreen = 'login';

  function showScreen(name) {
    currentScreen = name || 'home';
    var screenEl = global.document.getElementById('screen');
    if (!screenEl) return;
    var fn = Screens[currentScreen];
    if (typeof fn !== 'function') {
      // Guarded: Worker C screens (crm/gst/admin) may not be registered yet.
      screenEl.innerHTML = '<h1>' + esc(t('screenMissing')) + '</h1><p class="muted">' + esc(t('storeNotReady')) + '</p>';
      refreshNav(currentScreen);
      return;
    }
    var out = fn(screenEl);
    if (out && typeof out.then === 'function') {
      out.catch(function () {
        screenEl.innerHTML = '<h1>' + esc(t('error')) + '</h1>';
      });
    }
    refreshNav(currentScreen);
    if (global.window) global.window.scrollTo(0, 0);
  }

  function rerender() { showScreen(currentScreen); }

  /* ---------- login screen ---------- */
  Screens.login = function (el) {
    el.innerHTML =
      '<h1>' + esc(t('loginTitle')) + '</h1>' +
      '<p class="muted">' + esc(t('loginSubtitle')) + '</p>' +
      '<form id="loginForm">' +
      '<label for="loginEmail">' + esc(t('email')) + '</label>' +
      '<input id="loginEmail" type="email" required autocomplete="email" placeholder="utsahgym@gmail.com">' +
      '<label for="loginPass">' + esc(t('password')) + '</label>' +
      '<input id="loginPass" type="password" required autocomplete="current-password">' +
      '<button class="btn" type="submit">' + esc(t('signIn')) + '</button>' +
      '</form>' +
      '<p id="loginErr" class="small" style="color:#fca5a5"></p>' +
      '<button class="btn secondary" id="demoBtn" type="button">' + esc(t('tryDemo')) + '</button>' +
      '<p class="small muted">' + esc(t('demoNote')) + '</p>';
    var form = el.querySelector('#loginForm');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = el.querySelector('#loginEmail').value.trim();
      var pass = el.querySelector('#loginPass').value;
      if (!global.Auth || typeof global.Auth.signInOwner !== 'function') {
        el.querySelector('#loginErr').textContent = t('storeNotReady');
        return;
      }
      Promise.resolve(global.Auth.signInOwner(email, pass)).then(function () {
        currentGym = null;
        return getGym();
      }).then(function (g) {
        checkSuperAdmin();
        loadFeatureFlags();
        showScreen(g ? 'home' : 'linkgym');
      }).catch(function () {
        el.querySelector('#loginErr').textContent = t('invalidCreds');
      });
    });
    el.querySelector('#demoBtn').addEventListener('click', function () {
      if (global.Demo) global.Demo.enter();
    });
  };

  /* ---------- link-gym screen (signed in, no gym resolved) ---------- */
  Screens.linkgym = function (el) {
    el.innerHTML =
      '<h1>' + esc(t('linkGym')) + '</h1>' +
      '<p class="muted">' + esc(t('linkGymHint')) + '</p>' +
      '<form id="linkForm">' +
      '<label for="linkGymId">' + esc(t('gymIdLabel')) + '</label>' +
      '<input id="linkGymId" required autocomplete="off">' +
      '<button class="btn" type="submit">' + esc(t('save')) + '</button>' +
      '</form><p id="linkMsg" class="small"></p>' +
      '<button class="btn secondary" id="linkLogout" type="button">' + esc(t('signOut')) + '</button>';
    el.querySelector('#linkForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var id = el.querySelector('#linkGymId').value.trim();
      if (!id) return;
      storeAsync('getGym', [id], null).then(function (g) {
        if (!g) { el.querySelector('#linkMsg').textContent = t('noGymFound'); return; }
        setGymId(id);
        currentGym = g;
        toast(t('gymLinked'));
        checkSuperAdmin();
        showScreen('home');
      });
    });
    el.querySelector('#linkLogout').addEventListener('click', function () {
      if (global.Auth && typeof global.Auth.signOut === 'function') {
        Promise.resolve(global.Auth.signOut()).then(function () { setGymId(null); showScreen('login'); });
      } else { showScreen('login'); }
    });
  };

  /* ---------- home screen ---------- */
  Screens.home = function (el) {
    el.innerHTML = '<h1>' + esc(t('homeTitle')) + '</h1><p class="muted">' + esc(t('loading')) + '</p>';
    return getGym().then(function (gym) {
      if (!gym) { showScreen('linkgym'); return; }
      renderBanners(gym);
      var gymId = gym.id;
      var lists;
      if (demoMode && global.Demo) {
        // Demo: in-memory sample lists only — never touch real Firestore.
        var dMembers = global.Demo.list('members');
        var dPayments = global.Demo.list('payments');
        var dAtt = global.Demo.list('attendance');
        lists = Promise.resolve([
          dMembers,
          global.Demo.list('plans'),
          dPayments,
          dMembers.filter(function (m) { return (Number(m.duePaise) || 0) > 0; }),
          dAtt.filter(function (a) { return a.checkInAt && !a.checkOutAt; }),
          dAtt,
          global.Demo.list('enquiries'),
          global.Demo.list('expenses')
        ]);
      } else {
        lists = Promise.all([
          storeAsync('listMembers', [gymId], []),
          storeAsync('listPlans', [gymId], []),
          storeAsync('listPayments', [gymId], []),
          storeAsync('listDues', [gymId], []),
          storeAsync('listInsideNow', [gymId], []),
          storeAsync('listAttendance', [gymId], []),
          storeAsync('listEnquiries', [gymId, 'today'], []),
          storeAsync('listExpenses', [gymId], [])
        ]);
      }
      return lists.then(function (res) {
        var members = res[0] || [], plans = res[1] || [], payments = res[2] || [],
          dues = res[3] || [], inside = res[4] || [], att = res[5] || [], enqs = res[6] || [],
          expenses = res[7] || [];
        var planById = {};
        plans.forEach(function (p) { planById[p.id] = p; });
        function planNameOf(m) {
          if (m.planName) return m.planName;
          if (m.planId && planById[m.planId]) return planById[m.planId].name;
          return m.plan || '';
        }
        var todayStr = fmtDate(new Date());
        function createdDay(p) { return fmtDate(p.createdAt); }
        var paid = payments.filter(function (p) { return p.status !== 'cancelled'; });
        var paidToday = paid.filter(function (p) { return createdDay(p) === todayStr; })
          .reduce(function (s, p) { return s + (Number(p.paidPaise) || 0); }, 0);
        var dueTotal = dues.reduce(function (s, m) { return s + (Number(m.duePaise) || 0); }, 0);
        var attToday = att.filter(function (a) { return fmtDate(a.checkInAt) === todayStr; }).length;
        var expiring = members.filter(function (m) { return m.status === 'expiring'; });
        var active = members.filter(function (m) { return m.status === 'active' || m.status === 'due' || m.status === 'expiring'; }).length;
        var settings = null;
        var settingsP = demoMode
          ? Promise.resolve(null)
          : storeAsync('getSettings', [gymId], null);
        return settingsP.then(function (s) {
          settings = s || {};
          var soonDays = settings.expiringSoonDays || 7;
          void soonDays;
          // Daily summary (round 2): today's fees, check-ins, enquiries,
          // new members and expenses — plus the monthly collection target
          // the owner sets in Settings (settings doc; the demo gym carries
          // its own monthTargetPaise so the demo shows progress). No
          // default target is imposed: 0 means "not set".
          var expToday = expenses.filter(function (e) { return fmtDate(e.date || e.createdAt) === todayStr; })
            .reduce(function (sum, e) { return sum + (Number(e.amountPaise) || 0); }, 0);
          var newToday = members.filter(function (m) { return fmtDate(m.joiningDate) === todayStr; }).length;
          var monthStart = new Date();
          monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
          function inMonth(ts) { var ms = toMs(ts); return ms != null && ms >= monthStart.getTime(); }
          var collectedMonth = paid.filter(function (p) { return inMonth(p.createdAt); })
            .reduce(function (sum, p) { return sum + (Number(p.paidPaise) || 0); }, 0);
          var monthTarget = Number(settings.monthTargetPaise || gym.monthTargetPaise || 0);
          var checklist = [
            { done: !!(gym && gym.name), label: t('setupProfile') },
            { done: plans.length > 0, label: t('setupPlans') },
            { done: !!(gym && (gym.logoUrl || gym.logo)), label: t('setupLogo') },
            { done: !!(settings.receiptFooter), label: t('setupReceipt') }
          ];
          var html = '';
          html += '<p class="muted">' + esc(t('welcomeGym')) + ' — ' + esc(gym ? (gym.name || '') : '') + '</p>';
          html += '<h2>' + esc(t('quickActions')) + '</h2><div class="row">' +
            '<button class="btn" data-go="attendance">' + esc(t('qaCheckIn')) + '</button>' +
            '<button class="btn" data-go="fees">' + esc(t('qaCollect')) + '</button>' +
            '</div><div class="row">' +
            '<button class="btn secondary" data-go="members" data-act="add">' + esc(t('qaAddMember')) + '</button>' +
            '<button class="btn secondary" data-go="fees" data-act="renew">' + esc(t('qaRenew')) + '</button>' +
            '</div>';
          html += '<div class="grid2">' +
            stat(t('collectedToday'), fmtINR(paidToday)) +
            stat(t('duesTotal'), fmtINR(dueTotal)) +
            stat(t('insideNow'), String(inside.length)) +
            stat(t('attendanceToday'), String(attToday)) +
            stat(t('totalMembers'), String(members.length)) +
            stat(t('activeMembers'), String(active)) +
            stat(t('expiringWeek'), String(expiring.length)) +
            stat(t('enquiriesToday'), String(enqs.length)) +
            '</div>';
          // Daily summary + month target (round 2).
          html += '<h2>' + esc(t('dailySummary')) + '</h2><div class="card">' +
            '<div>' + esc(t('collectedToday')) + ': <b>' + esc(fmtINR(paidToday)) + '</b></div>' +
            '<div>' + esc(t('attendanceToday')) + ': <b>' + esc(String(attToday)) + '</b></div>' +
            '<div>' + esc(t('enquiriesToday')) + ': <b>' + esc(String(enqs.length)) + '</b></div>' +
            '<div>' + esc(t('newMembersToday')) + ': <b>' + esc(String(newToday)) + '</b></div>' +
            '<div>' + esc(t('expensesToday')) + ': <b>' + esc(fmtINR(expToday)) + '</b></div>' +
            '</div>';
          if (monthTarget > 0) {
            var pct = Math.min(100, Math.round((collectedMonth / monthTarget) * 100));
            html += '<h2>' + esc(t('monthTarget')) + '</h2><div class="card">' +
              '<div>' + esc(t('monthCollected')) + ': <b>' + esc(fmtINR(collectedMonth)) + '</b> / ' + esc(fmtINR(monthTarget)) + '</div>' +
              '<div class="progress"><div class="bar" style="width:' + pct + '%"></div></div>' +
              '<div class="muted">' + pct + '%</div>' +
              (collectedMonth >= monthTarget ? '<div><b>' + esc(t('targetReached')) + '</b></div>' : '') +
              '</div>';
          } else {
            html += '<h2>' + esc(t('monthTarget')) + '</h2><div class="card"><p class="muted">' + esc(t('monthTargetHint')) + '</p></div>';
          }
          if (expiring.length) {
            html += '<h2>' + esc(t('expiringWeek')) + '</h2>';
            expiring.slice(0, 5).forEach(function (m) {
              html += '<div class="card"><b>' + esc(m.name || '') + '</b> — ' + esc(planNameOf(m)) + ' • ' + esc(fmtDate(m.planEnd)) + '</div>';
            });
          }
          var allDone = checklist.every(function (c) { return c.done; });
          if (!allDone) {
            html += '<h2>' + esc(t('setupChecklist')) + '</h2><div class="card">';
            checklist.forEach(function (c) {
              html += '<div>' + (c.done ? '✅ ' : '⬜ ') + esc(c.label) + '</div>';
            });
            html += '</div>';
          }
          html += '<button class="btn secondary" id="logoutBtn" type="button">' + esc(t('signOut')) + '</button>';
          el.innerHTML = html;
          el.querySelectorAll('[data-go]').forEach(function (b) {
            b.addEventListener('click', function () {
              var target = b.getAttribute('data-go');
              var act = b.getAttribute('data-act');
              showScreen(target);
              if (act === 'add' && global.MembersUI) global.MembersUI.openAdd();
              if (act === 'renew' && global.MembersUI) global.MembersUI.openCollect(true);
            });
          });
          var lo = el.querySelector('#logoutBtn');
          if (lo) lo.addEventListener('click', function () {
            if (global.Auth && typeof global.Auth.signOut === 'function') {
              Promise.resolve(global.Auth.signOut()).then(function () { currentGym = null; setGymId(null); showScreen('login'); });
            } else { showScreen('login'); }
          });
        });
      });
    });
  };

  function stat(label, num) {
    return '<div class="stat"><div class="num">' + esc(num) + '</div><div class="lbl">' + esc(label) + '</div></div>';
  }

  /* Logo downscale: the gym logo is stored as a base64 data URL inside
   * the gym document, which Firestore caps at 1 MB. A phone photo can be
   * several MB, so downscale on the client before storing: longest side
   * 512 px, JPEG quality 0.8 (a PNG stays PNG while it stays small). If
   * the result is still over ~700 KB, shrink again until it fits or the
   * image is 256 px — then refuse with a clear message. Files already
   * under 500 KB are stored exactly as picked (no re-encoding). */
  var LOGO_MAX_DIM = 512;
  var LOGO_MAX_BYTES = 700 * 1024; // data-URL length; ~525 KB of bytes
  var LOGO_FAST_PATH_BYTES = 500 * 1024;
  function logoTargetSize(w, h, maxDim) {
    if (w <= maxDim && h <= maxDim) return { w: w, h: h };
    var s = maxDim / Math.max(w, h);
    return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
  }
  function downscaleImageDataUrl(file, cb) {
    // cb(err, dataUrl|null): dataUrl is the downscaled image, or null
    // when the image could not be shrunk enough (caller shows a message).
    if (typeof global.FileReader === 'undefined' || typeof global.Image === 'undefined' || typeof global.document === 'undefined') { cb(new Error('unsupported')); return; }
    var r = new global.FileReader();
    r.onerror = function () { cb(new Error('read')); };
    r.onload = function () {
      var img = new global.Image();
      img.onerror = function () { cb(new Error('decode')); };
      img.onload = function () {
        var size = logoTargetSize(img.naturalWidth || img.width, img.naturalHeight || img.height, LOGO_MAX_DIM);
        var out = render(size.w, size.h);
        var guard = 0;
        while (out && out.length > LOGO_MAX_BYTES && size.w > 256 && size.h > 256 && guard < 3) {
          size = logoTargetSize(size.w, size.h, Math.floor(Math.max(size.w, size.h) * 0.7));
          out = render(size.w, size.h);
          guard++;
        }
        cb(null, out && out.length <= LOGO_MAX_BYTES ? out : null);
        function render(w, h) {
          var c = global.document.createElement('canvas');
          c.width = w; c.height = h;
          var ctx = c.getContext('2d');
          if (!ctx) return null;
          ctx.drawImage(img, 0, 0, w, h);
          var isPng = (file.type || '') === 'image/png';
          var url = c.toDataURL(isPng ? 'image/png' : 'image/jpeg', 0.8);
          // A photo saved as PNG can still be huge; fall back to JPEG.
          if (isPng && url.length > LOGO_MAX_BYTES) url = c.toDataURL('image/jpeg', 0.8);
          return url;
        }
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }

  /* ---------- settings screen ----------
   * Settings doc (gyms/{gymId}/settings/general) holds: expiringSoonDays,
   * closingTime, receiptFooter, gstin, language, theme. Saved via
   * Store.saveSettings(gymId, patch). The gym doc itself (name, logoUrl,
   * supportConsent) is saved via Store.updateGym(gymId, patch) — added
   * in integration; it strips subscription/trial fields (server-side too).
   * supportConsent is the owner's support-view consent for the Super
   * Admin (see admin.js); requestSupportConsent() sets the requested-at
   * stamp shown here. */
  Screens.settings = function (el) {
    el.innerHTML = '<h1>' + esc(t('settingsTitle')) + '</h1><p class="muted">' + esc(t('loading')) + '</p>';
    return getGym().then(function (gym) {
      if (!gym) { showScreen('linkgym'); return; }
      var gymId = gym.id;
      return storeAsync('getSettings', [gymId], null).then(function (s) {
        var st = s || {};
        var ts = trialState(gym);
        // The trial card shows the gym's real state. While on trial it is
        // the trial end + days left. Once Active the trial is over — the
        // paid-until date is what matters, because trialState daysLeft is
        // Infinity for Active ("this state does not expire"), which is not
        // a count of trial days (3 Dec 2026: the card read "Trial days
        // left: ∞" on a paid gym).
        var trialCard = '';
        if (ts.trialEnd) {
          if (ts.state === 'active') {
            var paidUntil = toMs((gym.subscription || {}).paidUntil);
            trialCard = '<div class="card">' + esc(t('trialEnds')) + ': ' + esc(fmtDate(ts.trialEnd)) + ' — ' + esc(t('validTill')) + ': ' + esc(paidUntil != null ? fmtDate(paidUntil) : t('active')) + '</div>';
          } else {
            trialCard = '<div class="card">' + esc(t('trialEnds')) + ': ' + esc(fmtDate(ts.trialEnd)) + ' — ' + esc(t('trialDaysLeft')) + ': ' + esc(String(ts.daysLeft)) + '</div>';
          }
        }
        el.innerHTML =
          '<h1>' + esc(t('settingsTitle')) + '</h1>' +
          trialCard +
          '<form id="settingsForm">' +
          '<h2>' + esc(t('language')) + '</h2>' +
          '<div class="row">' +
          '<button type="button" class="btn secondary" data-langpick="mr">मराठी</button>' +
          '<button type="button" class="btn secondary" data-langpick="hi">हिंदी</button>' +
          '<button type="button" class="btn secondary" data-langpick="en">English</button>' +
          '</div>' +
          '<h2>' + esc(t('themeTitle')) + '</h2>' +
          '<div class="row">' +
          '<button type="button" class="btn secondary' + (getTheme() === 'dark' ? ' primary' : '') + '" data-themepick="dark">' + esc(t('themeDark')) + '</button>' +
          '<button type="button" class="btn secondary' + (getTheme() === 'light' ? ' primary' : '') + '" data-themepick="light">' + esc(t('themeLight')) + '</button>' +
          '</div>' +
          '<h2>' + esc(t('gymProfile')) + '</h2>' +
          '<label>' + esc(t('gymName')) + '</label><input id="sName" value="' + esc(gym.name || '') + '">' +
          '<label>' + esc(t('contactEmail')) + '</label><input id="sEmail" type="email" value="' + esc(gym.ownerEmail || gym.email || 'utsahgym@gmail.com') + '" disabled>' +
          '<label>' + esc(t('gymLogo')) + '</label><input id="sLogo" type="file" accept="image/*">' +
          (gym.logoUrl ? '<img src="' + esc(gym.logoUrl) + '" alt="" style="max-width:120px;margin-top:8px;border-radius:10px">' : '') +
          '<label>' + esc(t('closingTime')) + '</label><input id="sClose" type="time" value="' + esc(st.closingTime || '22:00') + '">' +
          '<label>' + esc(t('expiringSoonDays')) + '</label><input id="sSoon" type="number" min="1" max="30" value="' + esc(String(st.expiringSoonDays || 7)) + '">' +
          '<label>' + esc(t('monthTarget')) + ' (₹)</label><input id="sTarget" type="number" min="0" step="100" value="' + esc(String(Math.round(Number(st.monthTargetPaise || gym.monthTargetPaise || 0) / 100) || '')) + '">' +
          '<h2>' + esc(t('receiptDesign')) + '</h2>' +
          '<label class="checkline"><input id="sRLogo" type="checkbox" ' + (st.receiptShowLogo !== false ? 'checked' : '') + '> ' + esc(t('receiptLogo')) + '</label>' +
          '<label>' + esc(t('receiptFooter')) + '</label><input id="sRFooter" value="' + esc(st.receiptFooter || '') + '">' +
          '<label>' + esc(t('gstin')) + '</label><input id="sGstin" value="' + esc(st.gstin || '') + '">' +
          '<h2>' + esc(t('supportConsentTitle')) + '</h2>' +
          '<label class="checkline"><input id="sConsent" type="checkbox" ' + (gym.supportConsent === true ? 'checked' : '') + '> ' + esc(t('supportConsent')) + '</label>' +
          '<p class="small muted">' + esc(t('supportConsentHint')) + '</p>' +
          (gym.supportConsentRequestedAt ? '<p class="small">' + esc(t('supportConsentRequested')) + '</p>' : '') +
          '<button class="btn" type="submit">' + esc(t('saveSettings')) + '</button>' +
          '</form><p id="sMsg" class="small"></p>';
        el.querySelectorAll('[data-langpick]').forEach(function (b) {
          b.addEventListener('click', function () {
            if (global.I18N) global.I18N.setLang(b.getAttribute('data-langpick'));
            if (demoMode || currentGym) renderBanners(currentGym);
            refreshNav(currentScreen);
            rerender();
          });
        });
        el.querySelectorAll('[data-themepick]').forEach(function (b) {
          b.addEventListener('click', function () {
            // Theme applies instantly (CSS variables) and persists in
            // localStorage; re-render so the active button is marked.
            setTheme(b.getAttribute('data-themepick'));
            rerender();
          });
        });
        var logoData = null;
        var fileInput = el.querySelector('#sLogo');
        fileInput.addEventListener('change', function () {
          var f = fileInput.files && fileInput.files[0];
          if (!f) return;
          // Small files: store exactly as picked. Large files: downscale
          // first, so the stored value stays under the 1 MB doc limit.
          if (f.size && f.size <= LOGO_FAST_PATH_BYTES) {
            var r = new global.FileReader();
            r.onload = function () { logoData = r.result; };
            r.readAsDataURL(f);
            return;
          }
          downscaleImageDataUrl(f, function (err, url) {
            if (err || !url) { logoData = null; fileInput.value = ''; toast(t('logoTooLarge')); return; }
            logoData = url;
          });
        });
        el.querySelector('#settingsForm').addEventListener('submit', function (ev) {
          ev.preventDefault();
          var patch = {
            closingTime: el.querySelector('#sClose').value || '22:00',
            expiringSoonDays: parseInt(el.querySelector('#sSoon').value, 10) || 7,
            // Monthly collection target (round 2): rupees in the form,
            // paise in the settings doc; 0 means "no target set".
            monthTargetPaise: Math.round((Number(el.querySelector('#sTarget').value) || 0) * 100),
            receiptShowLogo: el.querySelector('#sRLogo').checked,
            receiptFooter: el.querySelector('#sRFooter').value.trim(),
            gstin: el.querySelector('#sGstin').value.trim(),
            language: global.I18N ? global.I18N.getLang() : 'mr'
          };
          var gymPatch = {
            name: el.querySelector('#sName').value.trim(),
            supportConsent: el.querySelector('#sConsent').checked
          };
          if (logoData) gymPatch.logoUrl = logoData;
          Promise.all([
            storeAsync('saveSettings', [gymId, patch], null),
            // Gym doc fields (name/logo/consent) via Store.updateGym.
            storeAsync('updateGym', [gymId, gymPatch], null)
          ]).then(function () {
            currentGym = Object.assign({}, gym, gymPatch);
            el.querySelector('#sMsg').textContent = t('settingsSaved');
            toast(t('settingsSaved'));
            renderBanners(currentGym);
            refreshNav(currentScreen);
          });
        });
      });
    });
  };

  /* ---------- boot ---------- */
  var booted = false;
  function boot() {
    if (booted || !global.document) return;
    booted = true;
    applyTheme(); // saved theme before the first render
    // Language switcher (top bar).
    global.document.querySelectorAll('.lang-switch [data-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (global.I18N) global.I18N.setLang(b.getAttribute('data-lang'));
        if (demoMode || currentGym) renderBanners(currentGym);
        refreshNav(currentScreen);
        rerender();
      });
    });
    global.document.querySelectorAll('#bottomNav [data-screen]').forEach(function (b) {
      b.addEventListener('click', function () { showScreen(b.getAttribute('data-screen')); });
    });
    if (global.document.addEventListener) {
      global.document.addEventListener('utsah-lang-change', function () { if (demoMode || currentGym) renderBanners(currentGym); refreshNav(currentScreen); rerender(); });
      // The ES-module bridge (index.html) dispatches this once window.Store
      // / window.Auth exist; re-render so guarded calls now hit the real API.
      global.document.addEventListener('utsah-store-ready', function () {
        if (demoMode) { refreshNav(currentScreen); rerender(); return; }
        var user = currentUser();
        if (!user) { refreshNav(currentScreen); return; }
        checkSuperAdmin();
        loadFeatureFlags();
        getGym().then(function (g) {
          if (currentScreen === 'login') showScreen(g ? 'home' : 'linkgym');
          else { refreshNav(currentScreen); rerender(); }
        });
      });
    }
    refreshNav('login');
    // Auth state: react to sign-in / sign-out wherever it happens.
    if (global.Auth && typeof global.Auth.onChange === 'function') {
      try {
        global.Auth.onChange(function (user) {
          if (!user) { currentGym = null; setGymId(null); superAdmin = false; showScreen('login'); }
        });
      } catch (e) {}
    }
    var user = currentUser();
    if (user) {
      checkSuperAdmin();
      getGym().then(function (g) { showScreen(g ? 'home' : 'linkgym'); });
    } else if (global.Demo && global.Demo.isActive && global.Demo.isActive()) {
      showScreen('home');
    } else {
      showScreen('login');
    }
  }

  global.App = {
    showScreen: showScreen,
    download: download,
    downloadBlob: downloadBlob,
    toast: toast,
    store: store,
    storeAsync: storeAsync,
    getGym: getGym,
    resolveGymId: resolveGymId,
    setGymId: setGymId,
    trialState: trialState,
    isReadOnly: isReadOnly,
    isDemo: isDemo,
    setDemo: setDemo,
    getTheme: getTheme,
    setTheme: setTheme,
    applyTheme: applyTheme,
    esc: esc,
    fmtINR: fmtINR,
    fmtDate: fmtDate,
    toMs: toMs,
    t: t,
    rerender: rerender,
    renderBanners: renderBanners,
    refreshNav: refreshNav,
    checkSuperAdmin: checkSuperAdmin,
    logoTargetSize: logoTargetSize,
    downscaleImageDataUrl: downscaleImageDataUrl,
    currentUser: currentUser,
    missingStoreFns: missingStoreFns,
    currentScreen: function () { return currentScreen; },
    boot: boot,
    BOOT_NOTE: 'ES-module bridge in index.html exposes window.Auth/window.Store from firebase.js.'
  };

  if (global.document && global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
