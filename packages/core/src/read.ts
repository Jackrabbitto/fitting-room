import { locateWheels } from './locate.ts';
import { corrected, toPhoto, toRound, type Shape } from './shape.ts';
import { ringField } from './field.ts';
import {
  circleThrough,
  edgePoints,
  findRings,
  inPhoto,
  unwrap,
  type EdgePoint,
  type Ring,
  type Strip,
} from './trace.ts';
import type { GrayImage } from './types.ts';

/*
 * Reading a wheel off a real photo.
 *
 * Three steps. On a small copy of the photo, start where the votes say a wheel is and follow its
 * clearest ring, moving the centre and changing the shape until that ring runs true. At full size,
 * unroll the wheel in that shape and find every ring that goes most of the way round. Then say
 * which ring is which: the rim's inner edge, the tyre's outer edge and, when it shows, the line
 * where tyre meets rim.
 *
 * Each ring keeps its own centre. The rim's inner edge lies in the middle plane of the wheel; the
 * line where tyre meets rim is the near wall of the rim, a rim's half-width nearer the camera. From
 * off to one side the two are circles a few millimetres apart, and reading them as one centre
 * would make the rim look deeper on one side of the wheel than the other.
 */

/** One ring of a wheel, as a circle in the wheel's round space. */
export interface RingReading {
  /** Its centre, in photo pixels. */
  cx: number;
  cy: number;
  /** Its radius, in pixels along the wheel's long axis. */
  r: number;
  /** Share of the circle in view on which its edge was found. */
  support: number;
  /** Typical size of the step in brightness across it. */
  strength: number;
}

export interface WheelReading {
  /** How the wheel is squeezed in the photo. */
  shape: Shape;
  /** The rim's inner edge. Its centre is taken as the wheel's. */
  inner: RingReading;
  /** The tyre's outer edge, when it could be followed. */
  tyre: RingReading | null;
  /**
   * Fainter rings between the two, clearest first: one of them may be the line where tyre meets
   * rim. On a black tyre and a black rim that line often does not show, and a sheen on the tyre's
   * wall can pass for it, so which ring it is, if any, is settled with the bike's other wheel.
   */
  between: RingReading[];
}

/** What is known before reading, which narrows what each ring can be. */
export interface Known {
  /** The tyre's radius over the rim edge's, when the tyre's size is known. */
  tyreOverEdge?: number;
  /**
   * The rim's inner edge over the tyre's outer edge, lowest and highest: taken from the bike's
   * other wheel, which has the same tyre and a rim of much the same depth.
   */
  innerOverTyre?: readonly [number, number];
}

interface Labelled {
  inner: Ring;
  tyre: Ring | null;
  between: Ring[];
}

/** How much a ring can be trusted: how far round it goes, and how sharp its edge is. */
const quality = (ring: Ring) => ring.support * Math.sqrt(ring.strength);

/**
 * Which ring is which.
 *
 * The rim and the tyre make one dark band. Its two sides are the wheel's clearest rings: the rim's
 * inner edge, and the tyre's outer edge. Inside the band there may be a fainter ring where tyre
 * meets rim.
 *
 */
function label(rings: Ring[], known?: Known): Labelled | null {
  const tyreOverEdge = known?.tyreOverEdge;
  // a rim 20 to 95 mm deep under a tyre 23 to 60 mm tall, unless the other wheel says more
  const [low, high] = known?.innerOverTyre ?? [0.58, 0.9];
  // told where to look, a fainter ring will do: black rim on a dark wall shows only at its lettering
  const told = known?.innerOverTyre !== undefined;
  let best: Labelled | null = null;
  let bestScore = 0;
  for (const inner of rings) {
    if (inner.support < (told ? 0.3 : 0.4)) continue;
    for (const tyre of rings) {
      if (tyre.support < (told ? 0.3 : 0.33)) continue;
      const ratio = inner.r0 / tyre.r0;
      if (ratio < low || ratio > high) continue;
      // going out, a tyre gives way to something lighter far more often than not
      const score = quality(inner) + quality(tyre) * (tyre.brighterOut ? 1 : 0.6);
      if (score > bestScore) {
        bestScore = score;
        best = { inner, tyre, between: [] };
      }
    }
  }
  if (!best || !best.tyre) return null;
  const { inner, tyre } = best;
  // where tyre meets rim: between the two, a tyre's height in from the tyre's edge
  best.between = rings
    .filter(
      (ring) =>
        ring !== inner &&
        ring !== tyre &&
        ring.r0 > inner.r0 * 1.05 &&
        ring.r0 < tyre.r0 * 0.968 &&
        ring.r0 > tyre.r0 * 0.8 &&
        ring.support >= 0.3 &&
        (!tyreOverEdge || Math.abs(ring.r0 - tyre.r0 / tyreOverEdge) < 0.02 * tyre.r0),
    )
    .sort((p, q) => quality(q) - quality(p));
  return best;
}

/** The ring's edge points, as offsets in a shape's round space about a fixed place in the photo. */
function roundPoints(strip: Strip, pts: EdgePoint[], shape: Shape, ox: number, oy: number) {
  const m = toRound(shape);
  const xs = new Float64Array(pts.length);
  const ys = new Float64Array(pts.length);
  for (let i = 0; i < pts.length; i++) {
    const [px, py] = inPhoto(strip, pts[i]);
    xs[i] = m.a * (px - ox) + m.b * (py - oy);
    ys[i] = m.c * (px - ox) + m.d * (py - oy);
  }
  return { xs, ys };
}

/** The shape in which a ring's points lie on a circle. */
function shapeFrom(strip: Strip, pts: EdgePoint[], start: Shape): Shape {
  let shape = start;
  for (let it = 0; it < 8; it++) {
    const { xs, ys } = roundPoints(strip, pts, shape, strip.cx, strip.cy);
    const circle = circleThrough(xs, ys);
    if (!circle) break;
    // how oval the points still are about that circle
    let cc = 0;
    let ss = 0;
    let cs = 0;
    let rc = 0;
    let rs = 0;
    for (let i = 0; i < xs.length; i++) {
      const dx = xs[i] - circle.x;
      const dy = ys[i] - circle.y;
      const th = Math.atan2(dy, dx);
      const c = Math.cos(2 * th);
      const s = Math.sin(2 * th);
      const res = Math.hypot(dx, dy) - circle.r;
      cc += c * c;
      ss += s * s;
      cs += c * s;
      rc += c * res;
      rs += s * res;
    }
    const det = cc * ss - cs * cs;
    if (Math.abs(det) < 1e-9) break;
    const a = (rc * ss - rs * cs) / det;
    const b = (rs * cc - rc * cs) / det;
    const eps = Math.hypot(a, b) / circle.r;
    if (eps < 5e-5) break;
    shape = corrected(shape, eps, Math.atan2(b, a) / 2);
  }
  return shape;
}

function ringReading(strip: Strip, ring: Ring, shape: Shape): RingReading | null {
  const { xs, ys } = roundPoints(strip, ring.points, shape, strip.cx, strip.cy);
  const circle = circleThrough(xs, ys);
  if (!circle) return null;
  const m = toPhoto(shape);
  return {
    cx: strip.cx + m.a * circle.x + m.b * circle.y,
    cy: strip.cy + m.c * circle.x + m.d * circle.y,
    r: circle.r,
    support: ring.support,
    strength: ring.strength,
  };
}

/**
 * A ring read about the rim's centre, free to sit off it only along the wheel's short axis.
 *
 * A tyre's edge is hidden where it meets the ground, and a circle through what is left of it can
 * settle on the wrong centre. But a ring of the same wheel cannot be just anywhere: seen from off
 * square, a bigger ring's centre sits a little toward the camera's side of a smaller one's, and
 * the rim's near wall a little the other way, both along the short axis. So that is the only way
 * it is let move.
 */
function ringOnAxis(strip: Strip, ring: Ring, shape: Shape, cx: number, cy: number): RingReading {
  const { xs, ys } = roundPoints(strip, ring.points, shape, cx, cy);
  const tx = Math.cos(shape.phi);
  const ty = Math.sin(shape.phi);
  const n = xs.length;
  let keep = new Array<boolean>(n).fill(true);
  let d = 0;
  let r = 0;
  const along = Array.from(xs, (x, i) => x * tx + ys[i] * ty);
  const far = Array.from(xs, (x, i) => x * x + ys[i] * ys[i]);
  for (let pass = 0; pass < 3; pass++) {
    // |u|² = 2 d (u·t) + (r² - d²): a straight line in (u·t, |u|²)
    let s1 = 0;
    let sa = 0;
    let saa = 0;
    let sf = 0;
    let saf = 0;
    for (let i = 0; i < n; i++) {
      if (!keep[i]) continue;
      s1++;
      sa += along[i];
      saa += along[i] * along[i];
      sf += far[i];
      saf += along[i] * far[i];
    }
    const det = s1 * saa - sa * sa;
    const typical = Math.sqrt(sf / Math.max(1, s1));
    // the points must spread along the axis to say anything about it
    if (s1 < 12 || det < s1 * s1 * typical * typical * 0.04) {
      const dist = far
        .filter((_, i) => keep[i])
        .map(Math.sqrt)
        .sort((p, q) => p - q);
      d = 0;
      r = dist.length ? dist[dist.length >> 1] : typical;
      break;
    }
    const slope = (s1 * saf - sa * sf) / det;
    const base = (sf - slope * sa) / s1;
    d = slope / 2;
    r = Math.sqrt(Math.max(0, base + d * d));
    // drop what lies far from the ring, and settle again
    const res = Array.from(xs, (x, i) => Math.abs(Math.hypot(x - d * tx, ys[i] - d * ty) - r));
    const sorted = res.filter((_, i) => keep[i]).sort((p, q) => p - q);
    const limit = Math.max(1, 3 * sorted[sorted.length >> 1]);
    keep = res.map((v) => v <= limit);
  }
  // a ring cannot sit further off the rim's centre than perspective and a rim's width allow
  const most = 0.05 * r;
  if (Math.abs(d) > most) d = Math.sign(d) * most;
  return {
    cx: cx + d * shape.q * tx,
    cy: cy + d * shape.q * ty,
    r,
    support: ring.support,
    strength: ring.strength,
  };
}

/** What a wheel reading was worked out from, for looking at when it goes wrong. */
export interface WheelTrace {
  strip: Strip;
  rings: Ring[];
}

/**
 * Reads the wheel whose centre is near a place in the photo.
 *
 * @param small a reduced copy of the photo, a few hundred pixels across
 * @param scale how many photo pixels one pixel of the copy stands for
 * @param known what is known beforehand, if anything
 */
export function readWheel(
  g: Float32Array,
  W: number,
  H: number,
  small: GrayImage,
  scale: number,
  near: { x: number; y: number },
  known?: Known,
  trace?: (t: WheelTrace) => void,
): WheelReading | null {
  // On the small copy: the centre and shape that the edges all round agree on, then again from
  // only the radii where they agree, which leaves out the hub's clutter and the ground beyond.
  const span = Math.max(small.W, small.H * 0.75);
  let field = ringField(small, near.x / scale, near.y / scale, 0.04 * span, 0.27 * span);
  for (let again = 0; again < 2 && field; again++) {
    field = ringField(small, field.cx, field.cy, field.near * 0.8, field.far * 1.2, field.shape) ?? field;
  }
  if (!field || field.share < 0.1) return null;
  // And at full size.
  const full =
    ringField(
      { g, W, H },
      field.cx * scale,
      field.cy * scale,
      field.near * scale * 0.85,
      field.far * scale * 1.15,
      field.shape,
    ) ??
    ({
      ...field,
      cx: field.cx * scale,
      cy: field.cy * scale,
      near: field.near * scale,
      far: field.far * scale,
    } as typeof field);

  // Unrolled in that shape the wheel's rings are nearly circles. The way the edges face is a
  // steady guide but not an exact one, so first let each ring be slightly oval, name the rim's
  // inner edge, and take the shape and the centre from that ring itself.
  // Far enough out for a tall tyre beyond the rim, whichever rings the edges agreed on.
  const rFrom = field.near * scale * 0.7;
  const rTo = field.far * scale * 1.6;
  const loose = unwrap(g, W, H, full.cx, full.cy, full.shape, rFrom, rTo, 1, 480);
  const looseRings = findRings(loose, edgePoints(loose, 3, 14), {
    rLo: rFrom + 3,
    rHi: rTo - 3,
    maxOff: 0.05,
    maxOval: 0.03,
    tol: 1.5,
    minSupport: 0.3,
    seed: 23,
  });
  const guess = label(looseRings, known);
  if (!guess || !guess.tyre) {
    trace?.({ strip: loose, rings: looseRings });
    return null;
  }
  const trued = shapeFrom(loose, guess.inner.points, full.shape);
  const middle = ringReading(loose, guess.inner, trued);
  if (!middle) return null;

  // Then about that centre, in that shape, every ring is a true circle, a little off-centre at most.
  const lo = middle.r * 0.8;
  const hi = middle.r * 1.78; // the tallest tyre over the deepest rim
  const strip = unwrap(g, W, H, middle.cx, middle.cy, trued, lo, hi, 0.5, 720);
  const rings = findRings(strip, edgePoints(strip, 2.5, 14), {
    rLo: lo + 3,
    rHi: hi - 3,
    maxOff: 0.04,
    maxOval: 0,
    tol: 1.25,
    minSupport: 0.3,
    seed: 29,
  });
  trace?.({ strip, rings });
  const named = label(rings, known);
  if (!named || !named.tyre) return null;
  // the last word on the shape goes to the rim's inner edge: a flat circle, which a tyre is not quite
  const shape = shapeFrom(strip, named.inner.points, trued);
  const inner = ringReading(strip, named.inner, shape);
  if (!inner) return null;
  return {
    shape,
    inner,
    tyre: ringOnAxis(strip, named.tyre, shape, inner.cx, inner.cy),
    between: named.between.map((ring) => ringOnAxis(strip, ring, shape, inner.cx, inner.cy)),
  };
}

export interface BikeReading {
  /** The wheel on the left of the photo, and the one on the right. */
  left: WheelReading;
  right: WheelReading;
}

/** How sure a wheel's reading is: how far round its two main rings were followed. */
const sureness = (w: WheelReading) => w.inner.support + (w.tyre?.support ?? 0);

/** The rim's inner edge over the tyre's outer edge: the wheel's proportions, whatever its size in the photo. */
const proportion = (w: WheelReading) => (w.tyre ? w.inner.r / w.tyre.r : 0);

/**
 * Reads both wheels of a bike with no help: finds where wheels may be, reads each, and keeps the
 * pair that looks most like one bike's two wheels.
 *
 * A bike's two wheels carry the same tyre and rims of much the same depth, so they have much the
 * same proportions. Where the two readings disagree, the less sure one is read again knowing what
 * the surer one found.
 */
export function readBike(
  g: Float32Array,
  W: number,
  H: number,
  small: GrayImage,
  scale: number,
  known?: Known,
): BikeReading | null {
  const seeds = locateWheels(small, scale, 6);
  const wheels: { wheel: WheelReading; seed: { x: number; y: number } }[] = [];
  for (const seed of seeds) {
    const wheel = readWheel(g, W, H, small, scale, seed, known);
    if (!wheel) continue;
    // the same wheel found from two starting places counts once
    if (
      wheels.some(
        (o) =>
          Math.hypot(o.wheel.inner.cx - wheel.inner.cx, o.wheel.inner.cy - wheel.inner.cy) <
          wheel.inner.r * 0.5,
      )
    )
      continue;
    wheels.push({ wheel, seed });
  }
  let best: [number, number] | null = null;
  let bestScore = 0;
  for (let i = 0; i < wheels.length; i++) {
    for (let k = i + 1; k < wheels.length; k++) {
      const a = wheels[i].wheel;
      const b = wheels[k].wheel;
      const ra = a.tyre?.r ?? a.inner.r;
      const rb = b.tyre?.r ?? b.inner.r;
      const size = Math.min(ra, rb) / Math.max(ra, rb);
      if (size < 0.7) continue; // two wheels of one bike are much the same size in a photo
      const apart = Math.hypot(a.inner.cx - b.inner.cx, a.inner.cy - b.inner.cy) / ((ra + rb) / 2);
      // hubs sit about three tyre radii apart; fewer seen from well to one side
      if (apart < 1.9 || apart > 3.8) continue;
      const score = size * (sureness(a) + sureness(b));
      if (score > bestScore) {
        bestScore = score;
        best = [i, k];
      }
    }
  }
  if (!best) return null;
  let a = wheels[best[0]];
  let b = wheels[best[1]];
  // rims of one bike differ by up to about 15 mm in depth: a twentieth of the tyre's radius
  if (Math.abs(proportion(a.wheel) - proportion(b.wheel)) > 0.05) {
    const [sure, unsure] = sureness(a.wheel) >= sureness(b.wheel) ? [a, b] : [b, a];
    const p = proportion(sure.wheel);
    const again = readWheel(g, W, H, small, scale, unsure.seed, {
      ...known,
      innerOverTyre: [p - 0.05, p + 0.05],
    });
    if (again) {
      if (unsure === a) a = { wheel: again, seed: a.seed };
      else b = { wheel: again, seed: b.seed };
    }
  }
  return a.wheel.inner.cx <= b.wheel.inner.cx
    ? { left: a.wheel, right: b.wheel }
    : { left: b.wheel, right: a.wheel };
}
