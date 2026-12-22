import { describe, expect, it } from 'vitest';
import type { WheelPhoto, WheelPlace } from './manifest.ts';
import { fit, through, wheelScale, wheelTransform } from './place.ts';

/* A wheel photo laid on a bike photo: on the hub, under the tyre, and as deep as its maker says. */

const place: WheelPlace = {
  cx: 600,
  cy: 950,
  rimIn: 310,
  rimEdge: 388,
  cutMost: 394,
  tyre: 417,
  depthMm: 63.4,
  tyreHeightMm: 24,
};
// a wheel photographed from close: its rim looks 52.5 mm deep where its maker says 49
const wheel: WheelPhoto = {
  image: 'w.webp',
  size: 1100,
  cx: 550,
  cy: 551,
  rimOut: 546,
  rimIn: 455.6,
  depthAsShotMm: 52.5,
};

const from = (m: ReturnType<typeof wheelTransform>, x: number, y: number) =>
  Math.hypot(through(m, x, y)[0] - place.cx, through(m, x, y)[1] - place.cy);

describe('a wheel photo on a bike photo', () => {
  it('sits on the bike’s hub', () => {
    for (const turn of [0, 37, 180]) {
      const [x, y] = through(wheelTransform(place, wheel, 0.99, 49, turn), wheel.cx, wheel.cy);
      expect(x).toBeCloseTo(place.cx, 9);
      expect(y).toBeCloseTo(place.cy, 9);
    }
  });

  it('reaches under the tyre all the way round', () => {
    expect(wheelScale(place, wheel) * wheel.rimOut).toBeGreaterThan(place.cutMost);
    expect(wheelScale(place, wheel, 49) * wheel.rimOut).toBeGreaterThan(place.cutMost);
    // even when the maker's depth would have it smaller than the hole it has to fill
    expect(wheelScale(place, wheel, 80) * wheel.rimOut).toBeGreaterThan(place.cutMost);
  });

  it('shows the rim as deep as its maker says, by the bike photo’s own ruler', () => {
    const pxPerMm = place.rimEdge / 317;
    // where the cut along the tyre is a true circle, the depth is the maker's to the last decimal
    const round = { ...place, cutMost: place.rimEdge - 3 };
    const exact = from(wheelTransform(round, wheel, 1, 49), wheel.cx + wheel.rimIn, wheel.cy);
    expect((place.rimEdge - exact) / pxPerMm).toBeCloseTo(49, 6);
    // where the cut bulges out, reaching under the tyre comes first: the depth stays within 1.5 mm
    const m = wheelTransform(place, wheel, 1, 49);
    const seen = (place.rimEdge - from(m, wheel.cx + wheel.rimIn, wheel.cy)) / pxPerMm;
    expect(Math.abs(seen - 49)).toBeLessThan(1.5);
    // with no published depth, the photo's own proportions stand
    const asShot = from(wheelTransform(place, wheel, 1), wheel.cx + wheel.rimIn, wheel.cy);
    expect(asShot).toBeCloseTo(((place.cutMost + 1) / wheel.rimOut) * wheel.rimIn, 6);
  });

  it('is flattened as the bike photo is flattened, top to bottom only', () => {
    const m = wheelTransform(place, wheel, 0.99, 49);
    const across = from(m, wheel.cx + 100, wheel.cy);
    const up = from(m, wheel.cx, wheel.cy - 100);
    expect(up / across).toBeCloseTo(0.99, 9);
  });

  it('turns about its hub without changing size', () => {
    const still = from(wheelTransform(place, wheel, 1, 49, 0), wheel.cx + 200, wheel.cy);
    const turned = from(wheelTransform(place, wheel, 1, 49, 73), wheel.cx + 200, wheel.cy);
    expect(turned).toBeCloseTo(still, 9);
    const [x, y] = through(wheelTransform(place, wheel, 1, 49, 90), wheel.cx + 200, wheel.cy);
    expect(x).toBeCloseTo(place.cx, 6); // a quarter turn clockwise takes 3 o'clock to 6 o'clock
    expect(y).toBeGreaterThan(place.cy);
  });
});

describe('fitting a photo into the free part of the screen', () => {
  it('keeps its shape, centres it and leaves the margin', () => {
    const at = fit(2400, 1466, { left: 0, top: 120, width: 390, height: 240 }, 12);
    expect(at.scale).toBeCloseTo(216 / 1466, 9); // its height is what limits it here
    expect(at.x + (2400 * at.scale) / 2).toBeCloseTo(195, 9);
    expect(at.y + (1466 * at.scale) / 2).toBeCloseTo(240, 9);
    const tall = fit(2400, 1466, { left: 0, top: 0, width: 1000, height: 200 }, 0);
    expect(tall.scale).toBeCloseTo(200 / 1466, 9);
  });
});
