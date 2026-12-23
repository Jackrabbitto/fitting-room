import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import type { Keeper } from '../src/settle/memory.ts';

/* The private preview's way of keeping answers and saving a picture, against a stand-in for claude.ai. */

const code = readFileSync(new URL('../../../tools/preview/host.js', import.meta.url), 'utf8');

interface Found {
  exists: boolean;
  data: () => { text?: unknown } | undefined;
  metadata: { fromCache: boolean };
}
const found = (text: string | null, fromCache = false): Found => ({
  exists: text !== null,
  data: () => (text === null ? undefined : Object.freeze({ text })),
  metadata: { fromCache },
});

function page({
  answers = [found(null)],
  id = 'me' as string | null,
  offers = ['db', 'user', 'downloads'],
}: { answers?: Found[]; id?: string | null; offers?: string[] } = {}) {
  const seen = { paths: [] as string[], written: [] as string[], saved: [] as unknown[] };
  const waiting: (() => void)[] = [];
  const ways: Record<string, unknown> = {
    user: { id: async () => id },
    downloads: { save: async (what: unknown) => void seen.saved.push(what) },
    db: {
      doc: (path: string) => {
        seen.paths.push(path);
        return {
          get: async () => (answers.length > 1 ? answers.shift() : answers[0]),
          set: ({ text }: { text: string }) =>
            new Promise<void>((done) =>
              waiting.push(() => {
                seen.written.push(text);
                done();
              }),
            ),
        };
      },
    },
  };
  const window: { keeper?: Keeper; handOver?: (file: File) => Promise<unknown>; claude?: unknown } = {
    claude: { use: async (name: string) => (offers.includes(name) ? ways[name] : null) },
  };
  return { seen, window, waiting };
}
const run = (window: object) =>
  runInNewContext(code, { window, setTimeout: (act: () => void) => setTimeout(act) });
const settled = () => new Promise((done) => setTimeout(done, 5));

describe('the private preview’s page', () => {
  it('keeps the answers where only the rider can read them, the latest last, one at a time', async () => {
    const { window, seen, waiting } = page();
    run(window);
    expect(await window.keeper!.read()).toBeNull();
    expect(seen.paths).toEqual(['data/users/me/fitting-room']);
    for (const text of ['one', 'two', 'three']) window.keeper!.write(text);
    await settled();
    expect(waiting).toHaveLength(1);
    waiting.shift()!();
    await settled();
    waiting.shift()!();
    await settled();
    expect(waiting).toHaveLength(0);
    expect(seen.written.at(-1)).toBe('three');
    expect(seen.written.length).toBeLessThan(3);
  });

  it('gives back what was kept, and does not write the same again', async () => {
    const { window, waiting } = page({ answers: [found('kept')] });
    run(window);
    expect(await window.keeper!.read()).toBe('kept');
    window.keeper!.write('kept');
    await settled();
    expect(waiting).toHaveLength(0);
  });

  it('does not take an old copy’s word that there is nothing', async () => {
    const late = page({ answers: [found(null, true), found(null, true), found('kept')] });
    run(late.window);
    expect(await late.window.keeper!.read()).toBe('kept');
    const never = page({ answers: [found(null, true)] });
    run(never.window);
    await expect(never.window.keeper!.read()).rejects.toThrow('not known');
  });

  it('says so where nothing can be kept, and stays out of the way anywhere else', async () => {
    for (const lacking of [page({ offers: ['user'] }), page({ offers: ['db'] }), page({ id: null })]) {
      run(lacking.window);
      await expect(lacking.window.keeper!.read()).rejects.toThrow('Nothing can be kept');
    }
    const plain: { keeper?: unknown; handOver?: unknown } = {};
    run(plain);
    await settled();
    expect(plain).toEqual({});
  });

  it('saves a picture the way the site does', async () => {
    const { window, seen } = page();
    run(window);
    await settled();
    const file = new File(['a picture'], 'fitting-room.jpg', { type: 'image/jpeg' });
    await window.handOver!(file);
    expect(seen.saved).toEqual([{ filename: 'fitting-room.jpg', data: file }]);
    const without = page({ offers: ['db', 'user'] });
    run(without.window);
    await settled();
    expect(without.window.handOver).toBeUndefined();
  });
});
