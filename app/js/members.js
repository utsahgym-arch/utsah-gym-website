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
 * memberName, planId, planName, amountPaise, discountPaise, paidPaise,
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
  }

  function renderPlans(box, plans) {
    if (!box) return;
    var html = '';
    (plans || []).forEach(function (p) {
      html += '<div class="card"><b>' + esc(p.name || '') + '</b> — ' + esc(fmtINR(p.pricePaise != null ? p.pricePaise : (p.price || 0))) +
        ' • ' + esc(String(p.durationDays || '')) + ' ' + esc(t('days')) +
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
      '<button class="btn" type="submit">' + esc(t('save')) + '</button></form>';
    formBox.querySelector('#planForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var rec = {
        name: formBox.querySelector('#pfName').value.trim(),
        pricePaise: Math.round(parseFloat(formBox.querySelector('#pfPrice').value || '0') * 100),
        durationDays: parseInt(formBox.querySelector('#pfDays').value, 10) || 30
      };
      if (p.id) rec.id = p.id;
      // Store.savePlan(gymId, plan) — add and edit are the same call.
      DB.add('plans', 'savePlan', rec).then(function () { toast(t('planSaved')); global.App.rerender(); });
    });
  }

  function openAddMember(el, members, plans, editMember) {
    var box = el.querySelector('#memberDetail');
    var e = editMember || null;
    var planOpts = '<option value="">—</option>' + (plans || []).map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (e && String(e.planId) === String(p.id) ? ' selected' : '') + '>' + esc(p.name) + ' — ' + esc(fmtINR(p.pricePaise != null ? p.pricePaise : 0)) + '</option>';
    }).join('');
    box.innerHTML = '<form id="addMemberForm" class="card"><h2>' + esc(e ? t('editMember') : t('addMember')) + '</h2>' +
      '<label>' + esc(t('name')) + ' *</label><input id="amName" required value="' + esc(e ? mName(e) : '') + '">' +
      '<label>' + esc(t('mobile')) + ' *</label><input id="amMobile" type="tel" required inputmode="numeric" value="' + esc(e ? mMobile(e) : '') + '">' +
      '<label>' + esc(t('plan')) + '</label><select id="amPlan">' + planOpts + '</select>' +
      '<p class="small muted">' + esc(t('planStartsOnPayment')) + '</p>' +
      '<label>' + esc(t('batch')) + '</label><input id="amBatch" value="' + esc(e ? (e.batch || '') : '') + '">' +
      '<label>' + esc(t('goal')) + '</label><input id="amGoal" value="' + esc(e ? (e.goal || '') : '') + '">' +
      '<label>' + esc(t('photo')) + '</label><input id="amPhoto" type="file" accept="image/*">' +
      '<button class="btn" type="submit">' + esc(t('save')) + '</button>' +
      '<button class="btn secondary" type="button" id="amCancel">' + esc(t('cancel')) + '</button></form>';
    box.querySelector('#amCancel').addEventListener('click', function () { box.innerHTML = ''; });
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
      var planId = box.querySelector('#amPlan').value || null;
      var rec = {
        name: name, mobile: mobile,
        planId: planId,
        batch: box.querySelector('#amBatch').value.trim(),
        goal: box.querySelector('#amGoal').value.trim()
      };
      // A new photo replaces the old one; no new photo keeps the old one.
      if (photoData) rec.photoUrl = photoData;
      if (e) {
        // Edit: update the member in place (Store.updateMember patches;
        // the member number, plan window and payment history are untouched).
        DB.update('members', 'updateMember', e.id || mNo(e), rec).then(function () {
          toast(t('memberSaved'));
          global.App.rerender();
        }).catch(function (err) {
          toast((err && err.message) || t('error'));
        });
        return;
      }
      // Store.addMember assigns the member number (UG1001…) server-side and
      // refuses a duplicate mobile. Plan validity starts on fee collection.
      DB.callStrict('addMember', [rec]).then(function (memberId) {
        if (demo()) { global.Demo.add('members', Object.assign({ id: uid(), memberNo: 'M' + String(members.length + 1).padStart(3, '0'), status: 'active', duePaise: 0 }, rec)); }
        toast(t('memberSaved'));
        if (planId && memberId) {
          var m = { id: memberId, name: name, mobile: mobile, planId: planId };
          global.App.showScreen('fees');
          if (global.MembersUI) global.MembersUI.openCollect(false, m);
        } else {
          global.App.rerender();
        }
      }).catch(function (e) {
        toast((e && e.message) || t('error'));
      });
    });
    box.scrollIntoView();
  }

  function openProfile(el, m, members, plans) {
    var box = el.querySelector('#memberDetail');
    var mob = String(mMobile(m)).replace(/\D/g, '');
    if (mob.length === 10) mob = '91' + mob;
    var qrImg = '';
    try {
      if (global.QR) {
        var dataUrl = global.QR.makeQR(global.QR.memberPayload(mNo(m)));
        if (dataUrl) qrImg = '<img class="qr" src="' + esc(dataUrl) + '" alt="QR">';
      }
    } catch (e) {}
    box.innerHTML = '<div class="card"><h2>' + esc(mName(m)) + '</h2>' +
      '<p>' + esc(mNo(m)) + ' • ' + esc(mMobile(m)) + '</p>' +
      '<p>' + esc(t('plan')) + ': ' + esc(planNameOf(m, plans)) + ' • ' + esc(t('validTill')) + ' ' + esc(fmtDate(mPlanEnd(m))) + '</p>' +
      '<p>' + esc(t('joinDate')) + ': ' + esc(fmtDate(m.joiningDate || m.joinDate)) + ' • ' + esc(t('batch')) + ': ' + esc(m.batch || '-') + '</p>' +
      '<p>' + statusChip(m) + ' ' + esc(t('dueAmount')) + ': ' + esc(fmtINR(mDue(m))) + '</p>' +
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
      '<div class="idcard" id="idCardView" style="display:none">' +
      '<img class="logo" src="assets/utsah-gym-logo-final.png" alt="Utsah Gym">' +
      '<div class="big">Utsah Gym</div>' +
      (m.photoUrl ? '<img class="photo" src="' + esc(m.photoUrl) + '" alt="">' : '') +
      '<div class="big">' + esc(mName(m)) + '</div>' +
      '<div class="meta">' + esc(t('memberId')) + ': ' + esc(mNo(m)) + '<br>' + esc(t('plan')) + ': ' + esc(planNameOf(m, plans)) + '<br>' + esc(t('validTill')) + ': ' + esc(fmtDate(mPlanEnd(m))) + '</div>' +
      qrImg +
      '<div class="meta">' + esc(t('poweredBy')) + '</div></div>';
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
    });
    box.querySelector('#pfEdit').addEventListener('click', function () { openAddMember(el, members, plans, m); });
    box.scrollIntoView();
  }

  Screens.members = function (el) {
    el.innerHTML = '<h1>' + esc(t('membersTitle')) + '</h1><p class="muted">' + esc(t('loading')) + '</p>';
    return Promise.all([DB.list('members', 'listMembers'), DB.list('plans', 'listPlans')])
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
    var planOpts = (plans || []).map(function (p) {
      return '<option value="' + esc(p.id) + '" data-price="' + esc(String(p.pricePaise || 0)) + '" data-days="' + esc(String(p.durationDays || 30)) + '" ' + (member && member.planId && String(member.planId) === String(p.id) ? 'selected' : '') + '>' + esc(p.name) + ' — ' + esc(fmtINR(p.pricePaise || 0)) + '</option>';
    }).join('');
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
      var disc = parseFloat(box.querySelector('#cfDisc').value || '0') || 0;
      var discPaise = box.querySelector('#cfDiscType').value === 'percent' ? Math.round(price * disc / 100) : Math.round(disc * 100);
      var total = Math.max(0, price - discPaise);
      var paidInput = box.querySelector('#cfPaid');
      if (!box.querySelector('#cfPart').checked) paidInput.value = (total / 100).toString();
      var paid = Math.round(parseFloat(paidInput.value || '0') * 100) || 0;
      box.querySelector('#cfTotal').textContent = t('amount') + ': ' + fmtINR(price) + ' — ' + t('discount') + ': ' + fmtINR(discPaise) + ' = ' + fmtINR(total) + ' • ' + t('balance') + ': ' + fmtINR(Math.max(0, total - paid));
      return { price: price, discPaise: discPaise, total: total, paid: paid, days: opt ? parseInt(opt.getAttribute('data-days'), 10) || 30 : 30 };
    }
    ['cfPlan', 'cfDisc', 'cfDiscType', 'cfPart', 'cfPaid'].forEach(function (id) {
      box.querySelector('#' + id).addEventListener('input', calc);
      box.querySelector('#' + id).addEventListener('change', calc);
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
            amountPaise: c.paid, discountPaise: 0,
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
          amountPaise: c.price, discountPaise: c.discPaise,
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
      DB.list('members', 'listMembers'), DB.list('plans', 'listPlans'),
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
        html += '<div class="card"><b>' + esc(x.note || x.title || '') + '</b> — ' + esc(fmtINR(x.amountPaise)) + ' • ' + esc(fmtDate(x.date)) + ' • ' + esc(x.category || '') + '</div>';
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
        DB.add('expenses', 'addExpense', rec).then(function () { toast(t('expenseSaved')); global.App.rerender(); });
      });
    });
  };

  /* Exposed for home quick actions. */
  global.MembersUI = {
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
