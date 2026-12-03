/* Utsah Gym Live App — Staff management screen (round 2, Spec §6.2).
 * Store.listStaff / saveStaff / setPermission already exist; this is the
 * UI: list staff with role, add/edit (name, mobile, role), and the
 * permission switches per staff member.
 *
 * No staff PIN and no staff login here: there is no staff auth flow
 * (only the owner email/password + demo), so a PIN field with nothing
 * verifying it would be security theater. Permissions are the owner's
 * record of what each staff member may do. Enforcement — e.g. a trainer
 * seeing only their assigned members — needs a staff login flow, which
 * does not exist yet.
 */
(function (global) {
  'use strict';

  // Permission keys (Spec §6.2 groups), with the central i18n label key
  // for each. 16 switches in 5 groups.
  var PERM_GROUPS = [
    { labelKey: 'permGroupMembers', perms: [
      { key: 'members.view', labelKey: 'permMembersView' },
      { key: 'members.add', labelKey: 'permMembersAdd' },
      { key: 'members.edit', labelKey: 'permMembersEdit' },
      { key: 'members.delete', labelKey: 'permMembersDelete' },
      { key: 'members.contact', labelKey: 'permMembersContact' } ] },
    { labelKey: 'permGroupDaily', perms: [
      { key: 'daily.attendance', labelKey: 'permDailyAttendance' },
      { key: 'daily.fees', labelKey: 'permDailyFees' },
      { key: 'daily.shop', labelKey: 'permDailyShop' },
      { key: 'daily.bookings', labelKey: 'permDailyBookings' } ] },
    { labelKey: 'permGroupPlans', perms: [
      { key: 'plans.view', labelKey: 'permPlansView' },
      { key: 'plans.edit', labelKey: 'permPlansEdit' } ] },
    { labelKey: 'permGroupReports', perms: [
      { key: 'reports.view', labelKey: 'permReportsView' },
      { key: 'money.income', labelKey: 'permMoneyIncome' },
      { key: 'money.expenses', labelKey: 'permMoneyExpenses' } ] },
    { labelKey: 'permGroupSetup', perms: [
      { key: 'setup.branches', labelKey: 'permSetupBranches' },
      { key: 'setup.plans', labelKey: 'permSetupPlans' },
      { key: 'setup.staff', labelKey: 'permSetupStaff' },
      { key: 'setup.messages', labelKey: 'permSetupMessages' } ] }
  ];
  var ROLES = ['trainer', 'receptionist', 'manager'];

  var pure = { permGroups: PERM_GROUPS, roles: ROLES };

  /* ---------- browser wiring ---------- */
  if (typeof window !== 'undefined') {
    var T = function (k) {
      if (window.I18N && typeof window.I18N.t === 'function') return window.I18N.t(k);
      return k;
    };
    function esc(s) { return (window.App && window.App.esc) ? window.App.esc(s) : String(s == null ? '' : s); }
    function screenEl() { return document.getElementById('screen'); }
    function toast(msg) {
      if (window.App && typeof window.App.toast === 'function') window.App.toast(msg);
      else alert(msg);
    }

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
    var gymIdCache = null;
    function inDemo() {
      return !!(window.App && typeof window.App.isDemo === 'function' && window.App.isDemo());
    }
    function gymId() {
      if (inDemo()) return Promise.resolve('demo-gym');
      if (gymIdCache) return Promise.resolve(gymIdCache);
      if (window.App && typeof window.App.resolveGymId === 'function') {
        return window.App.resolveGymId().then(function (id) { gymIdCache = id; return id; });
      }
      return Promise.resolve(null);
    }
    async function call(name) {
      var args = Array.prototype.slice.call(arguments, 1);
      if (inDemo()) return demoCall(name, args);
      var id = await gymId();
      if (!id) throw new Error('Store.' + name + ' unavailable (no gym)');
      return await callStore.apply(null, [name, id].concat(args));
    }
    async function demoCall(name, args) {
      var D = window.Demo;
      var list = function (kind) { return (D && typeof D.list === 'function') ? D.list(kind) : []; };
      switch (name) {
        case 'listStaff': return list('staff');
        case 'saveStaff': {
          var rec = args[0] || {};
          if (rec.id) { D.update('staff', rec.id, rec); return rec.id; }
          var id = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
          D.add('staff', Object.assign({ id: id }, rec));
          return id;
        }
        case 'setPermission': {
          var staff = list('staff').find(function (x) { return String(x.id) === String(args[0]); });
          if (!staff) throw new Error('STAFF_NOT_FOUND');
          var perms = Object.assign({}, staff.permissions || {});
          perms[args[1]] = !!args[2];
          D.update('staff', staff.id, { permissions: perms });
          return true;
        }
        default: throw new Error('Store.' + name + ' unavailable in demo');
      }
    }

    function roleLabel(role) {
      if (role === 'trainer') return T('roleTrainer');
      if (role === 'receptionist') return T('roleReceptionist');
      if (role === 'manager') return T('roleManager');
      return String(role || '');
    }

    async function render(el) {
      var root = el || screenEl();
      if (!root) return;
      var staff = [];
      try { staff = await call('listStaff', { activeOnly: false }) || []; } catch (e) { staff = []; }
      var html = '<h1>' + esc(T('staffTitle')) + '</h1>' +
        '<button class="btn" id="staffAdd" type="button">' + esc(T('addStaff')) + '</button>' +
        '<div id="staffFormBox"></div><div class="list">';
      if (!staff.length) html += '<p class="muted">' + esc(T('noStaff')) + '</p>';
      staff.forEach(function (s) {
        var onCount = Object.keys(s.permissions || {}).filter(function (k) { return s.permissions[k]; }).length;
        html += '<div class="list-row"><div><strong>' + esc(s.name || '') + '</strong> · ' + esc(s.mobile || '') + '<br>' +
          '<span class="muted">' + esc(roleLabel(s.role)) + (s.active === false ? ' • ' + esc(T('staffInactive')) : '') + ' • ' + onCount + ' ' + esc(T('staffPermissions')) + '</span></div>' +
          '<div class="row-actions"><button class="btn small secondary" data-editstaff="' + esc(s.id) + '">' + esc(T('edit')) + '</button></div></div>';
      });
      html += '</div>';
      root.innerHTML = html;
      root.querySelector('#staffAdd').addEventListener('click', function () { showForm(null, staff, root); });
      root.querySelectorAll('[data-editstaff]').forEach(function (b) {
        b.addEventListener('click', function () {
          var s = staff.find(function (x) { return String(x.id) === String(b.getAttribute('data-editstaff')); });
          if (s) showForm(s, staff, root);
        });
      });
    }

    function showForm(s, staff, root) {
      var el = root || screenEl();
      var box = el.querySelector('#staffFormBox');
      var cur = s || {};
      var perms = Object.assign({}, cur.permissions || {});
      var roleOpts = ROLES.map(function (r) {
        return '<option value="' + r + '"' + (cur.role === r ? ' selected' : '') + '>' + esc(roleLabel(r)) + '</option>';
      }).join('');
      var permHtml = PERM_GROUPS.map(function (g) {
        var switches = g.perms.map(function (p) {
          return '<label class="checkline"><input type="checkbox" data-perm="' + esc(p.key) + '"' + (perms[p.key] ? ' checked' : '') + '> ' + esc(T(p.labelKey)) + '</label>';
        }).join('');
        return '<h3>' + esc(T(g.labelKey)) + '</h3>' + switches;
      }).join('');
      box.innerHTML = '<form id="staffForm" class="card"><h2>' + esc(s ? T('editStaff') : T('addStaff')) + '</h2>' +
        '<label>' + esc(T('name')) + ' *</label><input id="stName" required value="' + esc(cur.name || '') + '">' +
        '<label>' + esc(T('mobile')) + ' *</label><input id="stMobile" type="tel" required inputmode="numeric" value="' + esc(cur.mobile || '') + '">' +
        '<label>' + esc(T('staffRole')) + '</label><select id="stRole">' + roleOpts + '</select>' +
        '<label class="checkline"><input id="stActive" type="checkbox" ' + (cur.active !== false ? 'checked' : '') + '> ' + esc(T('staffActive')) + '</label>' +
        '<h3>' + esc(T('staffPermissions')) + '</h3>' + permHtml +
        '<button class="btn" type="submit">' + esc(T('save')) + '</button> ' +
        '<button class="btn secondary" type="button" id="stCancel">' + esc(T('cancel')) + '</button></form>';
      box.querySelectorAll('[data-perm]').forEach(function (cb) {
        cb.addEventListener('change', function () { perms[cb.getAttribute('data-perm')] = cb.checked; });
      });
      box.querySelector('#stCancel').addEventListener('click', function () { box.innerHTML = ''; });
      box.querySelector('#staffForm').addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var name = box.querySelector('#stName').value.trim();
        var mobile = box.querySelector('#stMobile').value.trim();
        if (!name || !mobile) { toast(T('fillRequired')); return; }
        var rec = {
          name: name, mobile: mobile,
          role: box.querySelector('#stRole').value,
          active: box.querySelector('#stActive').checked,
          permissions: perms
        };
        if (cur.id) rec.id = cur.id;
        try {
          await call('saveStaff', rec);
          toast(T('staffSaved'));
          render(el);
        } catch (e) { toast(T('error')); }
      });
      box.scrollIntoView();
    }

    window.Staff = { render: render, showForm: showForm, permGroups: PERM_GROUPS, roles: ROLES, _pure: pure };
    window.Screens = window.Screens || {};
    window.Screens.staff = function (el) { return render(el); };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = pure;
  }
})(typeof window !== 'undefined' ? window : globalThis);
