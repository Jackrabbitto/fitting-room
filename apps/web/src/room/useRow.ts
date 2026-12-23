import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import type { Wheelset } from '@fitting-room/catalogue';
import type { TheBike } from '../tryon/useBike.ts';
import { follow, notes, notesOn, tried } from './memory.ts';
import { rowOf, startOn, type Riding } from './row.ts';

/* The wheels to choose from on the bike that is open, and which of them is in the middle, and so on the bike. */

/** A road tyre is narrower than this, and a gravel one is not. */
const GRAVEL_FROM_MM = 38;

/** What the bike is for, as far as anyone has said or its tyres show. */
function ridingOf({ bike, known, choices, ownTyre }: TheBike): Riding {
  if (bike) return bike.family === 'gravel' ? 'gravel' : 'road';
  const use = choices.find(({ set }) => set.id === known.wheels)?.set.use;
  if (use && use !== 'both') return use;
  return (ownTyre?.mm ?? 0) >= GRAVEL_FROM_MM ? 'gravel' : 'road';
}

export function useRow(on: TheBike) {
  useSyncExternalStore(follow, notes);
  const { key, choices, known, samples } = on;
  const use = ridingOf(on);
  const own = choices.find(({ set }) => set.id === known.wheels)?.set;
  /** The wheels that have been on this bike, the latest last. */
  const before = notesOn(key).tried;
  const ownId = `${own?.id ?? ''}`;
  const also = [ownId, ...before].join(' ');
  const row = useMemo(() => {
    const byId = new Map(choices.map((one) => [one.set.id, one]));
    const sets = choices.map(({ set }) => set);
    return rowOf(sets, use, also.split(' ')).flatMap(({ id }) => byId.get(id) ?? []);
  }, [choices, use, also]);

  /** What the rider has moved to on this visit, which may be their own wheels again. */
  const [looking, setLooking] = useState<{ key: string | null; id: string } | null>(null);
  const sets = row.map(({ set }) => set);
  const tries = samples.find((one) => one.image === key)?.tries;
  const picked =
    [looking?.key === key ? looking.id : undefined, before.at(-1), tries].find((id) =>
      sets.some((set) => set.id === id),
    ) ?? startOn(sets, use, own?.id);
  const at = sets.findIndex(({ id }) => id === picked);
  const set: Wheelset | undefined = sets[at];

  const look = useCallback(
    (id: string) => {
      setLooking({ key, id });
      if (key && id !== ownId) tried(key, id);
    },
    [key, ownId, setLooking],
  );
  return {
    use,
    own,
    before,
    row,
    picked,
    set,
    /** The one in the middle, then its neighbours, the nearest first. */
    near: at < 0 ? [] : [at, at + 1, at - 1, at + 2, at - 2].flatMap((i) => sets[i]?.id ?? []),
    isTheirs: picked !== undefined && picked === own?.id,
    /** Whether the rider has moved to it on this visit. */
    chosen: looking?.key === key,
    look,
    /** Goes back to where a first visit starts. */
    startOver: () => setLooking(null),
  };
}
