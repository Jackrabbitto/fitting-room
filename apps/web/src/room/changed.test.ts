import { describe, expect, it } from 'vitest';
import { onlyChanged } from './changed.ts';

describe('what is kept of a wheel laid over the photo', () => {
  const [w, h] = [40, 30];
  const photo = () => new Uint8ClampedArray(w * h * 4).fill(200);
  const solid = (px: Uint8ClampedArray, x: number, y: number) => px[(y * w + x) * 4 + 3] > 0;

  it('is what has changed and a little round it, so that the photo does not shine through at its edge', () => {
    const [was, now] = [photo(), photo()];
    now[(15 * w + 20) * 4] = 10;
    onlyChanged(now, was, w, h);
    for (const [x, y] of [
      [20, 15],
      [14, 15],
      [26, 15],
      [20, 9],
      [20, 21],
      [15, 10],
    ])
      expect(solid(now, x, y), `${x}, ${y}`).toBe(true);
  });

  it('and nothing else of it, so that it covers no other wheel', () => {
    const [was, now] = [photo(), photo()];
    now[(15 * w + 20) * 4] = 10;
    onlyChanged(now, was, w, h);
    for (const [x, y] of [
      [12, 15],
      [28, 15],
      [20, 7],
      [20, 23],
      [0, 0],
      [w - 1, h - 1],
    ])
      expect(solid(now, x, y), `${x}, ${y}`).toBe(false);
    const same = photo();
    onlyChanged(same, photo(), w, h);
    expect(same.some((v, i) => i % 4 === 3 && v > 0)).toBe(false);
  });
});
