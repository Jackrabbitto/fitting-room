import { sampleGray } from './image.ts';
import type { WheelReading } from './read.ts';
import { ringsBetween } from './read.ts';
import { maskOf, polar, type P2, type View } from './segment.ts';
import { corrected, toPhoto, toRound, type Shape } from './shape.ts';
import { circleThrough, solve } from './trace.ts';

/*
 * A wheel's outline, sharpened.
 *
 * The first reading follows edges, and on a hard photo (a black rim on a dark wall, a tyre in long
 * grass) it can follow the wrong ones by a few pixels. The segmentation model sees the rim and
 * tyre as one dark ring whatever is behind them. That ring's two sides, the rim's inner edge and
 * the tyre's outer edge, say roughly but surely where the edges are; the photo's own edges next to
 * them then say exactly. The numbers still come from fitting ellipses to edges in the photo: the
 * model only says which edges to use.
 */

/** A photo's brightness, at its own size: `k` is working-photo pixels per pixel of this. */
export interface GreyPhoto {
  g: Float32Array;
  W: number;
  H: number;
  k: number;
}

interface Ellipse {
  cx: number;
  cy: number;
  r: number;
}

/** An ellipse of a given shape through points, and how far off it each lies, in round-space pixels. */
function through(
  xs: number[],
  ys: number[],
  use: boolean[],
  shape: Shape,
): (Ellipse & { res: number[]; th: number[] }) | null {
  const m = toRound(shape);
  const us: number[] = [];
  const vs: number[] = [];
  const ax = xs.reduce((t, x) => t + x, 0) / xs.length;
  const ay = ys.reduce((t, y) => t + y, 0) / ys.length;
  for (let i = 0; i < xs.length; i++) {
    us.push(m.a * (xs[i] - ax) + m.b * (ys[i] - ay));
    vs.push(m.c * (xs[i] - ax) + m.d * (ys[i] - ay));
  }
  const c = circleThrough(
    us.filter((_, i) => use[i]),
    vs.filter((_, i) => use[i]),
  );
  if (!c) return null;
  const back = toPhoto(shape);
  return {
    cx: ax + back.a * c.x + back.b * c.y,
    cy: ay + back.c * c.x + back.d * c.y,
    r: c.r,
    res: us.map((u, i) => Math.hypot(u - c.x, vs[i] - c.y) - c.r),
    th: us.map((u, i) => Math.atan2(vs[i] - c.y, u - c.x)),
  };
}

interface Rings {
  shape: Shape;
  inner: Ellipse;
  outer: Ellipse;
  /** Share of the directions looked in whose edge lies on each. */
  innerSupport: number;
  outerSupport: number;
}

interface Points {
  x: number[];
  y: number[];
}

/**
 * Two ellipses of one shape, each with its own centre, through two sets of points, leaving out the
 * points that lie off them. The shape is whatever leaves neither set oval.
 */
function twoRings(
  inner: Points,
  outer: Points,
  start: Shape,
  slack: number,
  looked: number,
  from?: { inner: boolean[]; outer: boolean[] },
): Rings | null {
  let shape = start;
  let useI = from?.inner ?? inner.x.map(() => true);
  let useO = from?.outer ?? outer.x.map(() => true);
  let a: ReturnType<typeof through> = null;
  let b: ReturnType<typeof through> = null;
  for (let it = 0; it < 14; it++) {
    a = through(inner.x, inner.y, useI, shape);
    b = through(outer.x, outer.y, useO, shape);
    if (!a || !b) return null;
    // the ovalness both sets still have, as a share of each one's radius
    const S = [
      [0, 0],
      [0, 0],
    ];
    const t = [0, 0];
    for (const [ring, use, weight] of [
      [a, useI, 1],
      [b, useO, 0.7],
    ] as const) {
      ring.res.forEach((r, i) => {
        if (!use[i]) return;
        const c = Math.cos(2 * ring.th[i]);
        const s = Math.sin(2 * ring.th[i]);
        S[0][0] += weight * c * c;
        S[0][1] += weight * c * s;
        S[1][1] += weight * s * s;
        t[0] += (weight * c * r) / ring.r;
        t[1] += (weight * s * r) / ring.r;
      });
    }
    const det = S[0][0] * S[1][1] - S[0][1] * S[0][1];
    if (!(Math.abs(det) > 1e-9)) return null;
    const ec = (t[0] * S[1][1] - t[1] * S[0][1]) / det;
    const es = (t[1] * S[0][0] - t[0] * S[0][1]) / det;
    const eps = Math.hypot(ec, es);
    if (eps > 1e-5) shape = corrected(shape, Math.min(0.12, eps), Math.atan2(es, ec) / 2);
    // tighten what counts as on the ring as the fit settles
    const limit = (res: number[], use: boolean[]) => {
      const typical = res
        .filter((_, i) => use[i])
        .map(Math.abs)
        .sort((p, q) => p - q);
      return Math.max(slack, 2.6 * (typical[typical.length >> 1] ?? 0));
    };
    if (it > 1) {
      const la = limit(a.res, useI);
      const lb = limit(b.res, useO);
      useI = a.res.map((r) => Math.abs(r) <= la);
      useO = b.res.map((r) => Math.abs(r) <= lb);
      if (useI.filter(Boolean).length < 12 || useO.filter(Boolean).length < 12) return null;
    }
  }
  if (!a || !b) return null;
  return {
    shape,
    inner: { cx: a.cx, cy: a.cy, r: a.r },
    outer: { cx: b.cx, cy: b.cy, r: b.r },
    innerSupport: useI.filter(Boolean).length / looked,
    outerSupport: useO.filter(Boolean).length / looked,
  };
}

/** An ellipse through five points, if there is one a wheel could make. */
function ellipseOf(
  x: number[],
  y: number[],
  pick: number[],
): { cx: number; cy: number; r: number; shape: Shape } | null {
  // A x² + B xy + C y² + D x + E y = 1, about the points' middle and in units of their spread
  const ax = pick.reduce((t, i) => t + x[i], 0) / 5;
  const ay = pick.reduce((t, i) => t + y[i], 0) / 5;
  const s = Math.max(...pick.map((i) => Math.hypot(x[i] - ax, y[i] - ay))) || 1;
  const A = pick.map((i) => {
    const u = (x[i] - ax) / s;
    const v = (y[i] - ay) / s;
    return [u * u, u * v, v * v, u, v];
  });
  const b = [1, 1, 1, 1, 1];
  if (!solve(A, b)) return null;
  const [a, h2, c, d, e] = b;
  const det = 4 * a * c - h2 * h2;
  if (!(det > 1e-9)) return null; // not an ellipse
  const ux = (h2 * e - 2 * c * d) / det;
  const uy = (h2 * d - 2 * a * e) / det;
  const f = 1 + a * ux * ux + h2 * ux * uy + c * uy * uy;
  if (!(f / (a + c) > 0)) return null;
  const n11 = a / f;
  const n12 = h2 / 2 / f;
  const n22 = c / f;
  // 1/axis² are this matrix's two values: the larger belongs to the short axis
  const half = (n11 + n22) / 2;
  const root = Math.hypot((n11 - n22) / 2, n12);
  const small = half - root;
  if (!(small > 0)) return null;
  const q = Math.sqrt(small / (half + root));
  const phi = root < 1e-12 ? 0 : 0.5 * Math.atan2(2 * n12, n11 - n22);
  return { cx: ax + ux * s, cy: ay + uy * s, r: s / Math.sqrt(small), shape: { q, phi } };
}

/**
 * The wheel most of the points agree on. Half the ring may be hidden behind the bike, with points
 * there that belong to a chainring or a stay; settling from all of them can settle on nothing real.
 * So wheels are proposed from five points at a time, and the one most points lie on is kept.
 */
function propose(
  inner: Points,
  outer: Points,
  slack: number,
  near: { cx: number; cy: number; r: number },
): { shape: Shape; inner: boolean[]; outer: boolean[] } | null {
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const measure = (
    m: ReturnType<typeof toRound>,
    cx: number,
    cy: number,
    pts: Points,
    r: number | null,
    tol: number,
  ) => {
    const d = pts.x.map((x, i) => {
      const u = x - cx;
      const v = pts.y[i] - cy;
      return Math.hypot(m.a * u + m.b * v, m.c * u + m.d * v);
    });
    let radius = r;
    if (radius === null) {
      // the radius most of them share
      const sorted = d.slice().sort((p, q) => p - q);
      let most = 0;
      for (let i = 0, j = 0; i < sorted.length; i++) {
        while (sorted[i] - sorted[j] > 2 * tol) j++;
        if (i - j + 1 > most) {
          most = i - j + 1;
          radius = (sorted[i] + sorted[j]) / 2;
        }
      }
    }
    const on = d.map((v) => Math.abs(v - (radius as number)) <= tol);
    return { on, n: on.filter(Boolean).length, r: radius as number };
  };
  let best: { score: number; shape: Shape; inner: boolean[]; outer: boolean[] } | null = null;
  for (let it = 0; it < 700; it++) {
    const byInner = it % 3 !== 2;
    const pts = byInner ? inner : outer;
    const pick: number[] = [];
    for (let t = 0; pick.length < 5 && t < 30; t++) {
      const i = Math.floor(random() * pts.x.length);
      if (pick.every((j) => Math.hypot(pts.x[i] - pts.x[j], pts.y[i] - pts.y[j]) > near.r * 0.16))
        pick.push(i);
    }
    if (pick.length < 5) continue;
    const e = ellipseOf(pts.x, pts.y, pick);
    if (!e || e.shape.q < 0.74 || Math.hypot(e.cx - near.cx, e.cy - near.cy) > near.r * 0.12) continue;
    const m = toRound(e.shape);
    const a = measure(m, e.cx, e.cy, inner, byInner ? e.r : null, slack);
    const b = measure(m, e.cx, e.cy, outer, byInner ? null : e.r, slack * 1.5);
    if (a.r / b.r < 0.56 || a.r / b.r > 0.92) continue;
    const score = a.n + 0.7 * b.n;
    if (!best || score > best.score) best = { score, shape: e.shape, inner: a.on, outer: b.on };
  }
  return best;
}

/** How well a wheel's two rings lie on edges in the photo: the share of directions with one right there. */
function borne(photo: GreyPhoto, w: { shape: Shape; inner: Ellipse; tyre: Ellipse | null }): number {
  const share = (ring: Ellipse) => {
    const near = edgesNear(photo, w.shape, ring, 3.2);
    const m = toRound(w.shape);
    let n = 0;
    for (let i = 0; i < near.x.length; i++) {
      const u = near.x[i] - ring.cx;
      const v = near.y[i] - ring.cy;
      if (Math.abs(Math.hypot(m.a * u + m.b * v, m.c * u + m.d * v) - ring.r) < 1.1) n++;
    }
    return n / (720 / EVERY);
  };
  return share(w.inner) + 0.6 * (w.tyre ? share(w.tyre) : 0);
}

const EVERY = 2;

/** Where the ring the model sees begins and ends, along each direction out from the hub. */
function sidesOf<E>(view: View<E>, m: Float32Array, mid: number): { inner: Points; outer: Points } {
  const inner: Points = { x: [], y: [] };
  const outer: Points = { x: [], y: [] };
  const step = 1;
  for (let deg = 0; deg < 360; deg += EVERY) {
    const at = (r: number) => view.value(m, polar(r, deg));
    // lettering is sometimes left out of the ring: start from whichever part of the band is in it
    const start = [mid, mid + 9, mid - 9, mid + 18].find((r) => at(r) > 0);
    if (start === undefined) continue;
    const cross = (dir: 1 | -1, limit: number) => {
      let r = start;
      let v = at(r);
      while (dir > 0 ? r < limit : r > limit) {
        const next = at(r + dir * step);
        if (next <= 0) return r + dir * step * (v / (v - next));
        r += dir * step;
        v = next;
      }
      return null; // runs on: something else is joined to the ring here
    };
    const a = cross(-1, mid - 78);
    const b = cross(1, mid + 100);
    const put = (into: Points, r: number) => {
      const [x, y] = view.plane.toPhoto(...polar(r, deg));
      into.x.push(x);
      into.y.push(y);
    };
    if (a !== null) put(inner, a);
    if (b !== null) put(outer, b);
  }
  return { inner, outer };
}

/** The photo's own edge nearest a ring, along each direction: where brightness steps most, close by. */
function edgesNear(photo: GreyPhoto, shape: Shape, ring: Ellipse, reach: number): Points {
  const out: Points = { x: [], y: [] };
  const back = toPhoto(shape);
  const { g, W, H, k } = photo;
  const step = 0.4;
  const n = Math.ceil(reach / step);
  for (let deg = 0; deg < 360; deg += EVERY / 2) {
    const th = (deg * Math.PI) / 180;
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    const at = (r: number) => {
      // a little along the ring as well as across it, which steadies the edge
      let sum = 0;
      for (const da of [-0.008, 0, 0.008]) {
        const c = Math.cos(th + da) * r;
        const s = Math.sin(th + da) * r;
        const v = sampleGray(
          g,
          W,
          H,
          (ring.cx + back.a * c + back.b * s) / k,
          (ring.cy + back.c * c + back.d * s) / k,
        );
        if (v < 0) return -1;
        sum += v;
      }
      return sum / 3;
    };
    const line: number[] = [];
    let gone = false;
    for (let i = -n - 3; i <= n + 3; i++) {
      const v = at(ring.r + i * step);
      if (v < 0) gone = true;
      line.push(v);
    }
    if (gone) continue;
    let best = 0;
    let bi = -1;
    const slope = (i: number) => line[i + 2] + line[i + 1] - line[i - 1] - line[i - 2];
    for (let i = 3; i < line.length - 3; i++) {
      // nearer edges are likelier: an edge at the far end of the reach has to be twice as strong
      const far = Math.abs(i - 3 - n) / n;
      const v = Math.abs(slope(i)) * (1 - 0.5 * far);
      if (v > best) {
        best = v;
        bi = i;
      }
    }
    if (bi < 4 || bi > line.length - 5 || Math.abs(slope(bi)) < 9) continue;
    const p = Math.abs(slope(bi - 1));
    const q = Math.abs(slope(bi));
    const s = Math.abs(slope(bi + 1));
    const den = p - 2 * q + s;
    const off = den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (p - s)) / den)) : 0;
    const r = ring.r + (bi - 3 - n + off) * step;
    out.x.push(ring.cx + (back.a * ux + back.b * uy) * r);
    out.y.push(ring.cy + (back.c * ux + back.d * uy) * r);
  }
  return out;
}

/**
 * Reads a wheel again from the ring the model sees, and the photo's edges beside it.
 *
 * Returns null, and the first reading should stand, when no ring worth the name was seen.
 *
 * @param free  directions, in degrees up from forward, where nothing stands in front of the rim
 */
export async function sharpen<E>(
  view: View<E>,
  photo: GreyPhoto,
  first: WheelReading,
  free: readonly number[],
): Promise<WheelReading | null> {
  const k = view.plane.pxPerMm;
  const tyreMm = (first.tyre?.r ?? first.inner.r * 1.3) / k;
  // The first reading may have taken the wrong ring for the rim's inner edge, but it knows the
  // tyre: the middle of the dark band is a sixth of the way in from there, on any wheel.
  const mid = tyreMm * 0.86;
  const inside: P2[] = [130, 185, 235, 20].map((d) => polar(tyreMm * 0.5, d));
  const beyond: P2[] = free.slice(0, 3).map((d) => polar(tyreMm * 1.17, d));

  let best: { score: number; m: Float32Array } | null = null;
  for (const at of [mid, tyreMm * 0.8]) {
    const answer = await view.ask(
      free.map((d) => polar(at, d)),
      [...inside, ...beyond],
    );
    for (let j = 0; j < 4; j++) {
      const m = maskOf(answer, j);
      let score = 0;
      let n = 0;
      for (let deg = 0; deg < 360; deg += 6) {
        if (view.value(m, polar(mid, deg)) > 0) score++;
        if (view.value(m, polar(tyreMm * 0.58, deg)) > 0) score -= 0.6;
        if (view.value(m, polar(tyreMm * 1.12, deg)) > 0) score -= 0.6;
        n++;
      }
      score /= n;
      if (!best || score > best.score) best = { score, m: m.slice() };
    }
    if (best && best.score > 0.7) break;
  }
  if (!best || best.score < 0.42) return null;

  const looked = 360 / EVERY;
  const seen = sidesOf(view, best.m, mid);
  if (seen.inner.x.length < 40 || seen.outer.x.length < 40) return null;
  const start = propose(seen.inner, seen.outer, 1.6 * k + 1, {
    cx: first.inner.cx,
    cy: first.inner.cy,
    r: tyreMm * k,
  });
  if (!start) return null;
  const rough = twoRings(seen.inner, seen.outer, start.shape, 1.8 * k + 0.8, looked, start);
  if (!rough || rough.innerSupport < 0.3 || rough.outerSupport < 0.25) return null;

  // the photo's own edges, first within a few millimetres of that, then closer in
  let rings = rough;
  for (const reach of [5 * k + 1.5, 2.6 * k + 1]) {
    const near = twoRings(
      edgesNear(photo, rings.shape, rings.inner, reach),
      edgesNear(photo, rings.shape, rings.outer, reach),
      rings.shape,
      0.9,
      360,
    );
    // where too little of an edge shows, what the model saw is the better guide
    if (!near || near.innerSupport < 0.3 || near.outerSupport < 0.22) break;
    if (Math.abs(near.inner.r - rough.inner.r) > 4 * k + 1.5) break;
    rings = near;
  }

  // Better than the first reading only if the photo's edges bear it out better.
  const now = borne(photo, { shape: rings.shape, inner: rings.inner, tyre: rings.outer });
  if (now <= borne(photo, first)) return null;

  const back = 1 / photo.k;
  const inner = { ...rings.inner, support: rings.innerSupport, strength: 20 };
  const tyre = { ...rings.outer, support: rings.outerSupport, strength: 20 };
  const small = <T extends Ellipse>(r: T): T => ({ ...r, cx: r.cx * back, cy: r.cy * back, r: r.r * back });
  const between = ringsBetween(photo.g, photo.W, photo.H, rings.shape, small(inner), small(tyre)).map(
    (r) => ({
      ...r,
      cx: r.cx * photo.k,
      cy: r.cy * photo.k,
      r: r.r * photo.k,
    }),
  );
  return { shape: rings.shape, inner, tyre, between };
}
