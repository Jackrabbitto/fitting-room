import type { GrayImage, Pixels } from './types.ts';

/* Greyscale copies of the photo, at full, half and quarter size, for the wheel finder. */

/** Brightness of every pixel of an RGBA photo. */
export function toGray(rgba: Pixels, W: number, H: number): Float32Array {
  const g = new Float32Array(W * H);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    g[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  }
  return g;
}

/** A quarter-size copy: each pixel is the mean of a 4 by 4 block. */
export function quarter(g: Float32Array, W: number, H: number): GrayImage {
  const w = W >> 2;
  const h = H >> 2;
  const q = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      const p = (y << 2) * W + (x << 2);
      for (let j = 0; j < 4; j++) {
        const r = p + j * W;
        s += g[r] + g[r + 1] + g[r + 2] + g[r + 3];
      }
      q[y * w + x] = s / 16;
    }
  }
  return { g: q, W: w, H: h };
}

/** A half-size copy: each pixel is the mean of a 2 by 2 block. */
export function halve(im: GrayImage): GrayImage {
  const w = im.W >> 1;
  const h = im.H >> 1;
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y << 1) * im.W + (x << 1);
      o[y * w + x] = (im.g[p] + im.g[p + 1] + im.g[p + im.W] + im.g[p + im.W + 1]) / 4;
    }
  }
  return { g: o, W: w, H: h };
}

/**
 * Brightness at a point between pixels, with bilinear filtering. Returns -1 outside the image.
 */
export function sampleGray(g: Float32Array, W: number, H: number, x: number, y: number): number {
  x -= 0.5; // a pixel's centre sits half a pixel in from its corner
  y -= 0.5;
  if (x < 0 || y < 0 || x > W - 1.001 || y > H - 1.001) return -1;
  const xi = x | 0;
  const yi = y | 0;
  const fx = x - xi;
  const fy = y - yi;
  const p = yi * W + xi;
  return (
    g[p] * (1 - fx) * (1 - fy) +
    g[p + 1] * fx * (1 - fy) +
    g[p + W] * (1 - fx) * fy +
    g[p + W + 1] * fx * fy
  );
}
