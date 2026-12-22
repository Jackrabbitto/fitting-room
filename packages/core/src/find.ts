import { HUB_ZONE, RIM_EDGE_RADIUS_MM } from './constants.ts';
import { halve } from './image.ts';
import {
  bestShift,
  maxOf,
  medianOf,
  outermostPeak,
  peakIn,
  ringProfile,
  type RingProfile,
} from './rings.ts';
import type { GrayImage, MeasuredWheel, Tap, Wheel } from './types.ts';

/*
 * Finding the rims. The rider taps near each hub; a finger tap on a phone can be a tenth of the
 * bike's length off, so the search starts wide and tightens in four steps:
 *
 *   1. coarseCentre   eighth-size image: slide a centre around the tap, score each spot by its
 *                     strongest complete ring.
 *   2. mediumCentre   quarter-size image: tighten the centre, try squeezes either side.
 *   3. refineEllipse  full size, side by side: line the wheel's four sides up against each other.
 *   4. readRings      settle the centre, then read tyre edge, rim outer edge and rim inner edge
 *                     off one profile.
 */

/** A first answer for one wheel: centre, squeeze and the radius of its clearest ring. */
export interface CentreGuess {
  cx: number;
  cy: number;
  sx: number;
  r: number;
}

/** A wheel measured side by side. `ok` is false when the four sides would not line up. */
export interface EllipseFit extends CentreGuess {
  ok: boolean;
}

interface Scored {
  v: number;
  x: number;
  y: number;
  sx: number;
  pr: RingProfile;
  rA: number;
  rB: number;
}

const SQUEEZES = [1, 0.98, 1.02, 0.96, 1.04, 0.94, 1.06, 0.92, 1.08, 0.9, 1.1, 0.88];

/**
 * From a rough tap on the hub, find roughly where the wheel's centre is, how big its clearest
 * ring is and roughly how squeezed it is. Works on an eighth-size image. It keeps the round
 * answer unless a squeezed one is clearly sharper.
 *
 * @param gapPx distance between the two taps, in full-size pixels
 */
export function coarseCentre(e8: GrayImage, cx0: number, cy0: number, gapPx: number): CentreGuess {
  const f = 8;
  let best: Scored | null = null;
  let at: Scored | null = null;

  function score(x: number, y: number, sx: number): Scored {
    const gap = gapPx / Math.min(1, sx);
    const rA = (gap * 0.2) / f;
    const rB = (gap * 0.48) / f;
    const pr = ringProfile(e8.g, e8.W, e8.H, x, y, sx, rA, rB, 1, 1, 64, { signed: true });
    return { v: maxOf(pr.E), x, y, sx, pr, rA, rB };
  }

  // try the eight neighbours, keep the best
  function climb(from: Scored, st: number): Scored {
    let top = from;
    const bx = from.x;
    const by = from.y;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue;
        const t = score(bx + i * st, by + j * st, top.sx);
        if (t.v > top.v) top = t;
      }
    }
    return top;
  }

  for (let n = 0; n < SQUEEZES.length; n++) {
    const sx = SQUEEZES[n];
    // Round first, over the whole area a tap can miss by. Squeezed shapes only near where that landed.
    const span = at ? 4 : Math.max(4, Math.round((gapPx * 0.16) / f));
    const ox = at ? at.x : cx0 / f;
    const oy = at ? at.y : cy0 / f;
    let top: Scored | null = null;
    for (let j = -span; j <= span; j += 2) {
      for (let i = -span; i <= span; i += 2) {
        const t = score(ox + i, oy + j, sx);
        if (top === null || t.v > top.v) top = t;
      }
    }
    top = climb(climb(top as Scored, 1), 0.5);
    if (!at) at = top;
    if (!best || top.v > best.v * 1.03) best = top;
  }
  const found = best as Scored;
  return {
    cx: found.x * f,
    cy: found.y * f,
    sx: found.sx,
    r: peakIn(found.pr, found.rA, found.rB).r * f,
  };
}

/**
 * Tighten the rough answer on the quarter-size image, where a few percent of squeeze starts to
 * show: try squeezes either side of the rough one and centres around it.
 */
export function mediumCentre(q4: GrayImage, c: CentreGuess): CentreGuess {
  const f = 4;
  const r = c.r / f;
  const rA = r * 0.88;
  const rB = r * 1.12;
  let best: { v: number; x: number; y: number; sx: number; pr: RingProfile } | null = null;
  for (const ds of [0, -0.02, 0.02, -0.04, 0.04]) {
    const sx = c.sx + ds;
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const x = c.cx / f + i;
        const y = c.cy / f + j;
        const pr = ringProfile(q4.g, q4.W, q4.H, x, y, sx, rA, rB, 1, 1, 72, { signed: true });
        const v = maxOf(pr.E);
        if (best === null || v > best.v) best = { v, x, y, sx, pr };
      }
    }
  }
  const found = best as NonNullable<typeof best>;
  return { cx: found.x * f, cy: found.y * f, sx: found.sx, r: peakIn(found.pr, rA, rB).r * f };
}

/**
 * Measure a wheel side by side.
 *
 * Each of its four sides gives its own picture of the wheel's rings (tyre edge, rim edges).
 * Sliding left against right until their rings line up gives the centre across; top against
 * bottom gives it up and down; the sides against top and bottom give the squeeze. Lining up
 * several rings at once is what keeps one hidden or faint edge from throwing it.
 */
export function refineEllipse(
  g: Float32Array,
  W: number,
  H: number,
  w: Pick<CentreGuess, 'cx' | 'cy' | 'r'> & { sx?: number },
): EllipseFit {
  let cx = w.cx;
  let cy = w.cy;
  let sx = w.sx || 1;
  const r0 = w.r;
  const HALF = 0.45;
  const STEP = 0.5;
  let ok = true;
  const rA = r0 * 0.72;
  const rB = r0 * 1.25;
  // how far to slide, edge width
  const plan = [
    [0.06, 1.5],
    [0.03, 1.5],
    [0.03, 1],
    [0.02, 1],
    [0.02, 1],
    [0.02, 1],
  ];

  // 0 right, 1 bottom, 2 left, 3 top
  function sides(edge: number): Float32Array[] {
    const out: Float32Array[] = [];
    for (let k = 0; k < 4; k++) {
      const mid = (k * Math.PI) / 2;
      out[k] = ringProfile(g, W, H, cx, cy, sx, rA, rB, STEP, edge, 72, {
        from: mid - HALF,
        to: mid + HALF,
      }).E;
    }
    return out;
  }

  function sum(a: Float32Array, b: Float32Array): Float32Array {
    const o = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) o[i] = a[i] + b[i];
    return o;
  }

  for (let it = 0; it < plan.length; it++) {
    const maxShift = Math.max(2, Math.round((r0 * plan[it][0]) / STEP));
    const E = sides(plan[it][1]);
    const lr = bestShift(E[2], E[0], maxShift);
    const tb = bestShift(E[3], E[1], maxShift);
    let moved = 0;
    if (lr.match < 0.25 && tb.match < 0.25) {
      ok = false;
      break;
    }
    if (lr.match >= 0.25) {
      cx += (sx * lr.d * STEP) / 2;
      moved += Math.abs(lr.d);
    }
    if (tb.match >= 0.25) {
      cy += (tb.d * STEP) / 2;
      moved += Math.abs(tb.d);
    }
    // once the centre is close, compare the sides with top and bottom
    if (it > 0 || moved < 3) {
      const sq = bestShift(sum(E[3], E[1]), sum(E[2], E[0]), maxShift);
      if (sq.match >= 0.25) {
        sx = Math.max(0.82, Math.min(1.18, sx * (1 + (sq.d * STEP) / r0)));
        moved += Math.abs(sq.d);
      }
    }
    // a measure that wanders far from where it started has latched onto something else
    if (Math.abs(cx - w.cx) + Math.abs(cy - w.cy) > r0 * 0.09) {
      ok = false;
      break;
    }
    if (it >= 2 && moved < 0.25) break;
  }
  if (!ok) return { cx: w.cx, cy: w.cy, sx: w.sx || 1, r: r0, ok: false };
  // the clearest whole ring, now that the shape is known
  const whole = ringProfile(g, W, H, cx, cy, sx, r0 * 0.8, r0 * 1.2, STEP, 1.5, 120);
  return { cx, cy, sx, r: peakIn(whole, r0 * 0.8, r0 * 1.2).r, ok: true };
}

/**
 * Settle the centre on the full-size image, around a ring already found.
 *
 * @param steps pairs of [how far to look, in what step], run in order
 */
export function settleCentre(
  g: Float32Array,
  W: number,
  H: number,
  cx: number,
  cy: number,
  sx: number,
  rLock: number,
  steps: readonly (readonly [number, number])[],
): { cx: number; cy: number } {
  for (let s = 0; s < steps.length; s++) {
    const reach = steps[s][0];
    const st = steps[s][1];
    let bx = cx;
    let by = cy;
    let bs = -1;
    for (let dy = -reach; dy <= reach + 1e-6; dy += st) {
      for (let dx = -reach; dx <= reach + 1e-6; dx += st) {
        const sc = maxOf(
          ringProfile(g, W, H, cx + dx, cy + dy, sx, rLock - 7, rLock + 7, 0.5, 1.5, 120).E,
        );
        if (sc > bs) {
          bs = sc;
          bx = cx + dx;
          by = cy + dy;
        }
      }
    }
    cx = bx;
    cy = by;
  }
  return { cx, cy };
}

/**
 * With the centre known, read the tyre edge, the rim's outer edge and the rim's inner edge off
 * one clean profile.
 *
 * @param wbPx the distance between the two hubs, which says roughly where each ring can be: a
 *             700c rim edge is between about a quarter and a third of any road or gravel bike's
 *             wheelbase.
 */
export function readRings(
  g: Float32Array,
  W: number,
  H: number,
  cx: number,
  cy: number,
  wbPx: number,
  sx?: number,
): MeasuredWheel {
  sx = sx || 1;
  const rMin = wbPx * 0.15;
  const rMax = wbPx * 0.42;
  const pr = ringProfile(g, W, H, cx, cy, sx, rMin, rMax, 0.5, 1, 240);
  const top = maxOf(pr.E);
  const clear = Math.max(3 * medianOf(pr.E), 0.04 * top, 1e-6);
  const strongest = peakIn(pr, rMin, rMax);
  const tA = wbPx * 0.29;
  const tB = wbPx * 0.4;
  const tyre = outermostPeak(pr, tA, tB, Math.max(clear, 0.25 * peakIn(pr, tA, tB).value));
  let sure: boolean;
  let ro: number;
  if (tyre) {
    // the rim edge sits inside the tyre edge by one tyre height
    let oA = Math.max(tyre.r * 0.84, wbPx * 0.262);
    let oB = Math.min(tyre.r * 0.955, wbPx * 0.345);
    if (oB <= oA) {
      oA = tyre.r * 0.84;
      oB = tyre.r * 0.955;
    }
    const outer = peakIn(pr, oA, oB);
    sure = outer.value >= clear;
    ro = sure ? outer.r : tyre.r * 0.93;
  } else {
    const outer = peakIn(pr, wbPx * 0.285, wbPx * 0.335);
    sure = outer.value >= clear;
    ro = sure ? outer.r : wbPx * 0.318;
  }
  const k = ro / RIM_EDGE_RADIUS_MM; // pixels per millimetre
  const inner = peakIn(pr, ro - 100 * k, ro - 16 * k);
  return {
    cx,
    cy,
    sx,
    rt: tyre ? tyre.r : ro / 0.93,
    ro,
    ri0: inner.value >= clear ? inner.r : ro - 40 * k,
    rf: ro * HUB_ZONE,
    rs: strongest.r,
    sure: sure && inner.value >= clear,
  };
}

/** Both wheels of one photo, and the one squeeze they share. */
export interface BikeFit {
  rear: MeasuredWheel;
  front: MeasuredWheel;
  sx: number;
}

/**
 * The whole ruler step: two rough taps in, two measured wheels out.
 *
 * @param g full-size greyscale photo
 * @param q the same photo at quarter size
 * @param a tap near the rear hub
 * @param b tap near the front hub
 */
export function fitBothWheels(
  g: Float32Array,
  W: number,
  H: number,
  q: GrayImage,
  a: Tap,
  b: Tap,
): BikeFit {
  function gapOf(p1: { cx: number; cy: number }, p2: { cx: number; cy: number }, s: number) {
    const dx = (p2.cx - p1.cx) / s;
    const dy = p2.cy - p1.cy;
    return Math.sqrt(dx * dx + dy * dy);
  }
  const e8 = halve(q);
  const taps = [a, b];
  const tapGap = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
  const c = taps.map((t) => mediumCentre(q, coarseCentre(e8, t.x, t.y, tapGap)));
  const e = c.map((p) => refineEllipse(g, W, H, p));
  // One squeeze for the whole photo, from whichever wheels could be measured on all sides.
  const good = e.filter((x) => x.ok);
  let sx = (c[0].sx + c[1].sx) / 2;
  if (good.length) sx = good.reduce((t, x) => t + x.sx, 0) / good.length;
  if (Math.abs(sx - 1) < 0.004) sx = 1; // do not invent a squeeze out of noise
  const cen = e.map((x, i) =>
    x.ok
      ? settleCentre(g, W, H, x.cx, x.cy, sx, x.r, [
          [2, 1],
          [1, 0.5],
        ])
      : settleCentre(g, W, H, c[i].cx, c[i].cy, sx, c[i].r, [
          [6, 1.5],
          [1.5, 0.5],
        ]),
  );
  const gap = gapOf(cen[0], cen[1], sx); // sized by the real distance between the hubs, not the taps
  const wheels = cen.map((p) => readRings(g, W, H, p.cx, p.cy, gap, sx));
  return { rear: wheels[0], front: wheels[1], sx };
}

/** Find one wheel again after the squeeze has been changed by hand. */
export function refitWheel(
  g: Float32Array,
  W: number,
  H: number,
  wheel: Pick<Wheel, 'cx' | 'cy' | 'ro'> & { rs?: number; rt?: number },
  gapPx: number,
  sx: number,
): MeasuredWheel {
  const p = settleCentre(g, W, H, wheel.cx, wheel.cy, sx, wheel.rs || wheel.rt || wheel.ro, [
    [3, 1],
    [1, 0.5],
  ]);
  return readRings(g, W, H, p.cx, p.cy, gapPx, sx);
}

/** Pull a ring onto the strongest full-circle edge within `span` pixels of where it is. */
export function snapRadius(
  g: Float32Array,
  W: number,
  H: number,
  wheel: Pick<Wheel, 'cx' | 'cy'> & { sx?: number },
  r: number,
  span: number,
): number {
  const pr = ringProfile(g, W, H, wheel.cx, wheel.cy, wheel.sx || 1, r - span, r + span, 0.5, 1, 240);
  const pk = peakIn(pr, r - span, r + span);
  return pk.value > 0 ? pk.r : r;
}
