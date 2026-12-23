import { describe, expect, it } from 'vitest';
import { isOwn, notesFrom, ownKey, surplus, type Notes } from './memory.ts';
import type { Settled } from './questions.ts';

/* What is kept between visits is read back only in the form it is written in, and never grows for ever. */

const deep: Settled = {
  q: 'deep',
  duels: [{ a: 'zipp-303-firecrest', b: 'yours', kept: 'yours' }],
  said: 'Yours are deep enough.',
  on: '2026-12-23',
};
const round = { q: 'light' as const, duels: [{ a: 'x', b: 'y' }], then: [] };
const back = (notes: unknown) => notesFrom(JSON.stringify(notes));

describe('the notes kept between visits', () => {
  it('come back as they were written', () => {
    const notes: Notes = {
      v: 1,
      last: 's5.jpg',
      bikes: { 's5.jpg': { known: { tyreMm: 32 }, settled: [deep], open: { round, before: 1 } } },
    };
    expect(back(notes)).toEqual(notes);
  });

  it('leave a question behind once it has been answered, and keep one that was broken off', () => {
    const bike = { settled: [deep], open: { round, before: 0 } };
    expect(back({ v: 1, bikes: { a: bike } }).bikes.a).toEqual({ settled: [deep], open: undefined });
    expect(back({ v: 1, bikes: { a: { ...bike, settled: [] } } }).bikes.a.open?.round).toEqual(round);
  });

  it('start blank where there is nothing, or something else', () => {
    const blank = { v: 1, bikes: {} };
    for (const text of [null, '', '{', 'null', '7', '{"v":2,"bikes":{}}', '{"v":1}', '{"v":1,"bikes":null}'])
      expect(notesFrom(text), String(text)).toEqual(blank);
    // one bike that cannot be read does not take the others with it
    expect(back({ v: 1, bikes: { a: { settled: [deep] }, b: { settled: 'x' }, c: null } }).bikes).toEqual({
      a: { settled: [deep] },
    });
  });

  it('let the oldest of the rider’s own photos go, and never a sample', () => {
    const key = (n: number) => `own-${(1_798_000_000_000 + n * 60_000).toString(36)}`;
    const bikes = Object.fromEntries(
      ['s5.jpg', key(3), key(0), key(5), key(1), key(4), key(2)].map((k) => [k, { settled: [] }]),
    );
    expect(surplus({ v: 1, bikes })).toEqual([key(0), key(1)]);
    expect(isOwn(ownKey())).toBe(true);
    expect(isOwn('s5.jpg')).toBe(false);
    expect(isOwn(null)).toBe(false);
  });
});
