import { sampleGray } from './image.ts';
import { toPhoto, type Shape } from './shape.ts';

/*
 * Tracing rings in a real photo.
 *
 * The first finder asked every direction round a wheel to show an edge at one radius. A generated
 * photo does. A real one does not: the camera stood off to one side, so the wheel is an ellipse at
 * a slant, and its rings do not share a centre, because the rim's edge at the tyre sits nearer the
 * camera than its inner edge does. So here each ring is followed round the wheel on its own, and
 * may sit off-centre and be slightly oval. What still tells a ring from everything else is that
 * it goes most of the way round: a logo, a spoke or a frame tube does not.
 */

/** The wheel unrolled about a centre: one row per direction, one column per radius. */
export interface Strip {
  cx: number;
  cy: number;
  shape: Shape;
  rFrom: number;
  step: number;
  nA: number;
  nR: number;
  /** Brightness; -1 outside the photo. */
  P: Float32Array;
  /** The step in brightness going outward, positive where it gets brighter. NaN where unknown. */
  D: Float32Array;
}

/** Unrolls the photo about a centre, in the round space of a shape. */
export function unwrap(
  g: Float32Array,
  W: number,
  H: number,
  cx: number,
  cy: number,
  shape: Shape,
  rFrom: number,
  rTo: number,
  step: number,
  nA: number,
): Strip {
  const nR = Math.max(6, Math.round((rTo - rFrom) / step) + 1);
  const P = new Float32Array(nA * nR);
  const m = toPhoto(shape);
  for (let j = 0; j < nA; j++) {
    const th = (2 * Math.PI * j) / nA;
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    const dx = m.a * ux + m.b * uy;
    const dy = m.c * ux + m.d * uy;
    const row = j * nR;
    for (let i = 0; i < nR; i++) {
      const r = rFrom + i * step;
      P[row + i] = sampleGray(g, W, H, cx + dx * r, cy + dy * r);
    }
  }
  // The step outward: two samples beyond against two samples before, shared with the directions
  // either side, which steadies it without blurring a ring.
  const D = new Float32Array(nA * nR).fill(NaN);
  for (let j = 0; j < nA; j++) {
    const rows = [((j + nA - 1) % nA) * nR, j * nR, ((j + 1) % nA) * nR];
    for (let i = 2; i < nR - 2; i++) {
      let sum = 0;
      let ok = true;
      for (let k = 0; k < 3 && ok; k++) {
        const o = rows[k] + i;
        const a = P[o + 1];
        const b = P[o + 2];
        const c = P[o - 1];
        const d = P[o - 2];
        if (a < 0 || b < 0 || c < 0 || d < 0) ok = false;
        else sum += (k === 1 ? 2 : 1) * (a + b - c - d);
      }
      if (ok) D[j * nR + i] = sum / 8;
    }
  }
  return { cx, cy, shape, rFrom, step, nA, nR, P, D };
}

/**
 * The typical brightness at each radius about a centre, taken round the circle. NaN where under
 * two thirds of the circle is inside the photo.
 *
 * @param middle how much of the circle to average, by brightness: 0 gives the median, so whatever
 *               covers under half the circle (lettering, a spoke, a frame tube, the ground) drops
 *               out; 0.7 averages all but the brightest and darkest sevenths, which still sheds a
 *               spoke's glint but, unlike the median, smears a ring that does not run true.
 */
export function typicalProfile(
  g: Float32Array,
  W: number,
  H: number,
  cx: number,
  cy: number,
  shape: Shape,
  rFrom: number,
  rTo: number,
  step: number,
  nA: number,
  middle = 0,
): Float32Array {
  const nR = Math.max(3, Math.round((rTo - rFrom) / step) + 1);
  const m = toPhoto(shape);
  const dx = new Float64Array(nA);
  const dy = new Float64Array(nA);
  for (let j = 0; j < nA; j++) {
    const th = (2 * Math.PI * j) / nA;
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    dx[j] = m.a * ux + m.b * uy;
    dy[j] = m.c * ux + m.d * uy;
  }
  const out = new Float32Array(nR);
  const ring = new Float32Array(nA);
  for (let i = 0; i < nR; i++) {
    const r = rFrom + i * step;
    let n = 0;
    for (let j = 0; j < nA; j++) {
      const v = sampleGray(g, W, H, cx + dx[j] * r, cy + dy[j] * r);
      if (v >= 0) ring[n++] = v;
    }
    if (n < nA * 0.66) {
      out[i] = NaN;
      continue;
    }
    const seen = ring.subarray(0, n);
    seen.sort();
    if (middle <= 0) {
      out[i] = seen[n >> 1];
    } else {
      const from = Math.floor((n * (1 - middle)) / 2);
      const to = n - from;
      let sum = 0;
      for (let k = from; k < to; k++) sum += seen[k];
      out[i] = sum / (to - from);
    }
  }
  return out;
}

/**
 * How truly a wheel's rings run about a centre, in a shape. When the centre and the shape are
 * right, every ring keeps to one radius all the way round, so the brightness averaged round the
 * circle steps sharply from one radius to the next at each ring. Off-centre or in the wrong
 * shape, each ring wanders across several radii and its step smears out. The sum of the squared
 * steps is highest when the rings run true, and it needs no ring to be named or even found.
 *
 * @param profile brightness by radius, averaged round the circle (not the median, which stays
 *                sharp however a ring wanders)
 * @param reach   how many samples either side to take the step across
 */
export function trueness(profile: Float32Array, reach = 2): number {
  let sum = 0;
  for (let i = reach; i < profile.length - reach; i++) {
    const d = profile[i + reach] - profile[i - reach];
    if (d === d) sum += d * d;
  }
  return sum;
}

/** An edge met going outward along one direction. */
export interface EdgePoint {
  /** Which direction: an index into the strip's rows. */
  j: number;
  /** How far out, in the strip's own pixels. */
  r: number;
  /** The size of the step in brightness. */
  v: number;
  /** Whether it gets brighter going outward. */
  up: boolean;
}

/** The clearest edges along each direction: at most `keep` of them, each at least `floor` strong. */
export function edgePoints(strip: Strip, floor: number, keep: number): EdgePoint[] {
  const { D, nA, nR, rFrom, step } = strip;
  const out: EdgePoint[] = [];
  const found: EdgePoint[] = [];
  for (let j = 0; j < nA; j++) {
    found.length = 0;
    const row = j * nR;
    for (let i = 3; i < nR - 3; i++) {
      const d = D[row + i];
      if (!(Math.abs(d) >= floor)) continue;
      const a = D[row + i - 1];
      const b = D[row + i + 1];
      const v = Math.abs(d);
      // a peak of its own kind: neighbours of the other sign do not count against it
      const va = a * d > 0 ? Math.abs(a) : 0;
      const vb = b * d > 0 ? Math.abs(b) : 0;
      if (v < va || v <= vb) continue;
      const den = va - 2 * v + vb;
      let off = den < 0 ? (0.5 * (va - vb)) / den : 0;
      if (off > 0.5) off = 0.5;
      else if (off < -0.5) off = -0.5;
      found.push({ j, r: rFrom + (i + off) * step, v, up: d > 0 });
    }
    if (found.length > keep) {
      found.sort((p, q) => q.v - p.v);
      found.length = keep;
    }
    found.sort((p, q) => p.r - q.r);
    for (const p of found) out.push({ ...p });
  }
  return out;
}

/**
 * A ring as it runs round a strip: its radius in each direction. `a1` and `b1` say how far
 * off-centre it sits; `a2` and `b2` say how oval it is.
 */
export interface Ring {
  r0: number;
  a1: number;
  b1: number;
  a2: number;
  b2: number;
  /** Share of the directions in view where its edge was found, going the ring's own way. */
  support: number;
  /** Typical size of the step in brightness along it. */
  strength: number;
  /** 1 when it gets brighter going outward across the ring, 0 when darker. */
  brighterOut: number;
  /** The edges that lie on it. */
  points: EdgePoint[];
}

export function radiusAt(ring: Pick<Ring, 'r0' | 'a1' | 'b1' | 'a2' | 'b2'>, th: number): number {
  return (
    ring.r0 +
    ring.a1 * Math.cos(th) +
    ring.b1 * Math.sin(th) +
    ring.a2 * Math.cos(2 * th) +
    ring.b2 * Math.sin(2 * th)
  );
}

/** Solves a small set of linear equations in place. Returns false when they do not pin an answer down. */
export function solve(A: number[][], b: number[]): boolean {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-9) return false;
    if (p !== c) {
      [A[p], A[c]] = [A[c], A[p]];
      [b[p], b[c]] = [b[c], b[p]];
    }
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  for (let c = n - 1; c >= 0; c--) {
    let s = b[c];
    for (let k = c + 1; k < n; k++) s -= A[c][k] * b[k];
    b[c] = s / A[c][c];
  }
  return true;
}

/** A repeatable source of random numbers, so the same photo always reads the same. */
function randomFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RingSearch {
  /** Look for rings whose typical radius lies in this range, in the strip's pixels. */
  rLo: number;
  rHi: number;
  /** How far off-centre a ring may sit, as a share of its radius. */
  maxOff: number;
  /** How oval a ring may be, as a share of its radius. 0 looks for circles only. */
  maxOval: number;
  /** How near the ring an edge must lie to count, in the strip's pixels. */
  tol: number;
  /** The least share of the circle a ring must show on. */
  minSupport: number;
  seed?: number;
}

/**
 * Every ring the edges agree on, strongest first.
 *
 * Works through the radii in overlapping bands. In each, it guesses a ring from a few edges
 * picked at random and counts the directions that agree, many times over, keeps the best guess
 * and settles it on everything that agreed.
 */
export function findRings(strip: Strip, pts: EdgePoint[], search: RingSearch): Ring[] {
  const { nA, nR, rFrom, step, D } = strip;
  const oval = search.maxOval > 0;
  const nP = oval ? 5 : 3;
  const random = randomFrom(search.seed ?? 1);
  const cos1 = new Float64Array(nA);
  const sin1 = new Float64Array(nA);
  const cos2 = new Float64Array(nA);
  const sin2 = new Float64Array(nA);
  for (let j = 0; j < nA; j++) {
    const th = (2 * Math.PI * j) / nA;
    cos1[j] = Math.cos(th);
    sin1[j] = Math.sin(th);
    cos2[j] = Math.cos(2 * th);
    sin2[j] = Math.sin(2 * th);
  }
  // where each direction's edges start in the list
  const start = new Int32Array(nA + 1);
  for (const p of pts) start[p.j + 1]++;
  for (let j = 0; j < nA; j++) start[j + 1] += start[j];

  const at = (m: number[], j: number) =>
    m[0] + m[1] * cos1[j] + m[2] * sin1[j] + (oval ? m[3] * cos2[j] + m[4] * sin2[j] : 0);

  const within = (m: number[]) => {
    const r0 = m[0];
    if (!(r0 > 0)) return false;
    if (Math.hypot(m[1], m[2]) > search.maxOff * r0) return false;
    if (oval && Math.hypot(m[3], m[4]) > search.maxOval * r0) return false;
    return true;
  };

  /**
   * The edges on the ring: in each direction the nearest one, if near enough. A real ring's edge
   * goes the same way most of the way round (dark rim against the wall behind, dark tyre against
   * the ground), while a chance line through lettering and clutter goes either way. So only the
   * edges that go the ring's own way are kept, and counted.
   */
  const gather = (m: number[], tol: number): EdgePoint[] => {
    const up: EdgePoint[] = [];
    const down: EdgePoint[] = [];
    for (let j = 0; j < nA; j++) {
      const want = at(m, j);
      let best: EdgePoint | null = null;
      let gap = tol;
      for (let k = start[j]; k < start[j + 1]; k++) {
        const d = Math.abs(pts[k].r - want);
        if (d <= gap) {
          gap = d;
          best = pts[k];
        }
      }
      if (best) (best.up ? up : down).push(best);
    }
    return up.length >= down.length ? up : down;
  };

  const settle = (on: EdgePoint[]): number[] | null => {
    const A: number[][] = Array.from({ length: nP }, () => new Array<number>(nP).fill(0));
    const b = new Array<number>(nP).fill(0);
    const row = new Array<number>(nP);
    for (const p of on) {
      row[0] = 1;
      row[1] = cos1[p.j];
      row[2] = sin1[p.j];
      if (oval) {
        row[3] = cos2[p.j];
        row[4] = sin2[p.j];
      }
      for (let i = 0; i < nP; i++) {
        b[i] += row[i] * p.r;
        for (let k = 0; k < nP; k++) A[i][k] += row[i] * row[k];
      }
    }
    return solve(A, b) ? b : null;
  };

  const found: Ring[] = [];
  const spread = search.maxOff + search.maxOval;
  for (let rc = search.rLo; rc <= search.rHi; rc *= 1.025) {
    const lo = rc * (1 - spread) - search.tol;
    const hi = rc * (1 + spread) + search.tol;
    const band: EdgePoint[] = [];
    for (const p of pts) if (p.r >= lo && p.r <= hi) band.push(p);
    if (band.length < nA * search.minSupport) continue;

    let best: number[] | null = null;
    let bestN = 0;
    for (let it = 0; it < 160; it++) {
      // a few edges from directions well apart
      const pick: EdgePoint[] = [];
      for (let tries = 0; pick.length < nP && tries < 40; tries++) {
        const p = band[(random() * band.length) | 0];
        let apart = true;
        for (const o of pick) {
          const d = Math.abs(o.j - p.j);
          if (Math.min(d, nA - d) < nA / 14) apart = false;
        }
        if (apart) pick.push(p);
      }
      if (pick.length < nP) continue;
      const A: number[][] = [];
      const b: number[] = [];
      for (const p of pick) {
        A.push(oval ? [1, cos1[p.j], sin1[p.j], cos2[p.j], sin2[p.j]] : [1, cos1[p.j], sin1[p.j]]);
        b.push(p.r);
      }
      if (!solve(A, b) || !within(b)) continue;
      if (b[0] < rc / 1.04 || b[0] > rc * 1.04) continue;
      const n = gather(b, search.tol).length;
      if (n > bestN) {
        bestN = n;
        best = b;
      }
    }
    if (!best || bestN < nA * search.minSupport * 0.8) continue;

    // settle on everything that agrees, twice, tightening
    let model = best;
    for (const tol of [search.tol, search.tol * 0.75, search.tol * 0.6]) {
      const next = settle(gather(model, tol));
      if (next && within(next)) model = next;
    }
    const on = gather(model, search.tol * 0.75);
    let inView = 0;
    for (let j = 0; j < nA; j++) {
      const i = Math.round((at(model, j) - rFrom) / step);
      if (i >= 2 && i < nR - 2 && !Number.isNaN(D[j * nR + i])) inView++;
    }
    if (inView < nA * 0.35) continue;
    const support = on.length / inView;
    if (support < search.minSupport) continue;
    const strengths = on.map((p) => p.v).sort((x, y) => x - y);
    found.push({
      r0: model[0],
      a1: model[1],
      b1: model[2],
      a2: oval ? model[3] : 0,
      b2: oval ? model[4] : 0,
      support,
      strength: strengths[strengths.length >> 1],
      brighterOut: on.length && on[0].up ? 1 : 0,
      points: on,
    });
  }

  // the same ring turns up in neighbouring bands: keep its best showing
  found.sort((p, q) => q.support * Math.sqrt(q.strength) - p.support * Math.sqrt(p.strength));
  const kept: Ring[] = [];
  for (const ring of found) {
    let twin = false;
    for (const k of kept) {
      let gap = 0;
      for (let j = 0; j < 16; j++) {
        const th = (2 * Math.PI * j) / 16;
        gap += Math.abs(radiusAt(ring, th) - radiusAt(k, th));
      }
      if (gap / 16 < Math.max(2 * search.tol, 0.012 * ring.r0)) twin = true;
    }
    if (!twin) kept.push(ring);
  }
  return kept;
}

/** A circle in round space. */
export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** The circle through a set of points, by least squares. */
export function circleThrough(xs: ArrayLike<number>, ys: ArrayLike<number>): Circle | null {
  const n = xs.length;
  if (n < 3) return null;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  // x² + y² + Dx + Ey + F = 0, about the points' own middle to keep the numbers small
  const A: number[][] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const b = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = xs[i] - mx;
    const y = ys[i] - my;
    const z = x * x + y * y;
    const row = [x, y, 1];
    for (let p = 0; p < 3; p++) {
      b[p] -= row[p] * z;
      for (let q = 0; q < 3; q++) A[p][q] += row[p] * row[q];
    }
  }
  if (!solve(A, b)) return null;
  let cx = -b[0] / 2;
  let cy = -b[1] / 2;
  let r = Math.sqrt(Math.max(0, cx * cx + cy * cy - b[2]));
  // a few steps on the true distances, which the first answer only approximates on part of a circle
  for (let it = 0; it < 6; it++) {
    const N: number[][] = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const g = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx - cx;
      const dy = ys[i] - my - cy;
      const d = Math.hypot(dx, dy) || 1e-9;
      const row = [-dx / d, -dy / d, -1];
      const res = d - r;
      for (let p = 0; p < 3; p++) {
        g[p] -= row[p] * res;
        for (let q = 0; q < 3; q++) N[p][q] += row[p] * row[q];
      }
    }
    if (!solve(N, g)) break;
    cx += g[0];
    cy += g[1];
    r += g[2];
  }
  return { x: cx + mx, y: cy + my, r };
}

/** Where a strip's edge point is in the photo. */
export function inPhoto(
  strip: Pick<Strip, 'cx' | 'cy' | 'shape' | 'nA'>,
  p: Pick<EdgePoint, 'j' | 'r'>,
): [number, number] {
  const th = (2 * Math.PI * p.j) / strip.nA;
  const m = toPhoto(strip.shape);
  const ux = Math.cos(th) * p.r;
  const uy = Math.sin(th) * p.r;
  return [strip.cx + m.a * ux + m.b * uy, strip.cy + m.c * ux + m.d * uy];
}
