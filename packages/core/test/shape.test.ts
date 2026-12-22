import { describe, expect, it } from 'vitest';
import { corrected, ROUND, shapeOf, shortening, tiltDeg, toPhoto, toRound } from '../src/index.ts';

/* A wheel's shape in a photo: an ellipse, its short axis at any slant. */

const apply = (m: { a: number; b: number; c: number; d: number }, x: number, y: number) =>
  [m.a * x + m.b * y, m.c * x + m.d * y] as const;

describe('a wheel’s shape', () => {
  const shape = { q: 0.88, phi: (-35 * Math.PI) / 180 };

  it('takes the photo to round space and back', () => {
    const [ux, uy] = apply(toRound(shape), 40, -25);
    const [x, y] = apply(toPhoto(shape), ux, uy);
    expect(x).toBeCloseTo(40, 9);
    expect(y).toBeCloseTo(-25, 9);
  });

  it('makes the ellipse a circle: every point of it lands the long axis away from the centre', () => {
    const R = 150;
    for (let k = 0; k < 12; k++) {
      const th = (k * Math.PI) / 6;
      // a point on the circle, drawn into the photo
      const [x, y] = apply(toPhoto(shape), R * Math.cos(th), R * Math.sin(th));
      const [ux, uy] = apply(toRound(shape), x, y);
      expect(Math.hypot(ux, uy)).toBeCloseTo(R, 9);
    }
    // in the photo it is shortest along the short axis, by q, and life size across it
    const along = apply(toPhoto(shape), R * Math.cos(shape.phi), R * Math.sin(shape.phi));
    expect(Math.hypot(...along)).toBeCloseTo(R * shape.q, 9);
    const across = apply(toPhoto(shape), -R * Math.sin(shape.phi), R * Math.cos(shape.phi));
    expect(Math.hypot(...across)).toBeCloseTo(R, 9);
  });

  it('is read back from its own matrix, and from that matrix turned or scaled', () => {
    const back = shapeOf(toRound(shape));
    expect(back.q).toBeCloseTo(shape.q, 9);
    expect(back.phi).toBeCloseTo(shape.phi, 9);
    const r = toRound(shape);
    const turn = 0.7;
    const turned = {
      a: 3 * (Math.cos(turn) * r.a - Math.sin(turn) * r.c),
      b: 3 * (Math.cos(turn) * r.b - Math.sin(turn) * r.d),
      c: 3 * (Math.sin(turn) * r.a + Math.cos(turn) * r.c),
      d: 3 * (Math.sin(turn) * r.b + Math.cos(turn) * r.d),
    };
    expect(shapeOf(turned).q).toBeCloseTo(shape.q, 9);
    expect(shapeOf(turned).phi).toBeCloseTo(shape.phi, 9);
  });

  it('is put right by the ovalness left over in its own round space', () => {
    // read as round, a 0.92 ellipse squeezed across shows as 4.2% oval, long axis up and down
    const truth = { q: 0.92, phi: 0 };
    const eps = (1 - truth.q) / (1 + truth.q);
    const fixed = corrected(ROUND, eps, Math.PI / 2);
    expect(fixed.q).toBeCloseTo(truth.q, 9);
    expect(Math.abs(Math.cos(fixed.phi))).toBeCloseTo(1, 9);
    // and a shape already right is left alone
    expect(corrected(truth, 0, 0).q).toBeCloseTo(truth.q, 12);
  });

  it('says how far off square the camera stood, and how short a line in the wheel’s plane is drawn', () => {
    expect(tiltDeg(ROUND)).toBe(0);
    expect(tiltDeg({ q: Math.cos(Math.PI / 6), phi: 0 })).toBeCloseTo(30, 9);
    const s = { q: 0.9, phi: 0 };
    expect(shortening(s, 1, 0)).toBeCloseTo(0.9, 9); // along the short axis
    expect(shortening(s, 0, 1)).toBeCloseTo(1, 9); // along the long axis
    expect(shortening(s, 1, 1)).toBeGreaterThan(0.9);
    expect(shortening(s, 1, 1)).toBeLessThan(1);
  });
});
