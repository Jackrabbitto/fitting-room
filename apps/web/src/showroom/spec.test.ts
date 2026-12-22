import { describe, expect, it } from 'vitest';
import { frameSkeleton } from '@fitting-room/core';
import { bottleFit, bottlePlaces } from './parts/extras.ts';
import { barChange, bottleReport, overUciLimit, postShowing, wheelbase } from './readouts.ts';
import {
  DEPTH_MAX,
  DEPTH_MIN,
  ONE_PIECE_ANGLE,
  SIZES,
  cockpitOf,
  saddleRange,
  sizeOf,
  startingSpec,
  tyreRadiusMm,
  withRimDepth,
  withSize,
} from './spec.ts';

describe('the sample frames', () => {
  it('come in seven sizes, each longer and taller than the last', () => {
    expect(SIZES.map((s) => s.id)).toEqual(['44', '49', '50', '52', '54', '56', '58']);
    const bases = SIZES.map((s) => frameSkeleton(s.geometry).wheelbaseMm);
    const stacks = SIZES.map((s) => s.geometry.stackMm);
    for (let i = 1; i < SIZES.length; i++) {
      expect(bases[i]).toBeGreaterThan(bases[i - 1]);
      expect(stacks[i]).toBeGreaterThan(stacks[i - 1]);
    }
    for (const s of SIZES) {
      const k = frameSkeleton(s.geometry);
      expect(k.wheelbaseMm).toBeGreaterThan(950);
      expect(k.wheelbaseMm).toBeLessThan(1020);
      expect(k.headTubeMm).toBeGreaterThan(80);
      expect(k.headTubeMm).toBeLessThan(200);
    }
  });

  it('start with a saddle the post can reach and the ruler can show', () => {
    for (const s of SIZES) {
      const range = saddleRange(s);
      expect(s.saddleHeightMm).toBeGreaterThan(range.min);
      expect(s.saddleHeightMm).toBeLessThan(range.max);
      expect(postShowing(startingSpec(s.id))).toBeGreaterThan(100);
    }
  });

  it('stand a 28 mm tyre about 338 mm from axle to floor', () => {
    expect(tyreRadiusMm(28)).toBeCloseTo(338.2, 1);
    expect(tyreRadiusMm(35)).toBeGreaterThan(tyreRadiusMm(25));
  });
});

describe('changing rim depth', () => {
  const spec = { ...startingSpec(), rimDepthMm: { rear: 55, front: 49 } };

  it('moves both rims together, keeping a staggered pair staggered', () => {
    expect(withRimDepth(spec, 'rear', 65, true).rimDepthMm).toEqual({ rear: 65, front: 59 });
    expect(withRimDepth(spec, 'front', 40, true).rimDepthMm).toEqual({ rear: 46, front: 40 });
  });

  it('moves one rim alone when asked to', () => {
    expect(withRimDepth(spec, 'rear', 80, false).rimDepthMm).toEqual({ rear: 80, front: 49 });
  });

  it('stops each rim at the ends of the ruler', () => {
    expect(withRimDepth(spec, 'rear', 500, true).rimDepthMm).toEqual({ rear: DEPTH_MAX, front: 84 });
    expect(withRimDepth(spec, 'front', 0, true).rimDepthMm).toEqual({ rear: 26, front: DEPTH_MIN });
  });

  it('hands back the same bike when nothing changes', () => {
    expect(withRimDepth(spec, 'rear', 55.3, true)).toBe(spec);
  });

  it('flags a rim deeper than the UCI road limit of 65 mm', () => {
    expect(overUciLimit(withRimDepth(spec, 'rear', 65, false))).toBe(false);
    expect(overUciLimit(withRimDepth(spec, 'rear', 66, false))).toBe(true);
    expect(overUciLimit(withRimDepth(spec, 'front', 70, false))).toBe(true);
  });
});

describe('changing frame size', () => {
  it('keeps the parts and resets what depends on the frame', () => {
    const built = {
      ...startingSpec('54'),
      finish: 'blue' as const,
      cages: 2 as const,
      rimDepthMm: { rear: 60, front: 50 },
    };
    const moved = withSize({ ...built, barWidthMm: 440 }, '49');
    expect(moved.size).toBe('49');
    expect(moved.finish).toBe('blue');
    expect(moved.cages).toBe(2);
    expect(moved.rimDepthMm).toEqual({ rear: 60, front: 50 });
    expect(moved.saddleHeightMm).toBe(sizeOf(moved).saddleHeightMm);
    expect(moved.stemLengthMm).toBe(startingSpec('49').stemLengthMm);
    expect(moved.barWidthMm).toBe(sizeOf(moved).barWidthMm);
    expect(wheelbase(moved)).toBeLessThan(wheelbase(built));
  });
});

describe('the cockpit’s fit numbers', () => {
  const spec = startingSpec('54');

  it('read nothing moved on the bike as it starts', () => {
    expect(barChange(spec)).toEqual({ reach: '0', stack: '0', moved: false });
  });

  it('read the bar forward and down when spacers come out', () => {
    // 20 mm down a 73 degree steering axis: 5.8 mm forward, 19.1 mm down
    expect(barChange({ ...spec, spacersMm: 0 })).toEqual({ reach: '+6', stack: '\u221219', moved: true });
  });

  it('read the bar further forward with a longer stem', () => {
    const longer = barChange({ ...spec, stemLengthMm: spec.stemLengthMm + 20 });
    expect(longer.reach).toBe('+20');
    expect(longer.moved).toBe(true);
  });

  it('hold a one-piece bar at its own angle, whatever the stem angle was', () => {
    const flipped = { ...spec, stemAngleDeg: 6 };
    expect(cockpitOf(flipped).stemAngleDeg).toBe(6);
    expect(cockpitOf({ ...flipped, cockpit: 'one-piece' as const }).stemAngleDeg).toBe(ONE_PIECE_ANGLE);
    // and so the bar comes back down when a flipped stem is swapped for a one-piece bar
    expect(barChange({ ...flipped, cockpit: 'one-piece' as const })).toEqual({
      reach: '0',
      stack: '0',
      moved: false,
    });
  });

  it('leave the bar where it is when only its width changes', () => {
    expect(barChange({ ...spec, barWidthMm: 440 }).moved).toBe(false);
  });
});

describe('bottles in the frame', () => {
  const k = (id: string) => frameSkeleton(sizeOf(startingSpec(id)).geometry);

  it('places none, one or two', () => {
    expect(bottlePlaces(k('54'), { cages: 0, bottleMl: 500 })).toHaveLength(0);
    expect(bottlePlaces(k('54'), { cages: 1, bottleMl: 500 }).map((b) => b.on)).toEqual(['down tube']);
    expect(bottlePlaces(k('54'), { cages: 2, bottleMl: 500 }).map((b) => b.on)).toEqual([
      'down tube',
      'seat tube',
    ]);
  });

  it('finds less room for a bigger bottle, and less in a smaller frame', () => {
    const room = (id: string, bottleMl: 500 | 750) => bottleFit(k(id), { cages: 2, bottleMl });
    expect(room('54', 750).underTopTubeMm!).toBeLessThan(room('54', 500).underTopTubeMm!);
    expect(room('49', 750).underTopTubeMm!).toBeLessThan(room('58', 750).underTopTubeMm!);
    // where the two tubes converge, the bottles clear each other on every size
    for (const s of SIZES) expect(room(s.id, 750).betweenBottlesMm!).toBeGreaterThan(0);
  });

  it('finds that a large bottle on a small frame’s seat tube meets the top tube', () => {
    expect(bottleFit(k('49'), { cages: 2, bottleMl: 750 }).underTopTubeMm!).toBeLessThan(0);
    expect(bottleFit(k('49'), { cages: 2, bottleMl: 500 }).underTopTubeMm!).toBeGreaterThan(0);
    expect(bottleFit(k('58'), { cages: 2, bottleMl: 750 }).underTopTubeMm!).toBeGreaterThan(0);
    // on the smallest frame even the small bottle is too tall for the seat tube
    expect(bottleFit(k('44'), { cages: 2, bottleMl: 500 }).underTopTubeMm!).toBeLessThan(0);
    // ...and a large one does not clear the top tube even on the down tube
    expect(bottleFit(k('44'), { cages: 1, bottleMl: 750 }).underTopTubeMm!).toBeLessThan(0);
    expect(bottleFit(k('44'), { cages: 1, bottleMl: 500 }).underTopTubeMm!).toBeGreaterThan(0);
  });

  it('reports a clash where the numbers show one, and never says a bottle fits', () => {
    const clash = bottleReport({ ...startingSpec('49'), cages: 2, bottleMl: 750 });
    expect(clash?.flag).toBe(true);
    expect(clash?.text).toMatch(/overlaps the top tube by \d+ mm/);
    const clear = bottleReport({ ...startingSpec('58'), cages: 2, bottleMl: 750 });
    expect(clear?.flag).toBe(false);
    expect(clear?.text).toMatch(/^Side view: \d+ mm between bottles, \d+ mm under the top tube\.$/);
    for (const report of [clash, clear]) expect(report?.text).not.toMatch(/\bfits?\b/i);
    expect(bottleReport(startingSpec('54'))).toBeNull();
  });
});
