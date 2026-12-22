import { describe, expect, it } from 'vitest';
import {
  bestShift,
  halve,
  maxOf,
  medianOf,
  outermostPeak,
  peakIn,
  quarter,
  ringProfile,
  sampleGray,
  toGray,
  type RingProfile,
} from '../src/index.ts';

const W = 240;
const H = 200;
const CX = 121.4;
const CY = 97.7;

/**
 * A grey picture of one soft-edged disc. `paint` may return a different brightness for a pixel
 * outside the disc, given its angle from the centre.
 */
function disc(R: number, sx = 1, outside: (angle: number) => number = () => 200, inside = 60): Float32Array {
  const g = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5 - CX) / sx;
      const v = y + 0.5 - CY;
      const t = Math.min(1, Math.max(0, Math.sqrt(u * u + v * v) - R + 0.5));
      g[y * W + x] = inside + (outside(Math.atan2(v, u)) - inside) * t;
    }
  }
  return g;
}

const profile = (
  g: Float32Array,
  cx: number,
  cy: number,
  sx: number,
  opts?: Parameters<typeof ringProfile>[11],
) => ringProfile(g, W, H, cx, cy, sx, 30, 90, 0.5, 1, 120, opts);

describe('greyscale copies', () => {
  it('weighs red, green and blue as the eye does', () => {
    const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 10, 20, 30, 0]);
    const g = toGray(rgba, 4, 1);
    expect(g[0]).toBeCloseTo(0.299 * 255, 4);
    expect(g[1]).toBeCloseTo(0.587 * 255, 4);
    expect(g[2]).toBeCloseTo(0.114 * 255, 4);
    expect(g[3]).toBeCloseTo(0.299 * 10 + 0.587 * 20 + 0.114 * 30, 4);
  });

  it('quarters by averaging 4 by 4 blocks, dropping a ragged edge', () => {
    const w = 10;
    const h = 9;
    const g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = x + 100 * y;
    const q = quarter(g, w, h);
    expect([q.W, q.H]).toEqual([2, 2]);
    expect(q.g[0]).toBeCloseTo(1.5 + 150, 4); // mean of x 0..3 and y 0..3
    expect(q.g[1]).toBeCloseTo(5.5 + 150, 4);
    expect(q.g[2]).toBeCloseTo(1.5 + 550, 4);
  });

  it('halves by averaging 2 by 2 blocks', () => {
    const im = { g: new Float32Array([1, 3, 10, 5, 7, 10, 9, 9, 9]), W: 3, H: 3 };
    const half = halve(im);
    expect([half.W, half.H]).toEqual([1, 1]);
    expect(half.g[0]).toBe(4);
  });

  it('samples between pixels, and says when a point is off the picture', () => {
    const g = new Float32Array([10, 20, 30, 40, 50, 60, 70, 80, 90]);
    expect(sampleGray(g, 3, 3, 0.5, 0.5)).toBe(10); // a pixel's centre
    expect(sampleGray(g, 3, 3, 1.5, 1.5)).toBe(50);
    expect(sampleGray(g, 3, 3, 1, 0.5)).toBe(15); // halfway between two centres
    expect(sampleGray(g, 3, 3, 1, 1)).toBe(30); // the corner where four pixels meet
    expect(sampleGray(g, 3, 3, 0.2, 1)).toBe(-1);
    expect(sampleGray(g, 3, 3, 1, 2.9)).toBe(-1);
  });
});

describe('ring profiles', () => {
  it('finds a ring to a fraction of a pixel', () => {
    for (const R of [48, 60.3, 71.75]) {
      const pr = profile(disc(R), CX, CY, 1);
      expect(Math.abs(peakIn(pr, 30, 90).r - R)).toBeLessThan(0.25);
    }
  });

  it('finds a squeezed ring when told the squeeze', () => {
    for (const sx of [0.9, 0.94, 1.05]) {
      const pr = profile(disc(60, sx), CX, CY, sx);
      expect(Math.abs(peakIn(pr, 30, 90).r - 60)).toBeLessThan(0.25);
    }
  });

  it('scores a ring highest from its true centre and its true squeeze', () => {
    const g = disc(60, 0.94);
    const right = maxOf(profile(g, CX, CY, 0.94).E);
    expect(maxOf(profile(g, CX + 4, CY, 0.94).E)).toBeLessThan(right * 0.6);
    expect(maxOf(profile(g, CX, CY - 4, 0.94).E)).toBeLessThan(right * 0.6);
    expect(maxOf(profile(g, CX, CY, 1).E)).toBeLessThan(right * 0.6);
  });

  it('ignores an edge that covers under half the circle', () => {
    // A third of a ring, like a mudguard or a logo.
    const arc = disc(60, 1, (a) => (Math.abs(a) < Math.PI / 3 ? 200 : 60));
    expect(maxOf(profile(arc, CX, CY, 1).E)).toBe(0);
  });

  it('can look at one side of a wheel only', () => {
    const rightHalf = disc(60, 1, (a) => (Math.abs(a) < Math.PI / 2 ? 200 : 60));
    const right = profile(rightHalf, CX, CY, 1, { from: -0.45, to: 0.45 });
    const left = profile(rightHalf, CX, CY, 1, { from: Math.PI - 0.45, to: Math.PI + 0.45 });
    expect(Math.abs(peakIn(right, 30, 90).r - 60)).toBeLessThan(0.25);
    expect(maxOf(left.E)).toBe(0);
  });

  it('with `signed`, wants the step to go the same way all round', () => {
    // A busy background: brighter than the disc in some directions, darker in others. There is
    // an edge all the way round, but it is not the edge of one object.
    const busy = disc(60, 1, (a) => 100 + 100 * Math.sin(7 * a), 100);
    const unsigned = maxOf(profile(busy, CX, CY, 1).E);
    const signed = maxOf(profile(busy, CX, CY, 1, { signed: true }).E);
    expect(unsigned).toBeGreaterThan(50);
    expect(signed).toBeLessThan(unsigned * 0.1);
    // a true ring scores the same either way, give or take which middle value is taken
    const ring = disc(60);
    const plain = maxOf(profile(ring, CX, CY, 1).E);
    expect(Math.abs(maxOf(profile(ring, CX, CY, 1, { signed: true }).E) - plain)).toBeLessThan(plain * 0.01);
  });

  it('scores nothing where most of the circle falls off the picture', () => {
    const pr = ringProfile(disc(60), W, H, 2, 2, 1, 30, 90, 0.5, 1, 120);
    expect(maxOf(pr.E)).toBe(0);
  });
});

describe('reading peaks', () => {
  const parabola = (vertex: number): RingProfile => {
    const E = new Float32Array(41);
    for (let i = 0; i < E.length; i++) E[i] = Math.max(0, 100 - 4 * (i - vertex) * (i - vertex));
    return { E, rFrom: 50, step: 0.5 };
  };

  it('places a peak between samples', () => {
    for (const vertex of [20, 20.2, 20.49, 17.75]) {
      const pk = peakIn(parabola(vertex), 50, 70);
      expect(pk.r).toBeCloseTo(50 + vertex * 0.5, 4);
    }
  });

  it('only looks inside the range it is given', () => {
    const pr = parabola(20); // peak at radius 60
    expect(peakIn(pr, 50, 55).r).toBeLessThanOrEqual(55);
    expect(peakIn(pr, 63, 70).r).toBeGreaterThanOrEqual(63);
  });

  it('answers the middle of the range, with no strength, when the range holds no sample', () => {
    expect(peakIn(parabola(20), 200, 210)).toEqual({ r: 205, value: 0 });
  });

  it('picks the outermost ring that stands clear', () => {
    const E = new Float32Array(60);
    E[10] = 80; // inner ring, strong
    E[40] = 30; // outer ring, weaker
    E[50] = 4; // noise
    const pr: RingProfile = { E, rFrom: 0, step: 1 };
    expect(outermostPeak(pr, 0, 59, 20)?.r).toBeCloseTo(40, 6);
    expect(outermostPeak(pr, 0, 59, 50)?.r).toBeCloseTo(10, 6);
    expect(outermostPeak(pr, 0, 59, 90)).toBeNull();
  });

  it('takes the largest value and the middle value', () => {
    expect(maxOf(new Float32Array([1, 7, 3]))).toBe(7);
    expect(maxOf(new Float32Array([]))).toBe(0);
    expect(medianOf(new Float32Array([9, 1, 5, 3, 7]))).toBe(5);
    expect(medianOf(new Float32Array([]))).toBe(0);
  });
});

describe('lining two profiles up', () => {
  const bumps = (shift: number) => {
    const E = new Float32Array(120);
    for (let i = 0; i < E.length; i++) {
      const x = i - shift;
      E[i] =
        100 * Math.exp(-((x - 30) ** 2) / 8) +
        60 * Math.exp(-((x - 62) ** 2) / 8) +
        80 * Math.exp(-((x - 90) ** 2) / 8);
    }
    return E;
  };

  it('finds how far one has slid against the other', () => {
    for (const shift of [-6, -2.5, 0, 3, 7.25]) {
      const s = bestShift(bumps(0), bumps(shift), 12);
      expect(s.d).toBeCloseTo(shift, 1);
      expect(s.match).toBeGreaterThan(0.9);
    }
  });

  it('reports no agreement for an empty profile', () => {
    expect(bestShift(bumps(0), new Float32Array(120), 12).match).toBe(0);
  });
});
