import { describe, expect, it } from 'vitest';
import {
  measureBike,
  RIM_EDGE_RADIUS_MM,
  toPhoto,
  toRound,
  type BikeReading,
  type RingReading,
  type Shape,
  type WheelMeasure,
  type WheelReading,
} from '../src/index.ts';

/*
 * Which of the faint lines between rim and tyre is the one where they meet, on readings made up for
 * the purpose. From an angle that line sits to one side of the wheel's middle, along the short axis.
 */

/** A line read on a tilted wheel: how far the tyre stands over it, how far off the middle, how plain. */
interface Line {
  stands: number;
  off: number;
  support: number;
}

const TYRE_MM = 344;

function wheel(cx: number, k: number, shape: Shape, lines: Line[], innerOff = 0): WheelReading {
  const back = toPhoto(shape);
  const ring = (r: number, off: number, support: number): RingReading => {
    const x = Math.cos(shape.phi) * off * k;
    const y = Math.sin(shape.phi) * off * k;
    return {
      cx: cx + back.a * x + back.b * y,
      cy: 600 + back.c * x + back.d * y,
      r: r * k,
      support,
      strength: 20,
    };
  };
  return {
    shape,
    inner: ring(255, innerOff, 0.7),
    tyre: ring(TYRE_MM, 0, 0.7),
    between: lines.map((l) =>
      ring((TYRE_MM * RIM_EDGE_RADIUS_MM) / (RIM_EDGE_RADIUS_MM + l.stands), l.off, l.support),
    ),
  };
}

/** How far off the tyre's middle a wheel's rim edge was put, as a share of the tyre's height over it. */
function offCentre(w: WheelReading, m: WheelMeasure): number {
  if (!w.tyre) throw new Error('no tyre');
  const r = toRound(w.shape);
  const x = w.tyre.cx - m.edge.cx;
  const y = w.tyre.cy - m.edge.cy;
  return Math.hypot(r.a * x + r.b * y, r.c * x + r.d * y) / (w.tyre.r - m.edge.r);
}

const FAR: Shape = { q: 0.64, phi: 0.24 };
const NEAR: Shape = { q: 0.92, phi: -0.23 };

describe('the line where tyre meets rim, from an angle', () => {
  const meets: Line = { stands: 27, off: 15, support: 0.7 };
  const front = wheel(900, 0.8, NEAR, [{ stands: 26, off: 4, support: 0.8 }]);

  it('is never one the tyre would cross, however plainly that shows', () => {
    const crosses: Line = { stands: 26, off: 29, support: 0.82 };
    const bike: BikeReading = { left: wheel(300, 0.6, FAR, [crosses, meets]), right: front };
    const m = measureBike(bike);
    expect(m.angled).toBe(true);
    expect(m.left.tyreStandsMm).toBeGreaterThan(26);
    expect(m.left.edge.r).toBeCloseTo(bike.left.between[1].r, 6);
    expect(offCentre(bike.left, m.left)).toBeLessThan(1);
  });

  it('is not made up from such a line where there is no other', () => {
    const crosses: Line = { stands: 26, off: 29, support: 0.82 };
    const bike: BikeReading = {
      left: wheel(300, 0.6, FAR, [crosses]),
      right: wheel(900, 0.8, NEAR, []),
    };
    const m = measureBike(bike);
    expect(m.left.ruler).toBe('typical tyre');
    expect(m.left.edgeRead).toBe(false);
  });

  it('leaves some tyre showing all round where it has to be placed', () => {
    const bike: BikeReading = { left: wheel(300, 0.6, FAR, [], 34), right: wheel(900, 0.8, NEAR, [], -31) };
    for (const known of [undefined, { tyreMm: 25 }, { tyreMm: 45 }]) {
      const m = measureBike(bike, known);
      expect(offCentre(bike.left, m.left)).toBeLessThan(1);
      expect(offCentre(bike.right, m.right)).toBeLessThan(1);
    }
  });

  it('may be a gravel tyre’s, as far out as that stands', () => {
    const tall: Line = { stands: 47, off: 15, support: 0.72 };
    const bike: BikeReading = {
      left: wheel(300, 0.6, FAR, [tall, { ...meets, support: 0.66 }]),
      right: wheel(900, 0.8, NEAR, [
        { stands: 46, off: 4, support: 0.8 },
        { stands: 27, off: 4, support: 0.74 },
      ]),
    };
    expect(measureBike(bike).left.tyreStandsMm).toBeGreaterThan(44);
  });
});
