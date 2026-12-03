/* Utsah Gym Live App — public gym website preview (owner's view)
 * Registers window.Screens.website.
 * 3 themes to pick (saved in gyms/{gymId}/website/main), hero, offers banner
 * (max 5 via Store.listOffers/saveOffer), photo gallery (max 15 via
 * Store.listMedia/addMedia type 'photo'), trainers with photos
 * (Store.listTrainers/saveTrainer), weekly timetable (website settings doc),
 * member reviews (owner approves via Store.approveReview(gymId, id, true)),
 * SEO title/description + ExerciseGym JSON-LD, enquiry form
 * (name/mobile/goal/message → Store.addEnquiry(gymId, data), source
 * 'website'), "Powered by Utsah Gym" footer.
 * Contact shown: utsahgym@gmail.com + utsahgym.com ONLY — no phone number.
 * NOTE: seoTitle/seoDescription are not in DATA_MODEL.md's website/main
 * field list (theme/showPrices/tagline/about/timetable/published); they are
 * saved through the same saveWebsiteSettings merge and read back from the
 * same doc, so no new collection is needed.
 */
(function (global) {
  'use strict';

  function t(k) { return global.I18N ? global.I18N.t(k) : k; }
  function esc(s) { return global.App ? global.App.esc(s) : String(s == null ? '' : s); }
  function storeAsync(n, a, fb) { return global.App.storeAsync(n, a, fb); }
  function toast(m) { if (global.App) global.App.toast(m); }
  function demo() { return global.App && global.App.isDemo(); }

  function gymIdP() {
    if (demo()) return Promise.resolve('demo-gym');
    return global.App.resolveGymId();
  }
  function list(kind, storeName, opts) {
    if (demo() && global.Demo && typeof global.Demo.list === 'function') {
      return Promise.resolve(global.Demo.list(kind) || []);
    }
    return gymIdP().then(function (id) {
      if (!id) return [];
      return storeAsync(storeName, [id, opts], []);
    });
  }
  function addRec(kind, storeName, rec) {
    if (demo() && global.Demo && typeof global.Demo.add === 'function') {
      return Promise.resolve(global.Demo.add(kind, rec));
    }
    return gymIdP().then(function (id) {
      if (!id) return rec;
      return storeAsync(storeName, [id, rec], rec);
    });
  }
  function uid() { return 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1000); }

  Screens.website = function (el) {
    el.innerHTML = '<h1>' + esc(t('websiteTitle')) + '</h1><p class="muted">' + esc(t('loading')) + '</p>';
    return Promise.all([
      global.App.getGym(),
      list('offers', 'listOffers'),
      list('gallery', 'listMedia', { type: 'photo' }),
      list('trainers', 'listTrainers'),
      list('reviews', 'listReviews'),
      demo() ? Promise.resolve(global.Demo.list('timetable')) : gymIdP().then(function (id) {
        if (!id) return null;
        return storeAsync('getWebsiteSettings', [id], null);
      })
    ]).then(function (res) {
      var gym = res[0] || {};
      var offers = (res[1] || []).slice(0, 5);
      var gallery = (res[2] || []).slice(0, 15);
      var trainers = res[3] || [];
      var reviews = res[4] || [];
      var ws = demo() ? {} : (res[5] || {});
      var timetable = demo() ? (res[5] || []) : (ws.timetable || []);
      var approved = reviews.filter(function (r) { return r.approved; });
      var pending = reviews.filter(function (r) { return !r.approved; });
      var theme = ws.theme || 'theme-dark';

      var seoTitle = (ws.seoTitle || ((gym.name || 'Utsah Gym') + ' — Gym'));
      var seoDesc = (ws.seoDescription || ws.about || '');

      var html = '<h1>' + esc(t('websiteTitle')) + '</h1>' +
        '<h2>' + esc(t('themes')) + '</h2><div class="row">' +
        [['theme-dark', 'themeDark'], ['theme-light', 'themeLight'], ['theme-orange', 'themeOrange']].map(function (th) {
          return '<button type="button" class="btn small secondary" data-theme="' + th[0] + '">' + esc(t(th[1])) + '</button>';
        }).join('') + '</div>' +
        '<div class="web-preview ' + esc(theme) + '" id="webPreview">' +
        '<div class="hero"><h2>' + esc(gym.name || '') + '</h2><p>' + esc(ws.tagline || t('tagline')) + '</p></div>' +
        (offers.length ? '<section><h3>' + esc(t('offers')) + '</h3>' + offers.map(function (o) {
          return '<p>🔥 ' + esc(o.title || o.text || '') + '</p>';
        }).join('') + '</section>' : '') +
        (gallery.length ? '<section><h3>' + esc(t('gallery')) + '</h3><div class="gallery">' + gallery.map(function (g2) {
          return '<img src="' + esc(g2.url || g2.photoUrl) + '" alt="">';
        }).join('') + '</div></section>' : '') +
        (trainers.length ? '<section><h3>' + esc(t('trainers')) + '</h3>' + trainers.map(function (tr) {
          return '<p><b>' + esc(tr.name || '') + '</b> — ' + esc(tr.speciality || '') + '</p>';
        }).join('') + '</section>' : '') +
        (timetable.length ? '<section><h3>' + esc(t('timetable')) + '</h3>' + timetable.map(function (row) {
          return '<p>' + esc(row.day || '') + ': ' + esc(row.activity || '') + ' (' + esc(row.time || '') + ')</p>';
        }).join('') + '</section>' : '') +
        (approved.length ? '<section><h3>' + esc(t('reviews')) + '</h3>' + approved.map(function (r) {
          return '<p>“' + esc(r.text || '') + '” — ' + esc(r.name || r.memberName || '') + '</p>';
        }).join('') + '</section>' : '') +
        '<section><p>' + esc(t('contactEmail')) + ': utsahgym@gmail.com • utsahgym.com</p>' +
        '<p><b>' + esc(t('poweredBy')) + '</b></p></section>' +
        '</div>' +
        '<script type="application/ld+json" id="gymLd">' + JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'ExerciseGym',
          name: gym.name || 'Utsah Gym',
          description: seoDesc,
          url: 'https://utsahgym.com',
          email: 'utsahgym@gmail.com'
        }) + '<\/script>' +
        '<h2>' + esc(t('offers')) + ' (' + offers.length + '/5)</h2>' +
        '<form id="offerForm" class="card"><label>' + esc(t('offerText')) + '</label><input id="offerText" required>' +
        '<button class="btn" type="submit">' + esc(t('addOffer')) + '</button></form>' +
        (offers.length >= 5 ? '<p class="small muted">' + esc(t('maxOffers')) + '</p>' : '') +
        '<h2>' + esc(t('gallery')) + ' (' + gallery.length + '/15)</h2>' +
        '<form id="galleryForm" class="card"><label>' + esc(t('addPhotoGallery')) + '</label><input id="galleryFile" type="file" accept="image/*" required>' +
        '<button class="btn" type="submit">' + esc(t('add')) + '</button></form>' +
        (gallery.length >= 15 ? '<p class="small muted">' + esc(t('maxPhotos')) + '</p>' : '') +
        '<h2>' + esc(t('trainers')) + '</h2>' +
        '<form id="trainerForm" class="card"><label>' + esc(t('trainerName')) + '</label><input id="trName" required>' +
        '<label>' + esc(t('speciality')) + '</label><input id="trSpec">' +
        '<label>' + esc(t('photo')) + '</label><input id="trPhoto" type="file" accept="image/*">' +
        '<button class="btn" type="submit">' + esc(t('addTrainer')) + '</button></form>' +
        (pending.length ? '<h2>' + esc(t('reviews')) + ' — ' + esc(t('pending')) + '</h2>' + pending.map(function (r) {
          return '<div class="card"><p>“' + esc(r.text || '') + '” — ' + esc(r.name || r.memberName || '') + '</p>' +
            '<button type="button" class="btn small" data-approve="' + esc(r.id) + '">' + esc(t('approve')) + '</button></div>';
        }).join('') : '') +
        '<h2>' + esc(t('seoTitle')) + ' / ' + esc(t('seoDesc')) + '</h2>' +
        '<form id="seoForm" class="card"><label>' + esc(t('seoTitle')) + '</label><input id="seoT" value="' + esc(seoTitle) + '">' +
        '<label>' + esc(t('seoDesc')) + '</label><textarea id="seoD">' + esc(seoDesc) + '</textarea>' +
        '<button class="btn" type="submit">' + esc(t('save')) + '</button></form>' +
        '<h2>' + esc(t('enquiryForm')) + '</h2>' +
        '<form id="enqForm" class="card"><label>' + esc(t('name')) + ' *</label><input id="eqName" required>' +
        '<label>' + esc(t('mobile')) + ' *</label><input id="eqMobile" type="tel" required inputmode="numeric">' +
        '<label>' + esc(t('goal')) + '</label><input id="eqGoal">' +
        '<label>' + esc(t('message')) + '</label><textarea id="eqMsg"></textarea>' +
        '<button class="btn" type="submit">' + esc(t('sendEnquiry')) + '</button></form>' +
        '<p id="webMsg" class="small"></p>';
      el.innerHTML = html;

      el.querySelectorAll('[data-theme]').forEach(function (b) {
        b.addEventListener('click', function () {
          theme = b.getAttribute('data-theme');
          var pv = el.querySelector('#webPreview');
          pv.className = 'web-preview ' + theme;
          if (!demo()) {
            gymIdP().then(function (id) {
              if (id) storeAsync('saveWebsiteSettings', [id, { theme: theme }], null);
            });
          }
        });
      });
      el.querySelector('#offerForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (offers.length >= 5) { toast(t('maxOffers')); return; }
        addRec('offers', 'saveOffer', { id: uid(), title: el.querySelector('#offerText').value.trim() })
          .then(function () { toast(t('websiteSaved')); global.App.rerender(); });
      });
      var galleryData = null;
      el.querySelector('#galleryFile').addEventListener('change', function (ev) {
        var f = ev.target.files && ev.target.files[0];
        if (!f) return;
        // Same downscale treatment as the logo (App.downscaleImageDataUrl):
        // gallery photos were stored as raw base64, which can be several
        // MB per photo inside a 1 MB Firestore doc. Small files are
        // stored exactly as picked; large ones are downscaled to 512 px /
        // JPEG q0.8. A photo that cannot be shrunk enough is refused.
        var FAST_PATH = 500 * 1024;
        if (f.size && f.size <= FAST_PATH) {
          var r = new global.FileReader();
          r.onload = function () { galleryData = r.result; };
          r.readAsDataURL(f);
          return;
        }
        if (global.App && typeof global.App.downscaleImageDataUrl === 'function') {
          global.App.downscaleImageDataUrl(f, function (err, url) {
            if (err || !url) { galleryData = null; ev.target.value = ''; toast(t('photoTooLarge')); return; }
            galleryData = url;
          });
        } else {
          var r2 = new global.FileReader();
          r2.onload = function () { galleryData = r2.result; };
          r2.readAsDataURL(f);
        }
      });
      el.querySelector('#galleryForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (gallery.length >= 15) { toast(t('maxPhotos')); return; }
        if (!galleryData) { toast(t('fillRequired')); return; }
        addRec('gallery', 'addMedia', { id: uid(), type: 'photo', url: galleryData })
          .then(function () { toast(t('websiteSaved')); global.App.rerender(); });
      });
      var trainerPhoto = null;
      el.querySelector('#trPhoto').addEventListener('change', function (ev) {
        var f = ev.target.files && ev.target.files[0];
        if (!f) return;
        var r = new global.FileReader();
        r.onload = function () { trainerPhoto = r.result; };
        r.readAsDataURL(f);
      });
      el.querySelector('#trainerForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        addRec('trainers', 'saveTrainer', {
          id: uid(), name: el.querySelector('#trName').value.trim(),
          speciality: el.querySelector('#trSpec').value.trim(), photoUrl: trainerPhoto
        }).then(function () { toast(t('websiteSaved')); global.App.rerender(); });
      });
      el.querySelectorAll('[data-approve]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-approve');
          if (demo()) {
            global.Demo.update('reviews', id, { approved: true });
            toast(t('approved'));
            global.App.rerender();
            return;
          }
          gymIdP().then(function (gid) {
            if (!gid) return;
            return storeAsync('approveReview', [gid, id, true], null);
          }).then(function () {
            toast(t('approved'));
            global.App.rerender();
          });
        });
      });
      el.querySelector('#seoForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var patch = { seoTitle: el.querySelector('#seoT').value.trim(), seoDescription: el.querySelector('#seoD').value.trim() };
        if (demo()) { toast(t('websiteSaved')); return; }
        gymIdP().then(function (id) {
          if (!id) return;
          return storeAsync('saveWebsiteSettings', [id, patch], null);
        }).then(function () {
          toast(t('websiteSaved'));
          global.App.rerender();
        });
      });
      el.querySelector('#enqForm').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var rec = {
          name: el.querySelector('#eqName').value.trim(),
          mobile: el.querySelector('#eqMobile').value.trim(),
          goal: el.querySelector('#eqGoal').value.trim(),
          notes: el.querySelector('#eqMsg').value.trim(),
          source: 'website', status: 'New'
        };
        addRec('enquiries', 'addEnquiry', rec).then(function () {
          el.querySelector('#webMsg').textContent = t('enquirySaved');
          toast(t('enquirySaved'));
        });
      });
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
