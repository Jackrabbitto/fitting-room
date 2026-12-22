/* Fitting Room page logic: photo in, two taps, check the rings, drag the tape.
   The measuring and the morph live in core.js. Nothing here leaves the device. */
(function () {
  'use strict';
  var FR = self.FR, Sample = self.FRSample;
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var MAX_EDGE = 1600;                 // working size of the photo, long edge, in pixels
  var STORE_KEY = 'fitting-room.v1';   // this viewer's last photo and rings, kept in their browser
  var DEPTH_MIN = 20, DEPTH_MAX = 90, UCI_LIMIT = 65;
  var TAPE_PAD = 4.5;                  // percent of the tape left clear at each end
  var NAMES = ['rear', 'front'];
  var YELLOW = '#ffd23f', HALO = 'rgba(10,30,26,.9)';
  var DISPLAY_FONT = '"Sofia Sans Extra Condensed","Arial Narrow","Roboto Condensed",sans-serif';
  var BODY_FONT = '"Sofia Sans","Helvetica Neue",Arial,sans-serif';

  var app = $('app'), stage = $('stage'), print = $('print'), scene = $('scene'), zoomer = $('zoomer');
  var photo = $('photo'), spec = $('spec'), overlay = $('overlay'), ruler = $('ruler'), tape = $('tape');
  var pctx = photo.getContext('2d', { willReadFrequently: true }), sctx = spec.getContext('2d');
  var reducedMotion = self.matchMedia && self.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var S = {
    mode: 'try', W: 0, H: 0, src: null, out: null, gray: null, quarter: null, photoUrl: null,
    wheels: null, maps: {}, rendered: {}, depth: {}, base: {}, sure: {},
    active: 'rear', linked: true, lines: false, original: false, held: false,
    isSample: true, calibrated: false, touched: false, hasStored: false,
    taps: [], ringWheel: 'rear', ringZoomRo: 0, fromPins: false, wbPx: 0,
    view: { k: 1, z: 1, tx: 0, ty: 0 }, exportBlob: null, exportUrl: null
  };
  var raf = 0, drag = null, holdTimer = 0, tapeDrag = false, toastTimer = 0, persistTimer = 0, downloads = null;

  /* ---------- Layout and view ---------- */

  function setMode(m) {
    S.mode = m; app.dataset.mode = m;
    $('panelTry').hidden = m !== 'try'; $('panelPins').hidden = m !== 'pins'; $('panelRings').hidden = m !== 'rings';
    ruler.classList.toggle('off', m !== 'try');
    spec.style.display = m === 'try' ? '' : 'none';
    layout();
  }

  function layout() {
    if (!S.W) return;
    var wide = self.matchMedia('(min-width: 860px)').matches;
    var cs = getComputedStyle(stage);
    var availW = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var maxH = wide ? stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 44
                    : Math.max(200, self.innerHeight * 0.56);
    var w = Math.min(availW, (maxH - 10) * S.W / S.H + 10); // the print has a 5 px border each side
    print.style.width = Math.max(160, Math.floor(w)) + 'px';
    ruler.style.width = scene.clientWidth + 'px';
    applyZoom(); drawOverlay(); drawRuler(); drawSpec();
  }

  function applyZoom() {
    var v = S.view, cw = scene.clientWidth, ch = scene.clientHeight;
    v.k = cw / S.W;
    if (S.mode === 'rings' && S.wheels) {
      var w = S.wheels[S.ringWheel];
      v.z = Math.max(1, Math.min(cw, ch) / (2.5 * S.ringZoomRo * v.k));
      v.tx = cw / 2 - w.cx * v.k * v.z; v.ty = ch / 2 - w.cy * v.k * v.z;
    } else { v.z = 1; v.tx = 0; v.ty = 0; }
    zoomer.style.transform = 'translate(' + v.tx.toFixed(2) + 'px,' + v.ty.toFixed(2) + 'px) scale(' + v.z.toFixed(4) + ')';
    overlay.style.setProperty('--sw', (1.6 / v.z).toFixed(3) + 'px');
  }

  function clientToImage(cx, cy) {
    var r = scene.getBoundingClientRect(), v = S.view;
    return { x: (cx - r.left - v.tx) / (v.k * v.z), y: (cy - r.top - v.ty) / (v.k * v.z) };
  }

  /* ---------- Getting a picture in ---------- */

  function setImage(W, H, drawFn) {
    S.W = W; S.H = H;
    photo.width = spec.width = W; photo.height = spec.height = H;
    var result = drawFn(pctx);
    S.src = pctx.getImageData(0, 0, W, H);
    S.out = new ImageData(new Uint8ClampedArray(S.src.data), W, H);
    S.gray = S.quarter = S.photoUrl = null; S.rendered = {}; S.original = false; S.calibrated = false;
    $('plate').hidden = true;
    overlay.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    scene.style.aspectRatio = W + ' / ' + H;
    return result;
  }

  function loadSample(animate) {
    var W = 1600, H = 1000;
    var cal = setImage(W, H, function (c) { return Sample.draw(c, W, H); });
    S.isSample = true; S.wheels = { rear: cal.rear, front: cal.front }; S.sure = {}; S.depth = {};
    S.active = 'rear'; S.linked = true; S.touched = false;
    enterTry(true); updateHeader();
    if (animate && !reducedMotion) intro();
  }

  /* On first open, the sample's rims deepen once, so the page shows what it does. */
  function intro() {
    var from = S.base.rear, to = 62, t0 = null;
    function step(t) {
      if (!S.isSample || S.mode !== 'try' || S.touched) return;
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - p, 3);
      S.depth.rear = S.depth.front = p < 1 ? from + (to - from) * e : to;
      schedule(); updateTry();
      if (p < 1) requestAnimationFrame(step);
    }
    setTimeout(function () { requestAnimationFrame(step); }, 650);
  }

  function loadFile(file) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var k = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
      var W = Math.max(2, Math.round(img.naturalWidth * k)), H = Math.max(2, Math.round(img.naturalHeight * k));
      setImage(W, H, function (c) { c.drawImage(img, 0, 0, W, H); });
      URL.revokeObjectURL(url);
      S.isSample = false; S.depth = {}; S.active = 'rear'; S.linked = true;
      updateHeader(); startPins();
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast("That file didn't open as a photo. Try a JPEG or PNG."); };
    img.src = url;
  }

  /* ---------- Step 1: two taps ---------- */

  function startPins() {
    S.taps = []; S.wheels = null; S.calibrated = false; S.fromPins = true;
    pctx.putImageData(S.src, 0, 0);
    $('pinsTitle').textContent = 'Tap the middle of the rear wheel';
    $('pinsHelp').textContent = 'Close is enough. The page finds the exact centre and the rim edges.';
    setMode('pins');
  }

  function placeTap(cx, cy) {
    if (S.taps.length >= 2) return;
    var p = clientToImage(cx, cy);
    p.x = clamp(p.x, 0, S.W); p.y = clamp(p.y, 0, S.H);
    if (S.taps.length === 1 && Math.hypot(p.x - S.taps[0].x, p.y - S.taps[0].y) < S.W * 0.2) {
      toast('That is too close to the first tap. Tap the middle of the other wheel.'); return;
    }
    S.taps.push(p); drawOverlay();
    if (S.taps.length === 1) { $('pinsTitle').textContent = 'Now the middle of the front wheel'; return; }
    $('pinsTitle').textContent = 'Measuring your wheels';
    $('pinsHelp').textContent = 'Finding each centre and the rim edges.';
    setTimeout(runAutoFit, 80);
  }

  function ensureGray() {
    if (!S.gray) { S.gray = FR.toGray(S.src.data, S.W, S.H); S.quarter = FR.quarter(S.gray, S.W, S.H); }
  }

  function runAutoFit() {
    ensureGray();
    var fit = FR.fitBothWheels(S.gray, S.W, S.H, S.quarter, S.taps[0], S.taps[1]);
    S.wheels = { rear: fit.rear, front: fit.front }; S.sure = { rear: fit.rear.sure, front: fit.front.sure };
    S.wbPx = Math.hypot((fit.front.cx - fit.rear.cx) / fit.sx, fit.front.cy - fit.rear.cy);
    startRings('rear');
  }

  /* ---------- Step 2: check the rings ---------- */

  function startRings(name) {
    S.ringWheel = name;
    var w = S.wheels[name];
    S.ringZoomRo = w.ro;
    var wb = S.wbPx || Math.hypot(S.wheels.front.cx - S.wheels.rear.cx, S.wheels.front.cy - S.wheels.rear.cy);
    var ro = $('rOuter'), ri = $('rInner');
    ro.min = (wb * 0.2).toFixed(2); ro.max = (wb * 0.44).toFixed(2); ro.value = w.ro;
    ri.min = (wb * 0.08).toFixed(2); ri.max = (wb * 0.42).toFixed(2); ri.value = w.ri0;
    $('squeeze').value = w.sx || 1;
    $('ringsTitle').textContent = (name === 'rear' ? 'Rear wheel' : 'Front wheel') + ': check the two rings';
    $('ringsHelp').textContent = S.sure[name] === false
      ? "No clear rim edge showed up here. Slide the rings into place: outer on the line where tyre meets rim, inner on the rim's inner edge."
      : "Outer ring on the line where tyre meets rim. Inner ring on the rim's inner edge. Drag the photo to shift both.";
    $('btnRingsNext').textContent = name === 'rear' ? 'Looks right' : 'Looks right, try it on';
    if (S.original || S.calibrated) { pctx.putImageData(S.src, 0, 0); S.original = false; $('plate').hidden = true; }
    setMode('rings');
    updateRingRead();
  }

  function curWheel() { return S.wheels[S.ringWheel]; }
  function ringChanged() { applyZoom(); drawOverlay(); updateRingRead(); }
  function updateRingRead() { var w = curWheel(); $('ringDepth').textContent = Math.round(FR.depthMm(w, w.ri0)) + ' mm'; }

  function finishRings() {
    if (S.ringWheel === 'rear') { startRings('front'); return; }
    S.depth = {}; S.touched = true;
    enterTry(true); persist();
  }

  /* ---------- Try on ---------- */

  function enterTry(resetDepth) {
    NAMES.forEach(function (n) {
      var w = S.wheels[n];
      w.sx = w.sx || 1; w.rf = w.ro * FR.HUB_ZONE;
      S.maps[n] = FR.buildWheelMap(S.W, S.H, w);
      S.base[n] = FR.depthMm(w, w.ri0);
      if (resetDepth || typeof S.depth[n] !== 'number') S.depth[n] = S.base[n];
    });
    S.out.data.set(S.src.data); S.rendered = {}; S.original = false; S.calibrated = true;
    pctx.putImageData(S.src, 0, 0);
    setOriginalButton();
    setMode('try'); render(); updateTry();
  }

  function innerRadius(n) {
    var w = S.wheels[n];
    return clamp(FR.innerRadiusForDepth(w, S.depth[n]), w.rf + 6, w.ro - 2);
  }

  function render() {
    raf = 0;
    if (!S.calibrated) return;
    NAMES.forEach(function (n) {
      var ri1 = innerRadius(n);
      if (S.rendered[n] === ri1) return;
      var m = S.maps[n];
      FR.renderWheel(S.src.data, S.out.data, S.W, S.H, m, S.wheels[n], ri1);
      S.rendered[n] = ri1;
      if (!S.original && m.w > 0 && m.h > 0) pctx.putImageData(S.out, 0, 0, m.x0, m.y0, m.w, m.h);
    });
    drawSpec();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(render); }

  function setDepth(v) {
    v = clamp(Math.round(v), DEPTH_MIN, DEPTH_MAX);
    var a = S.active, o = a === 'rear' ? 'front' : 'rear', d = v - S.depth[a];
    S.touched = true;
    if (!d) return;
    S.depth[a] = v;
    if (S.linked) S.depth[o] = clamp(Math.round(S.depth[o] + d), DEPTH_MIN, DEPTH_MAX);
    if (S.original) showOriginal(false);
    schedule(); updateTry(); persistSoon();
  }

  function tapePct(v) { return TAPE_PAD + (clamp(v, DEPTH_MIN, DEPTH_MAX) - DEPTH_MIN) / (DEPTH_MAX - DEPTH_MIN) * (100 - 2 * TAPE_PAD); }

  function buildTape() {
    var h = '', v, x;
    for (v = DEPTH_MIN; v <= DEPTH_MAX; v++) {
      x = tapePct(v).toFixed(3) + '%';
      h += '<line x1="' + x + '" x2="' + x + '" y1="0" y2="' + (v % 10 === 0 ? 21 : v % 5 === 0 ? 14 : 8) + '"/>';
      if (v % 10 === 0) h += '<text x="' + x + '" y="46">' + v + '</text>';
    }
    x = tapePct(UCI_LIMIT).toFixed(3) + '%';
    h += '<line class="uci" x1="' + x + '" x2="' + x + '" y1="0" y2="60"/><text class="uci" x="' + x + '" y="57" dx="4">UCI road limit</text>';
    $('tapeFace').innerHTML = h;
  }

  function updateTry() {
    if (!S.calibrated) return;
    NAMES.forEach(function (n) {
      var cap = n === 'rear' ? 'Rear' : 'Front', now = Math.round(S.depth[n]), base = Math.round(S.base[n]), diff = now - base;
      $('val' + cap).textContent = now;
      $('note' + cap).textContent = (S.isSample ? 'Sample rim is ' : 'Yours reads ') + base + (diff ? ', ' + (diff > 0 ? '+' : '\u2212') + Math.abs(diff) : '');
      $('ro' + cap).setAttribute('aria-pressed', String(S.active === n));
    });
    var v = S.depth[S.active];
    $('depth').value = Math.round(v);
    $('tapeCursor').style.left = tapePct(v).toFixed(3) + '%';
    $('uci').hidden = Math.max(Math.round(S.depth.rear), Math.round(S.depth.front)) <= UCI_LIMIT;
    $('factWb').textContent = Math.round(FR.wheelbaseMm(S.wheels.rear, S.wheels.front)) + ' mm';
    var sq = FR.squareness(S.wheels.rear, S.wheels.front), off = Math.abs(1 - (S.wheels.rear.sx + S.wheels.front.sx) / 2);
    $('factSq').textContent = off < 0.006 && sq < 0.02 ? 'square-on'
      : off < 0.035 && sq < 0.06 ? 'slightly angled, allowed for'
      : 'angled, so retake side-on for a truer scale';
    $('btnLines').setAttribute('aria-pressed', String(S.lines));
    $('linked').checked = S.linked;
  }

  function setOriginalButton() {
    var b = $('btnOriginal');
    b.setAttribute('aria-pressed', String(S.original && !S.held));
    b.textContent = S.original && !S.held ? 'See preview' : 'See original';
  }

  function showOriginal(on) {
    if (!S.calibrated) return;
    S.original = on;
    pctx.putImageData(on ? S.src : S.out, 0, 0);
    $('plate').hidden = !on;
    spec.style.visibility = on ? 'hidden' : '';
    setOriginalButton();
  }

  function updateHeader() {
    S.hasStored = !!readStore();
    $('fileLabel').textContent = S.isSample ? 'Use my bike' : 'New photo';
    var sw = $('btnSwitch');
    sw.hidden = S.isSample && !S.hasStored;
    sw.textContent = S.isSample ? 'My bike' : 'Sample bike';
    app.classList.toggle('two-actions', !sw.hidden);
  }

  /* ---------- Drawing over and under the photo ---------- */

  function drawOverlay() {
    if (!S.W) return;
    var v = S.view, px = 1 / (v.k * v.z), h = '';
    if (S.mode === 'pins') {
      S.taps.forEach(function (t, i) {
        h += '<g class="pin"><circle cx="' + t.x.toFixed(1) + '" cy="' + t.y.toFixed(1) + '" r="' + (13 * px).toFixed(1) + '"/>' +
             '<text x="' + t.x.toFixed(1) + '" y="' + (t.y + 5.4 * px).toFixed(1) + '" style="font-size:' + (17 * px).toFixed(1) + 'px">' + (i ? 'F' : 'R') + '</text></g>';
      });
    } else if (S.mode === 'rings' && S.wheels) {
      var w = curWheel(), c = 9 * px;
      [w.ro, w.ri0].forEach(function (r) {
        var e = 'cx="' + w.cx.toFixed(2) + '" cy="' + w.cy.toFixed(2) + '" rx="' + (r * w.sx).toFixed(2) + '" ry="' + r.toFixed(2) + '"';
        h += '<ellipse class="ring shade" ' + e + '/><ellipse class="ring" ' + e + '/>';
      });
      h += '<path class="cross" d="M' + (w.cx - c).toFixed(2) + ' ' + w.cy.toFixed(2) + 'H' + (w.cx + c).toFixed(2) +
           'M' + w.cx.toFixed(2) + ' ' + (w.cy - c).toFixed(2) + 'V' + (w.cy + c).toFixed(2) + '"/>';
    }
    overlay.innerHTML = h;
  }

  /* A ruler in real millimetres under the photo, zero at the rear axle. */
  function drawRuler() {
    if (!S.wheels || !S.calibrated || S.mode !== 'try') { ruler.innerHTML = ''; return; }
    var k = S.view.k, wCss = scene.clientWidth, r = S.wheels.rear, f = S.wheels.front;
    var mmPerCss = (FR.mmPerPx(r) + FR.mmPerPx(f)) / 2 / ((r.sx + f.sx) / 2) / k;
    var x0 = r.cx * k, dir = f.cx >= r.cx ? 1 : -1;
    var h = '<line x1="0" x2="' + wCss + '" y1="0.5" y2="0.5"/>';
    var from = Math.ceil(-x0 * mmPerCss / 50) * 50, to = (wCss - x0) * mmPerCss;
    for (var mm = from; mm <= to; mm += 50) {
      var x = (x0 + mm / mmPerCss).toFixed(1), major = mm % 200 === 0;
      h += '<line x1="' + x + '" x2="' + x + '" y1="0" y2="' + (major ? 10 : mm % 100 === 0 ? 7 : 4) + '"/>';
      if (major && +x > 14 && +x < wCss - 44) h += '<text x="' + x + '" y="25" text-anchor="middle">' + ((mm * dir) || 0) + '</text>';
    }
    h += '<text x="' + wCss + '" y="25" text-anchor="end">mm</text>';
    ruler.innerHTML = h;
  }

  function drawSpec() {
    if (!S.W) return;
    sctx.clearRect(0, 0, S.W, S.H);
    if (S.lines && S.calibrated && S.mode === 'try') drawSpecOn(sctx, 1 / S.view.k);
  }

  /* Dimension lines on the picture: each rim's depth, and the distance between the axles.
     u is how many picture pixels one drawn unit takes. */
  function drawSpecOn(c, u) {
    var segs = [], labels = [], r = S.wheels.rear, f = S.wheels.front, rearOnLeft = r.cx <= f.cx;
    NAMES.forEach(function (n) {
      var w = S.wheels[n], ri1 = innerRadius(n), outward = (n === 'rear') === rearOnLeft ? -1 : 1;
      var ang = (outward < 0 ? -120 : -60) * Math.PI / 180, cs = Math.cos(ang) * w.sx, sn = Math.sin(ang);
      var p1 = [w.cx + cs * w.ro, w.cy + sn * w.ro], p2 = [w.cx + cs * ri1, w.cy + sn * ri1];
      var nx = -Math.sin(ang), ny = Math.cos(ang), t = 6 * u;
      var rl = (w.rt || w.ro * 1.08) + 12 * u, lx = w.cx + cs * rl, ly = w.cy + sn * rl;
      segs.push([lx, ly, p2[0], p2[1]], [p1[0] - nx * t, p1[1] - ny * t, p1[0] + nx * t, p1[1] + ny * t], [p2[0] - nx * t, p2[1] - ny * t, p2[0] + nx * t, p2[1] + ny * t]);
      labels.push({ x: lx + outward * 5 * u, y: ly - 3 * u, text: Math.round(S.depth[n]) + ' mm', align: outward < 0 ? 'right' : 'left', size: 17 });
    });
    var yb = Math.min(S.H - 14 * u, Math.max(r.cy + (r.rt || r.ro * 1.08), f.cy + (f.rt || f.ro * 1.08)) + 16 * u);
    segs.push([r.cx, yb, f.cx, yb], [r.cx, yb - 6 * u, r.cx, yb + 6 * u], [f.cx, yb - 6 * u, f.cx, yb + 6 * u]);
    labels.push({ x: (r.cx + f.cx) / 2, y: yb - 11 * u, text: Math.round(FR.wheelbaseMm(r, f)) + ' mm between axles', align: 'center', size: 15 });

    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round'; c.textBaseline = 'middle';
    [[4.4, HALO], [1.8, YELLOW]].forEach(function (pass) {
      c.lineWidth = pass[0] * u; c.strokeStyle = pass[1];
      c.beginPath();
      segs.forEach(function (s) { c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); });
      c.stroke();
    });
    labels.forEach(function (l) {
      c.font = '700 ' + (l.size * u).toFixed(1) + 'px ' + DISPLAY_FONT;
      // keep every label inside the picture, whichever way it was meant to hang
      var tw = c.measureText(l.text).width, pad = 6 * u;
      var left = l.align === 'right' ? l.x - tw : l.align === 'center' ? l.x - tw / 2 : l.x;
      left = clamp(left, pad, Math.max(pad, S.W - pad - tw));
      var y = clamp(l.y, pad + l.size * u / 2, S.H - pad - l.size * u / 2);
      c.textAlign = 'left';
      c.lineWidth = 4.5 * u; c.strokeStyle = HALO; c.strokeText(l.text, left, y);
      c.fillStyle = YELLOW; c.fillText(l.text, left, y);
    });
    c.restore();
  }

  /* ---------- Saving ---------- */

  function depthPhrase(n) {
    var b = Math.round(S.base[n]), d = Math.round(S.depth[n]);
    return b === d ? d + ' mm' : b + ' to ' + d + ' mm';
  }

  function buildExport() {
    var W = S.W, H = S.H, foot = Math.round(W * 0.066), c = document.createElement('canvas');
    c.width = W; c.height = H + foot;
    var x = c.getContext('2d'), u = W / 760, pad = 16 * u, mid = H + foot / 2 + u;
    x.putImageData(S.out, 0, 0);
    if (S.lines) drawSpecOn(x, u);
    x.fillStyle = '#143630'; x.fillRect(0, H, W, foot);
    x.textBaseline = 'middle';
    x.fillStyle = '#f2efe4'; x.font = '700 ' + (24 * u).toFixed(1) + 'px ' + DISPLAY_FONT;
    x.fillText('Rear rim ' + depthPhrase('rear') + '      Front rim ' + depthPhrase('front'), pad, mid);
    x.textAlign = 'right'; x.fillStyle = 'rgba(242,239,228,.72)'; x.font = '400 ' + (13.5 * u).toFixed(1) + 'px ' + BODY_FONT;
    x.fillText('True-scale preview, Fitting Room', W - pad, mid);
    return c;
  }

  function openSheet() {
    buildExport().toBlob(function (blob) {
      if (!blob) { toast("The picture couldn't be made. Try again."); return; }
      if (S.exportUrl) URL.revokeObjectURL(S.exportUrl);
      S.exportBlob = blob; S.exportUrl = URL.createObjectURL(blob);
      $('sheetImg').src = S.exportUrl;
      $('sheet').hidden = false;
      (downloads ? $('btnDownload') : $('btnSheetClose')).focus();
    }, 'image/jpeg', 0.92);
  }
  function closeSheet() { $('sheet').hidden = true; $('btnSave').focus(); }

  /* ---------- Remembering this viewer's bike, in their own browser ---------- */

  function readStore() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      return s && s.v === 1 && s.photo && s.wheels && s.wheels.rear && s.wheels.front ? s : null;
    } catch (e) { return null; }
  }

  function persist() {
    if (S.isSample || !S.calibrated) return;
    try {
      if (!S.photoUrl) {
        var c = document.createElement('canvas'); c.width = S.W; c.height = S.H;
        c.getContext('2d').putImageData(S.src, 0, 0);
        S.photoUrl = c.toDataURL('image/jpeg', 0.86);
      }
      var slim = {};
      NAMES.forEach(function (n) { var w = S.wheels[n]; slim[n] = { cx: w.cx, cy: w.cy, sx: w.sx, ro: w.ro, ri0: w.ri0, rt: w.rt }; });
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, W: S.W, H: S.H, photo: S.photoUrl, wheels: slim,
        depth: { rear: S.depth.rear, front: S.depth.front }, active: S.active, linked: S.linked, lines: S.lines }));
    } catch (e) { /* Storage is full or blocked. The page still works for this visit. */ }
    updateHeader();
  }
  function persistSoon() { clearTimeout(persistTimer); persistTimer = setTimeout(persist, 500); }

  function restoreStored() {
    var s = readStore();
    if (!s) { loadSample(false); return; }
    var img = new Image();
    img.onload = function () {
      setImage(s.W, s.H, function (c) { c.drawImage(img, 0, 0, s.W, s.H); });
      S.photoUrl = s.photo; S.isSample = false; S.wheels = { rear: s.wheels.rear, front: s.wheels.front }; S.sure = {};
      S.depth = s.depth || {}; S.active = s.active === 'front' ? 'front' : 'rear'; S.linked = s.linked !== false; S.lines = !!s.lines;
      S.touched = true;
      enterTry(false); updateHeader();
    };
    img.onerror = function () { loadSample(false); };
    img.src = s.photo;
  }

  /* ---------- Small helpers ---------- */

  function toast(text) {
    var t = $('toast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 4200);
  }

  /* ---------- Wiring ---------- */

  function bind() {
    $('file').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (f) loadFile(f);
      this.value = '';
    });
    $('btnSwitch').addEventListener('click', function () { if (S.isSample) restoreStored(); else loadSample(false); });

    // The photo: taps in step 1, dragging in step 2, press and hold for the original when trying on.
    scene.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    scene.addEventListener('pointerdown', function (e) {
      if (S.mode === 'pins') drag = { x: e.clientX, y: e.clientY, tap: true };
      else if (S.mode === 'rings') {
        drag = { x: e.clientX, y: e.clientY };
        zoomer.classList.add('dragging');
        try { scene.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      } else if (S.mode === 'try' && !S.original) {
        clearTimeout(holdTimer);
        holdTimer = setTimeout(function () { S.held = true; showOriginal(true); }, 230);
      }
    });
    scene.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (S.mode === 'rings') {
        var v = S.view, f = 1 / (v.k * v.z), w = curWheel();
        w.cx = clamp(w.cx - (e.clientX - drag.x) * f, 0, S.W);
        w.cy = clamp(w.cy - (e.clientY - drag.y) * f, 0, S.H);
        drag.x = e.clientX; drag.y = e.clientY;
        ringChanged();
      } else if (S.mode === 'pins' && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 12) drag.tap = false;
    });
    function release(e) {
      clearTimeout(holdTimer);
      if (S.held) { S.held = false; showOriginal(false); }
      if (!drag) return;
      var d = drag; drag = null;
      zoomer.classList.remove('dragging');
      if (S.mode === 'pins' && d.tap && e.type === 'pointerup') placeTap(e.clientX, e.clientY);
    }
    scene.addEventListener('pointerup', release);
    scene.addEventListener('pointercancel', release);
    scene.addEventListener('pointerleave', function (e) { if (S.mode !== 'rings') release(e); });

    // Step 1
    $('btnPinsRedo').addEventListener('click', startPins);
    $('btnPinsCancel').addEventListener('click', function () { if (readStore()) restoreStored(); else loadSample(false); });

    // Step 2
    $('rOuter').addEventListener('input', function () {
      var w = curWheel(); w.ro = +this.value;
      if (w.ri0 > w.ro - 3) { w.ri0 = w.ro - 3; $('rInner').value = w.ri0; }
      ringChanged();
    });
    $('rInner').addEventListener('input', function () {
      var w = curWheel(); w.ri0 = Math.min(+this.value, w.ro - 3);
      if (w.ri0 !== +this.value) this.value = w.ri0;
      ringChanged();
    });
    $('squeeze').addEventListener('input', function () {
      var v = +this.value; NAMES.forEach(function (n) { S.wheels[n].sx = v; });
      ringChanged();
    });
    $('squeeze').addEventListener('change', function () { // on release, find the rims again at this shape
      ensureGray();
      var v = +this.value, r = S.wheels.rear, f = S.wheels.front, gap = Math.hypot((f.cx - r.cx) / v, f.cy - r.cy);
      NAMES.forEach(function (n) {
        var fit = FR.refitWheel(S.gray, S.W, S.H, S.wheels[n], gap, v);
        S.wheels[n] = fit; S.sure[n] = fit.sure;
      });
      S.wbPx = gap;
      var w = curWheel(); $('rOuter').value = w.ro; $('rInner').value = w.ri0;
      ringChanged();
    });
    Array.prototype.forEach.call(document.querySelectorAll('.nudge'), function (b) {
      b.addEventListener('click', function () {
        var el = $(b.dataset.for), stepSize = el.id === 'squeeze' ? 0.002 : 0.5;
        el.value = clamp(+el.value + (+b.dataset.d) * stepSize, +el.min, +el.max);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
    $('btnSnap').addEventListener('click', function () {
      ensureGray();
      var w = curWheel(), span = Math.max(4, w.ro * 0.035);
      w.ro = FR.snapRadius(S.gray, S.W, S.H, w, w.ro, span);
      w.ri0 = Math.min(FR.snapRadius(S.gray, S.W, S.H, w, w.ri0, span), w.ro - 3);
      $('rOuter').value = w.ro; $('rInner').value = w.ri0;
      ringChanged();
    });
    $('btnRingsNext').addEventListener('click', finishRings);
    $('btnRingsBack').addEventListener('click', function () {
      if (S.ringWheel === 'front') startRings('rear');
      else if (S.fromPins) startPins();
      else { S.depth = {}; enterTry(true); persist(); }
    });

    // Try on
    NAMES.forEach(function (n) {
      $('ro' + (n === 'rear' ? 'Rear' : 'Front')).addEventListener('click', function () { S.active = n; S.touched = true; updateTry(); persistSoon(); });
    });
    $('linked').addEventListener('change', function () { S.linked = this.checked; persistSoon(); });
    function tapeValue(e) {
      var r = tape.getBoundingClientRect(), pct = (e.clientX - r.left) / r.width * 100;
      return DEPTH_MIN + (pct - TAPE_PAD) / (100 - 2 * TAPE_PAD) * (DEPTH_MAX - DEPTH_MIN);
    }
    tape.addEventListener('pointerdown', function (e) {
      tapeDrag = true;
      try { tape.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      setDepth(tapeValue(e)); e.preventDefault();
    });
    tape.addEventListener('pointermove', function (e) { if (tapeDrag) setDepth(tapeValue(e)); });
    tape.addEventListener('pointerup', function () { tapeDrag = false; });
    tape.addEventListener('pointercancel', function () { tapeDrag = false; });
    $('depth').addEventListener('input', function () { setDepth(+this.value); });

    $('btnOriginal').addEventListener('click', function () { S.held = false; showOriginal(!S.original); });
    $('btnLines').addEventListener('click', function () { S.lines = !S.lines; if (S.original) showOriginal(false); drawSpec(); updateTry(); persistSoon(); });
    $('btnSave').addEventListener('click', openSheet);
    $('btnReset').addEventListener('click', function () {
      S.touched = true;
      NAMES.forEach(function (n) { S.depth[n] = S.base[n]; });
      if (S.original) showOriginal(false);
      schedule(); updateTry(); persistSoon();
    });
    $('btnRuler').addEventListener('click', function () { S.fromPins = false; S.touched = true; startRings('rear'); });

    // Save sheet
    $('btnSheetClose').addEventListener('click', closeSheet);
    $('sheet').addEventListener('click', function (e) { if (e.target === this) closeSheet(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });
    $('btnDownload').addEventListener('click', function () {
      if (!downloads || !S.exportBlob) return;
      downloads.save({ filename: 'fitting-room-preview.jpg', data: S.exportBlob }).then(
        function () { toast('Saved.'); },
        function (err) { if (!err || err.code !== 'declined') toast("Saving isn't available here. Press and hold the picture instead."); }
      );
    });

    self.addEventListener('resize', layout);
  }

  function start() {
    buildTape(); bind();
    if (readStore()) restoreStored(); else loadSample(true);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { drawSpec(); });
    if (self.claude && typeof self.claude.use === 'function') {
      self.claude.use('downloads').then(function (d) {
        if (!d) return;
        downloads = d;
        $('btnDownload').hidden = false;
        $('sheetHelp').textContent = 'Save it to your device, or press and hold the picture.';
      }, function () { /* no saving here: the press-and-hold hint stays */ });
    }
  }

  var hot = self.claude && self.claude.hot;
  if (hot && typeof hot.ready === 'function') hot.ready(start); else start();
})();
