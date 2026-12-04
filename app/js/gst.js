/* Utsah Gym — GST invoices (Worker C)
 * window.GST + registers window.Screens.gst
 * Store contract (Worker A, app/js/store.js): Store.getSettings(),
 * Store.saveSettings(patch), Store.createInvoice(data),
 * Store.listInvoices(filter), Store.createCreditNote(data),
 * Store.listCreditNotes(), Store.salesRegister(year, month),
 * Store.listReceipts(filter) — invoices are raised from fee receipts.
 * PDF/download helpers (Worker B): window.PDF.invoice (guarded),
 * window.App.download (guarded).
 *
 * STANDARD FORMAT — follows the government standard format for a tax
 * invoice (CGST Rules, Rule 46), as advised by the CA. Rule 46 prescribes
 * the mandatory PARTICULARS, not one fixed visual layout. A tax invoice
 * cannot be issued while no GSTIN is set (Store.createInvoice throws
 * GSTIN_NOT_SET); plain fee receipts are not tax invoices and need no GSTIN.
 * Amounts in paise. Dates shown DD-MM-YYYY.
 * GST math: inclusive total -> taxable = total / (1 + rate); same state
 * (gym state == place of supply) => CGST + SGST split equally; otherwise
 * IGST only. Invoice number: UG/<BRANCH max 4>/<YY>/NNNN per branch + FY
 * (max 15 characters, inside Rule 46(b)'s 16-character limit).
 */
(function () {
  'use strict';

  // CA-confirmed 4 Dec 2026: gym/fitness services are 5% WITHOUT ITC
  // (56th GST Council, Notification 15/2025-CT(R)); SAC 999723 confirmed.
  // These are the defaults wherever a gym has not set its own values.
  var GST_DEFAULT_RATE = 5;
  var GST_DEFAULT_SAC = '999723';

  var KEYS = {
    mr: {
      'gst.title': 'जीएसटी इनव्हॉइस',
      'gst.subtitle': 'फीच्या पावतीवरून टॅक्स इनव्हॉइस बनवा. हा फॉरमॅट सरकारच्या प्रमाणित फॉरमॅटप्रमाणे आहे.',
      'gst.draftNote': 'हा इनव्हॉइस फॉरमॅट सरकारच्या प्रमाणित फॉरमॅटप्रमाणे आहे (सीजीएसटी नियम, नियम ४६), सीएच्या सल्ल्यानुसार.',
      'gst.gstinRequired': 'जीएसटी नोंदणी अजून झालेली नाही. जीएसटीआयएन सेटिंग्जमध्ये टाकल्याशिवाय टॅक्स इनव्हॉइस देता येणार नाही.',
      'gst.gstPendingNote': 'जीएसटी नोंदणी अजून प्रलंबित आहे. व्यवसाय ठराविक उलाढालीच्या मर्यादेपर्यंत पोहोचल्यावर नोंदणी होते; जीएसटीआयएन नंतर इथे टाकता येईल.',
      'gst.settings': 'जीएसटी सेटिंग्ज',
      'gst.gstin': 'जीएसटीआयएन',
      'gst.legalName': 'कायदेशीर नाव',
      'gst.state': 'राज्य',
      'gst.address': 'पत्ता',
      'gst.taxRate': 'जीएसटी दर (%)',
      'gst.sac': 'एसएसी कोड',
      'gst.branch': 'शाखा',
      'gst.branchCode': 'शाखा कोड',
      'gst.save': 'जतन करा',
      'gst.saved': 'जतन झालं.',
      'gst.newInvoice': 'नवीन इनव्हॉइस बनवा',
      'gst.member': 'मेंबर',
      'gst.recipientAddress': 'पावतीधारकाचा पत्ता',
      'gst.receipt': 'पावती',
      'gst.placeOfSupply': 'पुरवठ्याचं राज्य',
      'gst.amount': 'रक्कम (एकूण, जीएसटीसह)',
      'gst.description': 'तपशील',
      'gst.create': 'इनव्हॉइस बनवा',
      'gst.invoiceNo': 'इनव्हॉइस नंबर',
      'gst.date': 'तारीख',
      'gst.taxable': 'करपात्र रक्कम',
      'gst.cgst': 'सीजीएसटी',
      'gst.sgst': 'एसजीएसटी',
      'gst.igst': 'आयजीएसटी',
      'gst.total': 'एकूण',
      'gst.invoices': 'इनव्हॉइस',
      'gst.creditNotes': 'क्रेडिट नोट',
      'gst.newCreditNote': 'क्रेडिट नोट बनवा',
      'gst.creditReason': 'कारण',
      'gst.creditCancel': 'पावती रद्द केली',
      'gst.creditRefund': 'परतावा',
      'gst.creditOther': 'इतर',
      'gst.register': 'विक्री नोंदवही',
      'gst.registerNote': 'महिन्याची विक्री नोंदवही — सीएला द्यायला सीएसव्ही किंवा पीडीएफ डाऊनलोड करा.',
      'gst.downloadCsv': 'सीएसव्ही डाऊनलोड करा',
      'gst.downloadPdf': 'पीडीएफ डाऊनलोड करा',
      'gst.viewPdf': 'PDF डाउनलोड करा',
      'gst.pdfUnavailable': 'पीडीएफ अजून उपलब्ध नाही. कृपया नंतर प्रयत्न करा.',
      'gst.noInvoices': 'अजून एकही इनव्हॉइस नाही.',
      'gst.noRegister': 'या महिन्यात अजून नोंदी नाहीत.',
      'gst.required': 'मेंबर, रक्कम आणि पुरवठ्याचं राज्य भरणं गरजेचं आहे.',
      'gst.storeMissing': 'जीएसटीची माहिती अजून उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',
      'gst.back': 'मागे',
      'gst.month': 'महिना',
      'gst.year': 'वर्ष',
      'gst.cancel': 'रद्द करा'
    },
    hi: {
      'gst.title': 'जीएसटी इनवॉइस',
      'gst.subtitle': 'फीस की रसीद से टैक्स इनवॉइस बनाएँ। यह फॉर्मेट सरकार के मानक फॉर्मेट के अनुसार है।',
      'gst.draftNote': 'यह इनवॉइस फॉर्मेट सरकार के मानक फॉर्मेट के अनुसार है (सीजीएसटी नियम, नियम ४६), सीए की सलाह पर।',
      'gst.gstinRequired': 'जीएसटी पंजीकरण अभी नहीं हुआ है। जीएसटीआईएन सेटिंग्स में डाले बिना टैक्स इनवॉइस नहीं दिया जा सकता।',
      'gst.gstPendingNote': 'जीएसटी पंजीकरण अभी लंबित है। व्यवसाय के निर्धारित टर्नओवर सीमा तक पहुँचने पर पंजीकरण होता है; जीएसटीआईएन बाद में यहाँ डाला जा सकता है।',
      'gst.settings': 'जीएसटी सेटिंग्स',
      'gst.gstin': 'जीएसटीआईएन',
      'gst.legalName': 'कानूनी नाम',
      'gst.state': 'राज्य',
      'gst.address': 'पता',
      'gst.taxRate': 'जीएसटी दर (%)',
      'gst.sac': 'एसएसी कोड',
      'gst.branch': 'शाखा',
      'gst.branchCode': 'शाखा कोड',
      'gst.save': 'सहेजें',
      'gst.saved': 'सहेजा गया।',
      'gst.newInvoice': 'नया इनवॉइस बनाएँ',
      'gst.member': 'मेंबर',
      'gst.recipientAddress': 'प्राप्तकर्ता का पता',
      'gst.receipt': 'रसीद',
      'gst.placeOfSupply': 'आपूर्ति का राज्य',
      'gst.amount': 'रकम (कुल, जीएसटी सहित)',
      'gst.description': 'विवरण',
      'gst.create': 'इनवॉइस बनाएँ',
      'gst.invoiceNo': 'इनवॉइस नंबर',
      'gst.date': 'तारीख',
      'gst.taxable': 'कर योग्य रकम',
      'gst.cgst': 'सीजीएसटी',
      'gst.sgst': 'एसजीएसटी',
      'gst.igst': 'आईजीएसटी',
      'gst.total': 'कुल',
      'gst.invoices': 'इनवॉइस',
      'gst.creditNotes': 'क्रेडिट नोट',
      'gst.newCreditNote': 'क्रेडिट नोट बनाएँ',
      'gst.creditReason': 'कारण',
      'gst.creditCancel': 'रसीद रद्द की',
      'gst.creditRefund': 'वापसी',
      'gst.creditOther': 'अन्य',
      'gst.register': 'बिक्री रजिस्टर',
      'gst.registerNote': 'महीने का बिक्री रजिस्टर — सीए को देने के लिए सीएसवी या पीडीएफ डाउनलोड करें।',
      'gst.downloadCsv': 'सीएसवी डाउनलोड करें',
      'gst.downloadPdf': 'पीडीएफ डाउनलोड करें',
      'gst.viewPdf': 'PDF डाउनलोड करें',
      'gst.pdfUnavailable': 'पीडीएफ अभी उपलब्ध नहीं है। कृपया बाद में कोशिश करें।',
      'gst.noInvoices': 'अभी कोई इनवॉइस नहीं है।',
      'gst.noRegister': 'इस महीने अभी कोई प्रविष्टि नहीं है।',
      'gst.required': 'मेंबर, रकम और आपूर्ति का राज्य भरना ज़रूरी है।',
      'gst.storeMissing': 'जीएसटी की जानकारी अभी उपलब्ध नहीं है। कृपया थोड़ी देर में फिर से कोशिश करें।',
      'gst.back': 'वापस',
      'gst.month': 'महीना',
      'gst.year': 'वर्ष',
      'gst.cancel': 'रद्द करें'
    },
    en: {
      'gst.title': 'GST Invoices',
      'gst.subtitle': 'Make a tax invoice from a fee receipt. This format follows the government standard format.',
      'gst.draftNote': 'This invoice format follows the government standard format (CGST Rules, Rule 46), as advised by the CA.',
      'gst.gstinRequired': 'GST registration is pending. A tax invoice cannot be issued until the GSTIN is entered in GST Settings.',
      'gst.gstPendingNote': 'GST registration is pending. Registration happens once the business reaches the prescribed turnover limit; the GSTIN can be entered here later.',
      'gst.settings': 'GST settings',
      'gst.gstin': 'GSTIN',
      'gst.legalName': 'Legal name',
      'gst.state': 'State',
      'gst.address': 'Address',
      'gst.taxRate': 'GST rate (%)',
      'gst.sac': 'SAC code',
      'gst.branch': 'Branch',
      'gst.branchCode': 'Branch code',
      'gst.save': 'Save',
      'gst.saved': 'Saved.',
      'gst.newInvoice': 'Create new invoice',
      'gst.member': 'Member',
      'gst.recipientAddress': 'Recipient address',
      'gst.receipt': 'Receipt',
      'gst.placeOfSupply': 'Place of supply state',
      'gst.amount': 'Amount (total, including GST)',
      'gst.description': 'Description',
      'gst.create': 'Create invoice',
      'gst.invoiceNo': 'Invoice number',
      'gst.date': 'Date',
      'gst.taxable': 'Taxable value',
      'gst.cgst': 'CGST',
      'gst.sgst': 'SGST',
      'gst.igst': 'IGST',
      'gst.total': 'Total',
      'gst.invoices': 'Invoices',
      'gst.creditNotes': 'Credit notes',
      'gst.newCreditNote': 'Create credit note',
      'gst.creditReason': 'Reason',
      'gst.creditCancel': 'Receipt cancelled',
      'gst.creditRefund': 'Refund',
      'gst.creditOther': 'Other',
      'gst.register': 'Sales register',
      'gst.registerNote': 'Monthly sales register — download CSV or PDF to give to the CA.',
      'gst.downloadCsv': 'Download CSV',
      'gst.downloadPdf': 'Download PDF',
      'gst.viewPdf': 'Download PDF',
      'gst.pdfUnavailable': 'PDF is not available yet. Please try again later.',
      'gst.noInvoices': 'No invoices yet.',
      'gst.noRegister': 'No entries this month yet.',
      'gst.required': 'Member, amount and place of supply state are required.',
      'gst.storeMissing': 'GST data is not available yet. Please try again in a little while.',
      'gst.back': 'Back',
      'gst.month': 'Month',
      'gst.year': 'Year',
      'gst.cancel': 'Cancel'
    }
  };

  var INDIAN_STATES = [
    'Maharashtra', 'Delhi', 'Karnataka', 'Tamil Nadu', 'Telangana', 'Gujarat',
    'Uttar Pradesh', 'West Bengal', 'Rajasthan', 'Madhya Pradesh', 'Kerala',
    'Punjab', 'Haryana', 'Bihar', 'Odisha', 'Assam', 'Goa', 'Chhattisgarh',
    'Jharkhand', 'Uttarakhand', 'Himachal Pradesh', 'Jammu and Kashmir',
    'Andhra Pradesh', 'Tripura', 'Manipur', 'Meghalaya', 'Nagaland', 'Mizoram',
    'Arunachal Pradesh', 'Sikkim', 'Ladakh', 'Chandigarh', 'Puducherry',
    'Andaman and Nicobar Islands', 'Dadra and Nagar Haveli and Daman and Diu', 'Lakshadweep'
  ];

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
  function fmtMoney(paise) {
    return '₹' + ((paise || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtDate(d) {
    if (!d) return '';
    var dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) return '';
    var dd = String(dt.getDate()).padStart(2, '0');
    var mm = String(dt.getMonth() + 1).padStart(2, '0');
    return dd + '-' + mm + '-' + dt.getFullYear();
  }
  // Financial year for a date: April–March, e.g. 2026-27.
  function fyFor(d) {
    var dt = d instanceof Date ? d : new Date(d);
    var y = dt.getFullYear();
    var m = dt.getMonth(); // 0-based; April = 3
    if (m >= 3) return y + '-' + String((y + 1) % 100).padStart(2, '0');
    return (y - 1) + '-' + String(y % 100).padStart(2, '0');
  }
  // Two-digit financial-year start, e.g. '26' for FY 2026-27. Used in the
  // invoice number so it stays inside Rule 46(b)'s 16-character limit.
  function fyShort(d) {
    return fyFor(d).slice(2, 4);
  }
  // Invoice number series per branch + financial year.
  // Rule 46(b): consecutive serial, unique per FY, max 16 characters.
  // UG/<BRANCH max 4>/<YY>/NNNN is at most 15 characters.
  function invoiceNumber(branchCode, date, seq) {
    var code = String(branchCode || 'MAIN').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'MAIN';
    return 'UG/' + code + '/' + fyShort(date) + '/' + String(seq).padStart(4, '0');
  }
  function creditNoteNumber(branchCode, date, seq) {
    // Rule 53: a credit note carries its own consecutive serial, unique
    // per FY, also capped at 16 characters. Branch is dropped here to
    // stay inside the cap (the linked invoice keeps the branch).
    return 'UG/CN/' + fyShort(date) + '/' + String(seq).padStart(4, '0');
  }
  // GST split on an INCLUSIVE total (paise). Same state => CGST+SGST,
  // other state => IGST. Rounding: cgst = round(tax/2), sgst = tax - cgst,
  // so cgst + sgst always equals the tax exactly.
  function splitTax(totalPaise, ratePct, sameState) {
    var total = Math.round(totalPaise || 0);
    var rate = Number(ratePct) || 0;
    var taxable = rate > 0 ? Math.round(total / (1 + rate / 100)) : total;
    var tax = total - taxable;
    if (sameState) {
      var cgst = Math.round(tax / 2);
      return { taxable: taxable, cgst: cgst, sgst: tax - cgst, igst: 0, total: total, rate: rate };
    }
    return { taxable: taxable, cgst: 0, sgst: 0, igst: tax, total: total, rate: rate };
  }
  function registerToCsv(rows) {
    var head = ['Invoice No', 'Date', 'Member', 'Description', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'];
    function cell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
    var lines = [head.map(cell).join(',')];
    rows.forEach(function (r) {
      lines.push([
        r.invoiceNo || '', fmtDate(r.date), r.memberName || '', r.description || '',
        (((r.taxablePaise != null ? r.taxablePaise : r.taxable) || 0) / 100).toFixed(2),
        (((r.cgstPaise != null ? r.cgstPaise : r.cgst) || 0) / 100).toFixed(2),
        (((r.sgstPaise != null ? r.sgstPaise : r.sgst) || 0) / 100).toFixed(2),
        (((r.igstPaise != null ? r.igstPaise : r.igst) || 0) / 100).toFixed(2),
        (((r.totalPaise != null ? r.totalPaise : r.total) || 0) / 100).toFixed(2)
      ].map(cell).join(','));
    });
    return lines.join('\n');
  }

  var pure = {
    esc: esc, fmtINR: fmtINR, fmtMoney: fmtMoney, fmtDate: fmtDate,
    fyFor: fyFor, fyShort: fyShort, invoiceNumber: invoiceNumber, creditNoteNumber: creditNoteNumber,
    splitTax: splitTax, registerToCsv: registerToCsv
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

    /* Gym resolution + demo routing (integration fix) — same pattern as
     * crm.js: every Store function takes gymId FIRST, and this module's
     * original calls never passed one. call() resolves the current gym
     * id and prepends it; in demo mode it answers from Demo's in-memory
     * sample data (invoices live in Demo's 'invoices' kind). */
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
    /* Demo-mode equivalents (in-memory sample data only, nothing saved).
     * Settings live in Demo (one shared object — see demo.js): the App
     * Settings screen and this GST screen must see the same GSTIN, or a
     * GSTIN saved in Settings never unlocks the invoice form in demo. */
    var demoSettings = null; // fallback mirror, used only if Demo lacks settings
    function demoSettingsGet() {
      var D = window.Demo;
      if (D && typeof D.getSettings === 'function') { try { return D.getSettings() || {}; } catch (e) { return demoSettings || {}; } }
      return demoSettings || {};
    }
    function demoSettingsSave(patch) {
      var D = window.Demo;
      if (D && typeof D.saveSettings === 'function') { try { D.saveSettings(patch || {}); } catch (e) {} }
      demoSettings = Object.assign({}, demoSettings || {}, patch || {});
    }
    async function demoCall(name, args) {
      var D = window.Demo;
      var list = function (kind) { return (D && typeof D.list === 'function') ? D.list(kind) : []; };
      switch (name) {
        case 'getSettings':
          return Object.assign({ gstin: '', legalName: 'Power Fitness Gym', state: 'Maharashtra', address: '', taxRate: GST_DEFAULT_RATE, sac: GST_DEFAULT_SAC, branchCode: 'MAIN' }, demoSettingsGet());
        case 'listInvoices': return list('invoices');
        case 'listCreditNotes': {
          var out = [];
          list('invoices').forEach(function (inv) {
            (inv.creditNotes || []).forEach(function (cn) {
              out.push(Object.assign({}, cn, { invoiceId: inv.id, invoiceNo: inv.invoiceNo || '', invoiceDate: inv.createdAt || null, memberName: cn.memberName || inv.memberName || '', date: cn.createdAt || inv.createdAt || null, totalPaise: cn.amountPaise || 0 }));
            });
          });
          return out.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
        }
        case 'saveSettings': demoSettingsSave(args[0] || {}); return true;
        case 'salesRegister': {
          var month = args[0];
          var invs = list('invoices').filter(function (i) { return (i.monthKey || '') === month; });
          var sum = function (f) { return invs.reduce(function (s, i) { return s + (Number(i[f]) || 0); }, 0); };
          var credit = invs.reduce(function (s, i) { return s + (i.creditNotes || []).reduce(function (a, c) { return a + (Number(c.amountPaise) || 0); }, 0); }, 0);
          return { month: month, invoices: invs, totalPaise: sum('totalPaise'), creditPaise: credit, netPaise: sum('totalPaise') - credit, cgstPaise: sum('cgstPaise'), sgstPaise: sum('sgstPaise'), igstPaise: sum('igstPaise') };
        }
        case 'listReceipts': {
          var pays = list('payments');
          if (args[0] && args[0].invoiced === false) {
            var used = {};
            list('invoices').forEach(function (inv) { if (inv.receiptId) used[inv.receiptId] = true; });
            pays = pays.filter(function (p) { return !used[p.id]; });
          }
          return pays;
        }
        case 'createInvoice': {
          var data = args[0] || {};
          var inv = Object.assign({}, data, {
            id: 'demo-inv-' + Date.now(),
            invoiceNo: 'UG/MAIN/' + fyShort(new Date()) + '/DEMO',
            createdAt: Date.now(), monthKey: (new Date().toISOString().slice(0, 7)),
            status: 'issued', creditNotes: []
          });
          D.add('invoices', inv);
          return inv;
        }
        case 'createCreditNote': {
          var invId = args[0], cdata = args[1] || {};
          var inv = list('invoices').find(function (i) { return String(i.id) === String(invId); });
          if (!inv) throw new Error('INVOICE_NOT_FOUND');
          // Demo mirrors Store.createCreditNote: its own number series
          // UG/CN/<YY>/NNNN (count of existing credit notes + 1), the tax
          // split of the corrected amount, and the member name.
          var seq = list('invoices').reduce(function (s, i) { return s + ((i.creditNotes || []).length); }, 0) + 1;
          var split = cdata.taxable != null || cdata.taxablePaise != null
            ? { taxable: Number(cdata.taxablePaise != null ? cdata.taxablePaise : cdata.taxable) || 0, cgst: Number(cdata.cgstPaise != null ? cdata.cgstPaise : cdata.cgst) || 0, sgst: Number(cdata.sgstPaise != null ? cdata.sgstPaise : cdata.sgst) || 0, igst: Number(cdata.igstPaise != null ? cdata.igstPaise : cdata.igst) || 0 }
            : splitTax(Number(cdata.amountPaise) || 0, GST_DEFAULT_RATE, true);
          var note = {
            id: 'cn_' + Date.now(),
            creditNoteNo: creditNoteNumber('MAIN', new Date(), seq),
            amountPaise: Number(cdata.amountPaise) || 0,
            reason: cdata.reason || '',
            taxablePaise: split.taxable, cgstPaise: split.cgst, sgstPaise: split.sgst, igstPaise: split.igst,
            memberName: cdata.memberName || inv.memberName || '',
            createdAt: Date.now()
          };
          D.update('invoices', inv.id, { creditNotes: (inv.creditNotes || []).concat([note]), status: 'credit-noted' });
          return note;
        }
        default: throw new Error('Store.' + name + ' unavailable in demo');
      }
    }
    function screenEl() { return document.getElementById('screen'); }
    function toast(msg) {
      if (window.App && typeof window.App.toast === 'function') window.App.toast(msg);
      else alert(msg);
    }
    function download(filename, content, mime) {
      if (window.App && typeof window.App.download === 'function') {
        window.App.download(filename, content, mime);
        return true;
      }
      // Fallback: plain browser download.
      try {
        var blob = new Blob([content], { type: mime || 'text/plain' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        return true;
      } catch (e) { return false; }
    }
    function stateOptions(selected) {
      return INDIAN_STATES.map(function (s) {
        return '<option' + (s === selected ? ' selected' : '') + '>' + esc(s) + '</option>';
      }).join('');
    }
    function fieldRow(label, inner) {
      return '<label class="field"><span>' + esc(label) + '</span>' + inner + '</label>';
    }

    // Same cache pattern as admin.js: a language switch re-renders from
    // this instead of waiting on Firestore again.
    var lastGst = null;
    var lastGstAt = 0;
    var GST_CACHE_MS = 60000; // 1 minute

    async function loadGstData() {
      var settings = {};
      var invoices = [];
      var creditNotes = [];
      try { settings = await call('getSettings') || {}; } catch (e) { settings = {}; }
      try { invoices = await call('listInvoices', {}) || []; } catch (e) { invoices = []; }
      try { creditNotes = await call('listCreditNotes') || []; } catch (e) { creditNotes = []; }
      return { settings: settings, invoices: invoices, creditNotes: creditNotes };
    }

    async function render(force) {
      var el = screenEl();
      if (!el) return;
      var data;
      if (!force && lastGst && (Date.now() - lastGstAt) < GST_CACHE_MS) {
        // Language switch / quick revisit: rebuild the labels from the
        // cached data, instantly, in the current language.
        data = lastGst;
      } else {
        data = await loadGstData();
        lastGst = data;
        lastGstAt = Date.now();
      }
      var settings = data.settings;
      var invoices = data.invoices;
      var creditNotes = data.creditNotes;

      var invRows = invoices.length ? invoices.map(function (inv, i) {
        return '<div class="list-row"><div><strong>' + esc(inv.invoiceNo || '') + '</strong> · ' + esc(fmtDate(inv.date)) + '<br>' +
          '<span class="muted">' + esc(inv.memberName || '') + ' · ' + esc(fmtMoney(inv.totalPaise != null ? inv.totalPaise : inv.total)) + '</span></div>' +
          '<div class="row-actions"><button class="btn small" data-inv-pdf="' + i + '">' + esc(T('gst.viewPdf')) + '</button></div></div>';
      }).join('') : '<p class="muted">' + esc(T('gst.noInvoices')) + '</p>';

      var cnRows = creditNotes.length ? creditNotes.map(function (cn, i) {
        return '<div class="list-row"><div><strong>' + esc(cn.creditNoteNo || cn.invoiceNo || '') + '</strong> · ' + esc(fmtDate(cn.date)) + '<br>' +
          '<span class="muted">' + esc(cn.memberName || '') + ' · ' + esc(fmtMoney(cn.totalPaise != null ? cn.totalPaise : cn.total)) + ' · ' + esc(cn.reason || '') + '</span></div>' +
          '<div class="row-actions"><button class="btn small" data-cn-pdf="' + i + '">' + esc(T('gst.viewPdf')) + '</button></div></div>';
      }).join('') : '<p class="muted">—</p>';

      var now = new Date();
      var monthOpts = '';
      for (var m = 1; m <= 12; m++) {
        monthOpts += '<option value="' + m + '"' + (m === now.getMonth() + 1 ? ' selected' : '') + '>' + m + '</option>';
      }

      el.innerHTML =
        '<div class="card"><h2>' + esc(T('gst.title')) + '</h2><p class="muted">' + esc(T('gst.subtitle')) + '</p>' +
        '<p class="notice"><strong>' + esc(T('gst.draftNote')) + '</strong></p>' +
        '<div class="toolbar"><button class="btn primary" id="gst-new">' + esc(T('gst.newInvoice')) + '</button> ' +
        '<button class="btn" id="gst-cn">' + esc(T('gst.newCreditNote')) + '</button></div></div>' +

        '<div class="card"><h3>' + esc(T('gst.settings')) + '</h3><form id="gst-settings-form">' +
        fieldRow(T('gst.gstin'), '<input name="gstin" value="' + esc(settings.gstin || '') + '">') +
        fieldRow(T('gst.legalName'), '<input name="legalName" value="' + esc(settings.legalName || settings.gymName || '') + '">') +
        fieldRow(T('gst.state'), '<select name="state">' + stateOptions(settings.state || 'Maharashtra') + '</select>') +
        fieldRow(T('gst.address'), '<textarea name="address">' + esc(settings.address || '') + '</textarea>') +
        fieldRow(T('gst.taxRate'), '<input name="taxRate" type="number" min="0" max="28" step="0.01" value="' + esc(settings.taxRate != null ? settings.taxRate : GST_DEFAULT_RATE) + '">') +
        fieldRow(T('gst.sac'), '<input name="sac" value="' + esc(settings.sac || GST_DEFAULT_SAC) + '">') +
        fieldRow(T('gst.branchCode'), '<input name="branchCode" value="' + esc(settings.branchCode || 'MAIN') + '">') +
        '<button type="submit" class="btn primary">' + esc(T('gst.save')) + '</button></form>' +
        ((settings.gstin || '').trim() ? '' : '<p class="notice"><strong>' + esc(T('gst.gstPendingNote')) + '</strong></p>') + '</div>' +

        '<div class="card"><h3>' + esc(T('gst.invoices')) + '</h3><div class="list">' + invRows + '</div></div>' +
        '<div class="card"><h3>' + esc(T('gst.creditNotes')) + '</h3><div class="list">' + cnRows + '</div></div>' +

        '<div class="card"><h3>' + esc(T('gst.register')) + '</h3><p class="muted">' + esc(T('gst.registerNote')) + '</p>' +
        '<div class="toolbar"><label>' + esc(T('gst.month')) + ' <select id="gst-reg-month">' + monthOpts + '</select></label>' +
        '<label>' + esc(T('gst.year')) + ' <input id="gst-reg-year" type="number" value="' + now.getFullYear() + '" style="width:6em"></label>' +
        '<button class="btn" id="gst-reg-csv">' + esc(T('gst.downloadCsv')) + '</button> ' +
        '<button class="btn" id="gst-reg-pdf">' + esc(T('gst.downloadPdf')) + '</button></div></div>';

      el.querySelector('#gst-new').addEventListener('click', function () { showInvoiceForm(settings); });
      el.querySelector('#gst-cn').addEventListener('click', function () { showCreditNoteForm(settings, invoices); });
      el.querySelector('#gst-settings-form').addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var fd = new FormData(ev.target);
        try {
          await call('saveSettings', {
            gstin: String(fd.get('gstin') || '').trim(),
            legalName: String(fd.get('legalName') || '').trim(),
            state: fd.get('state'),
            address: String(fd.get('address') || '').trim(),
            taxRate: Number(fd.get('taxRate')) || 0,
            sac: String(fd.get('sac') || '').trim(),
            branchCode: String(fd.get('branchCode') || 'MAIN').trim()
          });
          // Settings changed: drop the cache so the next render refetches
          // (the form itself already shows what was just typed).
          lastGst = null;
          toast(T('gst.saved'));
        } catch (err) { toast(T('gst.storeMissing')); }
      });
      el.querySelectorAll('[data-inv-pdf]').forEach(function (b) {
        b.addEventListener('click', function () { openInvoicePdf(invoices[Number(b.getAttribute('data-inv-pdf'))], settings); });
      });
      el.querySelectorAll('[data-cn-pdf]').forEach(function (b) {
        b.addEventListener('click', function () { openCreditNotePdf(creditNotes[Number(b.getAttribute('data-cn-pdf'))], invoices, settings); });
      });
      el.querySelector('#gst-reg-csv').addEventListener('click', async function () {
        var y = Number(el.querySelector('#gst-reg-year').value);
        var mo = Number(el.querySelector('#gst-reg-month').value);
        var monthKey = y + '-' + String(mo).padStart(2, '0');
        var rows = [];
        try { var reg = await call('salesRegister', monthKey) || {}; rows = reg.invoices || []; } catch (e) { toast(T('gst.storeMissing')); return; }
        if (!rows.length) { toast(T('gst.noRegister')); return; }
        download('sales-register-' + monthKey + '.csv', registerToCsv(rows), 'text/csv');
      });
      el.querySelector('#gst-reg-pdf').addEventListener('click', async function () {
        var y = Number(el.querySelector('#gst-reg-year').value);
        var mo = Number(el.querySelector('#gst-reg-month').value);
        var monthKey = y + '-' + String(mo).padStart(2, '0');
        var rows = [];
        try { var reg = await call('salesRegister', monthKey) || {}; rows = reg.invoices || []; } catch (e) { toast(T('gst.storeMissing')); return; }
        if (!rows.length) { toast(T('gst.noRegister')); return; }
        if (window.PDF && typeof window.PDF.salesRegister === 'function') {
          window.PDF.salesRegister(rows, y, mo, settings);
        } else if (window.PDF && typeof window.PDF.register === 'function') {
          window.PDF.register(rows, y, mo, settings);
        } else {
          toast(T('gst.pdfUnavailable'));
        }
      });
    }

    function openInvoicePdf(inv, settings) {
      if (!inv) return;
      if (window.PDF && typeof window.PDF.invoice === 'function' && typeof window.PDF.saveDoc === 'function') {
        // Build the doc, then SAVE it — calling PDF.invoice() alone only
        // builds the document and never downloads it (pre-existing bug:
        // the old code called it and discarded the result).
        var doc = window.PDF.invoice(inv, settings);
        var name = String(inv.invoiceNo || 'invoice').replace(/[^A-Za-z0-9]+/g, '-');
        if (!window.PDF.saveDoc(doc, 'invoice-' + name + '.pdf')) toast(T('gst.pdfUnavailable'));
      } else {
        toast(T('gst.pdfUnavailable'));
      }
    }

    // Credit-note PDF (round 2): "Credit Note" heading, its own number,
    // and the original invoice number it corrects (Rule 53). The original
    // invoice is found from the rendered invoice list by invoiceId.
    function openCreditNotePdf(note, invoices, settings) {
      if (!note) return;
      if (!window.PDF || typeof window.PDF.creditNote !== 'function' || typeof window.PDF.saveDoc !== 'function') {
        toast(T('gst.pdfUnavailable'));
        return;
      }
      var inv = null;
      (invoices || []).forEach(function (i) { if (String(i.id) === String(note.invoiceId)) inv = i; });
      if (!inv) inv = { invoiceNo: note.invoiceNo || '', createdAt: note.invoiceDate || null };
      var doc = window.PDF.creditNote(note, inv, settings);
      var name = String(note.creditNoteNo || 'credit-note').replace(/[^A-Za-z0-9]+/g, '-');
      if (!window.PDF.saveDoc(doc, 'credit-note-' + name + '.pdf')) toast(T('gst.pdfUnavailable'));
    }

    async function showInvoiceForm(settings) {
      var el = screenEl();
      if (!settings || !String(settings.gstin || '').trim()) {
        // No GSTIN yet: a tax invoice without a GSTIN is not a valid tax
        // invoice, so the form stays closed until the GSTIN is entered in
        // GST Settings. Plain fee receipts are unaffected (they are not
        // tax invoices and need no GSTIN).
        el.innerHTML = '<div class="card"><h2>' + esc(T('gst.newInvoice')) + '</h2>' +
          '<p class="notice"><strong>' + esc(T('gst.gstinRequired')) + '</strong></p>' +
          '<p class="muted">' + esc(T('gst.gstPendingNote')) + '</p>' +
          '<button class="btn" id="gst-inv-back">' + esc(T('gst.back')) + '</button></div>';
        el.querySelector('#gst-inv-back').addEventListener('click', function () { render(); });
        return;
      }
      var receipts = [];
      try { receipts = await call('listReceipts', { invoiced: false }) || []; } catch (e) { receipts = []; }
      var receiptOpts = '<option value="">—</option>' + receipts.map(function (r) {
        return '<option value="' + esc(r.id || '') + '" data-amount="' + (r.amountPaise || 0) + '" data-member="' + esc(r.memberName || '') + '">' +
          esc(fmtDate(r.date || r.createdAt) + ' · ' + (r.memberName || '') + ' · ' + fmtMoney(r.amountPaise || 0)) + '</option>';
      }).join('');
      var rate = settings.taxRate != null ? settings.taxRate : GST_DEFAULT_RATE;

      el.innerHTML = '<div class="card"><h2>' + esc(T('gst.newInvoice')) + '</h2>' +
        '<p class="notice"><strong>' + esc(T('gst.draftNote')) + '</strong></p>' +
        '<form id="gst-inv-form">' +
        fieldRow(T('gst.receipt'), '<select name="receiptId">' + receiptOpts + '</select>') +
        fieldRow(T('gst.member'), '<input name="memberName" required>') +
        fieldRow(T('gst.recipientAddress'), '<textarea name="recipientAddress" placeholder=""></textarea>') +
        fieldRow(T('gst.amount'), '<input name="amountRs" type="number" min="0" step="0.01" required>') +
        fieldRow(T('gst.description'), '<input name="description" value="Gym membership fee">') +
        fieldRow(T('gst.placeOfSupply'), '<select name="placeOfSupply">' + stateOptions(settings.state || 'Maharashtra') + '</select>') +
        '<div id="gst-preview" class="muted"></div>' +
        '<div class="toolbar"><button type="submit" class="btn primary">' + esc(T('gst.create')) + '</button> ' +
        '<button type="button" class="btn" id="gst-inv-cancel">' + esc(T('gst.cancel')) + '</button></div>' +
        '</form></div>';

      var form = el.querySelector('#gst-inv-form');
      function preview() {
        var fd = new FormData(form);
        var amt = Math.round((Number(fd.get('amountRs')) || 0) * 100);
        var same = fd.get('placeOfSupply') === (settings.state || 'Maharashtra');
        var s = splitTax(amt, rate, same);
        el.querySelector('#gst-preview').innerHTML =
          esc(T('gst.taxable')) + ': ' + esc(fmtMoney(s.taxable)) + ' · ' +
          (same ? esc(T('gst.cgst')) + ' ' + esc(fmtMoney(s.cgst)) + ' + ' + esc(T('gst.sgst')) + ' ' + esc(fmtMoney(s.sgst))
            : esc(T('gst.igst')) + ' ' + esc(fmtMoney(s.igst))) +
          ' · ' + esc(T('gst.total')) + ': ' + esc(fmtMoney(s.total));
      }
      form.addEventListener('input', preview);
      form.querySelector('select[name="receiptId"]').addEventListener('change', function (ev) {
        var opt = ev.target.selectedOptions[0];
        if (opt && opt.getAttribute('data-amount')) {
          form.querySelector('input[name="amountRs"]').value = (Number(opt.getAttribute('data-amount')) / 100).toFixed(2);
          form.querySelector('input[name="memberName"]').value = opt.getAttribute('data-member') || '';
          preview();
        }
      });
      el.querySelector('#gst-inv-cancel').addEventListener('click', render);
      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var memberName = String(fd.get('memberName') || '').trim();
        var amountPaise = Math.round((Number(fd.get('amountRs')) || 0) * 100);
        var place = fd.get('placeOfSupply');
        if (!memberName || !amountPaise || !place) { toast(T('gst.required')); return; }
        var same = place === (settings.state || 'Maharashtra');
        var split = splitTax(amountPaise, rate, same);
        var data = {
          memberName: memberName,
          recipientAddress: String(fd.get('recipientAddress') || '').trim(),
          receiptId: fd.get('receiptId') || null,
          description: String(fd.get('description') || '').trim(),
          placeOfSupply: place,
          isInterState: !same, // Store splits CGST+SGST vs IGST on this
          reverseCharge: false, // Rule 46(p): gym membership is not reverse charge
          branchCode: settings.branchCode || 'MAIN',
          date: new Date().toISOString(),
          taxRate: rate, sac: settings.sac || GST_DEFAULT_SAC,
          taxable: split.taxable, cgst: split.cgst, sgst: split.sgst, igst: split.igst,
          totalPaise: split.total,
          // invoiceNo is assigned by Store from the per-branch + FY series.
          invoiceNo: invoiceNumber(settings.branchCode || 'MAIN', new Date(), 0).replace('/0000', '/—')
        };
        try {
          var created = await call('createInvoice', data);
          toast(T('gst.saved'));
          if (created) {
            // Store.createInvoice returns only {id, invoiceNo} — the PDF
            // needs the full invoice (member, amounts, tax split), so
            // fetch it back before opening the PDF.
            var full = created;
            try {
              var all = await call('listInvoices', {}) || [];
              all.forEach(function (i) { if (String(i.id) === String(created.id)) full = i; });
            } catch (e) { /* fall back to the partial object */ }
            openInvoicePdf(full, settings);
          }
          render(true); // force fresh data — a new invoice was added
        } catch (err) { toast(T('gst.storeMissing')); }
      });
      preview();
    }

    async function showCreditNoteForm(settings, invoices) {
      var el = screenEl();
      var invOpts = invoices.map(function (inv) {
        return '<option value="' + esc(inv.id || inv.invoiceNo || '') + '" data-amount="' + (inv.totalPaise || inv.total || 0) + '" data-member="' + esc(inv.memberName || '') + '">' +
          esc((inv.invoiceNo || '') + ' · ' + (inv.memberName || '') + ' · ' + fmtMoney(inv.totalPaise || inv.total || 0)) + '</option>';
      }).join('');
      el.innerHTML = '<div class="card"><h2>' + esc(T('gst.newCreditNote')) + '</h2>' +
        '<p class="notice"><strong>' + esc(T('gst.draftNote')) + '</strong></p>' +
        '<form id="gst-cn-form">' +
        fieldRow(T('gst.invoiceNo'), '<select name="invoiceId">' + invOpts + '</select>') +
        fieldRow(T('gst.member'), '<input name="memberName" required>') +
        fieldRow(T('gst.amount'), '<input name="amountRs" type="number" min="0" step="0.01" required>') +
        fieldRow(T('gst.creditReason'), '<select name="reason">' +
          '<option value="cancel">' + esc(T('gst.creditCancel')) + '</option>' +
          '<option value="refund">' + esc(T('gst.creditRefund')) + '</option>' +
          '<option value="other">' + esc(T('gst.creditOther')) + '</option></select>') +
        '<div class="toolbar"><button type="submit" class="btn primary">' + esc(T('gst.create')) + '</button> ' +
        '<button type="button" class="btn" id="gst-cn-cancel">' + esc(T('gst.cancel')) + '</button></div>' +
        '</form></div>';
      var form = el.querySelector('#gst-cn-form');
      form.querySelector('select[name="invoiceId"]').addEventListener('change', function (ev) {
        var opt = ev.target.selectedOptions[0];
        if (opt) {
          form.querySelector('input[name="amountRs"]').value = (Number(opt.getAttribute('data-amount')) / 100).toFixed(2);
          form.querySelector('input[name="memberName"]').value = opt.getAttribute('data-member') || '';
        }
      });
      el.querySelector('#gst-cn-cancel').addEventListener('click', render);
      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var fd = new FormData(form);
        var memberName = String(fd.get('memberName') || '').trim();
        var amountPaise = Math.round((Number(fd.get('amountRs')) || 0) * 100);
        if (!memberName || !amountPaise) { toast(T('gst.required')); return; }
        var rate = settings.taxRate != null ? settings.taxRate : GST_DEFAULT_RATE;
        // The tax split follows the ORIGINAL invoice: an inter-State
        // invoice was IGST, a same-State one CGST+SGST.
        var orig = null;
        (invoices || []).forEach(function (i) { if (String(i.id) === String(fd.get('invoiceId'))) orig = i; });
        var same = orig ? !orig.isInterState : true;
        var split = splitTax(amountPaise, rate, same);
        try {
          // Store.createCreditNote(gymId, invoiceId, data); the credit
          // amount is amountPaise (the form's amount), not totalPaise.
          var created = await call('createCreditNote', fd.get('invoiceId'), {
            amountPaise: amountPaise, memberName: memberName,
            reason: fd.get('reason'), date: new Date().toISOString(),
            branchCode: settings.branchCode || 'MAIN',
            taxable: split.taxable, cgst: split.cgst, sgst: split.sgst, igst: split.igst,
            totalPaise: split.total
          });
          toast(T('gst.saved'));
          if (created) {
            // Open the credit-note PDF straight away, like the invoice
            // flow does. The created note carries its own number; the
            // original invoice is looked up inside openCreditNotePdf.
            openCreditNotePdf(Object.assign({}, created, {
              invoiceId: fd.get('invoiceId'),
              invoiceNo: orig ? orig.invoiceNo : '',
              invoiceDate: orig ? (orig.createdAt || orig.date || null) : null,
              memberName: memberName
            }), invoices, settings);
          }
          render(true); // force fresh data — a new credit note was added
        } catch (err) { toast(T('gst.storeMissing')); }
      });
    }

    window.GST = {
      render: render, showInvoiceForm: showInvoiceForm, showCreditNoteForm: showCreditNoteForm,
      splitTax: splitTax, invoiceNumber: invoiceNumber, creditNoteNumber: creditNoteNumber,
      fyFor: fyFor, fyShort: fyShort, registerToCsv: registerToCsv, _pure: pure
    };
    window.Screens = window.Screens || {};
    window.Screens.gst = function () { render(); };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = pure;
  }
})();
