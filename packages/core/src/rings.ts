import { sampleGray } from './image.ts';

/*
 * Rings: how the finder tells a wheel from everything else in a photo. A wheel is the one thing
 * in the picture made of complete circles.
 */

/** How strongly the photo shows a complete ring at each radius. */
export interface RingProfile {
  /** One score per radius, starting at `rFrom` and stepping by `step`. */
  E: Float32Array;
  rFrom: number;
  step: number;
}

export interface RingProfileOptions {
  /** Measure one sector only, from this angle to `to`, in radians. Default: the whole circle. */
  from?: number;
  to?: number;
  /**
   * Require the brightness step to go the same way (dark to light, or light to dark) round most
   * of the circle. This is what tells a tyre from a patch of busy background.
   */
  signed?: boolean;
}

/**
 * For each radius, the median over all directions of the brightness step across that radius.
 *
 * A complete ring scores high. A logo, a spoke or a frame tube does not, because it covers under
 * half the circle.
 *
 * @param half half the width, in pixels, of the step being looked for
 * @param nA   how many directions to sample
 */
export function ringProfile(
  g: Float32Array,
  W: number,
  H: number,
  cx: number,
  cy: number,
  sx: number,
  rFrom: number,
  rTo: number,
  step: number,
  half: number,
  nA: number,
  opts?: RingProfileOptions,
): RingProfile {
  const d = Math.max(1, Math.round(half / step));
  const n = Math.max(1, Math.round((rTo - rFrom) / step) + 1);
  const m = n + 2 * d;
  const P = new Float32Array(nA * m);
  const sector = opts !== undefined && opts.from !== undefined && opts.to !== undefined;
  const a0 = sector ? (opts.from as number) : 0;
  const a1 = sector ? (opts.to as number) : 2 * Math.PI;
  const signed = opts !== undefined && opts.signed === true;
  for (let j = 0; j < nA; j++) {
    const th = a0 + ((j + 0.5) * (a1 - a0)) / nA;
    const c = Math.cos(th) * sx;
    const s = Math.sin(th);
    for (let i = 0; i < m; i++) {
      const r = rFrom + (i - d) * step;
      P[j * m + i] = sampleGray(g, W, H, cx + c * r, cy + s * r);
    }
  }
  const E = new Float32Array(n);
  const tmp = new Float32Array(nA);
  for (let i = 0; i < n; i++) {
    let cnt = 0;
    for (let j = 0; j < nA; j++) {
      const a = P[j * m + i];
      const b = P[j * m + i + 2 * d];
      if (a >= 0 && b >= 0) tmp[cnt++] = signed ? a - b : Math.abs(a - b);
    }
    if (cnt < nA * 0.5) {
      E[i] = 0;
      continue;
    }
    const sub = tmp.subarray(0, cnt);
    sub.sort();
    E[i] = Math.abs(sub[cnt >> 1]);
  }
  return { E, rFrom, step };
}

/** A ring found in a profile: its radius, and how strongly it showed. */
export interface Peak {
  r: number;
  value: number;
}

/** The strongest ring between radii `rA` and `rB`, placed to a fraction of a step. */
export function peakIn(pr: RingProfile, rA: number, rB: number): Peak {
  const E = pr.E;
  const n = E.length;
  const a = Math.max(0, Math.ceil((rA - pr.rFrom) / pr.step));
  const b = Math.min(n - 1, Math.floor((rB - pr.rFrom) / pr.step));
  let bi = -1;
  let bv = -1;
  for (let i = a; i <= b; i++) {
    if (E[i] > bv) {
      bv = E[i];
      bi = i;
    }
  }
  if (bi < 0) return { r: (rA + rB) / 2, value: 0 };
  let off = 0;
  if (bi > 0 && bi < n - 1) {
    const den = E[bi - 1] - 2 * E[bi] + E[bi + 1];
    if (den < 0) off = (0.5 * (E[bi - 1] - E[bi + 1])) / den;
    if (off > 0.5) off = 0.5;
    else if (off < -0.5) off = -0.5;
  }
  return { r: pr.rFrom + (bi + off) * pr.step, value: bv };
}

/** The outermost ring between `rA` and `rB` that stands at least `floor` high, if there is one. */
export function outermostPeak(pr: RingProfile, rA: number, rB: number, floor: number): Peak | null {
  const E = pr.E;
  const a = Math.max(1, Math.ceil((rA - pr.rFrom) / pr.step));
  const b = Math.min(E.length - 2, Math.floor((rB - pr.rFrom) / pr.step));
  for (let i = b; i >= a; i--) {
    if (E[i] >= floor && E[i] >= E[i - 1] && E[i] >= E[i + 1]) {
      return peakIn(pr, pr.rFrom + (i - 1) * pr.step, pr.rFrom + (i + 1) * pr.step);
    }
  }
  return null;
}

export function maxOf(E: Float32Array): number {
  let m = 0;
  for (let i = 0; i < E.length; i++) if (E[i] > m) m = E[i];
  return m;
}

export function medianOf(E: Float32Array): number {
  const c = Array.from(E).sort((x, y) => x - y);
  return c.length ? c[c.length >> 1] : 0;
}

/** How far to slide one profile for its rings to line up with another's. */
export interface Shift {
  /** The slide, in samples. */
  d: number;
  /** How well the two then agree, from 0 to 1. */
  match: number;
}

/** How far profile `B` must slide for its rings to line up with profile `A`'s. */
export function bestShift(A: Float32Array, B: Float32Array, maxShift: number): Shift {
  const n = A.length;
  let sa = 0;
  let sb = 0;
  let best = 0;
  let bestV = -1;
  const vals: number[] = [];
  for (let i = 0; i < n; i++) {
    sa += A[i] * A[i];
    sb += B[i] * B[i];
  }
  for (let d = -maxShift; d <= maxShift; d++) {
    let v = 0;
    const from = Math.max(0, -d);
    const to = Math.min(n, n - d);
    for (let i = from; i < to; i++) v += A[i] * B[i + d];
    vals.push(v);
    if (v > bestV) {
      bestV = v;
      best = d;
    }
  }
  const j = best + maxShift;
  let off = 0;
  if (j > 0 && j < vals.length - 1) {
    const den = vals[j - 1] - 2 * vals[j] + vals[j + 1];
    if (den < 0) off = Math.max(-0.5, Math.min(0.5, (0.5 * (vals[j - 1] - vals[j + 1])) / den));
  }
  return { d: best + off, match: sa > 0 && sb > 0 ? bestV / Math.sqrt(sa * sb) : 0 };
}
