import { describe, expect, it } from 'vitest';
import { WHEELSETS } from '@fitting-room/catalogue';
import {
  ARROW,
  ASIDE,
  besideFor,
  depthOf,
  mostFor,
  outFor,
  rowOf,
  standingIn,
  startOn,
  stepFor,
  turnOf,
} from './row.ts';

/* Which wheels stand in the row, in which order, and which of them is in the middle at first. */

const ids = (row: readonly { id: string }[]) => row.map(({ id }) => id);

describe('the row of wheels', () => {
  it('holds the wheels for the riding the bike is for', () => {
    const road = rowOf(WHEELSETS, 'road');
    const gravel = rowOf(WHEELSETS, 'gravel');
    expect(road.every(({ use }) => use !== 'gravel')).toBe(true);
    expect(gravel.every(({ use }) => use !== 'road')).toBe(true);
    expect(ids(road)).toContain('bontrager-aeolus-rsl-37v');
    expect(ids(gravel)).toContain('bontrager-aeolus-rsl-37v');
  });

  it('goes from shallow to deep, to within a few millimetres', () => {
    for (const use of ['road', 'gravel'] as const) {
      let deepest = 0;
      for (const set of rowOf(WHEELSETS, use)) {
        expect(depthOf(set), set.id).toBeGreaterThan(deepest - 6);
        deepest = Math.max(deepest, depthOf(set));
      }
      expect(deepest).toBeGreaterThan(60);
    }
  });

  it('seldom has two of one maker beside each other', () => {
    for (const use of ['road', 'gravel'] as const) {
      const row = rowOf(WHEELSETS, use);
      const pairs = row.filter((set, i) => set.maker === row[i - 1]?.maker).length;
      expect(pairs, use).toBeLessThanOrEqual(row.length / 5);
    }
  });

  it('takes in the rider’s own and any they picked from another kind, once each', () => {
    const row = ids(rowOf(WHEELSETS, 'road', ['enve-g-ses-6-7-pro', undefined, 'zipp-303-s']));
    expect(row).toContain('enve-g-ses-6-7-pro');
    expect(new Set(row).size).toBe(row.length);
    expect(row).not.toContain('enve-g23');
  });

  it('has the wheels the bike came on in it by their depth, whether or not anybody knows which they are', () => {
    const row = rowOf(WHEELSETS, 'road').map((set) => ({ id: set.id, depth: depthOf(set) }));
    for (const depth of [10, 47, 61.5, 200]) {
      const all = standingIn(row, { id: 'own', depth });
      expect(all).toHaveLength(row.length + 1);
      const at = all.findIndex(({ id }) => id === 'own');
      expect(all.filter((_, i) => i !== at)).toEqual(row);
      // everything before them is as deep or shallower, but for what stands a little out of order there
      for (const { depth: other } of all.slice(0, at)) expect(other).toBeLessThanOrEqual(depth + 6);
      for (const { depth: other } of all.slice(at + 1)) expect(other).toBeGreaterThanOrEqual(depth - 6);
    }
    // those that are in it already stay where they are
    expect(standingIn(row, { id: row[3].id, depth: 200 })).toEqual(row);
    expect(standingIn(row, null)).toEqual(row);
  });

  it('starts on a wheel that is not the rider’s own', () => {
    for (const use of ['road', 'gravel'] as const) {
      const row = rowOf(WHEELSETS, use);
      const first = startOn(row, use)!;
      expect(ids(row)).toContain(first);
      expect(startOn(row, use, first)).not.toBe(first);
    }
    const one = [WHEELSETS[0]];
    expect(startOn(one, 'road', WHEELSETS[0].id)).toBeUndefined();
    expect(startOn([], 'road')).toBeUndefined();
  });

  it('cuts the wheel at the edge of a phone well across, so that it shows there are more', () => {
    for (const W of [320, 360, 390, 430, 540])
      // a wheel in the row is never larger than one on the bike, and two of those go across a screen
      for (let size = 70; size <= Math.min(184, 0.42 * W); size += 3) {
        const step = stepFor(size, W);
        const what = `${size} wide on ${W}`;
        const aside = ASIDE * size;
        expect(step - aside, what).toBeGreaterThanOrEqual(0.1 * size);
        expect(step - aside, what).toBeLessThanOrEqual(0.72 * size);
        // the one in the middle, which is larger, has as much room at its sides as the others
        expect(outFor(1, step, size) - size / 2 - aside / 2, what).toBeCloseTo(step - aside);
        // how much is on the screen of the one that its edge goes through
        const seen = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
          .map((n) => (W / 2 - outFor(n, step, size)) / aside + 0.5)
          .filter((share) => share > 0 && share < 1);
        expect(seen, what).toHaveLength(1);
        expect(seen[0], what).toBeGreaterThan(0.12);
        expect(seen[0], what).toBeLessThan(0.88);
      }
  });

  it('stands between two arrows on anything wider: whole wheels, two or more to either side', () => {
    for (const W of [560, 614, 700, 768, 820, 864, 907, 1024, 1152, 1536])
      for (let size = 84; size <= Math.min(184, mostFor(W)); size += 2) {
        const step = stepFor(size, W);
        const beside = besideFor(size, W);
        const what = `${size} wide on ${W}`;
        const aside = ASIDE * size;
        /** From the outer edge of the wheel that is so many places out to where the arrow begins. */
        const clear = (n: number) => W / 2 - ARROW - (outFor(n, step, size) + aside / 2);
        expect(beside, what).toBeGreaterThanOrEqual(2);
        expect(clear(beside), what).toBeGreaterThanOrEqual(0);
        // the last of them stands right at the arrow, and no more would fit
        expect(clear(beside), what).toBeLessThan(beside);
        expect(clear(beside + 1), what).toBeLessThan(0);
        expect(step - aside, what).toBeGreaterThan(0.1 * size - 1);
        expect(step - aside, what).toBeLessThan(0.6 * size);
      }
    // on a phone there are none: a finger moves the row, and a wheel that is cut off shows that it does
    expect(besideFor(118, 390)).toBe(Infinity);
    expect(mostFor(390)).toBe(Infinity);
  });

  it('turns a wheel by as much as it has rolled', () => {
    // once round is as far as it is round
    expect(turnOf(Math.PI * 120, 120)).toBeCloseTo(2 * Math.PI);
    expect(turnOf(0, 120)).toBe(0);
  });
});
