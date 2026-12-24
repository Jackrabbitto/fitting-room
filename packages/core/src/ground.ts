import type { Pixels } from './types.ts';

/*
 * The ground of a bike as its maker pictures it: cut out, and laid on one flat colour. No photo that
 * somebody took has one. What is behind the wheels is known there.
 */

export type Ground = readonly [number, number, number];

/** How far a pixel may be from the ground's colour and be the ground: a picture packed small is a little out. */
const NEARLY = 4;
/** How wide a strip along the picture's sides has to be of that colour. */
const STRIP = 5;

/** The one colour a picture's ground is of, or null where it is a photo of somewhere. */
export function flatGround(px: Pixels, W: number, H: number): Ground | null {
  if (W < 4 * STRIP || H < 4 * STRIP) return null;
  // the colour of most of the top side, so that a speck in a corner does not settle it
  const count = new Map<number, number>();
  for (let x = 0; x < W; x++) {
    const o = x * 4;
    const code = (px[o] << 16) | (px[o + 1] << 8) | px[o + 2];
    count.set(code, (count.get(code) ?? 0) + 1);
  }
  let [ground, most] = [0, 0];
  for (const [code, n] of count) if (n > most) [ground, most] = [code, n];
  const of: Ground = [ground >> 16, (ground >> 8) & 255, ground & 255];
  const isGround = (x: number, y: number) => {
    const o = (y * W + x) * 4;
    return of.every((v, c) => Math.abs(px[o + c] - v) <= NEARLY);
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (y >= STRIP && y < H - STRIP && x === STRIP) x = W - STRIP; // over the middle
      if (!isGround(x, y)) return null;
    }
  return of;
}
