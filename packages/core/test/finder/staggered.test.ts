import { describe, expect, it } from 'vitest';
import { depthMm, fitBothWheels, quarter, toGray } from '../../src/index.ts';
import { makePhoto } from '../support/photos.ts';
import { randomMisses } from './checks.ts';

/*
 * Front and rear are measured separately: many wheelsets are staggered, deeper at the rear.
 * The six photos all carry 45 mm rims, so these draw other depths.
 */
describe('wheel finder on staggered rims', () => {
  for (const [rear, front] of [
    [60, 40],
    [55, 49],
    [67, 60],
    [38, 38],
    [80, 80],
  ]) {
    it(`reads a ${rear} mm rear rim and a ${front} mm front rim`, async () => {
      const photo = await makePhoto({
        name: 'staggered',
        backdrop: 'garage',
        rimDepthMm: { rear, front },
        noise: 3,
        jpeg: 80,
        seed: rear * 100 + front,
      });
      const t = photo.truth;
      const gray = toGray(photo.rgba, photo.W, photo.H);
      const q = quarter(gray, photo.W, photo.H);
      for (const [a, b] of [
        [
          [0, 0],
          [0, 0],
        ] as const,
        ...randomMisses(4, rear + front),
      ]) {
        const fit = fitBothWheels(
          gray,
          photo.W,
          photo.H,
          q,
          { x: t.rear.cx + a[0] * t.hubGapPx, y: t.rear.cy + a[1] * t.hubGapPx },
          { x: t.front.cx + b[0] * t.hubGapPx, y: t.front.cy + b[1] * t.hubGapPx },
        );
        expect(Math.abs(depthMm(fit.rear, fit.rear.ri0) - rear)).toBeLessThanOrEqual(2.5);
        expect(Math.abs(depthMm(fit.front, fit.front.ri0) - front)).toBeLessThanOrEqual(2.5);
      }
    });
  }
});
