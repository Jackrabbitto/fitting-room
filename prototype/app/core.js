/* Fitting Room core: the photo as a ruler, and the rim-depth morph.
   Pure functions with no DOM. Loads in a page (self.FR) and in Node (module.exports). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FR = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* The ruler. ISO 5775 fixes the 700c bead seat diameter at 622 mm. The rim edge you can
     see, where tyre meets rim, sits one flange height outside it. The 6 mm flange height is
     a starting assumption to check against maker rim drawings. */
  var BEAD_SEAT_RADIUS_MM = 311;
  var FLANGE_HEIGHT_MM = 6;
  var RIM_EDGE_RADIUS_MM = BEAD_SEAT_RADIUS_MM + FLANGE_HEIGHT_MM;
  var HUB_ZONE = 0.40; // share of the rim-edge radius around the hub that is never touched

  /* A wheel is {cx, cy, sx, ro, ri0, rf} in photo pixels:
     centre, horizontal squeeze (1 when the photo is square-on), rim outer edge radius,
     current rim inner edge radius, and the radius of the untouched hub zone. */

  function mmPerPx(wheel) { return RIM_EDGE_RADIUS_MM / wheel.ro; }
  function depthMm(wheel, ri) { return (wheel.ro - ri) * mmPerPx(wheel); }
  function innerRadiusForDepth(wheel, mm) { return wheel.ro - mm / mmPerPx(wheel); }

  function wheelbaseMm(rear, front) {
    var sx = ((rear.sx || 1) + (front.sx || 1)) / 2;
    var dx = (front.cx - rear.cx) / sx, dy = front.cy - rear.cy;
    return Math.sqrt(dx * dx + dy * dy) * (mmPerPx(rear) + mmPerPx(front)) / 2;
  }

  /* 0 when both rims measure the same size in the photo. A few percent means the camera
     was not square to the bike. */
  function squareness(rear, front) {
    return Math.abs(rear.ro - front.ro) / ((rear.ro + front.ro) / 2);
  }

  /* ---------- The morph ---------- */

  /* Where a pixel at radius r in the new picture comes from in the photo.
     ro: rim outer edge (fixed). ri0: rim inner edge now. ri1: rim inner edge wanted.
     rf: edge of the hub zone (fixed). Tyre and hub stay put; the rim band and the spokes
     trade space. */
  function sourceRadius(r, ro, ri0, ri1, rf) {
    if (r >= ro || r <= rf) return r;
    if (r >= ri1) return ro - (ro - r) * (ro - ri0) / (ro - ri1);
    var t = (r - rf) / (ri1 - rf), k = (ri1 - rf) / (ri0 - rf);
    return rf + (ri0 - rf) * (k * t + (1 - k) * t * t); // eased, so it meets the hub zone without a kink
  }

  /* Lists every pixel between the hub zone and the rim edge once, so each redraw only
     has to do the radius maths. */
  function buildWheelMap(W, H, wheel) {
    var ro = wheel.ro, rf = wheel.rf, sx = wheel.sx || 1;
    var x0 = Math.max(0, Math.floor(wheel.cx - ro * sx) - 1), x1 = Math.min(W - 1, Math.ceil(wheel.cx + ro * sx) + 1);
    var y0 = Math.max(0, Math.floor(wheel.cy - ro) - 1), y1 = Math.min(H - 1, Math.ceil(wheel.cy + ro) + 1);
    var w = Math.max(0, x1 - x0 + 1), h = Math.max(0, y1 - y0 + 1), cap = w * h;
    var idx = new Int32Array(cap), rad = new Float32Array(cap), dx = new Float32Array(cap), dy = new Float32Array(cap);
    var n = 0;
    for (var y = y0; y <= y1; y++) {
      var v = y + 0.5 - wheel.cy;
      for (var x = x0; x <= x1; x++) {
        var u = (x + 0.5 - wheel.cx) / sx;
        var r = Math.sqrt(u * u + v * v);
        if (r > rf && r < ro) { idx[n] = y * W + x; rad[n] = r; dx[n] = u / r * sx; dy[n] = v / r; n++; }
      }
    }
    return { n: n, idx: idx.subarray(0, n), rad: rad.subarray(0, n), dx: dx.subarray(0, n), dy: dy.subarray(0, n), x0: x0, y0: y0, w: w, h: h };
  }

  /* Redraws one wheel with its rim inner edge moved to ri1. src and dst are RGBA arrays
     of the whole photo. Only pixels inside the wheel are written. */
  function renderWheel(src, dst, W, H, map, wheel, ri1) {
    var ro = wheel.ro, ri0 = wheel.ri0, rf = wheel.rf, cx = wheel.cx, cy = wheel.cy;
    var bandK = (ro - ri0) / (ro - ri1), k = (ri1 - rf) / (ri0 - rf), span0 = ri0 - rf, span1 = ri1 - rf;
    var idx = map.idx, rad = map.rad, dxs = map.dx, dys = map.dy, rowBytes = W << 2;
    var maxX = W - 1.001, maxY = H - 1.001;
    for (var i = 0; i < map.n; i++) {
      var r = rad[i], rs;
      if (r >= ri1) rs = ro - (ro - r) * bandK;
      else { var t = (r - rf) / span1; rs = rf + span0 * (k * t + (1 - k) * t * t); }
      var xs = cx + dxs[i] * rs - 0.5, ys = cy + dys[i] * rs - 0.5;
      if (xs < 0) xs = 0; else if (xs > maxX) xs = maxX;
      if (ys < 0) ys = 0; else if (ys > maxY) ys = maxY;
      var xi = xs | 0, yi = ys | 0, fx = xs - xi, fy = ys - yi;
      var p = (yi * W + xi) << 2, q = p + rowBytes;
      var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      var o = idx[i] << 2;
      dst[o] = src[p] * w00 + src[p + 4] * w10 + src[q] * w01 + src[q + 4] * w11;
      dst[o + 1] = src[p + 1] * w00 + src[p + 5] * w10 + src[q + 1] * w01 + src[q + 5] * w11;
      dst[o + 2] = src[p + 2] * w00 + src[p + 6] * w10 + src[q + 2] * w01 + src[q + 6] * w11;
      dst[o + 3] = 255;
    }
  }

  /* ---------- Finding the rims ---------- */

  function toGray(rgba, W, H) {
    var g = new Float32Array(W * H);
    for (var i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
    return g;
  }

  function quarter(g, W, H) {
    var w = W >> 2, h = H >> 2, q = new Float32Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var s = 0, p = (y << 2) * W + (x << 2);
        for (var j = 0; j < 4; j++) { var r = p + j * W; s += g[r] + g[r + 1] + g[r + 2] + g[r + 3]; }
        q[y * w + x] = s / 16;
      }
    }
    return { g: q, W: w, H: h };
  }

  function sampleGray(g, W, H, x, y) {
    x -= 0.5; y -= 0.5; // a pixel's centre sits half a pixel in from its corner
    if (x < 0 || y < 0 || x > W - 1.001 || y > H - 1.001) return -1;
    var xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, p = yi * W + xi;
    return g[p] * (1 - fx) * (1 - fy) + g[p + 1] * fx * (1 - fy) + g[p + W] * (1 - fx) * fy + g[p + W + 1] * fx * fy;
  }

  /* For each radius, the median over all directions of the brightness step across that
     radius. A complete ring scores high. A logo, a spoke or a frame tube does not, because
     it covers under half the circle. With `signed`, the step must also go the same way
     (dark to light, or light to dark) round most of the circle, which is what tells a tyre
     from a patch of busy background. */
  function ringProfile(g, W, H, cx, cy, sx, rFrom, rTo, step, half, nA, a0, a1, signed) {
    var d = Math.max(1, Math.round(half / step));
    var n = Math.max(1, Math.round((rTo - rFrom) / step) + 1), m = n + 2 * d;
    var P = new Float32Array(nA * m), i, j;
    if (a0 === undefined) { a0 = 0; a1 = 2 * Math.PI; } // or one sector only, to measure one side of a ring
    for (j = 0; j < nA; j++) {
      var th = a0 + (j + 0.5) * (a1 - a0) / nA, c = Math.cos(th) * sx, s = Math.sin(th);
      for (i = 0; i < m; i++) { var r = rFrom + (i - d) * step; P[j * m + i] = sampleGray(g, W, H, cx + c * r, cy + s * r); }
    }
    var E = new Float32Array(n), tmp = new Float32Array(nA);
    for (i = 0; i < n; i++) {
      var cnt = 0;
      for (j = 0; j < nA; j++) {
        var a = P[j * m + i], b = P[j * m + i + 2 * d];
        if (a >= 0 && b >= 0) tmp[cnt++] = signed ? a - b : Math.abs(a - b);
      }
      if (cnt < nA * 0.5) { E[i] = 0; continue; }
      var sub = tmp.subarray(0, cnt);
      sub.sort();
      E[i] = Math.abs(sub[cnt >> 1]);
    }
    return { E: E, rFrom: rFrom, step: step };
  }

  function peakIn(pr, rA, rB) {
    var E = pr.E, n = E.length;
    var a = Math.max(0, Math.ceil((rA - pr.rFrom) / pr.step)), b = Math.min(n - 1, Math.floor((rB - pr.rFrom) / pr.step));
    var bi = -1, bv = -1;
    for (var i = a; i <= b; i++) if (E[i] > bv) { bv = E[i]; bi = i; }
    if (bi < 0) return { r: (rA + rB) / 2, value: 0 };
    var off = 0;
    if (bi > 0 && bi < n - 1) {
      var den = E[bi - 1] - 2 * E[bi] + E[bi + 1];
      if (den < 0) off = 0.5 * (E[bi - 1] - E[bi + 1]) / den;
      if (off > 0.5) off = 0.5; else if (off < -0.5) off = -0.5;
    }
    return { r: pr.rFrom + (bi + off) * pr.step, value: bv };
  }

  function maxOf(E) { var m = 0; for (var i = 0; i < E.length; i++) if (E[i] > m) m = E[i]; return m; }

  function halve(im) {
    var w = im.W >> 1, h = im.H >> 1, o = new Float32Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var p = (y << 1) * im.W + (x << 1);
        o[y * w + x] = (im.g[p] + im.g[p + 1] + im.g[p + im.W] + im.g[p + im.W + 1]) / 4;
      }
    }
    return { g: o, W: w, H: h };
  }

  function medianOf(E) {
    var c = Array.prototype.slice.call(E).sort(function (x, y) { return x - y; });
    return c.length ? c[c.length >> 1] : 0;
  }

  /* From a rough tap on the hub, find roughly where the wheel's centre is, how big its
     clearest ring is and roughly how squeezed it is. Works on an eighth-size image. A
     finger tap can be a tenth of the bike's length off, so the search is that wide. It
     keeps the round answer unless a squeezed one is clearly sharper. */
  var SQUEEZES = [1, 0.98, 1.02, 0.96, 1.04, 0.94, 1.06, 0.92, 1.08, 0.9, 1.1, 0.88];
  function coarseCentre(e8, cx0, cy0, gapPx) {
    var f = 8, best = null, at = null, i, j, t;
    function score(x, y, sx) {
      var gap = gapPx / Math.min(1, sx), rA = gap * 0.20 / f, rB = gap * 0.48 / f;
      var pr = ringProfile(e8.g, e8.W, e8.H, x, y, sx, rA, rB, 1, 1, 64, undefined, undefined, true);
      return { v: maxOf(pr.E), x: x, y: y, sx: sx, pr: pr, rA: rA, rB: rB };
    }
    function climb(top, st) { // try the eight neighbours, keep the best
      var bx = top.x, by = top.y;
      for (j = -1; j <= 1; j++) {
        for (i = -1; i <= 1; i++) {
          if (!i && !j) continue;
          t = score(bx + i * st, by + j * st, top.sx); if (t.v > top.v) top = t;
        }
      }
      return top;
    }
    for (var n = 0; n < SQUEEZES.length; n++) {
      var sx = SQUEEZES[n], top = { v: -1 };
      // Round first, over the whole area a tap can miss by. Squeezed shapes only near where that landed.
      var span = n ? 4 : Math.max(4, Math.round(gapPx * 0.16 / f)), ox = n ? at.x : cx0 / f, oy = n ? at.y : cy0 / f;
      for (j = -span; j <= span; j += 2) {
        for (i = -span; i <= span; i += 2) { t = score(ox + i, oy + j, sx); if (t.v > top.v) top = t; }
      }
      top = climb(climb(top, 1), 0.5);
      if (!n) at = top;
      if (!best || top.v > best.v * 1.03) best = top;
    }
    return { cx: best.x * f, cy: best.y * f, sx: best.sx, r: peakIn(best.pr, best.rA, best.rB).r * f };
  }

  /* Tighten the rough answer on the quarter-size image, where a few percent of squeeze
     starts to show: try squeezes either side of the rough one and centres around it. */
  function mediumCentre(q4, c) {
    var f = 4, r = c.r / f, rA = r * 0.88, rB = r * 1.12, best = { v: -1 };
    [0, -0.02, 0.02, -0.04, 0.04].forEach(function (ds) {
      var sx = c.sx + ds;
      for (var j = -3; j <= 3; j++) {
        for (var i = -3; i <= 3; i++) {
          var x = c.cx / f + i, y = c.cy / f + j;
          var pr = ringProfile(q4.g, q4.W, q4.H, x, y, sx, rA, rB, 1, 1, 72, undefined, undefined, true), v = maxOf(pr.E);
          if (v > best.v) best = { v: v, x: x, y: y, sx: sx, pr: pr };
        }
      }
    });
    return { cx: best.x * f, cy: best.y * f, sx: best.sx, r: peakIn(best.pr, rA, rB).r * f };
  }

  /* How far profile B must slide (in samples) for its rings to line up with profile A's,
     and how well they then agree, from 0 to 1. */
  function bestShift(A, B, maxShift) {
    var n = A.length, sa = 0, sb = 0, i, d, best = 0, bestV = -1, vals = [];
    for (i = 0; i < n; i++) { sa += A[i] * A[i]; sb += B[i] * B[i]; }
    for (d = -maxShift; d <= maxShift; d++) {
      var v = 0, from = Math.max(0, -d), to = Math.min(n, n - d);
      for (i = from; i < to; i++) v += A[i] * B[i + d];
      vals.push(v);
      if (v > bestV) { bestV = v; best = d; }
    }
    var j = best + maxShift, off = 0;
    if (j > 0 && j < vals.length - 1) {
      var den = vals[j - 1] - 2 * vals[j] + vals[j + 1];
      if (den < 0) off = Math.max(-0.5, Math.min(0.5, 0.5 * (vals[j - 1] - vals[j + 1]) / den));
    }
    return { d: best + off, match: sa > 0 && sb > 0 ? bestV / Math.sqrt(sa * sb) : 0 };
  }

  /* Measure a wheel side by side. Each of its four sides gives its own picture of the
     wheel's rings (tyre edge, rim edges). Sliding left against right until their rings line
     up gives the centre across; top against bottom gives it up and down; the sides against
     top and bottom give the squeeze: 1 when the camera was square to the bike, under 1 when
     it stood off to one side (wheels look narrow), over 1 when it was tilted up or down
     (wheels look short). Lining up several rings at once is what keeps one hidden or faint
     edge from throwing it. */
  function refineEllipse(g, W, H, w) {
    var cx = w.cx, cy = w.cy, sx = w.sx || 1, r0 = w.r, HALF = 0.45, STEP = 0.5, ok = true;
    var rA = r0 * 0.72, rB = r0 * 1.25, k, i;
    var plan = [[0.06, 1.5], [0.03, 1.5], [0.03, 1], [0.02, 1], [0.02, 1], [0.02, 1]]; // how far to slide, edge width
    function sides(edge) {
      var out = [];
      for (k = 0; k < 4; k++) { // 0 right, 1 bottom, 2 left, 3 top
        var mid = k * Math.PI / 2;
        out[k] = ringProfile(g, W, H, cx, cy, sx, rA, rB, STEP, edge, 72, mid - HALF, mid + HALF).E;
      }
      return out;
    }
    function sum(a, b2) { var o = new Float32Array(a.length); for (i = 0; i < a.length; i++) o[i] = a[i] + b2[i]; return o; }
    for (var it = 0; it < plan.length; it++) {
      var maxShift = Math.max(2, Math.round(r0 * plan[it][0] / STEP)), E = sides(plan[it][1]);
      var lr = bestShift(E[2], E[0], maxShift), tb = bestShift(E[3], E[1], maxShift), moved = 0;
      if (lr.match < 0.25 && tb.match < 0.25) { ok = false; break; }
      if (lr.match >= 0.25) { cx += sx * lr.d * STEP / 2; moved += Math.abs(lr.d); }
      if (tb.match >= 0.25) { cy += tb.d * STEP / 2; moved += Math.abs(tb.d); }
      if (it > 0 || moved < 3) { // once the centre is close, compare the sides with top and bottom
        var sq = bestShift(sum(E[3], E[1]), sum(E[2], E[0]), maxShift);
        if (sq.match >= 0.25) { sx = Math.max(0.82, Math.min(1.18, sx * (1 + sq.d * STEP / r0))); moved += Math.abs(sq.d); }
      }
      // a measure that wanders far from where it started has latched onto something else
      if (Math.abs(cx - w.cx) + Math.abs(cy - w.cy) > r0 * 0.09) { ok = false; break; }
      if (it >= 2 && moved < 0.25) break;
    }
    if (!ok) return { cx: w.cx, cy: w.cy, sx: w.sx || 1, r: r0, ok: false };
    // the clearest whole ring, now that the shape is known
    var whole = ringProfile(g, W, H, cx, cy, sx, r0 * 0.8, r0 * 1.2, STEP, 1.5, 120);
    return { cx: cx, cy: cy, sx: sx, r: peakIn(whole, r0 * 0.8, r0 * 1.2).r, ok: true };
  }

  /* Settle the centre on the full-size image, around a ring already found. */
  function settleCentre(g, W, H, cx, cy, sx, rLock, steps) {
    for (var s = 0; s < steps.length; s++) {
      var reach = steps[s][0], st = steps[s][1], bx = cx, by = cy, bs = -1;
      for (var dy = -reach; dy <= reach + 1e-6; dy += st) {
        for (var dx = -reach; dx <= reach + 1e-6; dx += st) {
          var sc = maxOf(ringProfile(g, W, H, cx + dx, cy + dy, sx, rLock - 7, rLock + 7, 0.5, 1.5, 120).E);
          if (sc > bs) { bs = sc; bx = cx + dx; by = cy + dy; }
        }
      }
      cx = bx; cy = by;
    }
    return { cx: cx, cy: cy };
  }

  /* The outermost ring between rA and rB that stands at least `floor` high. */
  function outermostPeak(pr, rA, rB, floor) {
    var E = pr.E, a = Math.max(1, Math.ceil((rA - pr.rFrom) / pr.step)), b = Math.min(E.length - 2, Math.floor((rB - pr.rFrom) / pr.step));
    for (var i = b; i >= a; i--) {
      if (E[i] >= floor && E[i] >= E[i - 1] && E[i] >= E[i + 1]) return peakIn(pr, pr.rFrom + (i - 1) * pr.step, pr.rFrom + (i + 1) * pr.step);
    }
    return null;
  }

  /* With the centre known, read the tyre edge, the rim's outer edge and the rim's inner
     edge off one clean profile. wbPx is the distance between the two hubs, which says
     roughly where each ring can be: a 700c rim edge is between about a quarter and a third
     of any road or gravel bike's wheelbase. */
  function readRings(g, W, H, cx, cy, wbPx, sx) {
    sx = sx || 1;
    var rMin = wbPx * 0.15, rMax = wbPx * 0.42;
    var pr = ringProfile(g, W, H, cx, cy, sx, rMin, rMax, 0.5, 1, 240);
    var top = maxOf(pr.E), clear = Math.max(3 * medianOf(pr.E), 0.04 * top, 1e-6);
    var strongest = peakIn(pr, rMin, rMax);
    var tA = wbPx * 0.29, tB = wbPx * 0.40;
    var tyre = outermostPeak(pr, tA, tB, Math.max(clear, 0.25 * peakIn(pr, tA, tB).value));
    var outer, sure = false, ro;
    if (tyre) { // the rim edge sits inside the tyre edge by one tyre height
      var oA = Math.max(tyre.r * 0.84, wbPx * 0.262), oB = Math.min(tyre.r * 0.955, wbPx * 0.345);
      if (oB <= oA) { oA = tyre.r * 0.84; oB = tyre.r * 0.955; }
      outer = peakIn(pr, oA, oB);
      sure = outer.value >= clear;
      ro = sure ? outer.r : tyre.r * 0.93;
    } else {
      outer = peakIn(pr, wbPx * 0.285, wbPx * 0.335);
      sure = outer.value >= clear;
      ro = sure ? outer.r : wbPx * 0.318;
    }
    var k = ro / RIM_EDGE_RADIUS_MM; // pixels per millimetre
    var inner = peakIn(pr, ro - 100 * k, ro - 16 * k);
    return {
      cx: cx, cy: cy, sx: sx, rt: tyre ? tyre.r : ro / 0.93, ro: ro, ri0: inner.value >= clear ? inner.r : ro - 40 * k,
      rf: ro * HUB_ZONE, rs: strongest.r, sure: sure && inner.value >= clear
    };
  }

  /* The whole ruler step: two rough taps in, two measured wheels out. */
  function fitBothWheels(g, W, H, q, a, b) {
    function gapOf(p1, p2, sx) { var dx = (p2.cx - p1.cx) / sx, dy = p2.cy - p1.cy; return Math.sqrt(dx * dx + dy * dy); }
    var e8 = halve(q), taps = [a, b], tapGap = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
    var c = taps.map(function (t) { return mediumCentre(q, coarseCentre(e8, t.x, t.y, tapGap)); });
    var e = c.map(function (p) { return refineEllipse(g, W, H, p); });
    // One squeeze for the whole photo, from whichever wheels could be measured on all sides.
    var good = e.filter(function (x) { return x.ok; }), sx = (c[0].sx + c[1].sx) / 2;
    if (good.length) sx = good.reduce(function (t, x) { return t + x.sx; }, 0) / good.length;
    if (Math.abs(sx - 1) < 0.004) sx = 1; // do not invent a squeeze out of noise
    var cen = e.map(function (x, i) {
      return x.ok ? settleCentre(g, W, H, x.cx, x.cy, sx, x.r, [[2, 1], [1, 0.5]])
                  : settleCentre(g, W, H, c[i].cx, c[i].cy, sx, c[i].r, [[6, 1.5], [1.5, 0.5]]);
    });
    var gap = gapOf(cen[0], cen[1], sx); // sized by the real distance between the hubs, not the taps
    var wheels = cen.map(function (p) { return readRings(g, W, H, p.cx, p.cy, gap, sx); });
    return { rear: wheels[0], front: wheels[1], sx: sx };
  }

  /* Find one wheel again after the squeeze has been changed by hand. */
  function refitWheel(g, W, H, wheel, gapPx, sx) {
    var p = settleCentre(g, W, H, wheel.cx, wheel.cy, sx, wheel.rs || wheel.rt || wheel.ro, [[3, 1], [1, 0.5]]);
    return readRings(g, W, H, p.cx, p.cy, gapPx, sx);
  }

  /* Pull a ring onto the strongest full-circle edge within `span` pixels of where it is. */
  function snapRadius(g, W, H, wheel, r, span) {
    var pr = ringProfile(g, W, H, wheel.cx, wheel.cy, wheel.sx || 1, r - span, r + span, 0.5, 1, 240);
    var pk = peakIn(pr, r - span, r + span);
    return pk.value > 0 ? pk.r : r;
  }

  return {
    RIM_EDGE_RADIUS_MM: RIM_EDGE_RADIUS_MM, HUB_ZONE: HUB_ZONE,
    mmPerPx: mmPerPx, depthMm: depthMm, innerRadiusForDepth: innerRadiusForDepth,
    wheelbaseMm: wheelbaseMm, squareness: squareness,
    sourceRadius: sourceRadius, buildWheelMap: buildWheelMap, renderWheel: renderWheel,
    toGray: toGray, quarter: quarter, ringProfile: ringProfile, peakIn: peakIn,
    halve: halve, coarseCentre: coarseCentre, mediumCentre: mediumCentre, settleCentre: settleCentre,
    readRings: readRings, refineEllipse: refineEllipse, fitBothWheels: fitBothWheels, refitWheel: refitWheel,
    snapRadius: snapRadius
  };
});
