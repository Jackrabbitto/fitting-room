import type { GrayImage } from './types.ts';

/*
 * Where the wheels are, with no help from the rider.
 *
 * Every edge in the photo points across itself. For an edge that is part of a circle, that points
 * at the circle's centre. So each edge votes for every place a centre could be, along that line,
 * at the distances a wheel's rings could be. A wheel is several rings about one centre (tyre, rim
 * edges, the arcs of its lettering), so its centre collects more votes than anywhere else in the
 * photo. A wall's boards, a floor line and a frame tube vote in stripes that never pile up.
 *
 * Works on a small copy of the photo. A wheel seen off-square spreads its votes a little, which
 * the smoothing gathers back; the rings are measured properly afterwards, at full size.
 */

/** A place where a wheel's centre may be. */
export interface WheelSeed {
  /** In the pixels of the photo the small copy was made from. */
  x: number;
  y: number;
  /** How many times the photo's typical vote count this place collected. */
  score: number;
}

/**
 * The likeliest wheel centres in a photo, strongest first.
 *
 * @param small a reduced copy of the photo, a few hundred pixels across
 * @param scale how many photo pixels one pixel of the copy stands for
 * @param most  how many places to return
 */
export function locateWheels(small: GrayImage, scale: number, most = 6): WheelSeed[] {
  const { g, W: w, H: h } = small;
  // A whole bike is in frame, so a wheel is between about a twentieth and a fifth of the photo's
  // longer side. The rings that vote run from the rim's inner edge out to the tyre.
  const span = Math.max(w, h * 0.75);
  const rMin = Math.max(6, Math.round(0.045 * span));
  const rMax = Math.round(0.22 * span);
  const votes = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const gx =
        (g[p + 1 - w] + 2 * g[p + 1] + g[p + 1 + w] - g[p - 1 - w] - 2 * g[p - 1] - g[p - 1 + w]) / 8;
      const gy =
        (g[p + w - 1] + 2 * g[p + w] + g[p + w + 1] - g[p - w - 1] - 2 * g[p - w] - g[p - w + 1]) / 8;
      const m = Math.hypot(gx, gy);
      if (m < 6) continue;
      const nx = gx / m;
      const ny = gy / m;
      const weight = Math.min(m, 40); // a hard edge counts for more than a soft one, up to a point
      for (let r = rMin; r <= rMax; r++) {
        // an edge can be lighter inside or outside, so it votes both ways
        let ax = Math.round(x + r * nx);
        let ay = Math.round(y + r * ny);
        if (ax >= 0 && ay >= 0 && ax < w && ay < h) votes[ay * w + ax] += weight;
        ax = Math.round(x - r * nx);
        ay = Math.round(y - r * ny);
        if (ax >= 0 && ay >= 0 && ax < w && ay < h) votes[ay * w + ax] += weight;
      }
    }
  }
  smooth(votes, w, h, 2);
  smooth(votes, w, h, 2);
  let mean = 0;
  for (let i = 0; i < votes.length; i++) mean += votes[i];
  mean = mean / votes.length || 1;

  const seeds: WheelSeed[] = [];
  const clear = Math.round(rMin * 2); // two wheels are never this close
  for (let n = 0; n < most; n++) {
    let at = 0;
    for (let i = 1; i < votes.length; i++) if (votes[i] > votes[at]) at = i;
    if (votes[at] <= 0) break;
    const px = at % w;
    const py = (at / w) | 0;
    seeds.push({ x: (px + 0.5) * scale, y: (py + 0.5) * scale, score: votes[at] / mean });
    for (let y = Math.max(0, py - clear); y <= Math.min(h - 1, py + clear); y++) {
      for (let x = Math.max(0, px - clear); x <= Math.min(w - 1, px + clear); x++) {
        if ((x - px) ** 2 + (y - py) ** 2 <= clear * clear) votes[y * w + x] = 0;
      }
    }
  }
  return seeds;
}

/** A box blur, in place. */
function smooth(a: Float32Array, w: number, h: number, rad: number) {
  const t = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    let s = 0;
    const row = y * w;
    for (let x = -rad; x < w; x++) {
      if (x + rad < w) s += a[row + x + rad];
      if (x - rad - 1 >= 0) s -= a[row + x - rad - 1];
      if (x >= 0) t[row + x] = s;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -rad; y < h; y++) {
      if (y + rad < h) s += t[(y + rad) * w + x];
      if (y - rad - 1 >= 0) s -= t[(y - rad - 1) * w + x];
      if (y >= 0) a[y * w + x] = s;
    }
  }
}
