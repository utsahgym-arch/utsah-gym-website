/* Utsah Gym Live App — PDF (receipt + invoice) via jsPDF CDN.
 * window.PDF: receipt(payment, gym), invoice(invoice, gym).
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
   *   createdAt (ms), memberName, memberNo, planName, amountPaise,
   *   discountPaise, paidPaise, duePaise, mode, status, cancelReason } */
  function receipt(payment, gym) {
    var C = jsPDFClass();
    if (!C) return null;
    var p = payment || {};
    var doc = new C({ unit: 'mm', format: 'a4' });
    var y = header(doc, gym || {}, 'Fee Receipt');
    y = rows(doc, [
      ['Receipt No.', String(p.receiptNo || p.no || '')],
      ['Date', ddmmyyyy(p.createdAt || p.date || new Date())],
      ['Member', String(p.memberName || '') + (p.memberNo ? ' (' + p.memberNo + ')' : '')],
      ['Plan', String(p.planName || p.plan || '')],
      ['Mode', String(p.mode || '')],
      ['Plan amount', inr(p.amountPaise)],
      ['Discount', inr(p.discountPaise || 0)],
      ['Paid', inr(p.paidPaise != null ? p.paidPaise : p.amountPaise)],
      ['Balance', inr(p.duePaise != null ? p.duePaise : (p.balancePaise || 0))]
    ], y);
    if (p.status === 'cancelled' || p.cancelled) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('CANCELLED' + (p.cancelReason ? ' - ' + String(p.cancelReason) : ''), 14, y + 8);
    }
    footer(doc, gym || {});
    return doc;
  }

  /* invoice(invoice, gym) — Worker C calls PDF.invoice.
   * invoice: { no, date, billTo, items:[{desc, qty, ratePaise}], totalPaise,
   *   gstPaise, gstin, notes } */
  function invoice(inv, gym) {
    var C = jsPDFClass();
    if (!C) return null;
    var v = inv || {};
    var doc = new C({ unit: 'mm', format: 'a4' });
    var y = header(doc, gym || {}, 'Tax Invoice');
    y = rows(doc, [
      ['Invoice No.', String(v.no || v.invoiceNo || '')],
      ['Date', ddmmyyyy(v.date || v.createdAt || new Date())],
      ['Billed To', String(v.billTo || '')]
    ], y);
    y += 4;
    doc.setFont('helvetica', 'bold');
    doc.text('Description', 14, y);
    doc.text('Amount', 196, y, { align: 'right' });
    y += 7;
    doc.setFont('helvetica', 'normal');
    (v.items || []).forEach(function (it) {
      doc.text(String(it.desc || it.description || ''), 14, y);
      var amt = it.amountPaise != null ? it.amountPaise : (Number(it.qty || 1) * Number(it.ratePaise || 0));
      doc.text(inr(amt), 196, y, { align: 'right' });
      y += 8;
    });
    y += 2;
    if (v.gstPaise) {
      doc.text('GST', 14, y);
      doc.text(inr(v.gstPaise), 196, y, { align: 'right' });
      y += 8;
    }
    doc.setFont('helvetica', 'bold');
    doc.text('Total', 14, y);
    doc.text(inr(v.totalPaise || 0), 196, y, { align: 'right' });
    if (v.notes) {
      y += 10;
      doc.setFont('helvetica', 'normal');
      doc.text(String(v.notes), 14, y);
    }
    footer(doc, gym || {});
    return doc;
  }

  function saveDoc(doc, filename) {
    if (!doc) return false;
    try { doc.save(filename); return true; } catch (e) { return false; }
  }

  global.PDF = {
    receipt: receipt,
    invoice: invoice,
    saveDoc: saveDoc,
    available: function () { return !!jsPDFClass(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
