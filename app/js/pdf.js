/* Utsah Gym Live App — PDF (receipt + invoice + credit note) via jsPDF CDN.
 * window.PDF: receipt(payment, gym), invoice(invoice, gym),
 * creditNote(note, invoice, gym).
 *
 * HONEST LIMIT (same as the reference app, shown in the UI via I18N 'pdfNote'):
 * jsPDF's base font strips Marathi/Hindi characters INSIDE the PDF. The PDF
 * therefore renders in English/Latin + ₹ + digits only. The WhatsApp text
 * receipt (built by members.js) keeps full Marathi/Hindi. Do not put Devanagari
 * text into jsPDF calls — it will come out blank/garbled.
 */
(function (global) {
  'use strict';

  function jsPDFClass() {
    var jspdf = global.jspdf;
    if (jspdf && jspdf.jsPDF) return jspdf.jsPDF;
    if (global.jsPDF) return global.jsPDF;
    return null;
  }

  function inr(paise) {
    var n = Number(paise) || 0;
    return 'Rs. ' + (Math.round(n) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function ddmmyyyy(d) {
    var dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) return '';
    function p(x) { return (x < 10 ? '0' : '') + x; }
    return p(dt.getDate()) + '-' + p(dt.getMonth() + 1) + '-' + dt.getFullYear();
  }

  function header(doc, gym, title) {
    var y = 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(String((gym && gym.name) || 'Utsah Gym'), 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.text(String((gym && gym.email) || 'utsahgym@gmail.com'), 14, y + 7);
    doc.text('utsahgym.com', 14, y + 13);
    if (gym && gym.gstin) doc.text('GSTIN: ' + String(gym.gstin), 14, y + 19);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(String(title || 'Receipt'), 14, y + 30);
    doc.setDrawColor(249, 115, 22);
    doc.setLineWidth(1);
    doc.line(14, y + 34, 196, y + 34);
    return y + 42;
  }

  function footer(doc, gym) {
    var h = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(String((gym && (gym.receiptFooter || gym.footer)) || 'Thank you! - Powered by Utsah Gym'), 14, h - 14);
  }

  function rows(doc, pairs, y0) {
    var y = y0;
    doc.setFontSize(12);
    pairs.forEach(function (pair) {
      doc.setFont('helvetica', 'normal');
      doc.text(String(pair[0]), 14, y);
      doc.setFont('helvetica', 'bold');
      doc.text(String(pair[1]), 196, y, { align: 'right' });
      y += 8;
    });
    return y;
  }

  /* receipt(payment, gym)
   * payment (real shape, DATA_MODEL.md): { receiptNo 'UG-0001…',
   *   createdAt (ms), memberName, memberNo, planName, amountPaise
   *   (= plan price + joining fee on a first payment, else plan price),
   *   joiningFeePaise (0 except on the member's first payment),
   *   discountPaise, paidPaise, duePaise, mode, status, cancelReason } */
  function receipt(payment, gym) {
    var C = jsPDFClass();
    if (!C) return null;
    var p = payment || {};
    // The receipt total (amountPaise) is the plan price + the first-payment
    // joining fee. Break the plan price out so the joining fee shows as
    // its own line; receipts without a joining fee render exactly as before.
    var joining = num(p.joiningFeePaise || 0);
    var receiptRows = [
      ['Receipt No.', String(p.receiptNo || p.no || '')],
      ['Date', ddmmyyyy(p.createdAt || p.date || new Date())],
      ['Member', String(p.memberName || '') + (p.memberNo ? ' (' + p.memberNo + ')' : '')],
      ['Plan', String(p.planName || p.plan || '')],
      ['Mode', String(p.mode || '')],
      ['Plan amount', inr(num(p.amountPaise) - joining)],
    ];
    if (joining > 0) receiptRows.push(['Joining fee', inr(joining)]);
    receiptRows.push(['Discount' + (p.discountReason ? ' (' + String(p.discountReason).slice(0, 30) + ')' : ''), inr(p.discountPaise || 0)]);
    if (joining > 0) receiptRows.push(['Total', inr(num(p.amountPaise) - num(p.discountPaise || 0))]);
    receiptRows.push(
      ['Paid', inr(p.paidPaise != null ? p.paidPaise : p.amountPaise)],
      ['Balance', inr(p.duePaise != null ? p.duePaise : (p.balancePaise || 0))]
    );
    var doc = new C({ unit: 'mm', format: 'a4' });
    var y = header(doc, gym || {}, 'Fee Receipt');
    y = rows(doc, receiptRows, y);
    if (p.status === 'cancelled' || p.cancelled) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('CANCELLED' + (p.cancelReason ? ' - ' + String(p.cancelReason) : ''), 14, y + 8);
    }
    footer(doc, gym || {});
    return doc;
  }

  /* Indian state codes (GST state codes, as used in Rule 46(e)/(n)).
   * 25 (Daman and Diu) and 28 (Andhra Pradesh, pre-division) are
   * discontinued and are not in the map. */
  var STATE_CODES = {
    'Jammu and Kashmir': '01', 'Himachal Pradesh': '02', 'Punjab': '03',
    'Chandigarh': '04', 'Uttarakhand': '05', 'Haryana': '06', 'Delhi': '07',
    'Rajasthan': '08', 'Uttar Pradesh': '09', 'Bihar': '10', 'Sikkim': '11',
    'Arunachal Pradesh': '12', 'Nagaland': '13', 'Manipur': '14',
    'Mizoram': '15', 'Tripura': '16', 'Meghalaya': '17', 'Assam': '18',
    'West Bengal': '19', 'Jharkhand': '20', 'Odisha': '21',
    'Chhattisgarh': '22', 'Madhya Pradesh': '23', 'Gujarat': '24',
    'Dadra and Nagar Haveli and Daman and Diu': '26', 'Maharashtra': '27',
    'Karnataka': '29', 'Goa': '30', 'Lakshadweep': '31', 'Kerala': '32',
    'Tamil Nadu': '33', 'Puducherry': '34',
    'Andaman and Nicobar Islands': '35', 'Telangana': '36',
    'Andhra Pradesh': '37', 'Ladakh': '38'
  };
  function stateCode(name) { return STATE_CODES[String(name || '')] || ''; }
  function num(v) { return Number(v) || 0; }

  /* invoice(invoice, settings) — GST screen calls PDF.invoice(inv, settings).
   * Stored invoice shape (Store.createInvoice): { invoiceNo, date/createdAt,
   *   memberName, recipientAddress, description, sac, taxRate,
   *   taxable/taxablePaise, cgst/cgstPaise, sgst/sgstPaise, igst/igstPaise,
   *   totalPaise, placeOfSupply, isInterState, reverseCharge, branchCode }.
   * settings: { legalName, address, gstin, state, taxRate, sac }.
   * Renders the government standard contents (CGST Rules, Rule 46):
   * supplier name/address/GSTIN, invoice no. + date, recipient (+ address
   * and state code when the value is Rs. 50,000 or more, Rule 46(e)),
   * SAC, description, taxable value, tax rate with CGST/SGST/IGST amounts,
   * total, place of supply (+ state code for inter-State), reverse charge,
   * signature block. No QR/IRN: e-invoicing (Rule 48(4)) applies only
   * above the e-invoice threshold, which a starting gym is below.
   * Same jsPDF limit as receipts: Devanagari text comes out blank inside
   * the PDF, so this renders in English/Latin + Rs. + digits only. */
  function invoice(inv, settings) {
    var C = jsPDFClass();
    if (!C) return null;
    var v = inv || {};
    var s = settings || {};
    var doc = new C({ unit: 'mm', format: 'a4' });
    var supplier = {
      name: s.legalName || s.gymName || v.supplierName || 'Utsah Gym',
      email: s.email || '',
      gstin: s.gstin || v.gstin || ''
    };
    var y = header(doc, supplier, 'Tax Invoice');
    var taxable = num(v.taxablePaise != null ? v.taxablePaise : v.taxable);
    var cgst = num(v.cgstPaise != null ? v.cgstPaise : v.cgst);
    var sgst = num(v.sgstPaise != null ? v.sgstPaise : v.sgst);
    var igst = num(v.igstPaise != null ? v.igstPaise : v.igst);
    var total = num(v.totalPaise != null ? v.totalPaise : v.total);
    var rate = Number(v.taxRate != null ? v.taxRate : s.taxRate) || 0;
    var place = String(v.placeOfSupply || '');
    var isInter = !!v.isInterState || (place !== '' && place !== (s.state || ''));
    var code = place ? stateCode(place) : '';

    doc.setFontSize(12);
    function field(label, value) {
      // Label on the left, value wrapped on the right (addresses are long).
      var lines = [''];
      var text = String(value == null ? '' : value);
      if (doc.splitTextToSize) {
        try { lines = doc.splitTextToSize(text, 110) || ['']; } catch (e) { lines = [text]; }
      } else { lines = [text]; }
      doc.setFont('helvetica', 'normal');
      doc.text(label, 14, y);
      doc.setFont('helvetica', 'bold');
      lines.forEach(function (ln, i) { doc.text(ln, 196, y + i * 7, { align: 'right' }); });
      y += Math.max(8, lines.length * 7);
    }
    field('Supplier', supplier.name);
    if (s.address || v.supplierAddress) field('Supplier address', String(s.address || v.supplierAddress || ''));
    field('Supplier GSTIN', supplier.gstin);
    field('Invoice No.', String(v.invoiceNo || v.no || ''));
    field('Date', ddmmyyyy(v.date || v.createdAt || new Date()));
    field('Billed To', String(v.memberName || v.billTo || ''));
    // Rule 46(e): unregistered recipient, Rs. 50,000 or more — name and
    // address of the recipient, delivery address, state name and code.
    if (v.recipientAddress) field('Recipient address', String(v.recipientAddress));
    if (place) field('Place of supply', place + (isInter && code ? ' (' + code + ')' : ''));
    field('SAC', String(v.sac || s.sac || ''));

    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Description', 14, y);
    doc.text('Amount', 196, y, { align: 'right' });
    y += 7;
    doc.setFont('helvetica', 'normal');
    var desc = String(v.description || 'Gym membership fee');
    var descLines = doc.splitTextToSize ? doc.splitTextToSize(desc, 150) : [desc];
    descLines.forEach(function (ln) { doc.text(ln, 14, y); y += 7; });
    doc.text(inr(total), 196, y - 7, { align: 'right' });
    y += 2;
    doc.text('Taxable value', 14, y);
    doc.text(inr(taxable), 196, y, { align: 'right' });
    y += 8;
    if (isInter) {
      doc.text('IGST @ ' + rate + '%', 14, y);
      doc.text(inr(igst), 196, y, { align: 'right' });
      y += 8;
    } else {
      doc.text('CGST @ ' + (rate / 2) + '%', 14, y);
      doc.text(inr(cgst), 196, y, { align: 'right' });
      y += 8;
      doc.text('SGST @ ' + (rate / 2) + '%', 14, y);
      doc.text(inr(sgst), 196, y, { align: 'right' });
      y += 8;
    }
    doc.setFont('helvetica', 'bold');
    doc.text('Total', 14, y);
    doc.text(inr(total), 196, y, { align: 'right' });
    y += 12;
    doc.setFont('helvetica', 'normal');
    doc.text('Reverse charge: ' + (v.reverseCharge ? 'Yes' : 'No'), 14, y);
    y += 14;
    doc.text('For ' + supplier.name + ',', 14, y);
    y += 12;
    doc.text('Authorised Signatory', 14, y);
    footer(doc, supplier);
    return doc;
  }

  /* creditNote(note, invoice, settings) — "Credit Note" heading (Rule 53).
   * note: { creditNoteNo, amountPaise, reason, taxablePaise, cgstPaise,
   *   sgstPaise, igstPaise, memberName, createdAt } (Store.listCreditNotes
   *   flattens it from the invoice's creditNotes[] and adds invoiceNo).
   * invoice: the original invoice it corrects ({ invoiceNo, date/
   *   createdAt, taxRate }) — its number and date are shown on the PDF,
   *   as Rule 53 requires a credit note to reference the invoice it
   *   corrects. settings: { legalName, address, gstin } (same as invoice).
   * Same jsPDF limit as the invoice: Devanagari text comes out blank
   * inside the PDF, so this renders in English/Latin + Rs. + digits only. */
  function creditNote(note, invoice, settings) {
    var C = jsPDFClass();
    if (!C) return null;
    var n = note || {};
    var v = invoice || {};
    var s = settings || {};
    var doc = new C({ unit: 'mm', format: 'a4' });
    var supplier = {
      name: s.legalName || s.gymName || 'Utsah Gym',
      email: s.email || '',
      gstin: s.gstin || ''
    };
    var y = header(doc, supplier, 'Credit Note');
    var taxable = num(n.taxablePaise != null ? n.taxablePaise : n.taxable);
    var cgst = num(n.cgstPaise != null ? n.cgstPaise : n.cgst);
    var sgst = num(n.sgstPaise != null ? n.sgstPaise : n.sgst);
    var igst = num(n.igstPaise != null ? n.igstPaise : n.igst);
    var total = num(n.totalPaise != null ? n.totalPaise : n.amountPaise);
    var rate = Number(v.taxRate != null ? v.taxRate : s.taxRate) || 0;
    var isInter = igst > 0 && cgst === 0 && sgst === 0;

    doc.setFontSize(12);
    function field(label, value) {
      var lines = [''];
      var text = String(value == null ? '' : value);
      if (doc.splitTextToSize) {
        try { lines = doc.splitTextToSize(text, 110) || ['']; } catch (e) { lines = [text]; }
      } else { lines = [text]; }
      doc.setFont('helvetica', 'normal');
      doc.text(label, 14, y);
      doc.setFont('helvetica', 'bold');
      lines.forEach(function (ln, i) { doc.text(ln, 196, y + i * 7, { align: 'right' }); });
      y += Math.max(8, lines.length * 7);
    }
    field('Supplier', supplier.name);
    if (s.address) field('Supplier address', String(s.address || ''));
    if (supplier.gstin) field('Supplier GSTIN', supplier.gstin);
    field('Credit Note No.', String(n.creditNoteNo || n.no || ''));
    field('Date', ddmmyyyy(n.date || n.createdAt || new Date()));
    field('Against Invoice No.', String(n.invoiceNo || v.invoiceNo || ''));
    field('Invoice Date', ddmmyyyy(n.invoiceDate || v.date || v.createdAt || new Date()));
    field('Issued To', String(n.memberName || v.memberName || ''));
    field('Reason', String(n.reason || ''));

    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Description', 14, y);
    doc.text('Amount', 196, y, { align: 'right' });
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.text('Credit against invoice ' + String(n.invoiceNo || v.invoiceNo || ''), 14, y);
    doc.text(inr(total), 196, y, { align: 'right' });
    y += 9;
    doc.text('Taxable value', 14, y);
    doc.text(inr(taxable), 196, y, { align: 'right' });
    y += 8;
    if (isInter) {
      doc.text('IGST @ ' + rate + '%', 14, y);
      doc.text(inr(igst), 196, y, { align: 'right' });
      y += 8;
    } else {
      doc.text('CGST @ ' + (rate / 2) + '%', 14, y);
      doc.text(inr(cgst), 196, y, { align: 'right' });
      y += 8;
      doc.text('SGST @ ' + (rate / 2) + '%', 14, y);
      doc.text(inr(sgst), 196, y, { align: 'right' });
      y += 8;
    }
    doc.setFont('helvetica', 'bold');
    doc.text('Total credit', 14, y);
    doc.text(inr(total), 196, y, { align: 'right' });
    y += 12;
    doc.setFont('helvetica', 'normal');
    doc.text('For ' + supplier.name + ',', 14, y);
    y += 12;
    doc.text('Authorised Signatory', 14, y);
    footer(doc, supplier);
    return doc;
  }

  function saveDoc(doc, filename) {
    if (!doc) return false;
    try { doc.save(filename); return true; } catch (e) { return false; }
  }

  global.PDF = {
    receipt: receipt,
    invoice: invoice,
    creditNote: creditNote,
    saveDoc: saveDoc,
    available: function () { return !!jsPDFClass(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
