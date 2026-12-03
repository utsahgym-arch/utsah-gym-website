/* Utsah Gym Live App — Activity log screen (round 2, Spec §6.11) + the
 * WhatsApp sent-log (Spec §6.8), shown as its own section on this screen.
 * Logging already exists (Store.logActivity / writeLog); this is the
 * owner-facing, read-only screen: newest first, search by text/member,
 * filter by section. The WhatsApp log records every tap-to-send from the
 * app (receipt, dues reminder, profile message — logged in members.js;
 * CRM template sends — logged in crm.js) with when, to whom and which
 * message/template; it lives in the gym's "messages" collection, the same
 * as the other records.
 */
(function (global) {
  'use strict';

  // Pure helpers (tested): filterActivity(rows, query, section).
  function filterActivity(rows, query, section) {
    var q = String(query || '').trim().toLowerCase();
    return (rows || []).filter(function (r) {
      if (section && section !== 'all' && r.section !== section) return false;
      if (!q) return true;
      var hay = [r.details, r.action, r.section, r.actorName].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }
  function fmtTime(ms) {
    if (ms == null) return '';
    var d = new Date(typeof ms === 'number' ? ms : new Date(ms).getTime());
    if (isNaN(d.getTime())) return '';
    function p(x) { return (x < 10 ? '0' : '') + x; }
    return p(d.getHours()) + ':' + p(d.getMinutes());
  }

  var pure = { filterActivity: filterActivity, fmtTime: fmtTime };

  /* ---------- browser wiring ---------- */
  if (typeof window !== 'undefined') {
    var T = function (k) {
      if (window.I18N && typeof window.I18N.t === 'function') return window.I18N.t(k);
      return k;
    };
    function esc(s) { return (window.App && window.App.esc) ? window.App.esc(s) : String(s == null ? '' : s); }
    function fmtDate(d) { return (window.I18N && window.I18N.fmtDate) ? window.I18N.fmtDate(d) : String(d || ''); }
    function screenEl() { return document.getElementById('screen'); }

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
        case 'listActivity': {
          var rows = list('activity').slice();
          rows.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
          return rows.slice(0, 200);
        }
        case 'listMessages': {
          var msgs = list('messages').slice();
          msgs.sort(function (a, b) { return ((b.sentAt || b.createdAt || 0) - (a.sentAt || a.createdAt || 0)); });
          return msgs;
        }
        default: throw new Error('Store.' + name + ' unavailable in demo');
      }
    }

    // Section labels: known sections get a translated label, anything
    // else shows its stored name.
    function sectionLabel(section) {
      var map = {
        members: 'membersTitle', fees: 'feesTitle', attendance: 'attendanceTitle',
        plans: 'plansTitle', settings: 'settingsTitle', staff: 'staffTitle'
      };
      var key = map[section];
      return key ? T(key) : String(section || '');
    }
    function messageTypeLabel(type) {
      if (type === 'receipt') return T('receiptTitle');
      if (type === 'reminder') return T('sendReminder');
      return String(type || '');
    }
    function toMs(v) {
      if (v == null) return null;
      if (typeof v === 'number') return v;
      if (typeof v === 'object' && typeof v.toMillis === 'function') return v.toMillis();
      var ms = new Date(v).getTime();
      return isNaN(ms) ? null : ms;
    }

    var allRows = [];
    var allMessages = [];
    var query = '';
    var sectionFilter = 'all';

    async function render(el) {
      var root = el || screenEl();
      if (!root) return;
      try { allRows = await call('listActivity', { limit: 200 }) || []; } catch (e) { allRows = []; }
      try { allMessages = await call('listMessages') || []; } catch (e) { allMessages = []; }
      var sections = [];
      allRows.forEach(function (r) { if (r.section && sections.indexOf(r.section) === -1) sections.push(r.section); });
      var sectionOpts = '<option value="all">' + esc(T('activityAllSections')) + '</option>' +
        sections.map(function (s) { return '<option value="' + esc(s) + '">' + esc(sectionLabel(s)) + '</option>'; }).join('');
      root.innerHTML = '<h1>' + esc(T('activityTitle')) + '</h1>' +
        '<input id="actSearch" type="search" placeholder="' + esc(T('activitySearch')) + '" value="' + esc(query) + '">' +
        '<label>' + esc(T('activitySection')) + '</label><select id="actSection">' + sectionOpts + '</select>' +
        '<div id="actList">' + listHtml() + '</div>' +
        '<h2>' + esc(T('waSentTitle')) + '</h2><div id="waList">' + waHtml() + '</div>';
      root.querySelector('#actSearch').addEventListener('input', function (ev) {
        query = ev.target.value;
        renderList(root);
        var s = root.querySelector('#actSearch');
        s.focus(); s.setSelectionRange(s.value.length, s.value.length);
      });
      root.querySelector('#actSection').addEventListener('change', function (ev) {
        sectionFilter = ev.target.value;
        renderList(root);
      });
    }

    // listHtml/waHtml build the rows as strings (the initial render
    // embeds them in the screen's innerHTML, like the members screen;
    // renderList/renderWa refresh just the list after a search/filter).
    function listHtml() {
      var rows = filterActivity(allRows, query, sectionFilter);
      if (!rows.length) return '<p class="muted">' + esc(T('activityNoEntries')) + '</p>';
      return '<div class="list">' + rows.map(function (r) {
        var ms = toMs(r.createdAt);
        return '<div class="list-row"><div><strong>' + esc(sectionLabel(r.section)) + '</strong> · ' + esc(r.action || '') + '<br>' +
          '<span class="muted">' + esc(r.details || '') + '</span><br>' +
          '<span class="small muted">' + esc(fmtDate(ms)) + ' ' + esc(fmtTime(ms)) + (r.actorName ? ' • ' + esc(r.actorName) : '') + '</span></div></div>';
      }).join('') + '</div>';
    }

    function renderList(root) {
      var el = root || screenEl();
      var box = el && el.querySelector('#actList');
      if (!box) return;
      box.innerHTML = listHtml();
    }

    function waHtml() {
      if (!allMessages.length) return '<p class="muted">' + esc(T('waSentNone')) + '</p>';
      return '<div class="list">' + allMessages.map(function (m) {
        var ms = toMs(m.sentAt || m.createdAt);
        return '<div class="list-row"><div><strong>' + esc(m.name || '') + '</strong> · ' + esc(m.mobile || '') + '<br>' +
          '<span class="muted">' + esc(T('waSentType')) + ': ' + esc(messageTypeLabel(m.type)) + '</span><br>' +
          '<span class="small muted">' + esc(fmtDate(ms)) + ' ' + esc(fmtTime(ms)) + '</span></div></div>';
      }).join('') + '</div>';
    }

    function renderWa(root) {
      var el = root || screenEl();
      var box = el && el.querySelector('#waList');
      if (!box) return;
      box.innerHTML = waHtml();
    }

    window.Activity = { render: render, filterActivity: filterActivity, fmtTime: fmtTime, _pure: pure };
    window.Screens = window.Screens || {};
    window.Screens.activity = function (el) { return render(el); };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = pure;
  }
})(typeof window !== 'undefined' ? window : globalThis);
