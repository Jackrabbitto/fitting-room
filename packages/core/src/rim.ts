import { HUB_ZONE } from './constants.ts';
import { toPhoto, toRound, type Shape } from './shape.ts';
import type { Pixels } from './types.ts';

/*
 * A rim made deeper or shallower, on a real photo.
 *
 * The first morph took a wheel to be upright and its rings to share a centre. A real photo has
 * neither: the wheel is an ellipse at a slant, and the line where tyre meets rim sits a little
 * off the centre of the rim's inner edge. So the band between those two rings is not an even
 * ring, and it is unrolled here as what it is: every circle between the inner edge and the outer
 * one, each with a centre part-way between theirs.
 *
 * The rim's band is unrolled once into a strip. To draw the rim at another depth, each pixel
 * between the new inner edge and the fixed outer edge is given the strip's colour at the same
 * share of the way across. Making a rim deeper covers the outer ends of the spokes and touches
 * nothing else inside it. Making it shallower uncovers a ring the photo never showed, which is
 * filled by easing the spokes outward, as the first morph did.
 *
 * Whatever stands in front of the wheel (a fork blade, a stay, the chain) is kept exactly as it
 * was photographed, and painted out of the strip so it is not smeared round the rim.
 */

/** A wheel as the rim morph needs it. Radii are in pixels along the wheel's long axis. */
export interface RimWheel {
  shape: Shape;
  /** The wheel's centre in the photo: the centre of the rim's inner edge. */
  cx: number;
  cy: number;
  /** The rim's inner edge, as photographed. */
  inner: number;
  /** Where tyre meets rim: it never moves. Its centre may sit a little off the wheel's. */
  edge: { cx: number; cy: number; r: number };
}

/**
 * What stands in front of a wheel, unrolled about its centre: one row per direction, one column
 * per pixel of radius from `rFrom`. 0 is the wheel or what shows through it; 255 is in front.
 */
export interface FrontMask {
  nTheta: number;
  rFrom: number;
  nR: number;
  a: Uint8Array;
}

/** A wheel made ready to be redrawn at any rim depth. */
export interface RimLayer {
  wheel: RimWheel;
  /** The wheel's box in the photo: the only area a redraw can change. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** The photo's own pixels in that box, RGBA. */
  orig: Uint8ClampedArray;
  /** How many pixels lie between the hub zone and the rim's outer edge, and for each: */
  n: number;
  /** its place in the box, `y * w + x`; */
  at: Int32Array;
  /** its direction from the wheel's centre, as a column of the strip; */
  col: Float32Array;
  /** its distance from the wheel's centre, in round space; */
  rho: Float32Array;
  /** how far the outer edge's centre lies along its direction; */
  lean: Float32Array;
  /** how much of it is inside the outer edge, 0 to 1; */
  cover: Float32Array;
  /** and how much of it is something standing in front of the wheel, 0 to 255. */
  front: Uint8Array;
  /** The rim's band unrolled: `nTheta` columns by `nT` rows of RGBA, inner edge first. */
  band: Uint8ClampedArray;
  nTheta: number;
  nT: number;
  /** The outer edge's centre, from the wheel's, in round space. */
  ex: number;
  ey: number;
  /** The edge of the hub zone, which is never touched. */
  rf: number;
}

/** How far inside the photographed inner edge the strip starts: the edge itself is a blur of rim and wall. */
const INSET = 1.5;

/** The shallowest rim that can be drawn, as a share of the outer edge's radius. */
const LEAST_DEPTH = 0.03;

/**
 * Makes a wheel ready: lists its pixels once and unrolls its rim.
 *
 * @param front what stands in front of the wheel, if that has been worked out
 */
export function prepareRim(
  photo: Pixels,
  W: number,
  H: number,
  wheel: RimWheel,
  front?: FrontMask,
): RimLayer {
  const { shape } = wheel;
  const R = wheel.edge.r;
  const round = toRound(shape);
  const back = toPhoto(shape);
  const ox = wheel.edge.cx - wheel.cx;
  const oy = wheel.edge.cy - wheel.cy;
  const ex = round.a * ox + round.b * oy;
  const ey = round.c * ox + round.d * oy;
  const rf = R * HUB_ZONE;

  // the outer edge's box in the photo
  const c = Math.cos(shape.phi);
  const s = Math.sin(shape.phi);
  const halfW = R * Math.hypot(shape.q * c, s) + 2;
  const halfH = R * Math.hypot(shape.q * s, c) + 2;
  const x0 = Math.max(0, Math.floor(wheel.edge.cx - halfW));
  const x1 = Math.min(W - 1, Math.ceil(wheel.edge.cx + halfW));
  const y0 = Math.max(0, Math.floor(wheel.edge.cy - halfH));
  const y1 = Math.min(H - 1, Math.ceil(wheel.edge.cy + halfH));
  const w = Math.max(0, x1 - x0 + 1);
  const h = Math.max(0, y1 - y0 + 1);
  const orig = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((y0 + y) * W + x0) * 4;
    orig.set(photo.subarray(from, from + w * 4), y * w * 4);
  }

  const nTheta = Math.min(4096, Math.max(360, Math.ceil(2 * Math.PI * R)));
  const innerFrom = wheel.inner + INSET;
  const nT = Math.min(512, Math.max(8, Math.ceil(R - innerFrom) + 1));

  const frontAt = (col: number, rho: number): number => {
    if (!front) return 0;
    const j =
      (((Math.round((col / nTheta) * front.nTheta) % front.nTheta) + front.nTheta) % front.nTheta) | 0;
    const m = Math.round(rho - front.rFrom);
    if (m < 0 || m >= front.nR) return 0;
    return front.a[j * front.nR + m];
  };

  // every pixel between the hub zone and the outer edge, once
  const cap = w * h;
  const at = new Int32Array(cap);
  const col = new Float32Array(cap);
  const rho = new Float32Array(cap);
  const lean = new Float32Array(cap);
  const cover = new Float32Array(cap);
  const inFront = new Uint8Array(cap);
  let n = 0;
  for (let y = 0; y < h; y++) {
    const py = y0 + y + 0.5 - wheel.cy;
    for (let x = 0; x < w; x++) {
      const px = x0 + x + 0.5 - wheel.cx;
      const ux = round.a * px + round.b * py;
      const uy = round.c * px + round.d * py;
      const r = Math.hypot(ux, uy);
      if (r <= rf) continue;
      const inside = R - Math.hypot(ux - ex, uy - ey) + 0.5;
      if (inside <= 0) continue;
      let th = Math.atan2(uy, ux);
      if (th < 0) th += 2 * Math.PI;
      at[n] = y * w + x;
      col[n] = (th / (2 * Math.PI)) * nTheta;
      rho[n] = r;
      lean[n] = (ex * ux + ey * uy) / r;
      cover[n] = inside >= 1 ? 1 : inside;
      inFront[n] = frontAt(col[n], r);
      n++;
    }
  }

  // The rim's band, unrolled. Row t of the strip is the circle a share t of the way from the inner
  // edge to the outer: its centre a share t of the way between theirs, and its radius likewise.
  const band = new Uint8ClampedArray(nTheta * nT * 4);
  const hidden = new Uint8Array(nTheta * nT);
  for (let j = 0; j < nTheta; j++) {
    const th = (2 * Math.PI * j) / nTheta;
    const dx = Math.cos(th);
    const dy = Math.sin(th);
    const a = ex * dx + ey * dy;
    const b = ex * dy - ey * dx;
    for (let k = 0; k < nT; k++) {
      const t = k / (nT - 1);
      const rt = innerFrom + t * (R - innerFrom);
      const r = t * a + Math.sqrt(Math.max(0, rt * rt - t * t * b * b));
      const ux = r * dx;
      const uy = r * dy;
      sampleInto(
        orig,
        w,
        h,
        wheel.cx + back.a * ux + back.b * uy - x0,
        wheel.cy + back.c * ux + back.d * uy - y0,
        band,
        (k * nTheta + j) * 4,
      );
      if (frontAt(j, r) > 127) hidden[k * nTheta + j] = 1;
    }
  }
  if (front) paintOut(band, hidden, nTheta, nT);

  return {
    wheel,
    x0,
    y0,
    w,
    h,
    orig,
    n,
    at: at.subarray(0, n),
    col: col.subarray(0, n),
    rho: rho.subarray(0, n),
    lean: lean.subarray(0, n),
    cover: cover.subarray(0, n),
    front: inFront.subarray(0, n),
    band,
    nTheta,
    nT,
    ex,
    ey,
    rf,
  };
}

/** The colour at a point between pixels of an RGBA box, written to `out` at `o`. Clamps at the box's sides. */
function sampleInto(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  out: Uint8ClampedArray,
  o: number,
) {
  x -= 0.5;
  y -= 0.5;
  if (x < 0) x = 0;
  else if (x > w - 1.001) x = w - 1.001;
  if (y < 0) y = 0;
  else if (y > h - 1.001) y = h - 1.001;
  const xi = x | 0;
  const yi = y | 0;
  const fx = x - xi;
  const fy = y - yi;
  const p = (yi * w + xi) * 4;
  const q = p + w * 4;
  const a = (1 - fx) * (1 - fy);
  const b = fx * (1 - fy);
  const c = (1 - fx) * fy;
  const d = fx * fy;
  out[o] = src[p] * a + src[p + 4] * b + src[q] * c + src[q + 4] * d;
  out[o + 1] = src[p + 1] * a + src[p + 5] * b + src[q + 1] * c + src[q + 5] * d;
  out[o + 2] = src[p + 2] * a + src[p + 6] * b + src[q + 2] * c + src[q + 6] * d;
  out[o + 3] = 255;
}

/**
 * Paints what stood in front out of the strip. A rim looks much the same all the way round at any
 * one depth, so each hidden stretch of a row is filled from the rim either side of it.
 */
function paintOut(band: Uint8ClampedArray, hidden: Uint8Array, nTheta: number, nT: number) {
  for (let k = 0; k < nT; k++) {
    const row = k * nTheta;
    let first = -1;
    for (let j = 0; j < nTheta; j++) {
      if (!hidden[row + j]) {
        first = j;
        break;
      }
    }
    if (first < 0) continue; // the whole circle hidden at this depth: leave it
    let last = first;
    for (let step = 1; step <= nTheta; step++) {
      const j = (first + step) % nTheta;
      if (hidden[row + j]) continue;
      const gap = step - ((last - first + nTheta) % nTheta);
      if (gap > 1) {
        const from = (row + last) * 4;
        const to = (row + j) * 4;
        for (let g = 1; g < gap; g++) {
          const o = (row + ((last + g) % nTheta)) * 4;
          const f = g / gap;
          band[o] = band[from] + (band[to] - band[from]) * f;
          band[o + 1] = band[from + 1] + (band[to + 1] - band[from + 1]) * f;
          band[o + 2] = band[from + 2] + (band[to + 2] - band[from + 2]) * f;
        }
      }
      last = j;
    }
  }
}

/** The inner radii a rim can be drawn between, in pixels: from very deep to very shallow. */
export function rimLimits(layer: RimLayer): { least: number; most: number } {
  const R = layer.wheel.edge.r;
  return { least: layer.rf + 2, most: R * (1 - LEAST_DEPTH) - Math.hypot(layer.ex, layer.ey) };
}

/**
 * Redraws the wheel's box with the rim's inner edge at a new radius.
 *
 * @param inner the new inner edge, in pixels along the wheel's long axis, about the wheel's centre
 * @param out   the box's pixels, RGBA, `w * h * 4` long: every pixel of the wheel is written
 */
export function renderRim(layer: RimLayer, inner: number, out: Uint8ClampedArray): void {
  const { wheel, orig, band, nTheta, nT, at, col, rho, lean, cover, front, w, h, rf } = layer;
  const R = wheel.edge.r;
  const limits = rimLimits(layer);
  const rn = Math.min(limits.most, Math.max(limits.least, inner));
  const r0 = wheel.inner;
  const dR = R - rn;
  const A = layer.ex * layer.ex + layer.ey * layer.ey - dR * dR;
  const shallower = rn > r0 + 1e-6;
  const back = toPhoto(wheel.shape);
  const cxBox = wheel.cx - layer.x0;
  const cyBox = wheel.cy - layer.y0;
  // Easing for the spokes when a rim is made shallower, as in the first morph. They are drawn out
  // from just inside the photographed edge, which is itself a blur of rim and wall.
  const reach = r0 - INSET;
  const span0 = reach - rf;
  const span1 = rn - rf;
  const k = span1 / span0;
  const px = new Uint8ClampedArray(4);
  const same = Math.abs(rn - r0) < 1e-6;

  for (let i = 0; i < layer.n; i++) {
    const o = at[i] * 4;
    const r = rho[i];
    let red = orig[o];
    let green = orig[o + 1];
    let blue = orig[o + 2];
    if (!same) {
      // how far across the new band this pixel is: under 0 is inside the new inner edge
      const B = r * lean[i] + rn * dR;
      const C = r * r - rn * rn;
      const t = (B - Math.sqrt(Math.max(0, B * B - A * C))) / A;
      const into = t * dR + 0.5; // pixels inside the new inner edge's line
      if (into > 0) {
        // rim: the strip's colour at the same share of the way across
        const tt = t < 0 ? 0 : t > 1 ? 1 : t;
        const row = tt * (nT - 1);
        const k0 = row | 0;
        const k1 = k0 + 1 < nT ? k0 + 1 : k0;
        const fk = row - k0;
        const c0 = col[i];
        const j0 = (c0 | 0) % nTheta;
        const j1 = (j0 + 1) % nTheta;
        const fj = c0 - (c0 | 0);
        const p00 = (k0 * nTheta + j0) * 4;
        const p01 = (k0 * nTheta + j1) * 4;
        const p10 = (k1 * nTheta + j0) * 4;
        const p11 = (k1 * nTheta + j1) * 4;
        const w00 = (1 - fj) * (1 - fk);
        const w01 = fj * (1 - fk);
        const w10 = (1 - fj) * fk;
        const w11 = fj * fk;
        const share = (into >= 1 ? 1 : into) * cover[i];
        let under = red;
        let underG = green;
        let underB = blue;
        if (shallower && into < 1) {
          // just inside the line of a shallower rim: spokes show through its soft edge
          spokes(r, i);
          under = px[0];
          underG = px[1];
          underB = px[2];
        }
        red = under + (band[p00] * w00 + band[p01] * w01 + band[p10] * w10 + band[p11] * w11 - under) * share;
        green =
          underG +
          (band[p00 + 1] * w00 + band[p01 + 1] * w01 + band[p10 + 1] * w10 + band[p11 + 1] * w11 - underG) *
            share;
        blue =
          underB +
          (band[p00 + 2] * w00 + band[p01 + 2] * w01 + band[p10 + 2] * w10 + band[p11 + 2] * w11 - underB) *
            share;
      } else if (shallower) {
        spokes(r, i);
        red = px[0];
        green = px[1];
        blue = px[2];
      }
      // whatever stands in front of the wheel is kept as it was
      const f = front[i];
      if (f) {
        const keep = f / 255;
        red += (orig[o] - red) * keep;
        green += (orig[o + 1] - green) * keep;
        blue += (orig[o + 2] - blue) * keep;
      }
    }
    out[o] = red;
    out[o + 1] = green;
    out[o + 2] = blue;
    out[o + 3] = 255;
  }

  /** The spokes eased outward: where the pixel at radius `r` comes from when the rim is shallower. */
  function spokes(r: number, i: number) {
    const t = (r - rf) / span1;
    const from = t >= 1 ? reach : rf + span0 * (k * t + (1 - k) * t * t);
    const th = (col[i] / nTheta) * 2 * Math.PI;
    const ux = from * Math.cos(th);
    const uy = from * Math.sin(th);
    sampleInto(orig, w, h, cxBox + back.a * ux + back.b * uy, cyBox + back.c * ux + back.d * uy, px, 0);
  }
}
