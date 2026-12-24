import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { WHEELSETS, type Wheelset } from '@fitting-room/catalogue';
import { kindOf } from '../tryon/tyres.ts';
import { sampleUrl } from '../tryon/photo.ts';
import type { TheBike } from '../tryon/useBike.ts';
import { cutOut } from './cutout.ts';
import { follow, isOwn, notes, notesOn, tried } from './memory.ts';
import { depthOf, rowOf, standingIn, startOn, type Riding } from './row.ts';
import { called } from './words.ts';

/*
 * The wheels to choose from on the bike that is open, and which of them is in the middle.
 *
 * Two of them matter at any time: the ones the bike came on, and the ones that are tried on it. Whichever of
 * the two is on the bike in view stands in the middle, with its name and its numbers.
 */

/** A pair of wheels as it stands in the row. */
export interface Standing {
  id: string;
  name: string;
  /** Its maker's numbers: none for wheels a bike came on that nobody has named. */
  set: Wheelset | null;
  depth: number;
  /** Its picture. */
  card?: string;
}

/** What the wheels a bike came on go by until somebody says which they are. */
const UNNAMED = 'own-wheels';

/** What the bike is for, as far as anyone has said or its tyres show. */
function ridingOf({ bike, ownTyre }: TheBike, own: Wheelset | undefined): Riding {
  if (bike) return bike.family === 'gravel' ? 'gravel' : 'road';
  if (own && own.use !== 'both') return own.use;
  return kindOf(ownTyre?.mm ?? 0);
}

/** The wheels the bike came on, for their place in the row, once anything is known of them. */
function useOwn(on: TheBike, set: Wheelset | null): Standing | null {
  const { key, choices, samples, photo, reading, measure, tracing, study } = on;
  const carried = samples.find((one) => one.image === key)?.card;
  const card = choices.find((one) => one.set.id === set?.id)?.card ?? (carried && sampleUrl(carried));
  // the first reading is a rough one: they are looked at once the bike has been measured
  const measured = reading !== null && measure !== null && tracing.state !== 'working';
  const cut = useMemo(
    () => (card || !measured || !photo || !study ? undefined : cutOut(photo, study)),
    [card, measured, photo, study],
  );
  const read = measured ? (measure.left.rimDepthMm + measure.right.rimDepthMm) / 2 : null;
  return useMemo(() => {
    if (set) return { id: set.id, name: called(set), set, depth: depthOf(set), card: card ?? cut };
    const name = isOwn(key) ? 'Your wheels' : 'Its own wheels';
    return read === null ? null : { id: UNNAMED, name, set: null, depth: read, card: cut };
  }, [set, card, cut, read, key]);
}

export function useRow(on: TheBike) {
  useSyncExternalStore(follow, notes);
  const { key, choices, known, samples } = on;
  const named = WHEELSETS.find(({ id }) => id === known.wheels);
  const own = useOwn(on, named ?? null);
  const use = ridingOf(on, named);
  const ownId = own?.id;
  /** The wheels that have been on this bike, the latest last. */
  const before = notesOn(key).tried;
  const also = [...before, ownId ?? ''].join(' ');
  const row = useMemo(() => {
    const cards = new Map(choices.map(({ set, card }) => [set.id, card]));
    const sets = rowOf(
      choices.map(({ set }) => set),
      use,
      also.split(' '),
    );
    const all = sets.map((set): Standing => {
      const { id } = set;
      return { id, name: called(set), set, depth: depthOf(set), card: cards.get(id) };
    });
    // with none to try there is no row
    return all.length ? standingIn(all, own) : [];
  }, [choices, use, also, own]);

  /** What the rider has gone to on this visit: some wheels, or back to the ones the bike came on. */
  const [looking, setLooking] = useState<{ key: string | null; id: string | null } | null>(null);
  const here = looking?.key === key ? looking : null;
  const others = row.filter(({ id }) => id !== ownId);
  const tries = samples.find((one) => one.image === key)?.tries;
  const last =
    [here?.id, before.filter((id) => id !== ownId).at(-1), tries].find((id) =>
      others.some((one) => one.id === id),
    ) ??
    startOn(
      others.flatMap(({ set }) => set ?? []),
      use,
    );
  /** The wheels tried on it, which stay there to come back to while its own are looked at. */
  const other = others.find(({ id }) => id === last);
  /** Whether its own are looked at. */
  const back = own !== null && (here ? here.id === null : !other);
  const middle = back ? own : other;
  const at = row.findIndex(({ id }) => id === middle?.id);
  const about = at < 0 ? [] : [at, at + 1, at - 1, at + 2, at - 2].map((i) => row[i]);

  const look = useCallback(
    (id: string) => {
      const isBack = id === ownId;
      setLooking({ key, id: isBack ? null : id });
      if (key && !isBack) tried(key, id);
    },
    [key, ownId, setLooking],
  );
  return {
    use,
    own,
    before,
    row,
    other,
    middle,
    back,
    /** Which to make ready to go on the bike, the most wanted first: those tried, then what stands about the middle. */
    near: [other, ...about].flatMap((one) => (one?.set && one.id !== ownId ? one.id : [])),
    /** Whether the rider has gone to any on this visit. */
    chosen: here !== null,
    look,
    /** Opens a bike on the wheels it came on. */
    lookAsItIs: (key: string) => setLooking({ key, id: null }),
    /** Goes back to where a first visit starts. */
    startOver: () => setLooking(null),
  };
}
