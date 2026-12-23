import { afterEach, describe, expect, it, vi } from 'vitest';
import { isOwn, notesFrom, ownKey, surplus, type Notes } from './memory.ts';

/* What is kept between visits is read back only in a form this app has written, and never grows for ever. */

const [deep, light, round] = ['zipp-808-firecrest', 'scope-artech-4', 'cadex-max-50'];
const back = (notes: unknown) => notesFrom(JSON.stringify(notes));

describe('the notes kept between visits', () => {
  it('come back as they were written', () => {
    const notes: Notes = {
      v: 2,
      last: 's5.jpg',
      bikes: { 's5.jpg': { known: { tyreMm: 32 }, tried: [deep, light] } },
    };
    expect(back(notes)).toEqual(notes);
  });

  it('start blank where there is nothing, or something else', () => {
    const blank = { v: 2, bikes: {} };
    for (const text of [null, '', '{', 'null', '7', '{"v":3,"bikes":{}}', '{"v":2}', '{"v":2,"bikes":null}'])
      expect(notesFrom(text), String(text)).toEqual(blank);
    // one bike that cannot be read does not take the others with it
    const bikes = { a: { tried: [deep] }, b: { tried: 'x' }, c: null, d: { tried: [7] } };
    expect(back({ v: 2, bikes }).bikes).toEqual({ a: { tried: [deep] } });
  });

  it('take over the wheels chosen in the first version’s questions, and what was said of the bike', () => {
    const settled = [
      {
        q: 'deep',
        duels: [
          { a: 'zipp-303-firecrest', b: deep, kept: deep },
          { a: light, b: 'yours', kept: 'yours' },
        ],
        said: 'Yours are deep enough.',
        on: '2026-12-20',
      },
      {
        q: 'light',
        duels: [
          { a: deep, b: light, kept: light },
          { a: light, b: 'yours' },
        ],
      },
    ];
    const open = { round: { q: 'any', duels: [], then: [] }, before: 2 };
    expect(back({ v: 1, last: 'a', bikes: { a: { known: { wheels: round }, settled, open } } })).toEqual({
      v: 2,
      last: 'a',
      bikes: { a: { known: { wheels: round }, tried: [deep, light] } },
    });
  });

  it('let the oldest of the rider’s own photos go, and never a sample', () => {
    const key = (n: number) => `own-${(1_798_000_000_000 + n * 60_000).toString(36)}`;
    const bikes = Object.fromEntries(
      ['s5.jpg', key(3), key(0), key(5), key(1), key(4), key(2)].map((k) => [k, { tried: [] }]),
    );
    expect(surplus({ v: 2, bikes })).toEqual([key(0), key(1)]);
    expect(isOwn(ownKey())).toBe(true);
    expect(isOwn('s5.jpg')).toBe(false);
    expect(isOwn(null)).toBe(false);
  });
});

describe('notes kept outside a browser that forgets', () => {
  const text = (bikes: Notes['bikes'], last?: string) => JSON.stringify({ v: 2, last, bikes });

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
      setTimeout(() => done(text({ a: { tried: [deep] } }, 'a')), 30),
    );
    const { kept, memory } = await page(null, slow);
    await memory.remembered(1000);
    expect(memory.notes()).toEqual({ v: 2, last: 'a', bikes: { a: { tried: [deep] } } });
    expect(kept.here).toContain(deep);
  });

  it('are put together with what is here: the last tried here is the last, and none is there twice', async () => {
    const here = { a: { tried: [light, deep] }, b: { tried: [] } };
    const there = { a: { known: { tyreMm: 32 }, tried: [deep, round] }, c: { tried: [deep] } };
    const { kept, memory } = await page(text(here, 'a'), Promise.resolve(text(there, 'c')));
    await memory.remembered(1000);
    await Promise.resolve();
    expect(memory.notes()).toEqual({
      v: 2,
      last: 'a',
      bikes: { a: { known: { tyreMm: 32 }, tried: [round, light, deep] }, b: here.b, c: there.c },
    });
    expect(kept.there.at(-1)).toBe(JSON.stringify(memory.notes()));
  });

  it('hold nobody up for long, and what is tried meanwhile is not lost', async () => {
    let answer: (all: string | null) => void = () => undefined;
    const { kept, memory } = await page(null, new Promise<string | null>((done) => (answer = done)));
    await memory.remembered(5);
    memory.opening('b');
    memory.tried('b', light);
    // it is not known yet what is there, so nothing is put over it
    expect(kept.there).toEqual([]);
    answer(text({ a: { tried: [deep] } }, 'a'));
    await vi.waitFor(() => expect(kept.there).toHaveLength(1));
    expect(memory.notes()).toEqual({
      v: 2,
      last: 'b',
      bikes: { a: { tried: [deep] }, b: { tried: [light] } },
    });
  });

  it('are never written over where they could not be read', async () => {
    const { kept, memory } = await page(null, Promise.reject(new Error('no answer')));
    await memory.remembered(1000);
    memory.tried('b', light);
    expect(kept.there).toEqual([]);
    expect(kept.here).toContain(light);
  });

  it('are written once there is something to keep, not twice for one wheel, and forgotten with the rest', async () => {
    const { kept, memory } = await page(null, Promise.resolve(null));
    await memory.remembered(1000);
    memory.opening('b');
    expect(kept.there).toEqual([]);
    memory.tried('b', light);
    memory.tried('b', light);
    expect(kept.there).toHaveLength(1);
    await memory.forget();
    expect(kept.there.at(-1)).toBe(text({}));
  });

  it('go nowhere where no such place is offered', async () => {
    const { kept, memory } = await page(null, null);
    await memory.remembered(1000);
    memory.tried('b', light);
    expect(kept.there).toEqual([]);
    expect(memory.notes().bikes.b.tried).toEqual([light]);
  });
});
