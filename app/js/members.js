/* Utsah Gym Live App — members, plans, fees, attendance, money
 * Registers window.Screens.members / .fees / .attendance / .money.
 * ALL data goes through Store.* via App.storeAsync (Worker A contract:
 * every Store function takes gymId FIRST; see app.js header).
 * Real field shapes (DATA_MODEL.md): member { memberNo 'UG1001…', name,
 * mobile (last 10 digits), photoUrl, goal, planId, planStart, planEnd (ms),
 * frozen, freezeReason, status DERIVED by Store (active/expiring/due/
 * expired/frozen/inactive), duePaise attached by listMembers };
 * plan { id, name, durationDays, pricePaise, joiningFeePaise, includesPT,
 * description, active }; payment { receiptNo 'UG-0001…', memberId,
 * memberName, planId, planName, amountPaise (= plan price + joining fee
 * on a first payment, else plan price), joiningFeePaise (0 except on the
 * member's first payment — Rajendra, 3 Dec 2026), discountPaise, paidPaise,
 * duePaise, mode, startDate, endDate, status 'active'|'cancelled',
 * createdAt (ms) }; attendance { memberId, memberName, checkInAt,
 * checkOutAt (ms, null = inside), source, expiredWarning,
 * allowExpiredReason, autoClosed }.
 * In demo mode reads/writes go to Demo's in-memory sample store — sample
 * records only, real data is never touched.
 * Amounts in paise. Dates DD-MM-YYYY via I18N.fmtDate. Money via I18N.fmtINR.
 */
(function (global) {
  'use strict';

  function t(k) { return global.I18N ? global.I18N.t(k) : k; }
  function esc(s) { return global.App ? global.App.esc(s) : String(s == null ? '' : s); }
  function fmtINR(p) { return global.I18N ? global.I18N.fmtINR(p) : String(p); }
  function fmtDate(d) { return global.I18N ? global.I18N.fmtDate(d) : String(d || ''); }
  function toMs(v) { return global.App ? global.App.toMs(v) : (typeof v === 'number' ? v : null); }
  function storeAsync(n, a, fb) { return global.App.storeAsync(n, a, fb); }
  function toast(m) { if (global.App) global.App.toast(m); }
  function demo() { return global.App && global.App.isDemo(); }

  var gymIdCache = null;
  function gymId() {
    if (demo()) return Promise.resolve('demo-gym');
    if (gymIdCache) return Promise.resolve(gymIdCache);
    return global.App.resolveGymId().then(function (id) {
      gymIdCache = id;
      return gymIdCache;
    });
  }

  /* DB: (gymId, ...) signatures for live Store; Demo in-memory in demo mode.
   * callStrict returns the real promise (rejects on Store errors such as
   * GYM_READ_ONLY_TRIAL_ENDED) or null when Store is missing. */
  var DB = {
    list: function (kind, storeName, opts) {
      if (demo() && global.Demo && typeof global.Demo.list === 'function') {
        return Promise.resolve(global.Demo.list(kind) || []);
      }
      return gymId().then(function (id) {
        if (!id) return [];
        return storeAsync(storeName, [id, opts], []);
      });
    },
    add: function (kind, storeName, rec) {
      if (demo() && global.Demo && typeof global.Demo.add === 'function') {
        return Promise.resolve(global.Demo.add(kind, rec));
      }
      return gymId().then(function (id) {
        if (!id) return rec;
        return storeAsync(storeName, [id, rec], rec);
      });
    },
    update: function (kind, storeName, id, patch) {
      if (demo() && global.Demo && typeof global.Demo.update === 'function') {
        return Promise.resolve(global.Demo.update(kind, id, patch));
      }
      return gymId().then(function (gid) {
        if (!gid) return patch;
        return storeAsync(storeName, [gid, id, patch], patch);
      });
    },
    call: function (storeName, args) {
      if (demo()) return Promise.resolve(null); // demo writes go via Demo.add/update
      return gymId().then(function (id) {
        if (!id) return null;
        return storeAsync(storeName, [id].concat(args || []), null);
      });
    },
    callStrict: function (storeName, args) {
      if (demo()) return Promise.resolve(null); // demo writes go via Demo.add/update
      var S = global.Store;
      if (!S || typeof S[storeName] !== 'function') return Promise.resolve(null);
      return gymId().then(function (id) {
        if (!id) return null;
        return S[storeName].apply(S, [id].concat(args || []));
      });
    }
  };

  /* Normalise tolerant field names (demo sample uses the same real shapes). */
  function mName(m) { return m.name || m.memberName || ''; }
  function mNo(m) { return m.memberNo || m.number || m.id || ''; }
  function mMobile(m) { return m.mobile || m.phone || ''; }
  function mPlanEnd(m) { return m.planEnd || m.validTill || m.validUntil || m.expiry || null; }
  function mStatus(m) {
    if (m.status) return m.status; // server-derived when live
    if (m.frozen) return 'frozen';
    var v = toMs(mPlanEnd(m));
    if (v && v < Date.now()) return mDue(m) > 0 ? 'due' : 'expired';
    if (v && v - Date.now() <= 7 * 86400000) return 'expiring';
    return mDue(m) > 0 ? 'due' : 'active';
  }
  function mDue(m) { return Number(m.duePaise != null ? m.duePaise : (m.due || 0)) || 0; }
  function planNameOf(m, plans) {
    if (m.planName) return m.planName;
    if (m.planId && plans) {
      var p = plans.find(function (x) { return String(x.id) === String(m.planId); });
      if (p) return p.name;
    }
    return m.plan || '';
  }
  function statusChip(m) {
    var s = mStatus(m);
    var map = {
      active: ['green', t('active')], expiring: ['amber', t('expiring')],
      due: ['amber', t('due')], expired: ['red', t('expired')],
      frozen: ['grey', t('frozen')], inactive: ['grey', t('pending')]
    };
    var c = map[s] || map.active;
    return '<span class="chip ' + c[0] + '">' + esc(c[1]) + '</span>';
  }
  function initials(name) {
    return String(name || '?').trim().split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase();
  }
  function memberAvatar(m) {
    if (m.photoUrl || m.photo) return '<span class="avatar"><img src="' + esc(m.photoUrl || m.photo) + '" alt=""></span>';
    return '<span class="avatar">' + esc(initials(mName(m))) + '</span>';
  }
  function uid() { return 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1000); }

  /* ---------- round 2 pure helpers (tested) ---------- */
  /* firstPaymentJoiningFee(plan, payments, memberId): the joining fee
   * for a payment — the plan's joiningFeePaise, but ONLY on the member's
   * first payment (Rajendra, 3 Dec 2026). A member with any prior
   * non-cancelled payment never pays it again, even if the plan changed;
   * a cancelled-only history counts as no payment. The collect form and
   * the demo path use this helper for display; Store.collectFee enforces
   * the same rule server-side and is the authority. Returns paise (0
   * when the plan has no joining fee or this is not a first payment). */
  function firstPaymentJoiningFee(plan, payments, memberId) {
    if (!plan) return 0;
    var fee = Number(plan.joiningFeePaise || 0);
    if (fee <= 0) return 0;
    var hasPrior = (payments || []).some(function (p) {
      return String(p.memberId) === String(memberId) && p.status !== 'cancelled';
    });
    return hasPrior ? 0 : fee;
  }

  // parseCsv(text): plain CSV parsing, no dependency. Handles quoted
  // fields ("" escapes a quote), \r\n and \n line endings, and trims
  // cells. Header row is detected when the first cell is "name"
  // (case-insensitive); otherwise rows are read positionally as
  // name,mobile,goal,source,planName. Returns [{name, mobile, goal,
  // source, planName}] with empty strings for missing cells.
  function parseCsv(text) {
    var rows = [];
    var cur = [''];
    var inQuotes = false;
    var src = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (var i = 0; i < src.length; i++) {
      var ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cur[cur.length - 1] += '"'; i++; }
          else inQuotes = false;
        } else cur[cur.length - 1] += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        cur.push('');
      } else if (ch === '\n') {
        rows.push(cur); cur = [''];
      } else {
        cur[cur.length - 1] += ch;
      }
    }
    if (cur.length > 1 || cur[0] !== '') rows.push(cur);
    var out = rows.map(function (r) { return r.map(function (c) { return String(c || '').trim(); }); })
      .filter(function (r) { return r.some(function (c) { return c !== ''; }); });
    if (!out.length) return [];
    var header = out[0].map(function (c) { return c.toLowerCase(); });
    var hasHeader = header[0] === 'name' || header.indexOf('mobile') !== -1;
    var data = hasHeader ? out.slice(1) : out;
    var idx = { name: 0, mobile: 1, goal: 2, source: 3, planName: 4 };
    if (hasHeader) {
      ['name', 'mobile', 'goal', 'source', 'planName'].forEach(function (k) {
        var at = header.indexOf(k === 'planName' ? 'plan' : k);
        if (at !== -1) idx[k] = at;
        else if (k === 'planName') { var p2 = header.indexOf('planname'); if (p2 !== -1) idx[k] = p2; }
      });
    }
    return data.map(function (r) {
      return {
        name: r[idx.name] || '', mobile: r[idx.mobile] || '',
        goal: r[idx.goal] || '', source: r[idx.source] || '',
        planName: r[idx.planName] || ''
      };
    });
  }

  // validateImportRows(rows, existingMembers): flags each parsed row as
  // ok, or skipped with a reason (missing name/mobile, mobile already a
  // member, duplicate mobile inside the file). Used by the import preview
  // so nothing is silently skipped. Mobiles compare on the last 10
  // digits, like the Store's normaliseMobile (so "+91 98765 00002"
  // matches the member "9876500002").
  function normMobile10(v) {
    return String(v || '').replace(/\D/g, '').slice(-10);
  }
  function validateImportRows(rows, existingMembers) {
    var seen = {};
    (existingMembers || []).forEach(function (m) {
      var mob = normMobile10(mMobile(m));
      if (mob) seen[mob] = true;
    });
    var inFile = {};
    return (rows || []).map(function (r) {
      var mob = normMobile10(r.mobile);
      if (!r.name || !mob) return { row: r, status: 'missing', reasonKey: 'importReasonMissing' };
      if (seen[mob]) return { row: r, status: 'dup-member', reasonKey: 'importReasonDupMember' };
      if (inFile[mob]) return { row: r, status: 'dup-file', reasonKey: 'importReasonDupFile' };
      inFile[mob] = true;
      return { row: r, status: 'ok', reasonKey: '' };
    });
  }

  // attendanceCalendarDays(sessions, year, month): the month grid for a
  // member's profile calendar. sessions are attendance records with
  // checkInAt (ms or ISO); month is 0-based (January = 0). Returns
  // { year, month, daysInMonth, firstWeekday (0 = Sunday), present: [day
  // numbers with a check-in, sorted] }.
  function attendanceCalendarDays(sessions, year, month) {
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var firstWeekday = new Date(year, month, 1).getDay();
    var presentSet = {};
    (sessions || []).forEach(function (s) {
      var ms = toMs(s.checkInAt || s.date);
      if (ms == null) return;
      var d = new Date(ms);
      if (d.getFullYear() === year && d.getMonth() === month) presentSet[d.getDate()] = true;
    });
    var present = Object.keys(presentSet).map(function (k) { return Number(k); }).sort(function (a, b) { return a - b; });
    return { year: year, month: month, daysInMonth: daysInMonth, firstWeekday: firstWeekday, present: present };
  }

  // logWhatsApp(type, name, mobile): record a tap-to-send WhatsApp
  // message in the gym's sent-log (Store.logMessage / messages
  // collection). Best-effort: a failed log write must never block the
  // message itself. In demo mode it lands in Demo's in-memory messages.
  function logWhatsApp(type, name, mobile) {
    try {
      DB.add('messages', 'logMessage', {
        type: type, name: name || '', mobile: mobile || '',
        status: 'sent', sentAt: Date.now(), channel: 'whatsapp-tap-to-send'
      }).catch(function () {});
    } catch (e) {}
  }

  /* ================= MEMBERS ================= */
  var memberFilter = 'all';
  var memberQuery = '';

  function filteredMembers(list) {
    var q = memberQuery.trim().toLowerCase();
    return (list || []).filter(function (m) {
      var s = mStatus(m);
      if (memberFilter === 'active' && !(s === 'active' || s === 'due' || s === 'expiring')) return false;
      if (memberFilter === 'due' && mDue(m) <= 0) return false;
      if (memberFilter === 'expired' && s !== 'expired') return false;
      if (memberFilter === 'expiring' && s !== 'expiring') return false;
      if (memberFilter === 'frozen' && s !== 'frozen') return false;
      if (q) {
        var hay = (mName(m) + ' ' + mNo(m) + ' ' + mMobile(m)).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderMembers(el, members, plans) {
    var list = filteredMembers(members);
    var filters = ['all', 'active', 'due', 'expired', 'expiring', 'frozen'].map(function (f) {
      return '<button type="button" data-filter="' + f + '" class="' + (memberFilter === f ? 'active' : '') + '">' + esc(t('filter' + f.charAt(0).toUpperCase() + f.slice(1))) + '</button>';
    }).join('');
    var html = '<h1>' + esc(t('membersTitle')) + '</h1>' +
      '<input id="memberSearch" type="search" placeholder="' + esc(t('searchMembers')) + '" value="' + esc(memberQuery) + '">' +
      '<div class="filters">' + filters + '</div>' +
      '<button class="btn" id="addMemberBtn" type="button">' + esc(t('addMember')) + '</button>' +
      '<div id="memberList">';
    if (!list.length) html += '<p class="muted">' + esc(t('noMembers')) + '</p>';
    list.forEach(function (m) {
      html += '<button type="button" class="list-item" data-member="' + esc(m.id || mNo(m)) + '">' +
        memberAvatar(m) +
        '<span class="main"><span class="t">' + esc(mName(m)) + '</span><br>' +
        '<span class="s">' + esc(mNo(m)) + ' • ' + esc(planNameOf(m, plans)) + ' • ' + esc(t('validTill')) + ' ' + esc(fmtDate(mPlanEnd(m))) + '</span><br>' +
        statusChip(m) + (mDue(m) > 0 ? ' <span class="chip red">' + esc(t('dueAmount')) + ': ' + esc(fmtINR(mDue(m))) + '</span>' : '') + '</span></button>';
    });
    html += '</div><div id="memberDetail"></div>';
    html += '<h2>' + esc(t('plansTitle')) + '</h2><div id="plansBox"></div>';
    html += '<h2>' + esc(t('importTitle')) + '</h2><div id="importBox"></div>';
    el.innerHTML = html;

    el.querySelector('#memberSearch').addEventListener('input', function (ev) {
      memberQuery = ev.target.value;
      renderMembers(el, members, plans);
      var s = el.querySelector('#memberSearch');
      s.focus(); s.setSelectionRange(s.value.length, s.value.length);
    });
    el.querySelectorAll('[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () { memberFilter = b.getAttribute('data-filter'); renderMembers(el, members, plans); });
    });
    el.querySelector('#addMemberBtn').addEventListener('click', function () { openAddMember(el, members, plans); });
    el.querySelectorAll('[data-member]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = members.find(function (x) { return String(x.id || mNo(x)) === b.getAttribute('data-member'); });
        if (m) openProfile(el, m, members, plans);
      });
    });
    renderPlans(el.querySelector('#plansBox'), plans);
    renderImport(el.querySelector('#importBox'), members, plans);
  }

  /* ---------- CSV import (round 2) ---------- */
  // File picker -> parse -> preview with errors flagged -> import only
  // the valid rows via Store.importMembers (live) or a Demo loop (demo).
  // Nothing is silently skipped: the preview and the result both say
  // what was skipped and why.
  function renderImport(box, members, plans) {
    if (!box) return;
    box.innerHTML = '<div class="card">' +
      '<p class="small muted">name,mobile,goal,source,planName</p>' +
      '<div class="row"><button class="btn secondary" id="impSample" type="button">' + esc(t('importSample')) + '</button></div>' +
      '<label>' + esc(t('importPick')) + '</label><input id="impFile" type="file" accept=".csv,text/csv">' +
      '<div id="impPreview"></div></div>';
    box.querySelector('#impSample').addEventListener('click', function () {
      var sample = 'name,mobile,goal,source,planName\nAsha Patil,9876500020,Weight loss,walk-in,Monthly\nRahul Verma,9876500021,Muscle gain,instagram,Quarterly\n';
      if (global.App && typeof global.App.download === 'function') global.App.download('members-sample.csv', sample);
    });
    var preview = null; // { checked: [...], valid: [...] }
    box.querySelector('#impFile').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var r = new global.FileReader();
      r.onload = function () {
        var rows;
        try { rows = parseCsv(r.result); } catch (e) { rows = null; }
        var pv = box.querySelector('#impPreview');
        if (!rows || !rows.length) { pv.innerHTML = '<p class="muted">' + esc(t('importNoRows')) + '</p>'; preview = null; return; }
        var checked = validateImportRows(rows, members);
        var valid = checked.filter(function (c) { return c.status === 'ok'; });
        preview = { checked: checked, valid: valid };
        var html = '<h3>' + esc(t('importPreview')) + '</h3>';
        checked.forEach(function (c) {
          var cls = c.status === 'ok' ? 'ok' : 'bad';
          var note = c.status === 'ok' ? t('importValid') : t(c.reasonKey);
          html += '<div class="import-row"><span>' + esc(c.row.name || '') + ' • ' + esc(c.row.mobile || '') + '</span><span class="' + cls + '">' + esc(note) + '</span></div>';
        });
        html += '<p class="small">' + esc(t('importValid')) + ': ' + valid.length + ' • ' + esc(t('importSkipped')) + ': ' + (checked.length - valid.length) + '</p>';
        if (valid.length) html += '<button class="btn" id="impRun" type="button">' + esc(t('importRun')) + ' (' + valid.length + ')</button>';
        pv.innerHTML = html;
        var run = pv.querySelector('#impRun');
        if (run) run.addEventListener('click', function () { runImport(valid, checked, pv); });
      };
      r.readAsText(f);
    });
    function runImport(valid, checked, pv) {
      var rows = valid.map(function (c) { return c.row; });
      if (demo()) {
        // Demo: add valid rows to the in-memory list (member numbers
        // M-series, like the add-member demo path).
        rows.forEach(function (r) {
          var added = global.Demo.add('members', {
            id: uid(), memberNo: 'M' + String((members.length + 1)).padStart(3, '0'),
            name: r.name, mobile: r.mobile, goal: r.goal || '', source: r.source || '',
            planName: r.planName || '', status: 'active', duePaise: 0, photoUrl: null,
            joiningDate: Date.now()
          });
          members.push(added);
        });
        pv.innerHTML = '<p><b>' + esc(t('importDone')) + '</b> ' + esc(t('importImported')) + ': ' + rows.length + ' • ' + esc(t('importSkipped')) + ': ' + (checked.length - rows.length) + '</p>';
        toast(t('importDone'));
        global.App.rerender();
        return;
      }
      // Live: Store.importMembers(gymId, rows) — skips the same bad rows
      // again server-side and returns {imported: [ids], skipped: [...],
      // errors: [...]}.
      DB.callStrict('importMembers', [rows]).then(function (res) {
        var imported = res ? ((res.imported || []).length) : 0;
        var skipped = res ? ((res.skipped || []).length + (res.errors || []).length) : (checked.length - rows.length);
        pv.innerHTML = '<p><b>' + esc(t('importDone')) + '</b> ' + esc(t('importImported')) + ': ' + imported + ' • ' + esc(t('importSkipped')) + ': ' + skipped + '</p>';
        toast(t('importDone'));
        global.App.rerender();
      }).catch(function (e) { toast((e && e.message) || t('error')); });
    }
  }

  function renderPlans(box, plans) {
    if (!box) return;
    var html = '';
    (plans || []).forEach(function (p) {
      var archived = p.active === false;
      html += '<div class="card"><b>' + esc(p.name || '') + '</b> — ' + esc(fmtINR(p.pricePaise != null ? p.pricePaise : (p.price || 0))) +
        ' • ' + esc(String(p.durationDays || '')) + ' ' + esc(t('days')) +
        (Number(p.joiningFeePaise || 0) > 0 ? ' • ' + esc(t('joiningFee')) + ': ' + esc(fmtINR(p.joiningFeePaise)) : '') +
        (p.includesPT ? ' • ' + esc(t('includesPT')) : '') +
        (archived ? ' <span class="chip grey">' + esc(t('planArchived')) + '</span>' : '') +
        (p.description ? '<br><span class="muted">' + esc(p.description) + '</span>' : '') +
        ' <button type="button" class="btn small secondary" data-editplan="' + esc(p.id || p.name) + '">' + esc(t('edit')) + '</button></div>';
    });
    html += '<button class="btn secondary" id="addPlanBtn" type="button">' + esc(t('addPlan')) + '</button><div id="planFormBox"></div>';
    box.innerHTML = html;
    box.querySelector('#addPlanBtn').addEventListener('click', function () { openPlanForm(box, plans, null); });
    box.querySelectorAll('[data-editplan]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = (plans || []).find(function (x) { return String(x.id || x.name) === b.getAttribute('data-editplan'); });
        if (p) openPlanForm(box, plans, p);
      });
    });
  }

  function openPlanForm(box, plans, plan) {
    var p = plan || {};
    var formBox = box.querySelector('#planFormBox');
    formBox.innerHTML = '<form id="planForm" class="card">' +
      '<label>' + esc(t('planName')) + '</label><input id="pfName" required value="' + esc(p.name || '') + '">' +
      '<label>' + esc(t('price')) + ' (₹)</label><input id="pfPrice" type="number" min="0" required value="' + esc(String((Number(p.pricePaise || 0) / 100) || '')) + '">' +
      '<label>' + esc(t('durationDays')) + '</label><input id="pfDays" type="number" min="1" required value="' + esc(String(p.durationDays || 30)) + '">' +
      '<label>' + esc(t('joiningFee')) + ' (₹)</label><input id="pfJoin" type="number" min="0" value="' + esc(String((Number(p.joiningFeePaise || 0) / 100) || '')) + '">' +
      '<label class="checkline"><input id="pfPT" type="checkbox" ' + (p.includesPT ? 'checked' : '') + '> ' + esc(t('includesPT')) + '</label>' +
      '<label>' + esc(t('planDescription')) + '</label><input id="pfDesc" value="' + esc(p.description || '') + '">' +
      '<label class="checkline"><input id="pfActive" type="checkbox" ' + (p.active !== false ? 'checked' : '') + '> ' + esc(t('planActive')) + '</label>' +
      '<p class="small muted">' + esc(t('planStartsOnPayment')) + '</p>' +
      '<button class="btn" type="submit">' + esc(t('save')) + '</button></form>';
    formBox.querySelector('#planForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var rec = {
        name: formBox.querySelector('#pfName').value.trim(),
        pricePaise: Math.round(parseFloat(formBox.querySelector('#pfPrice').value || '0') * 100),
        durationDays: parseInt(formBox.querySelector('#pfDays').value, 10) || 30,
        // Joining fee is shown where the plan is chosen/collected; it is
        // NOT added to the fee automatically (no charge rule was given).
        joiningFeePaise: Math.round(parseFloat(formBox.querySelector('#pfJoin').value || '0') * 100),
        includesPT: formBox.querySelector('#pfPT').checked,
        description: formBox.querySelector('#pfDesc').value.trim(),
        // Archived plans cannot be selected for new members, but members
        // already on them keep theirs (the selects filter on active).
        active: formBox.querySelector('#pfActive').checked
      };
      if (p.id) rec.id = p.id;
      // Store.savePlan(gymId, plan) — add and edit are the same call.
      // Clear the form at once: the save is confirmed by the toast +
      // the refreshed list, not by the filled form lingering.
      var planSaveBtn = formBox.querySelector('#planForm button[type="submit"]');
      if (planSaveBtn) planSaveBtn.disabled = true;
      DB.add('plans', 'savePlan', rec).then(function () { formBox.innerHTML = ''; toast(t('planSaved')); global.App.rerender(); }).catch(function (err) {
        if (planSaveBtn) planSaveBtn.disabled = false;
        toast((err && err.message) || t('error'));
      });
    });
  }

  // toDateInput(v): a stored date (ms, ISO string, or Firestore
  // Timestamp) as a YYYY-MM-DD value for <input type="date">. A plain
  // YYYY-MM-DD string is returned as-is (no timezone shift).
  function toDateInput(v) {
    if (v == null || v === '') return '';
    var s = String(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (s.length >= 10 && s.charAt(4) === '-' && s.charAt(7) === '-') return s.slice(0, 10);
    var ms = toMs(v);
    if (ms == null) return '';
    var d = new Date(ms);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function openAddMember(el, members, plans, editMember) {
    var box = el.querySelector('#memberDetail');
    var e = editMember || null;
    // The trainer list comes from staff (role 'trainer'); fetch it first
    // so the assigned-trainer select is populated.
    box.innerHTML = '<p class="muted">' + esc(t('loading')) + '</p>';
    DB.list('staff', 'listStaff').then(function (staff) {
      var trainers = (staff || []).filter(function (s) { return s.role === 'trainer' && s.active !== false; });
      buildForm(trainers);
    }).catch(function () { buildForm([]); });
    function buildForm(trainers) {
    // Archived plans cannot be selected for new members; a member being
    // edited keeps their current plan even if it was archived since.
    var planOpts = '<option value="">—</option>' + (plans || []).filter(function (p) {
      return p.active !== false || (e && String(e.planId) === String(p.id));
    }).map(function (p) {
      var fee = Number(p.joiningFeePaise || 0);
      return '<option value="' + esc(p.id) + '"' + (e && String(e.planId) === String(p.id) ? ' selected' : '') + '>' + esc(p.name) + ' — ' + esc(fmtINR(p.pricePaise != null ? p.pricePaise : 0)) + (fee > 0 ? ' • ' + esc(t('joiningFee')) + ': ' + esc(fmtINR(fee)) : '') + '</option>';
    }).join('');
    var trainerOpts = '<option value="">—</option>' + trainers.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (e && String(e.trainerId) === String(s.id) ? ' selected' : '') + '>' + esc(s.name || '') + '</option>';
    }).join('');
    var sourceOpts = '<option value="">—</option>' + ['Walkin', 'Instagram', 'Facebook', 'Google', 'Referral', 'Poster', 'Website', 'Qr', 'Other'].map(function (s) {
      var val = s === 'Walkin' ? 'walk-in' : s.toLowerCase();
      return '<option value="' + val + '"' + (e && e.source === val ? ' selected' : '') + '>' + esc(t('source' + s)) + '</option>';
    }).join('');
    function planInfoText(planId) {
      var p = (plans || []).find(function (x) { return String(x.id) === String(planId); });
      if (!p) return '';
      var bits = [];
      if (p.description) bits.push(p.description);
      if (p.includesPT) bits.push(t('includesPT'));
      var fee = Number(p.joiningFeePaise || 0);
      if (fee > 0) bits.push(t('joiningFee') + ': ' + fmtINR(fee));
      return bits.join(' • ');
    }
    box.innerHTML = '<form id="addMemberForm" class="card"><h2>' + esc(e ? t('editMember') : t('addMember')) + '</h2>' +
      '<label>' + esc(t('name')) + ' *</label><input id="amName" required value="' + esc(e ? mName(e) : '') + '">' +
      '<label>' + esc(t('mobile')) + ' *</label><input id="amMobile" type="tel" required inputmode="numeric" value="' + esc(e ? mMobile(e) : '') + '">' +
      '<label>' + esc(t('plan')) + '</label><select id="amPlan">' + planOpts + '</select>' +
      '<p class="small muted" id="amPlanInfo">' + esc(planInfoText(e ? e.planId : null)) + '</p>' +
      '<p class="small muted">' + esc(t('planStartsOnPayment')) + '</p>' +
      '<label>' + esc(t('batch')) + '</label><input id="amBatch" value="' + esc(e ? (e.batch || '') : '') + '">' +
      '<label>' + esc(t('goal')) + '</label><input id="amGoal" value="' + esc(e ? (e.goal || '') : '') + '">' +
      '<label>' + esc(t('gender')) + '</label><select id="amGender">' +
      '<option value="">—</option>' +
      '<option value="male"' + (e && e.gender === 'male' ? ' selected' : '') + '>' + esc(t('genderMale')) + '</option>' +
      '<option value="female"' + (e && e.gender === 'female' ? ' selected' : '') + '>' + esc(t('genderFemale')) + '</option>' +
      '<option value="other"' + (e && e.gender === 'other' ? ' selected' : '') + '>' + esc(t('genderOther')) + '</option></select>' +
      '<label>' + esc(t('dob')) + '</label><input id="amDob" type="date" value="' + esc(e ? toDateInput(e.dob) : '') + '">' +
      '<label>' + esc(t('address')) + '</label><input id="amAddress" value="' + esc(e ? (e.address || '') : '') + '">' +
      '<label>' + esc(t('emergencyContact')) + ' — ' + esc(t('emergencyContactName')) + '</label><input id="amEcName" value="' + esc(e && e.emergencyContact ? (e.emergencyContact.name || '') : '') + '">' +
      '<label>' + esc(t('emergencyContact')) + ' — ' + esc(t('emergencyContactNumber')) + '</label><input id="amEcNum" type="tel" inputmode="numeric" value="' + esc(e && e.emergencyContact ? (e.emergencyContact.number || '') : '') + '">' +
      '<label>' + esc(t('healthNotes')) + '</label><textarea id="amHealth" rows="2">' + esc(e ? (e.healthNotes || '') : '') + '</textarea>' +
      '<label>' + esc(t('assignedTrainer')) + '</label><select id="amTrainer">' + trainerOpts + '</select>' +
      '<label>' + esc(t('source')) + '</label><select id="amSource">' + sourceOpts + '</select>' +
      '<label>' + esc(t('joinDate')) + '</label><input id="amJoin" type="date" value="' + esc(e ? (toDateInput(e.joiningDate) || todayIso()) : todayIso()) + '">' +
      '<label>' + esc(t('notes')) + '</label><textarea id="amNotes" rows="2">' + esc(e ? (e.notes || '') : '') + '</textarea>' +
      '<label>' + esc(t('photo')) + '</label><input id="amPhoto" type="file" accept="image/*">' +
      '<button class="btn" type="submit">' + esc(t('save')) + '</button>' +
      '<button class="btn secondary" type="button" id="amCancel">' + esc(t('cancel')) + '</button></form>';
    box.querySelector('#amCancel').addEventListener('click', function () { box.innerHTML = ''; });
    box.querySelector('#amPlan').addEventListener('change', function (ev) {
      box.querySelector('#amPlanInfo').textContent = planInfoText(ev.target.value);
    });
    var photoData = null;
    box.querySelector('#amPhoto').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var r = new global.FileReader();
      r.onload = function () { photoData = r.result; };
      r.readAsDataURL(f);
    });
    box.querySelector('#addMemberForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = box.querySelector('#amName').value.trim();
      var mobile = box.querySelector('#amMobile').value.trim();
      if (!name || !mobile) { toast(t('fillRequired')); return; }
      // In-flight: the write takes seconds on a live gym, so disable Save
      // at once — the greyed-out button is the proof the click registered.
      // Re-enabled on failure below; on success the form is cleared.
      var saveBtn = box.querySelector('#addMemberForm button[type="submit"]');
      if (saveBtn) saveBtn.disabled = true;
      var planId = box.querySelector('#amPlan').value || null;
      var joinStr = box.querySelector('#amJoin').value;
      var rec = {
        name: name, mobile: mobile,
        planId: planId,
        batch: box.querySelector('#amBatch').value.trim(),
        goal: box.querySelector('#amGoal').value.trim(),
        gender: box.querySelector('#amGender').value || '',
        dob: box.querySelector('#amDob').value || '',
        address: box.querySelector('#amAddress').value.trim(),
        emergencyContact: {
          name: box.querySelector('#amEcName').value.trim(),
          number: box.querySelector('#amEcNum').value.trim()
        },
        // Health notes stay on the profile only — never auto-shared.
        healthNotes: box.querySelector('#amHealth').value.trim(),
        trainerId: box.querySelector('#amTrainer').value || null,
        source: box.querySelector('#amSource').value || '',
        notes: box.querySelector('#amNotes').value.trim()
      };
      if (joinStr) rec.joiningDate = new Date(joinStr + 'T00:00:00').getTime();
      // A new photo replaces the old one; no new photo keeps the old one.
      if (photoData) rec.photoUrl = photoData;
      if (e) {
        // Edit: update the member in place (Store.updateMember patches
        // only the fields given here; the member number, plan window and
        // payment history are untouched).
        DB.update('members', 'updateMember', e.id || mNo(e), rec).then(function () {
          // Clear the form at once (same as Cancel): the save is
          // confirmed by the toast + the refreshed list.
          box.innerHTML = '';
          toast(t('memberSaved'));
          global.App.rerender();
        }).catch(function (err) {
          if (saveBtn) saveBtn.disabled = false;
          toast((err && err.message) || t('error'));
        });
        return;
      }
      // Store.addMember assigns the member number (UG1001…) server-side and
      // refuses a duplicate mobile. Plan validity starts on fee collection.
      // After the save the form clears at once in EVERY path and the
      // refreshed list is the confirmation. With a plan the app then jumps
      // to the Fees screen with the Collect form open — but only AFTER the
      // confirmation is visible (3 Dec 2026: the old jump fired at the
      // same instant as the toast, so the filled form stayed on screen for
      // seconds, the toast was invisible, and the navigation read as
      // unexplained). The 1000 ms delay leaves the 3000 ms toast still up
      // when the Fees screen appears; without a plan there is nothing to
      // collect, so the app stays on Members.
      DB.callStrict('addMember', [rec]).then(function (memberId) {
        var savedMember = Object.assign({ id: memberId }, rec);
        if (demo()) { savedMember = global.Demo.add('members', Object.assign({ id: uid(), memberNo: 'M' + String(members.length + 1).padStart(3, '0'), status: 'active', duePaise: 0 }, rec)); }
        box.innerHTML = '';
        toast(t('memberSaved'));
        global.App.rerender();
        if (planId) {
          global.setTimeout(function () {
            if (global.MembersUI) global.MembersUI.openCollect(false, savedMember);
          }, 1000);
        }
      }).catch(function (e) {
        if (saveBtn) saveBtn.disabled = false;
        toast((e && e.message) || t('error'));
      });
    });
    }
    box.scrollIntoView();
  }

  function openProfile(el, m, members, plans) {
    var box = el.querySelector('#memberDetail');
    var mob = String(mMobile(m)).replace(/\D/g, '');
    if (mob.length === 10) mob = '91' + mob;
    // Trainer name (from staff) and this member's attendance (for the
    // calendar) load first; the profile renders once both are in.
    box.innerHTML = '<p class="muted">' + esc(t('loading')) + '</p>';
    Promise.all([DB.list('staff', 'listStaff'), DB.list('attendance', 'listAttendance')]).then(function (res) {
      renderProfile(res[0] || [], res[1] || []);
    }).catch(function () { renderProfile([], []); });
    function renderProfile(staff, allSessions) {
    var trainer = (staff || []).find(function (s) { return String(s.id) === String(m.trainerId); });
    var sessions = (allSessions || []).filter(function (s) { return String(s.memberId) === String(m.id || mNo(m)); });
    var qrImg = '';
    try {
      if (global.QR) {
        var dataUrl = global.QR.makeQR(global.QR.memberPayload(mNo(m)));
        if (dataUrl) qrImg = '<img class="qr" src="' + esc(dataUrl) + '" alt="QR">';
      }
    } catch (e) {}
    var ec = m.emergencyContact || {};
    var cal = { year: new Date().getFullYear(), month: new Date().getMonth() };
    function calendarHtml() {
      var info = attendanceCalendarDays(sessions, cal.year, cal.month);
      var present = {};
      info.present.forEach(function (d) { present[d] = true; });
      var heads = ['wdSun', 'wdMon', 'wdTue', 'wdWed', 'wdThu', 'wdFri', 'wdSat'].map(function (k) {
        return '<div class="cal-head">' + esc(t(k)) + '</div>';
      }).join('');
      var cells = '';
      for (var i = 0; i < info.firstWeekday; i++) cells += '<div class="cal-day empty"></div>';
      for (var d = 1; d <= info.daysInMonth; d++) {
        cells += '<div class="cal-day' + (present[d] ? ' present' : '') + '">' + d + '</div>';
      }
      var monthLabel = fmtDate(new Date(cal.year, cal.month, 1)).slice(3); // MM-YYYY
      return '<h3>' + esc(t('attCalendar')) + '</h3>' +
        '<div class="row"><button class="btn small secondary" id="calPrev" type="button">' + esc(t('attPrevMonth')) + '</button>' +
        '<b>' + esc(monthLabel) + '</b>' +
        '<button class="btn small secondary" id="calNext" type="button">' + esc(t('attNextMonth')) + '</button></div>' +
        '<div class="cal-grid">' + heads + cells + '</div>' +
        '<p class="small muted">' + esc(t('attDaysPresent')) + ': <b>' + info.present.length + '</b>' +
        (info.present.length ? '' : ' — ' + esc(t('attNoRecord'))) + '</p>';
    }
    function renderCalendar() {
      var c = box.querySelector('#attCal');
      if (!c) return;
      c.innerHTML = calendarHtml();
      c.querySelector('#calPrev').addEventListener('click', function () {
        cal.month--; if (cal.month < 0) { cal.month = 11; cal.year--; }
        renderCalendar();
      });
      c.querySelector('#calNext').addEventListener('click', function () {
        cal.month++; if (cal.month > 11) { cal.month = 0; cal.year++; }
        renderCalendar();
      });
    }
    box.innerHTML = '<div class="card"><h2>' + esc(mName(m)) + '</h2>' +
      '<p>' + esc(mNo(m)) + ' • ' + esc(mMobile(m)) + '</p>' +
      '<p>' + esc(t('plan')) + ': ' + esc(planNameOf(m, plans)) + ' • ' + esc(t('validTill')) + ' ' + esc(fmtDate(mPlanEnd(m))) + '</p>' +
      '<p>' + esc(t('joinDate')) + ': ' + esc(fmtDate(m.joiningDate || m.joinDate)) + ' • ' + esc(t('batch')) + ': ' + esc(m.batch || '-') + '</p>' +
      '<p>' + statusChip(m) + ' ' + esc(t('dueAmount')) + ': ' + esc(fmtINR(mDue(m))) + '</p>' +
      (m.gender ? '<p>' + esc(t('gender')) + ': ' + esc(t('gender' + m.gender.charAt(0).toUpperCase() + m.gender.slice(1))) + '</p>' : '') +
      (m.dob ? '<p>' + esc(t('dob')) + ': ' + esc(fmtDate(m.dob)) + '</p>' : '') +
      (m.address ? '<p>' + esc(t('address')) + ': ' + esc(m.address) + '</p>' : '') +
      ((ec.name || ec.number) ? '<p>' + esc(t('emergencyContact')) + ': ' + esc(ec.name || '') + (ec.number ? ' • ' + esc(ec.number) : '') + '</p>' : '') +
      (m.healthNotes ? '<p>' + esc(t('healthNotes')) + ': ' + esc(m.healthNotes) + '</p>' : '') +
      '<p>' + esc(t('assignedTrainer')) + ': ' + esc(trainer ? (trainer.name || '') : t('noTrainer')) + '</p>' +
      (m.source ? '<p>' + esc(t('source')) + ': ' + esc(t('source' + m.source.charAt(0).toUpperCase() + m.source.slice(1).replace('-', ''))) + '</p>' : '') +
      (m.notes ? '<p>' + esc(t('notes')) + ': ' + esc(m.notes) + '</p>' : '') +
      '<div class="row">' +
      '<button class="btn" id="pfCollect" type="button">' + esc(t('collectFee')) + '</button>' +
      '<button class="btn secondary" id="pfRenew" type="button">' + esc(t('renew')) + '</button>' +
      '</div><div class="row">' +
      '<button class="btn secondary" id="pfFreeze" type="button">' + esc(m.frozen ? t('unfreeze') : t('freeze')) + '</button>' +
      '<button class="btn secondary" id="pfId" type="button">' + esc(t('idCard')) + '</button>' +
      '</div><div class="row">' +
      (mob ? '<a class="btn secondary" href="tel:+' + esc(mob) + '">' + esc(t('call')) + '</a>' : '') +
      (mob ? '<button class="btn secondary" id="pfWa" type="button">' + esc(t('whatsapp')) + '</button>' : '') +
      '<button class="btn secondary" id="pfEdit" type="button">' + esc(t('edit')) + '</button>' +
      '</div></div>' +
      '<div class="card" id="attCal"></div>' +
      '<div class="idcard" id="idCardView" style="display:none">' +
      '<img class="logo" src="assets/utsah-gym-logo-final.png" alt="Utsah Gym">' +
      '<div class="big">Utsah Gym</div>' +
      (m.photoUrl ? '<img class="photo" src="' + esc(m.photoUrl) + '" alt="">' : '') +
      '<div class="big">' + esc(mName(m)) + '</div>' +
      '<div class="meta">' + esc(t('memberId')) + ': ' + esc(mNo(m)) + '<br>' + esc(t('plan')) + ': ' + esc(planNameOf(m, plans)) + '<br>' + esc(t('validTill')) + ': ' + esc(fmtDate(mPlanEnd(m))) + '</div>' +
      qrImg +
      '<div class="meta">' + esc(t('poweredBy')) + '</div></div>';
    renderCalendar();
    box.querySelector('#pfCollect').addEventListener('click', function () { global.App.showScreen('fees'); if (global.MembersUI) global.MembersUI.openCollect(false, m); });
    box.querySelector('#pfRenew').addEventListener('click', function () { global.App.showScreen('fees'); if (global.MembersUI) global.MembersUI.openCollect(true, m); });
    box.querySelector('#pfFreeze').addEventListener('click', function () {
      if (!m.frozen) {
        var reason = global.prompt ? (global.prompt(t('freezeReason')) || '') : '';
        DB.update('members', 'updateMember', m.id || mNo(m), { frozen: true, freezeReason: reason }).then(function () { global.App.rerender(); });
      } else {
        DB.update('members', 'updateMember', m.id || mNo(m), { frozen: false }).then(function () { global.App.rerender(); });
      }
    });
    box.querySelector('#pfId').addEventListener('click', function () {
      var v = box.querySelector('#idCardView');
      v.style.display = v.style.display === 'none' ? 'block' : 'none';
    });
    var waBtn = box.querySelector('#pfWa');
    if (waBtn) waBtn.addEventListener('click', function () {
      global.open('https://wa.me/' + mob, '_blank');
      logWhatsApp('message', mName(m), mMobile(m));
    });
    box.querySelector('#pfEdit').addEventListener('click', function () { openAddMember(el, members, plans, m); });
    }
    box.scrollIntoView();
  }

  Screens.members = function (el) {
    el.innerHTML = '<h1>' + esc(t('membersTitle')) + '</h1><p class="muted">' + esc(t('loading')) + '</p>';
    // Plans with activeOnly:false: the plans box shows archived plans
    // (with a badge, so they can be un-archived); the member/fee forms
    // filter them out themselves.
    return Promise.all([DB.list('members', 'listMembers'), DB.list('plans', 'listPlans', { activeOnly: false })])
      .then(function (res) { renderMembers(el, res[0] || [], res[1] || []); });
  };

  /* ================= FEES ================= */
  var collectPreset = null; // { member, renew } set by openCollect

  function receiptNoOf(p) { return p.receiptNo || p.no || ''; }
  function receiptDateOf(p) { return p.createdAt || p.date || null; }

  function whatsappReceiptText(p, gym) {
    var lines = [
      (gym && gym.name) || 'Utsah Gym',
      t('receiptTitle') + ' — ' + receiptNoOf(p),
      t('date') + ': ' + fmtDate(receiptDateOf(p)),
      t('name') + ': ' + (p.memberName || '') + ' (' + (p.memberNo || '') + ')'
    ];
    if (p.planName || p.plan) lines.push(t('plan') + ': ' + (p.planName || p.plan || ''));
    if (p.settlesPaymentId) lines.push(t('settlesReceipt') + ': ' + (p.settlesReceiptNo || p.settlesPaymentId || ''));
    if (Number(p.joiningFeePaise || 0) > 0) {
      lines.push(t('planAmount') + ': ' + fmtINR((Number(p.amountPaise || 0)) - (Number(p.joiningFeePaise || 0))));
      lines.push(t('joiningFee') + ': ' + fmtINR(p.joiningFeePaise));
    }
    lines.push(
      t('amountPaid') + ': ' + fmtINR(p.paidPaise),
      t('balance') + ': ' + fmtINR(p.duePaise || p.balancePaise || 0),
      t('mode') + ': ' + (p.mode || ''),
      t('thankYou') + ' — ' + t('poweredBy')
    );
    return lines.join('\n');
  }

  function showReceipt(el, p, gym, member) {
    var box = el.querySelector('#receiptBox');
    if (!box) return;
    box.innerHTML = '<div class="receipt"><h2>' + esc(t('receiptTitle')) + '</h2>' +
      '<table>' +
      '<tr><td>' + esc(t('receiptNo')) + '</td><td>' + esc(receiptNoOf(p)) + '</td></tr>' +
      '<tr><td>' + esc(t('date')) + '</td><td>' + esc(fmtDate(receiptDateOf(p))) + '</td></tr>' +
      '<tr><td>' + esc(t('name')) + '</td><td>' + esc(p.memberName || '') + '</td></tr>' +
      ((p.planName || p.plan) ? '<tr><td>' + esc(t('plan')) + '</td><td>' + esc(p.planName || p.plan || '') + '</td></tr>' : '') +
      (p.settlesPaymentId ? '<tr><td>' + esc(t('settlesReceipt')) + '</td><td>' + esc(p.settlesReceiptNo || p.settlesPaymentId || '') + '</td></tr>' : '') +
      ((Number(p.joiningFeePaise || 0) > 0) ? '<tr><td>' + esc(t('planAmount')) + '</td><td>' + esc(fmtINR((Number(p.amountPaise || 0)) - (Number(p.joiningFeePaise || 0)))) + '</td></tr>' +
      '<tr><td>' + esc(t('joiningFee')) + '</td><td>' + esc(fmtINR(p.joiningFeePaise)) + '</td></tr>' : '') +
      '<tr><td>' + esc(t('amountPaid')) + '</td><td>' + esc(fmtINR(p.paidPaise)) + '</td></tr>' +
      '<tr><td>' + esc(t('balance')) + '</td><td>' + esc(fmtINR(p.duePaise || p.balancePaise || 0)) + '</td></tr>' +
      '<tr><td>' + esc(t('mode')) + '</td><td>' + esc(p.mode || '') + '</td></tr>' +
      '</table></div>' +
      '<p class="small muted">' + esc(t('pdfNote')) + '</p>' +
      '<div class="row">' +
      '<button class="btn" id="dlReceipt" type="button">' + esc(t('downloadReceipt')) + '</button>' +
      '<button class="btn secondary" id="waReceipt" type="button">' + esc(t('whatsappReceipt')) + '</button>' +
      '</div>' +
      '<button class="btn danger" id="cancelReceipt" type="button">' + esc(t('cancelReceipt')) + '</button>';
    box.querySelector('#dlReceipt').addEventListener('click', function () {
      if (global.PDF && global.PDF.available()) {
        var doc = global.PDF.receipt(p, gym);
        if (doc) global.PDF.saveDoc(doc, (receiptNoOf(p) || 'receipt') + '.pdf');
      } else { toast(t('error')); }
    });
    box.querySelector('#waReceipt').addEventListener('click', function () {
      var mob = member ? String(mMobile(member)).replace(/\D/g, '') : '';
      if (mob && mob.length === 10) mob = '91' + mob;
      var url = mob
        ? 'https://wa.me/' + mob + '?text=' + encodeURIComponent(whatsappReceiptText(p, gym))
        : 'https://wa.me/?text=' + encodeURIComponent(whatsappReceiptText(p, gym));
      global.open(url, '_blank');
      logWhatsApp('receipt', member ? mName(member) : (p.memberName || ''), member ? mMobile(member) : '');
    });
    box.querySelector('#cancelReceipt').addEventListener('click', function () {
      var reason = global.prompt ? (global.prompt(t('cancelReason')) || '') : '';
      if (!reason) { toast(t('fillRequired')); return; }
      // Store.cancelReceipt(gymId, paymentId, reason). A receipt is never
      // edited — only cancelled with a reason, then re-issued.
      DB.callStrict('cancelReceipt', [p.id || receiptNoOf(p), reason]).then(function () {
        toast(t('receiptCancelled'));
        global.App.rerender();
      }).catch(function (e) { toast((e && e.message) || t('error')); });
    });
    box.scrollIntoView();
  }

  function renderFees(el, members, plans, payments, dues, gym) {
    var readOnly = gym && global.App.isReadOnly(gym);
    var paid = (payments || []).filter(function (p) { return p.status !== 'cancelled'; }).slice(0, 20);
    var html = '<h1>' + esc(t('feesTitle')) + '</h1>';
    if (readOnly) html += '<div class="banner readonly">' + esc(t('readOnlyBanner')) + '</div>';
    html += '<button class="btn" id="collectBtn" type="button" ' + (readOnly ? 'disabled' : '') + '>' + esc(t('collectFee')) + '</button>' +
      '<div id="collectBox"></div><div id="receiptBox"></div>' +
      '<h2>' + esc(t('duesList')) + ' (' + dues.length + ') — ' + esc(t('totalCollected')) + ': ' + esc(fmtINR(paid.reduce(function (s, p) { return s + (Number(p.paidPaise || 0)); }, 0))) + '</h2>';
    if (!dues.length) html += '<p class="muted">' + esc(t('noData')) + '</p>';
    dues.forEach(function (m) {
      html += '<div class="card"><b>' + esc(mName(m)) + '</b> — ' + esc(t('dueAmount')) + ': ' + esc(fmtINR(mDue(m))) +
        ' <button type="button" class="btn small" data-collect="' + esc(m.id || mNo(m)) + '">' + esc(t('payDue')) + '</button>' +
        ' <button type="button" class="btn small secondary" data-remind="' + esc(m.id || mNo(m)) + '">' + esc(t('sendReminder')) + '</button></div>';
    });
    html += '<h2>' + esc(t('paidList')) + '</h2>';
    if (!paid.length) html += '<p class="muted">' + esc(t('noData')) + '</p>';
    paid.forEach(function (p) {
      html += '<div class="card">' + esc(receiptNoOf(p)) + ' — ' + esc(p.memberName || '') + ' — ' + esc(fmtINR(p.paidPaise)) +
        ' • ' + esc(fmtDate(receiptDateOf(p))) + ' • ' + esc(p.mode || '') + '</div>';
    });
    el.innerHTML = html;
    el.querySelector('#collectBtn').addEventListener('click', function () { openCollectForm(el, members, plans, payments, gym, null, false); });
    el.querySelectorAll('[data-collect]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = members.find(function (x) { return String(x.id || mNo(x)) === b.getAttribute('data-collect'); });
        if (m) openCollectForm(el, members, plans, payments, gym, m, false, true);
      });
    });
    el.querySelectorAll('[data-remind]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = members.find(function (x) { return String(x.id || mNo(x)) === b.getAttribute('data-remind'); });
        if (!m) return;
        var mob = String(mMobile(m)).replace(/\D/g, '');
        if (mob.length === 10) mob = '91' + mob;
        var msg = t('dueAmount') + ': ' + fmtINR(mDue(m)) + ' — ' + (gym ? (gym.name || '') : '');
        global.open('https://wa.me/' + mob + '?text=' + encodeURIComponent(msg), '_blank');
        logWhatsApp('reminder', mName(m), mMobile(m));
        toast(t('reminderSent'));
      });
    });
    if (collectPreset) {
      var preset = collectPreset; collectPreset = null;
      openCollectForm(el, members, plans, payments, gym, preset.member || null, !!preset.renew);
    }
  }

  function openCollectForm(el, members, plans, payments, gym, member, isRenew, payDue) {
    var box = el.querySelector('#collectBox');
    var memberOpts = members.map(function (m) {
      return '<option value="' + esc(m.id || mNo(m)) + '" ' + (member && String(m.id || mNo(m)) === String(member.id || mNo(member)) ? 'selected' : '') + '>' + esc(mName(m)) + ' (' + esc(mNo(m)) + ')</option>';
    }).join('');
    // Active plans only, plus the member's current plan even if it was
    // archived since (old members keep theirs, including at renewal).
    var planOpts = (plans || []).filter(function (p) {
      return p.active !== false || (member && String(member.planId) === String(p.id));
    }).map(function (p) {
      var fee = Number(p.joiningFeePaise || 0);
      return '<option value="' + esc(p.id) + '" data-price="' + esc(String(p.pricePaise || 0)) + '" data-days="' + esc(String(p.durationDays || 30)) + '" data-joining="' + esc(String(fee)) + '" ' + (member && member.planId && String(member.planId) === String(p.id) ? 'selected' : '') + '>' + esc(p.name) + ' — ' + esc(fmtINR(p.pricePaise || 0)) + (fee > 0 ? ' • ' + esc(t('joiningFee')) + ': ' + esc(fmtINR(fee)) : '') + '</option>';
    }).join('');
    function planInfoText(planId, m) {
      var p = (plans || []).find(function (x) { return String(x.id) === String(planId); });
      if (!p) return '';
      var bits = [];
      if (p.description) bits.push(p.description);
      if (p.includesPT) bits.push(t('includesPT'));
      // Joining fee is shown only when this member would actually pay it
      // (first payment); on a renewal it is not charged, so it is not shown.
      var fee = firstPaymentJoiningFee(p, payments, m && (m.id || mNo(m)));
      if (fee > 0) bits.push(t('joiningFee') + ': ' + fmtINR(fee) + ' (' + t('joiningFeeFirstOnly') + ')');
      return bits.join(' • ');
    }
    // Pending due for a member: receipts that still owe money, oldest
    // first. Spec 6.4: a member can clear a due in several payments, each
    // payment getting its own receipt (Store.collectFee settles the oldest
    // receipt via settlesPaymentId).
    function duePaymentsFor(m) {
      if (!m) return [];
      return (payments || []).filter(function (p) {
        return String(p.memberId) === String(m.id || mNo(m)) &&
          (p.duePaise || 0) > 0 && p.status !== 'cancelled';
      }).sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
    }
    function dueSum(list) {
      return list.reduce(function (s, p) { return s + (Number(p.duePaise) || 0); }, 0);
    }
    var dueList = duePaymentsFor(member);
    var dueTotal = dueSum(dueList);
    var oldestDue = dueList[0] || null;
    box.innerHTML = '<form id="collectForm" class="card"><h2 id="cfTitle">' + esc(isRenew ? t('renew') : t('collectFee')) + '</h2>' +
      '<label>' + esc(t('selectMember')) + '</label><select id="cfMember">' + memberOpts + '</select>' +
      '<div id="cfDueBox"' + (dueTotal > 0 ? '' : ' style="display:none"') + '>' +
      '<p id="cfDueInfo" class="small"></p>' +
      '<label class="checkline"><input id="cfDue" type="checkbox"' + (payDue && dueTotal > 0 ? ' checked' : '') + '> ' + esc(t('payDue')) + '</label></div>' +
      '<div id="cfPlanBox">' +
      '<label>' + esc(t('selectPlan')) + '</label><select id="cfPlan">' + planOpts + '</select>' +
      '<p class="small muted" id="cfPlanInfo">' + esc(planInfoText(member && member.planId, member)) + '</p>' +
      '<label>' + esc(t('discount')) + '</label><div class="row">' +
      '<input id="cfDisc" type="number" min="0" value="0" style="flex:2">' +
      '<select id="cfDiscType" style="flex:1"><option value="flat">' + esc(t('discountFlat')) + '</option><option value="percent">' + esc(t('discountPercent')) + '</option></select></div>' +
      '<label>' + esc(t('discountReason')) + '</label><input id="cfDiscReason">' +
      '<label class="checkline"><input id="cfPart" type="checkbox"> ' + esc(t('partPayment')) + '</label>' +
      '</div>' +
      '<label>' + esc(t('amountPaid')) + ' (₹)</label><input id="cfPaid" type="number" min="0" step="1">' +
      '<label>' + esc(t('mode')) + '</label><select id="cfMode">' +
      ['modeCash', 'modeUpi', 'modeCard', 'modeBank', 'modeCheque', 'modeOther'].map(function (k) {
        return '<option value="' + k.replace('mode', '') + '">' + esc(t(k)) + '</option>';
      }).join('') + '</select>' +
      '<p id="cfTotal" class="small"></p>' +
      '<button class="btn" type="submit">' + esc(t('save')) + '</button></form>';
    var form = box.querySelector('#collectForm');
    function dueModeOn() { var cb = box.querySelector('#cfDue'); return !!(cb && cb.checked); }
    function syncDueMode() {
      var on = dueModeOn();
      box.querySelector('#cfPlanBox').style.display = on ? 'none' : '';
      box.querySelector('#cfTitle').textContent = on ? t('payDue') : (isRenew ? t('renew') : t('collectFee'));
      if (on) box.querySelector('#cfPaid').value = (dueTotal / 100).toString();
      calc();
    }
    function refreshDueBox() {
      // Recompute the due for the currently selected member.
      var sel = box.querySelector('#cfMember');
      var m = members.find(function (x) { return String(x.id || mNo(x)) === sel.value; });
      dueList = duePaymentsFor(m);
      dueTotal = dueSum(dueList);
      oldestDue = dueList[0] || null;
      var dueBox = box.querySelector('#cfDueBox');
      var info = box.querySelector('#cfDueInfo');
      if (dueTotal > 0) {
        dueBox.style.display = '';
        info.textContent = t('dueAmount') + ': ' + fmtINR(dueTotal) +
          (oldestDue && oldestDue.receiptNo ? ' (' + oldestDue.receiptNo + ')' : '');
      } else {
        dueBox.style.display = 'none';
        var cb = box.querySelector('#cfDue');
        if (cb) cb.checked = false;
      }
      // The member changed, so the joining fee in the plan info may have
      // changed too (first payment vs renewal).
      var planSel = box.querySelector('#cfPlan');
      if (planSel) {
        var cm = members.find(function (x) { return String(x.id || mNo(x)) === box.querySelector('#cfMember').value; });
        box.querySelector('#cfPlanInfo').textContent = planInfoText(planSel.value, cm);
      }
      syncDueMode();
    }
    function calc() {
      if (dueModeOn()) {
        var pay = Math.round(parseFloat(box.querySelector('#cfPaid').value || '0') * 100) || 0;
        box.querySelector('#cfTotal').textContent = t('dueAmount') + ': ' + fmtINR(dueTotal) + ' • ' + t('amountPaid') + ': ' + fmtINR(pay) + ' • ' + t('balance') + ': ' + fmtINR(Math.max(0, dueTotal - pay));
        return { price: dueTotal, discPaise: 0, total: dueTotal, paid: pay, days: 0, settleId: oldestDue ? (oldestDue.id || null) : null, settleReceiptNo: oldestDue ? (oldestDue.receiptNo || '') : '' };
      }
      var planSel = box.querySelector('#cfPlan');
      var opt = planSel.options[planSel.selectedIndex];
      var price = opt ? parseInt(opt.getAttribute('data-price'), 10) || 0 : 0;
      // Joining fee (first payment only): the selected plan's fee, charged
      // only when the selected member has no prior payment. It is added
      // on top of the plan price, after the discount.
      var selMember = members.find(function (x) { return String(x.id || mNo(x)) === box.querySelector('#cfMember').value; });
      var selPlan = (plans || []).find(function (x) { return opt && String(x.id) === String(opt.value); });
      var joining = firstPaymentJoiningFee(selPlan, payments, selMember && (selMember.id || mNo(selMember)));
      var disc = parseFloat(box.querySelector('#cfDisc').value || '0') || 0;
      var discPaise = box.querySelector('#cfDiscType').value === 'percent' ? Math.round(price * disc / 100) : Math.round(disc * 100);
      var total = Math.max(0, price - discPaise) + joining;
      var paidInput = box.querySelector('#cfPaid');
      if (!box.querySelector('#cfPart').checked) paidInput.value = (total / 100).toString();
      var paid = Math.round(parseFloat(paidInput.value || '0') * 100) || 0;
      box.querySelector('#cfTotal').textContent = t('amount') + ': ' + fmtINR(price) + (joining > 0 ? ' + ' + t('joiningFee') + ': ' + fmtINR(joining) : '') + ' — ' + t('discount') + ': ' + fmtINR(discPaise) + ' = ' + fmtINR(total) + ' • ' + t('balance') + ': ' + fmtINR(Math.max(0, total - paid));
      return { price: price, discPaise: discPaise, total: total, paid: paid, joining: joining, days: opt ? parseInt(opt.getAttribute('data-days'), 10) || 30 : 30 };
    }
    ['cfPlan', 'cfDisc', 'cfDiscType', 'cfPart', 'cfPaid'].forEach(function (id) {
      box.querySelector('#' + id).addEventListener('input', calc);
      box.querySelector('#' + id).addEventListener('change', calc);
    });
    box.querySelector('#cfPlan').addEventListener('change', function (ev) {
      var cm = members.find(function (x) { return String(x.id || mNo(x)) === box.querySelector('#cfMember').value; });
      box.querySelector('#cfPlanInfo').textContent = planInfoText(ev.target.value, cm);
    });
    box.querySelector('#cfMember').addEventListener('change', refreshDueBox);
    box.querySelector('#cfDue').addEventListener('change', syncDueMode);
    refreshDueBox();
    // After a fee is saved the dues/paid lists behind the receipt are
    // stale — re-fetch and re-render the fees screen, then show the
    // receipt again in the fresh screen. If the refresh fails, fall back
    // to showing the receipt on the current screen.
    function refreshFeesAndShowReceipt(payment, m) {
      var p = null;
      try { p = Screens.fees(el); } catch (e) { p = null; }
      if (p && typeof p.then === 'function') {
        p.then(function () {
          showReceipt(el, payment, gym, m);
          var rb = el.querySelector('#receiptBox');
          if (rb && rb.scrollIntoView) rb.scrollIntoView();
        }, function () { showReceipt(el, payment, gym, m); });
      } else {
        showReceipt(el, payment, gym, m);
      }
    }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var c = calc();
      var m = members.find(function (x) { return String(x.id || mNo(x)) === box.querySelector('#cfMember').value; });
      if (!m) { toast(t('fillRequired')); return; }
      if (dueModeOn()) {
        // Paying a pending due (spec 6.4): no new plan, no plan extension.
        // The new receipt owes nothing; the settled receipt's due falls by
        // the amount paid (Store handles that via settlesPaymentId).
        if (!c.paid || c.paid <= 0) { toast(t('fillRequired')); return; }
        if (c.paid > dueTotal) { toast(t('payDueTooMuch')); return; }
        if (!c.settleId) { toast(t('error')); return; }
        var dueInput = {
          memberId: m.id || mNo(m), planId: null,
          amountPaise: c.paid, discountPaise: 0, paidPaise: c.paid,
          mode: box.querySelector('#cfMode').value, startDate: Date.now(),
          settlesPaymentId: c.settleId
        };
        if (demo()) {
          var no2 = global.I18N ? global.I18N.nextReceiptNo(payments || []) : 'UG-0001';
          var payment2 = {
            id: uid(), receiptNo: no2, createdAt: Date.now(),
            memberId: dueInput.memberId, memberName: mName(m), memberNo: mNo(m),
            planId: null, planName: '',
            amountPaise: c.paid, joiningFeePaise: 0, discountPaise: 0,
            paidPaise: c.paid, duePaise: 0,
            mode: dueInput.mode, status: 'active',
            startDate: dueInput.startDate, endDate: null,
            settlesPaymentId: c.settleId
          };
          global.Demo.add('payments', payment2);
          if (oldestDue && oldestDue.id) global.Demo.update('payments', oldestDue.id, { duePaise: Math.max(0, (Number(oldestDue.duePaise) || 0) - c.paid) });
          global.Demo.update('members', payment2.memberId, { duePaise: Math.max(0, mDue(m) - c.paid) });
          toast(t('feeCollected'));
          payment2.settlesReceiptNo = c.settleReceiptNo;
          refreshFeesAndShowReceipt(payment2, m);
          return;
        }
        DB.callStrict('collectFee', [dueInput]).then(function (res) {
          if (!res || !res.payment) { toast(t('error')); return; }
          toast(t('feeCollected'));
          res.payment.settlesReceiptNo = c.settleReceiptNo;
          refreshFeesAndShowReceipt(res.payment, m);
        }).catch(function (e) {
          var msg = (e && e.message) || '';
          if (msg.indexOf('GYM_READ_ONLY') !== -1) toast(t('readOnlyBanner'));
          else toast(msg || t('error'));
        });
        return;
      }
      var planId = box.querySelector('#cfPlan').value || null;
      var planSel = box.querySelector('#cfPlan');
      var planOpt = planSel.options[planSel.selectedIndex];
      var planName = planOpt ? planOpt.textContent.split(' — ')[0] : '';
      // Renewal before expiry continues from the current plan end.
      var startDate = Date.now();
      var curEnd = toMs(mPlanEnd(m));
      if (isRenew && curEnd && curEnd > startDate) startDate = curEnd;
      var input = {
        // amountPaise is the plan price only — Store.collectFee adds the
        // first-payment joining fee itself and stores it on the receipt.
        memberId: m.id || mNo(m), planId: planId,
        amountPaise: c.price, discountPaise: c.discPaise, paidPaise: c.paid,
        discountReason: box.querySelector('#cfDiscReason').value.trim(),
        mode: box.querySelector('#cfMode').value, startDate: startDate
      };
      if (demo()) {
        // In-memory demo receipt: Store allocates UG-0001… server-side live.
        var no = global.I18N ? global.I18N.nextReceiptNo(payments || []) : 'UG-0001';
        var payment = {
          id: uid(), receiptNo: no, createdAt: Date.now(),
          memberId: input.memberId, memberName: mName(m), memberNo: mNo(m),
          planId: planId, planName: planName,
          // Demo mirrors Store.collectFee: the receipt total is the plan
          // price + the first-payment joining fee, and the fee is stored
          // on the record so the receipt shows it as its own line.
          amountPaise: c.price + c.joining, joiningFeePaise: c.joining,
          discountPaise: c.discPaise,
          discountReason: input.discountReason || '',
          paidPaise: c.paid, duePaise: Math.max(0, c.total - c.paid),
          mode: input.mode, status: 'active',
          startDate: startDate, endDate: startDate + c.days * 86400000
        };
        global.Demo.add('payments', payment);
        var newEnd = new Date(payment.endDate);
        global.Demo.update('members', payment.memberId, { planId: planId, planEnd: newEnd.toISOString(), duePaise: Math.max(0, mDue(m) - c.paid), status: 'active', frozen: false });
        toast(t('feeCollected'));
        refreshFeesAndShowReceipt(payment, m);
        return;
      }
      // Store.collectFee(gymId, input) -> { payment, receiptNo }. It extends
      // the member's plan window itself; throws GYM_READ_ONLY_TRIAL_ENDED
      // when the trial has auto-closed (day 15).
      DB.callStrict('collectFee', [input]).then(function (res) {
        if (!res || !res.payment) { toast(t('error')); return; }
        toast(t('feeCollected'));
        refreshFeesAndShowReceipt(res.payment, m);
      }).catch(function (e) {
        var msg = (e && e.message) || '';
        if (msg.indexOf('GYM_READ_ONLY') !== -1) toast(t('readOnlyBanner'));
        else toast(msg || t('error'));
      });
    });
    box.scrollIntoView();
  }

  Screens.fees = function (el) {
    el.innerHTML = '<h1>' + esc(t('feesTitle')) + '</h1><p class="muted">' + esc(t('loading')) + '</p>';
    return Promise.all([
      DB.list('members', 'listMembers'), DB.list('plans', 'listPlans', { activeOnly: false }),
      DB.list('payments', 'listPayments'), DB.list('dues', 'listDues'),
      global.App.getGym()
    ]).then(function (res) {
      var dues = res[3] || [];
      if (demo() && !dues.length) {
        dues = (res[0] || []).filter(function (m) { return mDue(m) > 0; });
      }
      renderFees(el, res[0] || [], res[1] || [], res[2] || [], dues, res[4]);
    });
  };

  /* ================= ATTENDANCE ================= */
  var scanStop = null;

  function renderAttendance(el, members, sessions, gym) {
    var todayStr = fmtDate(new Date());
    var inside = sessions.filter(function (s) { return s.checkInAt && !s.checkOutAt; });
    var todayCount = sessions.filter(function (s) { return fmtDate(s.checkInAt) === todayStr; }).length;
    var closing = (gym && gym.closingTime) || '22:00';
    var html = '<h1>' + esc(t('attendanceTitle')) + '</h1>' +
      '<p>' + esc(t('sessionsToday')) + ': <b>' + esc(String(todayCount)) + '</b> • ' + esc(t('insideNow')) + ': <b>' + esc(String(inside.length)) + '</b></p>' +
      '<div class="card"><h2>' + esc(t('scanQr')) + '</h2>' +
      '<p class="small muted">' + esc(t('scanHint')) + ' ' + esc(t('qrFallbackNote')) + '</p>' +
      '<div class="scanbox" id="scanBox" style="display:none"><video id="scanVideo" playsinline muted></video><div class="frame"></div></div>' +
      '<div class="row"><button class="btn" id="startScan" type="button">' + esc(t('scanQr')) + '</button>' +
      '<button class="btn secondary" id="stopScan" type="button">' + esc(t('close')) + '</button></div>' +
      '<p id="scanMsg" class="small"></p></div>' +
      '<div class="card"><h2>' + esc(t('checkIn')) + '</h2>' +
      '<label>' + esc(t('enterNumber')) + '</label><input id="attNum" inputmode="numeric" placeholder="UG1001">' +
      '<label>' + esc(t('enterMobile')) + '</label><input id="attMobile" type="tel" inputmode="numeric">' +
      '<label>' + esc(t('searchName')) + '</label><input id="attName">' +
      '<div id="attMatches"></div></div>' +
      '<h2>' + esc(t('insideNow')) + '</h2><div id="insideList">';
    if (!inside.length) html += '<p class="muted">' + esc(t('noInside')) + '</p>';
    inside.forEach(function (s) {
      var m = members.find(function (x) { return String(x.id || mNo(x)) === String(s.memberId); });
      html += '<div class="card"><b>' + esc(m ? mName(m) : (s.memberName || '')) + '</b> — ' + esc(t('checkInTime')) + ': ' + esc(new Date(toMs(s.checkInAt) || 0).toLocaleTimeString()) +
        ' <button type="button" class="btn small" data-out="' + esc(s.id) + '">' + esc(t('checkOut')) + '</button></div>';
    });
    html += '</div><button class="btn secondary" id="checkoutAll" type="button">' + esc(t('checkOutAll')) + '</button>';
    el.innerHTML = html;

    function doCheckIn(m, allowReason) {
      var payload = { memberId: m.id || mNo(m), source: 'manual' };
      if (allowReason) payload.allowExpiredReason = allowReason;
      if (demo()) {
        global.Demo.add('attendance', {
          id: uid(), memberId: m.id || mNo(m), memberName: mName(m),
          checkInAt: Date.now(), checkOutAt: null, source: 'manual',
          expiredWarning: mStatus(m) === 'expired', allowExpiredReason: allowReason || null
        });
        toast(t('checkedIn'));
        global.App.rerender();
        return;
      }
      // Store.checkIn(gymId, {memberId, source, allowExpiredReason}) ->
      // { duplicate, attendance, expiredWarning }. It ALWAYS records the
      // session; a refusal means simply not calling it.
      DB.callStrict('checkIn', [payload]).then(function (res) {
        if (res && res.expiredWarning && !allowReason) {
          // Should not happen (we ask first) — still recorded; show warning.
          toast(t('expiredWarning'));
        } else {
          toast(t('checkedIn'));
        }
        global.App.rerender();
      }).catch(function (e) { toast((e && e.message) || t('error')); });
    }

    function askAndCheckIn(m) {
      var st = mStatus(m);
      if (st === 'frozen') { toast(t('frozen')); return; }
      if (st === 'expired' || st === 'due') {
        var msg = el.querySelector('#scanMsg');
        msg.textContent = t('expiredWarning');
        var allow = global.confirm ? global.confirm(t('expiredWarning') + ' ' + t('allowEntry') + '?') : true;
        if (!allow) {
          // Refused: no session is recorded — but log the refusal in the
          // activity log so the owner can see it later (integration fix).
          DB.call('logActivity', ['attendance', 'checkin-refused', mName(m) + ' — expired plan, entry refused']);
          return;
        }
        var reason = global.prompt ? (global.prompt(t('refuseReason')) || '') : '';
        doCheckIn(m, reason || t('allowEntry'));
        return;
      }
      doCheckIn(m, null);
    }

    function findMember() {
      var num = el.querySelector('#attNum').value.trim();
      var mob = el.querySelector('#attMobile').value.trim().replace(/\D/g, '');
      var name = el.querySelector('#attName').value.trim().toLowerCase();
      var matches = members.filter(function (m) {
        if (num && String(mNo(m)).toLowerCase() === num.toLowerCase()) return true;
        if (mob && String(mMobile(m)).replace(/\D/g, '').endsWith(mob)) return true;
        if (name && mName(m).toLowerCase().indexOf(name) !== -1) return true;
        return false;
      });
      var box = el.querySelector('#attMatches');
      if (!matches.length) { box.innerHTML = '<p class="small muted">' + esc(t('memberNotFound')) + '</p>'; return; }
      box.innerHTML = matches.slice(0, 5).map(function (m) {
        return '<button type="button" class="list-item" data-checkin="' + esc(m.id || mNo(m)) + '">' + memberAvatar(m) +
          '<span class="main"><span class="t">' + esc(mName(m)) + '</span><br><span class="s">' + esc(mNo(m)) + ' • ' + esc(planNameOf(m, null)) + '</span><br>' + statusChip(m) + '</span></button>';
      }).join('');
      box.querySelectorAll('[data-checkin]').forEach(function (b) {
        b.addEventListener('click', function () {
          var m = members.find(function (x) { return String(x.id || mNo(x)) === b.getAttribute('data-checkin'); });
          if (m) askAndCheckIn(m);
        });
      });
    }
    ['attNum', 'attMobile', 'attName'].forEach(function (id) {
      el.querySelector('#' + id).addEventListener('input', findMember);
    });

    function scanCameraHelp(msg, baseText) {
      // The camera cannot open here: the host window (Muse) grants no
      // camera permission, and no app code can change that. Say so
      // plainly, point at the working number entry, and offer opening the
      // app in Chrome, where the camera works.
      msg.innerHTML = esc(baseText) + ' ' + esc(t('cameraChromeNote')) +
        ' <a href="https://utsahgym.com/app/" target="_blank" rel="noopener">' + esc(t('openInChrome')) + '</a>';
    }

    el.querySelector('#startScan').addEventListener('click', function () {
      var msg = el.querySelector('#scanMsg');
      if (!global.QR || !global.QR.decoderAvailable()) {
        scanCameraHelp(msg, t('qrFallbackNote'));
        return;
      }
      var boxEl = el.querySelector('#scanBox');
      var video = el.querySelector('#scanVideo');
      boxEl.style.display = 'block';
      scanStop = global.QR.scan(video, function (num) {
        var m = members.find(function (x) { return String(mNo(x)) === String(num); });
        if (m) askAndCheckIn(m);
        else msg.textContent = t('memberNotFound');
      }, function (err) {
        scanCameraHelp(msg, (err && err.message === 'no-camera') ? t('cameraUnavailable') : t('cameraDenied'));
        boxEl.style.display = 'none';
      });
    });
    el.querySelector('#stopScan').addEventListener('click', function () {
      if (scanStop) { scanStop(); scanStop = null; }
      el.querySelector('#scanBox').style.display = 'none';
    });
    el.querySelectorAll('[data-out]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sid = b.getAttribute('data-out');
        if (demo()) {
          global.Demo.update('attendance', sid, { checkOutAt: Date.now() });
          toast(t('checkedOut'));
          global.App.rerender();
          return;
        }
        DB.callStrict('checkOut', [sid]).then(function () { toast(t('checkedOut')); global.App.rerender(); })
          .catch(function (e) { toast((e && e.message) || t('error')); });
      });
    });
    el.querySelector('#checkoutAll').addEventListener('click', function () {
      // Store.checkOutAll(gymId, {closingTime}) closes every open session
      // at closing time and flags it autoClosed.
      if (demo()) {
        var now = Date.now();
        inside.forEach(function (s) { global.Demo.update('attendance', s.id, { checkOutAt: now, autoClosed: true }); });
        toast(t('checkedOut'));
        global.App.rerender();
        return;
      }
      DB.callStrict('checkOutAll', [{ closingTime: closing }]).then(function (res) {
        toast(t('checkedOut') + (res && res.closed != null ? ' (' + res.closed + ')' : ''));
        global.App.rerender();
      }).catch(function (e) { toast((e && e.message) || t('error')); });
    });
  }

  Screens.attendance = function (el) {
    el.innerHTML = '<h1>' + esc(t('attendanceTitle')) + '</h1><p class="muted">' + esc(t('loading')) + '</p>';
    return Promise.all([
      DB.list('members', 'listMembers'), DB.list('attendance', 'listAttendance'), global.App.getGym()
    ]).then(function (res) {
      var sessions = res[1] || [];
      var gym = res[2];
      var closing = (gym && gym.closingTime) || '22:00';
      if (demo()) { renderAttendance(el, res[0] || [], sessions, gym); return; }
      // Auto-close: open sessions from a previous day, or (after closing
      // time) today's open sessions, via Store.checkOutAll — flagged
      // autoClosed at 22:00. Only when every open session is closable this
      // way; today's still-inside members before closing time stay open.
      var open = sessions.filter(function (s) { return s.checkInAt && !s.checkOutAt; });
      var todayStr = fmtDate(new Date());
      var stale = open.filter(function (s) { return fmtDate(s.checkInAt) !== todayStr; });
      var now = new Date();
      var parts = closing.split(':');
      var pastClosing = now.getHours() > (parseInt(parts[0], 10) || 22) ||
        (now.getHours() === (parseInt(parts[0], 10) || 22) && now.getMinutes() >= (parseInt(parts[1], 10) || 0));
      var toClose = null;
      if (stale.length && stale.length === open.length) {
        var maxStale = Math.max.apply(null, stale.map(function (s) { return toMs(s.checkInAt) || 0; }));
        toClose = { closingTime: closing, dateMs: maxStale };
      } else if (pastClosing && open.length) {
        toClose = { closingTime: closing };
      }
      if (!toClose) { renderAttendance(el, res[0] || [], sessions, gym); return; }
      return DB.callStrict('checkOutAll', [toClose]).then(function () {
        toast(t('autoClosedToday'));
        return DB.list('attendance', 'listAttendance');
      }).then(function (fresh) {
        renderAttendance(el, res[0] || [], fresh || sessions, gym);
      }).catch(function () {
        renderAttendance(el, res[0] || [], sessions, gym);
      });
    });
  };

  /* ================= MONEY ================= */
  Screens.money = function (el) {
    el.innerHTML = '<h1>' + esc(t('moneyTitle')) + '</h1><p class="muted">' + esc(t('loading')) + '</p>';
    return Promise.all([
      DB.list('payments', 'listPayments'), DB.list('expenses', 'listExpenses')
    ]).then(function (res) {
      var payments = (res[0] || []).filter(function (p) { return p.status !== 'cancelled'; });
      var expenses = res[1] || [];
      var now = new Date();
      var todayStr = fmtDate(now);
      function inMonth(p) { var d = new Date(toMs(p.createdAt || p.date) || 0); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); }
      function isToday(p) { return fmtDate(p.createdAt || p.date) === todayStr; }
      function sum(list) { return list.reduce(function (s, x) { return s + (Number(x.paidPaise != null ? x.paidPaise : x.amountPaise) || 0); }, 0); }
      function sumExp(list) { return list.reduce(function (s, x) { return s + (Number(x.amountPaise || 0)); }, 0); }
      var cashToday = sum(payments.filter(function (p) { return isToday(p) && (p.mode === 'Cash' || p.mode === 'cash'); }));
      var onlineToday = sum(payments.filter(function (p) { return isToday(p) && !(p.mode === 'Cash' || p.mode === 'cash'); }));
      var monthIn = sum(payments.filter(inMonth));
      var monthExp = sumExp(expenses.filter(function (x) { return inMonth({ createdAt: x.date }); }));
      var html = '<h1>' + esc(t('moneyTitle')) + '</h1>' +
        '<div class="grid2">' +
        '<div class="stat"><div class="num">' + esc(fmtINR(cashToday + onlineToday)) + '</div><div class="lbl">' + esc(t('collectedToday')) + '</div></div>' +
        '<div class="stat"><div class="num">' + esc(fmtINR(cashToday)) + '</div><div class="lbl">' + esc(t('cash')) + ' (' + esc(t('today')) + ')</div></div>' +
        '<div class="stat"><div class="num">' + esc(fmtINR(onlineToday)) + '</div><div class="lbl">' + esc(t('online')) + ' (' + esc(t('today')) + ')</div></div>' +
        '<div class="stat"><div class="num">' + esc(fmtINR(monthIn - monthExp)) + '</div><div class="lbl">' + esc(t('net')) + ' (' + esc(t('thisMonth')) + ')</div></div>' +
        '<div class="stat"><div class="num">' + esc(fmtINR(monthIn)) + '</div><div class="lbl">' + esc(t('income')) + ' (' + esc(t('thisMonth')) + ')</div></div>' +
        '<div class="stat"><div class="num">' + esc(fmtINR(monthExp)) + '</div><div class="lbl">' + esc(t('expenses')) + ' (' + esc(t('thisMonth')) + ')</div></div>' +
        '</div>' +
        '<h2>' + esc(t('expenses')) + '</h2>';
      if (!expenses.length) html += '<p class="muted">' + esc(t('noExpenses')) + '</p>';
      expenses.slice(-15).reverse().forEach(function (x) {
        html += '<div class="card">' + (x.photoUrl ? '<img class="bill-thumb" src="' + esc(x.photoUrl) + '" alt=""> ' : '') + '<b>' + esc(x.note || x.title || '') + '</b> — ' + esc(fmtINR(x.amountPaise)) + ' • ' + esc(fmtDate(x.date)) + ' • ' + esc(x.category || '') + '</div>';
      });
      var d0 = new Date();
      var todayIso = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0') + '-' + String(d0.getDate()).padStart(2, '0');
      html += '<form id="expForm" class="card"><h3>' + esc(t('addExpense')) + '</h3>' +
        '<label>' + esc(t('expenseTitle')) + '</label><input id="exTitle" required>' +
        '<label>' + esc(t('expenseAmount')) + ' (₹)</label><input id="exAmt" type="number" min="0" required>' +
        '<label>' + esc(t('date')) + '</label><input id="exDate" type="date" value="' + todayIso + '">' +
        '<label>' + esc(t('mode')) + '</label><select id="exMode">' +
        [['Cash', 'modeCash'], ['UPI', 'modeUpi'], ['Card', 'modeCard'], ['Bank transfer', 'modeBank'], ['Cheque', 'modeCheque'], ['Other', 'modeOther']].map(function (mm) {
          return '<option value="' + mm[0] + '">' + esc(t(mm[1])) + '</option>';
        }).join('') + '</select>' +
        '<label>' + esc(t('category')) + '</label><select id="exCat">' +
        ['rent', 'electricity', 'salary', 'equipment', 'maintenance', 'marketing', 'supplements', 'other'].map(function (c) {
          return '<option value="' + c + '">' + c + '</option>';
        }).join('') + '</select>' +
        '<label>' + esc(t('billPhoto')) + '</label><input id="exPhoto" type="file" accept="image/*">' +
        '<button class="btn" type="submit">' + esc(t('save')) + '</button></form>';
      el.innerHTML = html;
      el.querySelector('#expForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var dateStr = el.querySelector('#exDate').value;
        var rec = {
          note: el.querySelector('#exTitle').value.trim(),
          amountPaise: Math.round(parseFloat(el.querySelector('#exAmt').value || '0') * 100),
          category: el.querySelector('#exCat').value,
          date: dateStr ? new Date(dateStr + 'T00:00:00').getTime() : Date.now(),
          mode: el.querySelector('#exMode').value
        };
        var photoFile = el.querySelector('#exPhoto').files && el.querySelector('#exPhoto').files[0];
        function saveExpense() {
          DB.add('expenses', 'addExpense', rec).then(function () { toast(t('expenseSaved')); global.App.rerender(); });
        }
        if (!photoFile) { saveExpense(); return; }
        // Same downscale treatment as the logo (App.downscaleImageDataUrl):
        // small files stored as-is, large ones downscaled to 512 px /
        // JPEG q0.8. A photo that cannot be shrunk enough is refused with
        // a clear message — the expense is not saved without its photo.
        var FAST_PATH = 500 * 1024;
        if (photoFile.size && photoFile.size <= FAST_PATH) {
          var r = new global.FileReader();
          r.onload = function () { rec.photoUrl = r.result; saveExpense(); };
          r.readAsDataURL(photoFile);
          return;
        }
        if (global.App && typeof global.App.downscaleImageDataUrl === 'function') {
          global.App.downscaleImageDataUrl(photoFile, function (err, url) {
            if (err || !url) { toast(t('photoTooLarge')); return; }
            rec.photoUrl = url;
            saveExpense();
          });
        } else { toast(t('photoTooLarge')); }
      });
    });
  };

  /* Exposed for home quick actions. */
  global.MembersUI = {
    parseCsv: parseCsv,
    validateImportRows: validateImportRows,
    attendanceCalendarDays: attendanceCalendarDays,
    firstPaymentJoiningFee: firstPaymentJoiningFee,
    openAdd: function () {
      showScreenSafe('members');
      global.setTimeout(function () {
        var b = global.document && global.document.getElementById('addMemberBtn');
        if (b) b.click();
      }, 400);
    },
    openCollect: function (renew, member) {
      collectPreset = { member: member || null, renew: !!renew };
      showScreenSafe('fees');
    }
  };
  function showScreenSafe(name) {
    if (global.App) global.App.showScreen(name);
  }
})(typeof window !== 'undefined' ? window : globalThis);
