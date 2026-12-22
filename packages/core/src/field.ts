import { shapeOf, toRound, type Shape } from './shape.ts';
import { solve } from './trace.ts';
import type { GrayImage } from './types.ts';

/*
 * The centre and shape of a wheel, from which way its edges face.
 *
 * Every ring of a wheel is the same ellipse at a different size, about the same centre. On an
 * ellipse, the direction an edge faces depends only on where it is relative to the centre, not on
 * the ellipse's size. So one rule says which way every edge of every ring of the wheel should
 * face, whichever ring it belongs to: tyre, rim, or the arcs of the lettering. The centre and
 * shape that make that rule fit the edges best are the wheel's, and they are found without
 * knowing which ring is which or where any ring is.
 *
 * Spokes, frame tubes and the wall behind face other ways, and are left out as the fit tightens.
 */

export interface RingField {
  /** The centre, in the image's own pixels. */
  cx: number;
  cy: number;
  shape: Shape;
  /** How many edges agreed, and their share of the edges between the two radii. */
  edges: number;
  share: number;
  /**
   * The radii between which edges agree far more often than chance: where the wheel's rings are.
   * Grass or gravel is full of edges, and one in twenty of them faces the right way by luck; at a
   * ring, most do.
   */
  near: number;
  far: number;
}

/**
 * @param x, y   where to start: within a twentieth of the wheel's size of its centre
 * @param rLo    use edges between these two distances from the centre, in round-space pixels
 * @param rHi
 * @param start  the shape to start from; round if left out
 */
export function ringField(
  im: GrayImage,
  x: number,
  y: number,
  rLo: number,
  rHi: number,
  start?: Shape,
): RingField | null {
  const { g, W: w, H: h } = im;
  const reach = Math.ceil(rHi * 1.2);
  const x0 = Math.max(1, Math.floor(x - reach));
  const x1 = Math.min(w - 2, Math.ceil(x + reach));
  const y0 = Math.max(1, Math.floor(y - reach));
  const y1 = Math.min(h - 2, Math.ceil(y + reach));
  // every edge in reach: where it is from the start, and which way it faces
  const px: number[] = [];
  const py: number[] = [];
  const nx: number[] = [];
  const ny: number[] = [];
  const wt: number[] = [];
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const p = yy * w + xx;
      const gx =
        (g[p + 1 - w] + 2 * g[p + 1] + g[p + 1 + w] - g[p - 1 - w] - 2 * g[p - 1] - g[p - 1 + w]) / 8;
      const gy =
        (g[p + w - 1] + 2 * g[p + w] + g[p + w + 1] - g[p - w - 1] - 2 * g[p - w] - g[p - w + 1]) / 8;
      const m = Math.hypot(gx, gy);
      if (m < 5) continue;
      px.push(xx + 0.5 - x);
      py.push(yy + 0.5 - y);
      nx.push(gx / m);
      ny.push(gy / m);
      wt.push(Math.min(m, 40));
    }
  }
  if (px.length < 40) return null;

  // The rule: an edge at p faces along Q p - b, where Q holds the shape and b = Q c the centre.
  // Q's two diagonal terms are held to add up to 2, which fixes its scale and rules out the empty
  // answer that every edge faces the same way.
  let q11 = 1;
  let q12 = 0;
  let q22 = 1;
  let b1 = 0;
  let b2 = 0;
  if (start && start.q < 0.999) {
    const r = toRound(start);
    // Q is the round-space matrix squared, scaled to the same sum
    const a = r.a * r.a + r.c * r.c;
    const bb = r.a * r.b + r.c * r.d;
    const d = r.b * r.b + r.d * r.d;
    const k = 2 / (a + d);
    q11 = a * k;
    q12 = bb * k;
    q22 = d * k;
  }
  let shape: Shape = start ?? { q: 1, phi: 0 };
  let cx = 0;
  let cy = 0;
  let agreed = 0;
  let between = 0;
  const nBins = 64;
  const binOf = (rho: number) =>
    Math.min(nBins - 1, Math.max(0, Math.floor(((rho - rLo) / (rHi - rLo)) * nBins)));
  let agreedBy = new Float32Array(nBins);
  let betweenBy = new Float32Array(nBins);
  const unit = (rLo + rHi) / 2; // keeps the sums' terms of like size
  for (const within of [20, 14, 10, 7, 5.5, 4.5, 4.5]) {
    const most = Math.sin((within * Math.PI) / 180);
    const r = toRound(shape);
    const A: number[][] = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    const rhs = [0, 0, 0, 0];
    agreed = 0;
    between = 0;
    agreedBy = new Float32Array(nBins);
    betweenBy = new Float32Array(nBins);
    for (let i = 0; i < px.length; i++) {
      const dx = px[i] - cx;
      const dy = py[i] - cy;
      const rho = Math.hypot(r.a * dx + r.b * dy, r.c * dx + r.d * dy);
      if (rho < rLo || rho > rHi) continue;
      between++;
      betweenBy[binOf(rho)]++;
      const vx = q11 * px[i] + q12 * py[i] - b1;
      const vy = q12 * px[i] + q22 * py[i] - b2;
      const cross = vx * ny[i] - vy * nx[i];
      if (Math.abs(cross) > most * Math.hypot(vx, vy)) continue;
      agreed++;
      agreedBy[binOf(rho)]++;
      // q11 (x ny + y nx) + q12 (y ny - x nx) - b1 ny + b2 nx = 2 y nx, in units of `unit`
      const X = px[i] / unit;
      const Y = py[i] / unit;
      const row = [X * ny[i] + Y * nx[i], Y * ny[i] - X * nx[i], -ny[i], nx[i]];
      const want = 2 * Y * nx[i];
      for (let p = 0; p < 4; p++) {
        rhs[p] += wt[i] * row[p] * want;
        for (let k = 0; k < 4; k++) A[p][k] += wt[i] * row[p] * row[k];
      }
    }
    if (agreed < 40 || !solve(A, rhs)) return null;
    q11 = rhs[0];
    q12 = rhs[1];
    q22 = 2 - q11;
    b1 = rhs[2] * unit;
    b2 = rhs[3] * unit;
    const det = q11 * q22 - q12 * q12;
    if (!(det > 0.2)) return null; // not an ellipse a usable photo could show
    cx = (q22 * b1 - q12 * b2) / det;
    cy = (q11 * b2 - q12 * b1) / det;
    if (Math.hypot(cx, cy) > rHi) return null; // wandered off the wheel
    // Q is the square of the matrix that makes the wheel round
    shape = shapeOf(rootOf(q11, q12, q22));
  }
  // where the share of edges that agree stands well above the photo's usual
  const share = new Float32Array(nBins);
  const sorted: number[] = [];
  let top = 0;
  let topAt = 0;
  for (let k = 0; k < nBins; k++) {
    const a = agreedBy[Math.max(0, k - 1)] + 2 * agreedBy[k] + agreedBy[Math.min(nBins - 1, k + 1)];
    const n = betweenBy[Math.max(0, k - 1)] + 2 * betweenBy[k] + betweenBy[Math.min(nBins - 1, k + 1)];
    share[k] = n >= 24 ? a / n : 0;
    sorted.push(share[k]);
    if (share[k] > top) {
      top = share[k];
      topAt = k;
    }
  }
  sorted.sort((p, q) => p - q);
  const usual = sorted[nBins >> 1];
  const bar = Math.max(0.33 * top, 2 * usual);
  const radiusOf = (k: number) => rLo + ((k + 0.5) / nBins) * (rHi - rLo);
  let first = topAt;
  let last = topAt;
  for (let k = 0; k < nBins; k++) {
    if (share[k] < bar) continue;
    // a wheel's rings lie within a factor of two of each other: the hub's clutter does not count
    const ratio = radiusOf(k) / radiusOf(topAt);
    if (ratio < 0.5 || ratio > 2) continue;
    first = Math.min(first, k);
    last = Math.max(last, k);
  }
  return {
    cx: x + cx,
    cy: y + cy,
    shape,
    edges: agreed,
    share: agreed / Math.max(1, between),
    near: radiusOf(first),
    far: radiusOf(last),
  };
}

/** The symmetric matrix whose square is a given symmetric, positive matrix. */
function rootOf(a: number, b: number, d: number) {
  const s = Math.sqrt(Math.max(1e-12, a * d - b * b));
  const t = Math.sqrt(Math.max(1e-12, a + d + 2 * s));
  return { a: (a + s) / t, b: b / t, c: b / t, d: (d + s) / t };
}
