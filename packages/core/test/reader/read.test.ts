import { describe, expect, it } from 'vitest';
import { measureBike, quarter, readBike, toGray } from '../../src/index.ts';
import { SIX_PHOTOS, makePhoto, type PhotoSpec } from '../support/photos.ts';

/*
 * The reader for real photos, held to generated ones whose truth is known: the six the first
 * finder is checked on, and three squeezed at a slant, the way a real photo is when the camera
 * stood off to one side of a bike leaning on a wall. No taps: the reader has to find the wheels.
 *
 * Real photos are checked separately, with `npm run ruler`, because riders' photos do not belong
 * in the repository.
 */

const SLANTED: readonly PhotoSpec[] = [
  {
    name: 'garage door, 20° off square at a slant',
    backdrop: 'garage',
    slant: { q: 0.94, phiDeg: 25 },
    noise: 3,
    jpeg: 80,
    seed: 61,
  },
  {
    name: 'brick wall, 28° off square at a slant',
    backdrop: 'brick',
    slant: { q: 0.88, phiDeg: -35 },
    noise: 4,
    jpeg: 78,
    seed: 67,
  },
  {
    name: 'dark wall, 25° off square',
    backdrop: 'dark',
    wallLevel: 80,
    slant: { q: 0.905, phiDeg: 8 },
    noise: 3,
    jpeg: 82,
    seed: 71,
  },
];

/*
 * How close a reading has to land. The sample bike is drawn with a light line 2 mm wide along the
 * rim's inner edge and another inside its outer edge, and either side of each line is a fair
 * place to put the edge. So the rim's inner edge is allowed 2.2 px and the rim's depth 4 mm; the
 * tyre's edge, the shape and the wheelbase, which no drawn line blurs, are held far tighter.
 */
const TOLERANCE = {
  centrePx: 1.5,
  tyrePx: 0.5,
  innerPx: 2.2,
  depthMm: 4,
  wheelbasePct: 0.5,
  q: 0.003,
  phiDeg: 3,
};

describe.each([...SIX_PHOTOS, ...SLANTED])('reading with no taps: $name', (spec) => {
  it('finds both wheels and reads their rings, shape and measures', async () => {
    const photo = await makePhoto(spec);
    const gray = toGray(photo.rgba, photo.W, photo.H);
    const bike = readBike(gray, photo.W, photo.H, quarter(gray, photo.W, photo.H), 4);
    expect(bike, 'two wheels found').not.toBeNull();
    if (!bike) return;
    const t = photo.truth;
    const k = t.longOverTall;

    for (const [wheel, truth] of [
      [bike.left, t.rear],
      [bike.right, t.front],
    ] as const) {
      expect(Math.hypot(wheel.inner.cx - truth.cx, wheel.inner.cy - truth.cy)).toBeLessThanOrEqual(
        TOLERANCE.centrePx,
      );
      expect(Math.abs(wheel.inner.r - truth.ri0 * k)).toBeLessThanOrEqual(TOLERANCE.innerPx);
      expect(wheel.tyre, 'the tyre’s edge').not.toBeNull();
      expect(Math.abs((wheel.tyre?.r ?? 0) - truth.rt * k)).toBeLessThanOrEqual(TOLERANCE.tyrePx);
      expect(Math.abs(wheel.shape.q - t.shape.q)).toBeLessThanOrEqual(TOLERANCE.q);
      if (t.shape.q < 0.97) {
        // which way the short axis points, give or take a half turn
        let turn = Math.abs(((wheel.shape.phi - t.shape.phi) * 180) / Math.PI) % 180;
        if (turn > 90) turn = 180 - turn;
        expect(turn).toBeLessThanOrEqual(TOLERANCE.phiDeg);
      }
    }

    const m = measureBike(bike);
    expect(m.left.ruler).toBe('rim edge'); // the sample's rim edge shows, and both wheels agree on it
    expect(Math.abs(m.wheelbaseMm / t.wheelbaseMm - 1) * 100).toBeLessThanOrEqual(TOLERANCE.wheelbasePct);
    expect(Math.abs(m.left.rimDepthMm - t.rearDepthMm)).toBeLessThanOrEqual(TOLERANCE.depthMm);
    expect(Math.abs(m.right.rimDepthMm - t.frontDepthMm)).toBeLessThanOrEqual(TOLERANCE.depthMm);
  });
});
