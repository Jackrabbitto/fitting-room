import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('notes kept outside a browser that forgets', () => {
  const light: Settled = { ...deep, q: 'light', said: 'Yours are lighter anyway.' };
  const text = (bikes: Notes['bikes'], last?: string) => JSON.stringify({ v: 1, last, bikes });

  /** A page as it opens: what its browser still has, and what is kept elsewhere, once that answers. */
  async function page(here: string | null, there: Promise<string | null> | null) {
    vi.resetModules();
    const kept = { here, there: [] as string[] };
    vi.stubGlobal('window', {
      localStorage: { getItem: () => kept.here, setItem: (_: string, all: string) => (kept.here = all) },
      setTimeout: (act: () => void, ms: number) => setTimeout(act, ms),
      ...(there && { keeper: { read: () => there, write: (all: string) => kept.there.push(all) } }),
    });
    return { kept, memory: await import('./memory.ts') };
  }
  afterEach(() => vi.unstubAllGlobals());

  it('are taken up before a bike is opened', async () => {
    const slow = new Promise<string>((done) =>
      setTimeout(() => done(text({ a: { settled: [deep] } }, 'a')), 30),
    );
    const { kept, memory } = await page(null, slow);
    await memory.remembered(1000);
    expect(memory.notes()).toEqual({ v: 1, last: 'a', bikes: { a: { settled: [deep] } } });
    expect(kept.here).toContain('Yours are deep enough.');
  });

  it('are put together with what is here, and nothing settled in either is lost or told twice', async () => {
    const here = { a: { settled: [deep, light] }, b: { settled: [] }, d: { settled: [light] } };
    const there = {
      // half way there, and settled here since: it is not asked again
      a: { settled: [deep], open: { round, before: 1 } },
      b: { settled: [], open: { round, before: 0 } },
      c: { settled: [deep] },
      d: { settled: [deep] },
    };
    const { kept, memory } = await page(text(here, 'a'), Promise.resolve(text(there, 'c')));
    await memory.remembered(1000);
    await Promise.resolve();
    const d = { settled: [deep, light] };
    expect(memory.notes()).toEqual({ v: 1, last: 'a', bikes: { a: here.a, b: there.b, c: there.c, d } });
    expect(kept.there.at(-1)).toBe(JSON.stringify(memory.notes()));
  });

  it('hold nobody up for long, and what is settled meanwhile is not lost', async () => {
    let answer: (all: string | null) => void = () => undefined;
    const { kept, memory } = await page(null, new Promise<string | null>((done) => (answer = done)));
    await memory.remembered(5);
    memory.opening('b');
    memory.note('b', { settled: [light] });
    // it is not known yet what is there, so nothing is put over it
    expect(kept.there).toEqual([]);
    answer(text({ a: { settled: [deep] } }, 'a'));
    await vi.waitFor(() => expect(kept.there).toHaveLength(1));
    expect(memory.notes()).toEqual({
      v: 1,
      last: 'b',
      bikes: { a: { settled: [deep] }, b: { settled: [light] } },
    });
  });

  it('come late without taking a question from under the rider’s thumb', async () => {
    const [a, b] = [{ known: { tyreMm: 32 }, settled: [deep] }, { settled: [deep] }];
    const { memory } = await page(
      null,
      new Promise((done) => setTimeout(() => done(text({ a, b }, 'a')), 20)),
    );
    await memory.remembered(1);
    memory.opening('a');
    // half way through a question on one bike, and looking at the answer to one on another
    memory.note('a', { open: { round, before: 0 } });
    memory.note('b', { open: { round, before: 0 }, settled: [light] });
    await vi.waitFor(() => expect(memory.notes().bikes.a.settled).toEqual([deep]));
    expect(memory.notes().bikes).toEqual({
      a: { known: { tyreMm: 32 }, settled: [deep], open: { round, before: 1 } },
      b: { settled: [deep, light], open: { round, before: 1 } },
    });
    expect(memory.notes().last).toBe('a');
  });

  it('are never written over where they could not be read', async () => {
    const { kept, memory } = await page(null, Promise.reject(new Error('no answer')));
    await memory.remembered(1000);
    memory.note('b', { settled: [light] });
    expect(kept.there).toEqual([]);
    expect(kept.here).toContain('Yours are lighter anyway.');
  });

  it('are written once there is something to keep, and forgotten with the rest', async () => {
    const { kept, memory } = await page(null, Promise.resolve(null));
    await memory.remembered(1000);
    memory.opening('b');
    expect(kept.there).toEqual([]);
    memory.note('b', { settled: [light] });
    expect(kept.there).toHaveLength(1);
    await memory.forget();
    expect(kept.there.at(-1)).toBe(text({}));
  });

  it('go nowhere where no such place is offered', async () => {
    const { kept, memory } = await page(null, null);
    await memory.remembered(1000);
    memory.note('b', { settled: [light] });
    expect(kept.there).toEqual([]);
    expect(memory.notes().bikes.b.settled).toEqual([light]);
  });
});
