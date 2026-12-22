import type { Pixels, Wheel } from './types.ts';

/*
 * The morph: moves the rider's own pixels along exact geometry. The rim band is stretched or
 * squeezed between its fixed outer edge and a new inner edge, and the spokes are eased so they
 * still meet an untouched hub zone. Tyre and hub stay put. Nothing outside the wheel is written.
 *
 * Known limits, carried over from the prototype: logos stretch with the rim, and a chain, crank
 * or frame tube that crosses the rim band bends with it. The occlusion mask in M1 is the fix.
 */

/**
 * Where a pixel at radius `r` in the new picture comes from in the photo.
 *
 * @param ro  rim outer edge (fixed)
 * @param ri0 rim inner edge as photographed
 * @param ri1 rim inner edge wanted
 * @param rf  edge of the hub zone (fixed)
 */
export function sourceRadius(r: number, ro: number, ri0: number, ri1: number, rf: number): number {
  if (r >= ro || r <= rf) return r;
  if (r >= ri1) return ro - ((ro - r) * (ro - ri0)) / (ro - ri1); // the rim band
  const t = (r - rf) / (ri1 - rf);
  const k = (ri1 - rf) / (ri0 - rf);
  return rf + (ri0 - rf) * (k * t + (1 - k) * t * t); // eased, so it meets the hub zone without a kink
}

/** Every pixel between a wheel's hub zone and its rim edge, listed once. */
export interface WheelMap {
  /** How many pixels are listed. */
  n: number;
  /** Each pixel's place in the photo: `y * W + x`. */
  idx: Int32Array;
  /** Each pixel's radius from the wheel's centre, with the squeeze taken out. */
  rad: Float32Array;
  /** Each pixel's direction from the centre, as a unit vector with the squeeze put back into x. */
  dx: Float32Array;
  dy: Float32Array;
  /** The wheel's box in the photo: the only area a redraw can change. */
  x0: number;
  y0: number;
  w: number;
  h: number;
}

/**
 * Lists every pixel between the hub zone and the rim edge once, so each redraw only has to do
 * the radius maths.
 */
export function buildWheelMap(
  W: number,
  H: number,
  wheel: Pick<Wheel, 'cx' | 'cy' | 'ro' | 'rf'> & { sx?: number },
): WheelMap {
  const ro = wheel.ro;
  const rf = wheel.rf;
  const sx = wheel.sx || 1;
  const x0 = Math.max(0, Math.floor(wheel.cx - ro * sx) - 1);
  const x1 = Math.min(W - 1, Math.ceil(wheel.cx + ro * sx) + 1);
  const y0 = Math.max(0, Math.floor(wheel.cy - ro) - 1);
  const y1 = Math.min(H - 1, Math.ceil(wheel.cy + ro) + 1);
  const w = Math.max(0, x1 - x0 + 1);
  const h = Math.max(0, y1 - y0 + 1);
  const cap = w * h;
  const idx = new Int32Array(cap);
  const rad = new Float32Array(cap);
  const dx = new Float32Array(cap);
  const dy = new Float32Array(cap);
  let n = 0;
  for (let y = y0; y <= y1; y++) {
    const v = y + 0.5 - wheel.cy;
    for (let x = x0; x <= x1; x++) {
      const u = (x + 0.5 - wheel.cx) / sx;
      const r = Math.sqrt(u * u + v * v);
      if (r > rf && r < ro) {
        idx[n] = y * W + x;
        rad[n] = r;
        dx[n] = (u / r) * sx;
        dy[n] = v / r;
        n++;
      }
    }
  }
  return {
    n,
    idx: idx.subarray(0, n),
    rad: rad.subarray(0, n),
    dx: dx.subarray(0, n),
    dy: dy.subarray(0, n),
    x0,
    y0,
    w,
    h,
  };
}

/**
 * Redraws one wheel with its rim inner edge moved to `ri1`.
 *
 * `src` and `dst` are RGBA arrays of the whole photo. Only pixels inside the wheel are written,
 * so `dst` should start as a copy of `src`. Pixels are sampled with bilinear filtering.
 */
export function renderWheel(
  src: Pixels,
  dst: Pixels,
  W: number,
  H: number,
  map: WheelMap,
  wheel: Pick<Wheel, 'cx' | 'cy' | 'ro' | 'ri0' | 'rf'>,
  ri1: number,
): void {
  const ro = wheel.ro;
  const ri0 = wheel.ri0;
  const rf = wheel.rf;
  const cx = wheel.cx;
  const cy = wheel.cy;
  const bandK = (ro - ri0) / (ro - ri1);
  const k = (ri1 - rf) / (ri0 - rf);
  const span0 = ri0 - rf;
  const span1 = ri1 - rf;
  const idx = map.idx;
  const rad = map.rad;
  const dxs = map.dx;
  const dys = map.dy;
  const rowBytes = W << 2;
  const maxX = W - 1.001;
  const maxY = H - 1.001;
  for (let i = 0; i < map.n; i++) {
    const r = rad[i];
    let rs: number;
    if (r >= ri1) rs = ro - (ro - r) * bandK;
    else {
      const t = (r - rf) / span1;
      rs = rf + span0 * (k * t + (1 - k) * t * t);
    }
    let xs = cx + dxs[i] * rs - 0.5;
    let ys = cy + dys[i] * rs - 0.5;
    if (xs < 0) xs = 0;
    else if (xs > maxX) xs = maxX;
    if (ys < 0) ys = 0;
    else if (ys > maxY) ys = maxY;
    const xi = xs | 0;
    const yi = ys | 0;
    const fx = xs - xi;
    const fy = ys - yi;
    const p = (yi * W + xi) << 2;
    const q = p + rowBytes;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    const o = idx[i] << 2;
    dst[o] = src[p] * w00 + src[p + 4] * w10 + src[q] * w01 + src[q + 4] * w11;
    dst[o + 1] = src[p + 1] * w00 + src[p + 5] * w10 + src[q + 1] * w01 + src[q + 5] * w11;
    dst[o + 2] = src[p + 2] * w00 + src[p + 6] * w10 + src[q + 2] * w01 + src[q + 6] * w11;
    dst[o + 3] = 255;
  }
}
