import { describe, expect, it } from 'vitest';
import {
  BEAD_SEAT_RADIUS_MM,
  FLANGE_HEIGHT_MM,
  HUB_ZONE,
  RIM_EDGE_RADIUS_MM,
  depthMm,
  innerRadiusForDepth,
  mmPerPx,
  squareness,
  wheelbaseMm,
} from '../src/index.ts';

const wheel = (cx: number, cy: number, ro: number, sx = 1) => ({ cx, cy, sx, ro });

describe('the ruler', () => {
  it('takes its one known length from the 700c bead seat plus the rim flange', () => {
    expect(BEAD_SEAT_RADIUS_MM).toBe(311); // ISO 5775: 622 mm bead seat diameter
    expect(FLANGE_HEIGHT_MM).toBe(6); // assumption, to check against rim drawings in M1
    expect(RIM_EDGE_RADIUS_MM).toBe(317);
    expect(HUB_ZONE).toBe(0.4);
  });

  it('reads the scale off the rim edge', () => {
    expect(mmPerPx({ ro: 317 })).toBe(1);
    expect(mmPerPx({ ro: 158.5 })).toBe(2);
    expect(mmPerPx({ ro: 634 })).toBe(0.5);
  });

  it('reads rim depth as a share of the radius, whatever the camera distance', () => {
    // The same 45 mm rim, photographed from near and from far.
    for (const ro of [120, 266.25, 317, 800]) {
      const ri = ro * (1 - 45 / 317);
      expect(depthMm({ ro }, ri)).toBeCloseTo(45, 9);
    }
  });

  it('turns a depth into an inner edge and back', () => {
    const w = { ro: 266.25 };
    for (const mm of [20, 33.3, 45, 65, 90]) {
      const ri = innerRadiusForDepth(w, mm);
      expect(ri).toBeLessThan(w.ro);
      expect(depthMm(w, ri)).toBeCloseTo(mm, 9);
    }
    expect(innerRadiusForDepth(w, 0)).toBe(w.ro);
  });

  it('reads the wheelbase between the hubs', () => {
    const s = 0.84; // pixels per millimetre
    const rear = wheel(300, 600, 317 * s);
    const front = wheel(300 + 990 * s, 600, 317 * s);
    expect(wheelbaseMm(rear, front)).toBeCloseTo(990, 9);
  });

  it('reads the same wheelbase with the camera rolled', () => {
    const s = 0.84;
    const a = (7 * Math.PI) / 180;
    const rear = wheel(300, 600, 317 * s);
    const front = wheel(300 + 990 * s * Math.cos(a), 600 - 990 * s * Math.sin(a), 317 * s);
    expect(wheelbaseMm(rear, front)).toBeCloseTo(990, 9);
  });

  it('takes a sideways squeeze out of the wheelbase', () => {
    // Camera off to one side: everything is 6% narrower, heights are unchanged.
    const s = 0.84;
    const sx = 0.94;
    const rear = wheel(300, 600, 317 * s, sx);
    const front = wheel(300 + 990 * s * sx, 600, 317 * s, sx);
    expect(wheelbaseMm(rear, front)).toBeCloseTo(990, 9);
  });

  it('takes a squeeze in height out of the wheelbase', () => {
    // Camera tilted: everything is 4.5% shorter, widths are unchanged, so wheels look wide.
    const s = 0.84;
    const ky = 0.955;
    const rear = wheel(300, 600, 317 * s * ky, 1 / ky);
    const front = wheel(300 + 990 * s, 600, 317 * s * ky, 1 / ky);
    expect(wheelbaseMm(rear, front)).toBeCloseTo(990, 9);
  });

  it('treats a missing squeeze as none', () => {
    const rear = { cx: 0, cy: 0, ro: 317 };
    const front = { cx: 990, cy: 0, ro: 317 };
    expect(wheelbaseMm(rear, front)).toBe(990);
  });

  it('scores squareness as the difference between the two rims', () => {
    expect(squareness({ ro: 260 }, { ro: 260 })).toBe(0);
    expect(squareness({ ro: 250 }, { ro: 270 })).toBeCloseTo(20 / 260, 12);
    expect(squareness({ ro: 270 }, { ro: 250 })).toBeCloseTo(20 / 260, 12);
  });
});
