import { describe, expect, it } from 'vitest';
import {
  circleThrough,
  edgePoints,
  findRings,
  locateWheels,
  quarter,
  ringField,
  unwrap,
} from '../src/index.ts';

/*
 * The steps of reading a real photo, each on a picture simple enough to know the answer: grey
 * rings drawn straight into an array of brightness, squeezed at a slant, with a few straight
 * lines across them that are no part of any ring.
 */

interface Drawn {
  cx: number;
  cy: number;
  q: number;
  phi: number;
  /** Ring edges, in pixels along the long axis: brightness changes at each. */
  radii: number[];
}

/** A wheel as rings of alternating grey about a centre, squeezed by q along phi; lines drawn over it. */
function picture(W: number, H: number, wheels: Drawn[], lines = true): Float32Array {
  const g = new Float32Array(W * H).fill(190);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = 190 - 25 * (y / H); // a wall that darkens toward the floor
      for (const w of wheels) {
        const c = Math.cos(w.phi);
        const n = Math.sin(w.phi);
        const dx = x + 0.5 - w.cx;
        const dy = y + 0.5 - w.cy;
        const along = (dx * c + dy * n) / w.q;
        const across = -dx * n + dy * c;
        const r = Math.hypot(along, across);
        // soft edges, a pixel wide, so the picture is not jagged
        let level = v;
        const greys = [v, 30, 60, 30, v];
        for (let k = 0; k < w.radii.length; k++) {
          const t = Math.min(1, Math.max(0, r - w.radii[k] + 0.5));
          if (k === 0) level = greys[0] + (greys[1] - greys[0]) * (r > w.radii[0] - 0.5 ? t : 0);
          else if (r > w.radii[k] - 0.5) level = greys[k] + (greys[k + 1] - greys[k]) * t;
        }
        if (r > w.radii[0] - 0.5 && r < w.radii[w.radii.length - 1] + 0.5) v = level;
      }
      // a frame tube and a wall's seam: straight, and no part of a ring
      if (lines && (Math.abs(x - y * 0.6 - 120) < 5 || Math.abs(y - H * 0.3) < 1.5)) v = 95;
      g[y * W + x] = v;
    }
  }
  return g;
}

describe('the steps of reading a real photo', () => {
  const W = 900;
  const H = 520;
  const rear: Drawn = { cx: 260, cy: 330, q: 0.9, phi: (20 * Math.PI) / 180, radii: [96, 112, 118, 128] };
  const front: Drawn = { cx: 640, cy: 322, q: 0.9, phi: (20 * Math.PI) / 180, radii: [100, 112, 118, 128] };
  const g = picture(W, H, [rear, front]);
  const small = quarter(g, W, H);

  it('finds where the wheels are with no help', () => {
    const seeds = locateWheels(small, 4, 2);
    expect(seeds).toHaveLength(2);
    const near = (w: Drawn) => Math.min(...seeds.map((s) => Math.hypot(s.x - w.cx, s.y - w.cy)));
    expect(near(rear)).toBeLessThan(12);
    expect(near(front)).toBeLessThan(12);
  });

  it('gets a wheel’s centre and shape from which way its edges face, starting off-centre and round', () => {
    const field = ringField({ g, W, H }, rear.cx + 7, rear.cy - 6, 70, 150);
    expect(field).not.toBeNull();
    if (!field) return;
    expect(Math.hypot(field.cx - rear.cx, field.cy - rear.cy)).toBeLessThan(1.5);
    expect(field.shape.q).toBeCloseTo(rear.q, 1.5);
    let turn = Math.abs(field.shape.phi - rear.phi) % Math.PI;
    if (turn > Math.PI / 2) turn = Math.PI - turn;
    expect((turn * 180) / Math.PI).toBeLessThan(4);
    // and says where the rings are: between the innermost and outermost drawn
    expect(field.near).toBeGreaterThan(80);
    expect(field.far).toBeLessThan(140);
  });

  it('follows each ring round, and tells rings from straight lines', () => {
    const strip = unwrap(g, W, H, rear.cx, rear.cy, { q: rear.q, phi: rear.phi }, 70, 150, 0.5, 360);
    const rings = findRings(strip, edgePoints(strip, 4, 12), {
      rLo: 75,
      rHi: 145,
      maxOff: 0.04,
      maxOval: 0,
      tol: 1.25,
      minSupport: 0.5,
    });
    const found = rings.map((r) => r.r0).sort((a, b) => a - b);
    expect(found).toHaveLength(rear.radii.length);
    rear.radii.forEach((r, k) => expect(found[k]).toBeCloseTo(r, 0));
    // each goes nearly all the way round, bar where a line crosses it
    for (const ring of rings) expect(ring.support).toBeGreaterThan(0.85);
  });

  it('sees a ring that sits off-centre as off-centre, not as a smaller or larger ring', () => {
    const strip = unwrap(g, W, H, rear.cx + 3, rear.cy - 2, { q: rear.q, phi: rear.phi }, 70, 150, 0.5, 360);
    const rings = findRings(strip, edgePoints(strip, 4, 12), {
      rLo: 75,
      rHi: 145,
      maxOff: 0.05,
      maxOval: 0,
      tol: 1.25,
      minSupport: 0.5,
    });
    const tyre = rings.reduce((p, q) => (q.r0 > p.r0 ? q : p));
    expect(tyre.r0).toBeCloseTo(128, 0);
    // the strip's centre is 3 right and 2 up of the wheel's, in the photo: about that far in round space
    expect(Math.hypot(tyre.a1, tyre.b1)).toBeGreaterThan(2.5);
    expect(Math.hypot(tyre.a1, tyre.b1)).toBeLessThan(5);
  });

  it('puts a circle through points on part of one', () => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let k = 0; k < 40; k++) {
      const th = -2.2 + (k / 39) * 2.6; // under half the circle
      xs.push(12 + 80 * Math.cos(th));
      ys.push(-7 + 80 * Math.sin(th));
    }
    const c = circleThrough(xs, ys);
    expect(c?.x).toBeCloseTo(12, 6);
    expect(c?.y).toBeCloseTo(-7, 6);
    expect(c?.r).toBeCloseTo(80, 6);
  });
});
