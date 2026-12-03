/* Utsah Gym Live App — QR
 * window.QR: makeQR(text) -> data-URL (PNG) for member ID cards and check-in.
 * Uses the qrcode-generator CDN loaded from index.html
 * (https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js).
 * window.QR.scan: camera scan via getUserMedia + a lightweight decoder IF one
 * is available on the page. No decoder CDN is bundled: no maintained,
 * dependency-free QR decoder CDN is guaranteed here, so the number-entry
 * fallback is the PRIMARY check-in path and scan is best-effort only.
 * If a decoder is later added (e.g. jsQR on window), scan() will use it.
 */
(function (global) {
  'use strict';

  function makeQR(text) {
    var value = String(text == null ? '' : text);
    if (!value) return '';
    if (typeof global.qrcode === 'undefined') return '';
    try {
      var qr = global.qrcode(0, 'M');
      qr.addData(value);
      qr.make();
      // Cell size 6, margin 8 -> 150px+ image, scannable on a phone screen/print.
      return qr.createDataURL(6, 8);
    } catch (e) {
      return '';
    }
  }

  /* Member check-in QR payload: "UTSAH:<memberNumber>" — short, stable,
   * parseable without a network call. */
  function memberPayload(memberNumber) {
    return 'UTSAH:' + String(memberNumber || '').trim();
  }

  function parsePayload(text) {
    var s = String(text || '').trim();
    if (s.indexOf('UTSAH:') === 0) return s.slice(6).trim();
    return s; // plain member number also accepted
  }

  function decoderAvailable() {
    return typeof global.jsQR === 'function';
  }

  /* scan(videoEl, onResult, onError): best-effort camera scan.
   * Returns a stop() function. If no decoder is available, onError is called
   * immediately with 'no-decoder' so the caller falls back to number entry. */
  function scan(videoEl, onResult, onError) {
    if (!decoderAvailable()) {
      if (onError) onError(new Error('no-decoder'));
      return function () {};
    }
    var stream = null, raf = null, stopped = false;
    var canvas = global.document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    function stop() {
      stopped = true;
      if (raf) global.cancelAnimationFrame(raf);
      if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); });
    }
    function tick() {
      if (stopped) return;
      if (videoEl.readyState === videoEl.HAVE_ENOUGH_DATA) {
        canvas.width = videoEl.videoWidth;
        canvas.height = videoEl.videoHeight;
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        var code = null;
        try { code = global.jsQR(img.data, img.width, img.height); } catch (e) { code = null; }
        if (code && code.data) {
          stop();
          if (onResult) onResult(parsePayload(code.data));
          return;
        }
      }
      raf = global.requestAnimationFrame(tick);
    }
    var nav = global.navigator || {};
    if (!nav.mediaDevices || !nav.mediaDevices.getUserMedia) {
      if (onError) onError(new Error('no-camera'));
      return stop;
    }
    nav.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      .then(function (s) {
        stream = s;
        videoEl.srcObject = s;
        videoEl.play();
        tick();
      })
      .catch(function (err) { if (onError) onError(err); });
    return stop;
  }

  global.QR = {
    makeQR: makeQR,
    memberPayload: memberPayload,
    parsePayload: parsePayload,
    decoderAvailable: decoderAvailable,
    scan: scan
  };
})(typeof window !== 'undefined' ? window : globalThis);
