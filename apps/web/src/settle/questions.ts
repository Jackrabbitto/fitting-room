import type { Wheelset } from '@fitting-room/catalogue';
import { YOURS } from '../tryon/own.ts';
import { tyresFor } from '../tryon/tyres.ts';

/*
 * The questions the app opens on, and what settles them.
 *
 * Each is one a rider would spend money on, and it is settled by eye: two real wheels at a time, in the
 * same spot on the bike. The one that is kept stays on for the next, and the last to come is always
 * the rider's own, so that keeping what they have is an answer like any other. The next question
 * starts from the wheel that was kept.
 *
 * Which wheels meet is worked out here, from what their makers publish, so a question works on any
 * bike. Nothing here knows about the page.
 */

export type QuestionId = 'deep' | 'light' | 'loud' | 'shallow' | 'other' | 'beat' | 'mine';
/** Every question but the one a rider makes up from two wheels of their own choosing. */
export type Asked = Exclude<QuestionId, 'mine'>;

/** One side of a comparison: a wheel by its id, or the rider's own. */
export type Side = string;

/** Two wheels that meet, and which was kept, once one has been. */
export interface Duel {
  a: Side;
  b: Side;
  kept?: Side;
}

/** A question being settled: the wheels that have met, and those still to come before the rider's own. */
export interface Round {
  q: QuestionId;
  duels: Duel[];
  then: Side[];
}

/** A question that was settled, the day it was, and what was said. */
export interface Settled {
  q: QuestionId;
  duels: Duel[];
  said: string;
  on: string;
}

export interface Depths {
  front: number;
  rear: number;
}

/** What is known of the wheels on the bike. */
export interface Own {
  use: 'road' | 'gravel';
  /** Which they are, where that is known. */
  id?: string;
  /** As their maker publishes it, or as it was read off the photo: null until it has been. */
  depth: Depths | null;
  weightG?: number;
}

/** Everything a question is worked out from. */
export interface Case {
  own: Own;
  /** The wheels there are pictures of. */
  pool: readonly Wheelset[];
  /** What was settled on this bike before, the latest last. */
  before: readonly Settled[];
  /** Today, as an ISO date. */
  today: string;
}

/** The questions in the order they come up by themselves. The last can always be asked again. */
export const ORDER: readonly Asked[] = ['deep', 'light', 'loud', 'shallow', 'other', 'beat'];

/** Wheels that differ in little but their depth: one maker, one finish, from shallow to deep. */
const LADDERS: readonly (readonly string[])[] = [
  ['zipp-303-firecrest', 'zipp-404-firecrest', 'zipp-808-firecrest'],
  ['reserve-34-37-sl', 'reserve-42-49-sl', 'reserve-57-64-sl'],
  ['bontrager-aeolus-rsl-37v', 'bontrager-aeolus-rsl-51', 'bontrager-aeolus-rsl-75'],
  ['scope-artech-2', 'scope-artech-4', 'scope-artech-6'],
  ['enve-g23', 'enve-g-ses-4-5-pro', 'enve-g-ses-6-7-pro'],
  ['roval-terra-clx-iii', 'roval-terra-aero-clx'],
];

/** Wheels whose name can be read from across the road, and wheels that keep it to themselves: judged by eye. */
export const LOUD: readonly string[] = [
  'enve-ses-4-5-pro',
  'enve-ses-6-7-pro',
  'roval-rapide-clx-iii',
  'enve-g-ses-4-5',
  'enve-g-ses-4-5-pro',
  'enve-g-ses-6-7-pro',
  'enve-ar40',
];
export const QUIET: readonly string[] = [
  'cadex-max-50',
  'campagnolo-bora-ultra-wto-45',
  'campagnolo-bora-ultra-wto-60',
  'reserve-34-37-sl',
  'reserve-42-49-sl',
  'reserve-57-64-sl',
  'zipp-353-nsw',
  'cadex-max-gxr',
  'roval-terra-clx-iii',
  'roval-terra-cl-iii',
  'roval-terra-aero-cl',
];

/** A saving worth calling one, in grams. */
const LIGHTER_BY_G = 30;
/** How far from a depth a wheel can be and still have the look of it, in millimetres. */
const LOOKS_ALIKE_MM = 15;
/** How many grams a millimetre of depth is worth when looking for the same look, lighter. */
const G_PER_MM = 25;
/** A shallow wheel, and a wheel deep enough for shallow to be a change. */
const SHALLOW_TO_MM = 36;
const DEEP_FROM_MM = 40;
/** The depth to look around while a photo has not been read. */
const USUAL_MM = 50;
/** Two depths closer than this look the same. */
const SAME_WITHIN_MM = 1.5;
/** A pair deeper at one end and shallower at the other by less than this looks as deep. */
const LEVEL_WITHIN_MM = 4;

export const middling = ({ front, rear }: Depths): number => (front + rear) / 2;
export const depthsOf = (set: Wheelset): Depths => ({
  front: set.front.depthMm.value,
  rear: set.rear.depthMm.value,
});
/** A depth in words: one number, or front and rear where they differ. */
export const depthWords = ({ front, rear }: Depths): string =>
  front === rear ? `${front}` : `${front}/${rear}`;
export const grams = (g: number): string => g.toLocaleString('en-GB');

const find = (c: Case, side: Side): Wheelset | undefined => c.pool.find((w) => w.id === side);

/** How deep a side is, front and rear, and in the middle of the two. */
const depthsAt = (c: Case, side: Side): Depths => {
  const set = find(c, side);
  return set ? depthsOf(set) : (c.own.depth ?? { front: USUAL_MM, rear: USUAL_MM });
};
const depthAt = (c: Case, side: Side): number => middling(depthsAt(c, side));
const weightAt = (c: Case, side: Side): number | undefined =>
  side === YOURS ? c.own.weightG : find(c, side)?.weightG?.value;

/**
 * The wheel kept at the end of the last question: where the next one starts. What was kept for the
 * other kind of riding is a second pair, and says nothing of the first.
 */
export const champion = (c: Case): Side => {
  const kept = c.before
    .filter(({ q }) => q !== 'other')
    .at(-1)
    ?.duels.at(-1)?.kept;
  return kept && find(c, kept) && kept !== c.own.id ? kept : YOURS;
};

/** Every side that met in some questions. */
export const seenIn = (settled: readonly { duels: readonly Duel[] }[]): Set<Side> =>
  new Set(settled.flatMap(({ duels }) => duels.flatMap(({ a, b }) => [a, b])));

/** The wheels that go with this bike's riding and are not the ones on it. */
const suited = (c: Case, use: Own['use'] = c.own.use): Wheelset[] =>
  c.pool.filter((w) => w.id !== c.own.id && (w.use === use || w.use === 'both'));

/** The one with least of something. */
const least = <T>(list: readonly T[], of: (one: T) => number): T | undefined =>
  list.reduce<T | undefined>(
    (best, one) => (best === undefined || of(one) < of(best) ? one : best),
    undefined,
  );
const nearest = (list: readonly Wheelset[], mm: number): Wheelset | undefined =>
  least(list, (w) => Math.abs(middling(depthsOf(w)) - mm));

/** The wheels a question opens with: two of them, and any to meet the one that is kept. */
type Opening = [Side, Side, ...Side[]];
const pair = (...sides: (Side | undefined)[]): Opening | null => {
  const [a, b, ...then] = sides.filter((s): s is Side => s !== undefined);
  return a && b ? [a, b, ...then] : null;
};

const OPENING: Record<Asked, (c: Case) => Opening | null> = {
  // The two ends first, then the one in between: each choice is finer than the last.
  deep(c) {
    const mine = suited(c);
    const seen = seenIn(c.before);
    const rungs = LADDERS.map((ids) => ids.flatMap((id) => mine.find((w) => w.id === id) ?? []))
      .filter((l) => l.length > 1 && l.some((w) => w.use === c.own.use))
      .sort((p, q) => Number(seen.has(p[0].id)) - Number(seen.has(q[0].id)));
    const byDepth = [...mine].sort((p, q) => middling(depthsOf(p)) - middling(depthsOf(q)));
    const all = rungs[0] ?? byDepth;
    const [low, high] = [all[0], all.at(-1)];
    if (!low || !high || middling(depthsOf(high)) - middling(depthsOf(low)) < 10) return null;
    const mid = (middling(depthsOf(low)) + middling(depthsOf(high))) / 2;
    const between = rungs[0]
      ? all.slice(1, -1)
      : all.slice(1, -1).filter((w) => Math.abs(middling(depthsOf(w)) - mid) < 0.3 * mid);
    return pair(low.id, high.id, nearest(between, mid)?.id);
  },
  // From the wheel that was kept: the same look for fewer grams.
  light(c) {
    const from = champion(c);
    const now = weightAt(c, from);
    if (now === undefined) return null;
    const mm = depthAt(c, from);
    const off = (w: Wheelset) => Math.abs(middling(depthsOf(w)) - mm);
    const worth = (w: Wheelset) => now - w.weightG!.value - G_PER_MM * off(w);
    const lighter = suited(c)
      .filter((w) => w.id !== from && w.weightG && now - w.weightG.value >= LIGHTER_BY_G)
      .filter((w) => off(w) <= LOOKS_ALIKE_MM)
      .sort((p, q) => worth(q) - worth(p));
    return from === YOURS ? pair(lighter[0]?.id, lighter[1]?.id ?? YOURS) : pair(from, lighter[0]?.id);
  },
  loud(c) {
    const from = champion(c);
    const mine = suited(c);
    const among = (ids: readonly string[]) => ids.flatMap((id) => mine.find((w) => w.id === id) ?? []);
    if (LOUD.includes(from)) return pair(from, nearest(among(QUIET), depthAt(c, from))?.id);
    if (QUIET.includes(from)) return pair(from, nearest(among(LOUD), depthAt(c, from))?.id);
    const loud = nearest(among(LOUD), depthAt(c, from));
    return loud ? pair(loud.id, nearest(among(QUIET), middling(depthsOf(loud)))?.id) : null;
  },
  shallow(c) {
    if (depthAt(c, champion(c)) < DEEP_FROM_MM) return null;
    const low = suited(c)
      .filter((w) => middling(depthsOf(w)) <= SHALLOW_TO_MM && w.weightG)
      .sort((p, q) => p.weightG!.value - q.weightG!.value);
    return pair(low[0]?.id, low.find((w) => w.maker !== low[0].maker)?.id);
  },
  // The other kind of riding: a wheel made for it, beside one its maker sells for both.
  other(c) {
    const mm = depthAt(c, YOURS);
    const use = c.own.use === 'road' ? 'gravel' : 'road';
    const others = suited(c, use);
    const made = others
      .filter((w) => w.use === use)
      .sort((p, q) => (p.weightG?.value ?? Infinity) - (q.weightG?.value ?? Infinity));
    const either = others.filter((w) => w.use === 'both');
    // where the maker of one gives its tyres, more can be said of it
    const known = either.filter((w) => tyresFor(w).from);
    const first = nearest(made, mm);
    const second =
      nearest(known.length ? known : either, mm) ??
      nearest(
        made.filter((w) => w !== first),
        mm,
      );
    return pair(first?.id, second?.id);
  },
  // From the wheel that was kept: whatever has not been on the bike yet, nearest it first.
  beat(c) {
    const from = champion(c);
    const mm = depthAt(c, from);
    const seen = seenIn(c.before);
    const fresh = suited(c)
      .filter((w) => w.id !== from && !seen.has(w.id))
      .sort((p, q) => Math.abs(middling(depthsOf(p)) - mm) - Math.abs(middling(depthsOf(q)) - mm));
    return from === YOURS ? pair(fresh[0]?.id, fresh[1]?.id ?? YOURS) : pair(from, fresh[0]?.id);
  },
};

/** Opens a question, or nothing where this bike and these pictures do not raise it. */
export function begin(q: Asked, c: Case): Round | null {
  const opening = OPENING[q](c);
  if (!opening) return null;
  const [a, b, ...then] = opening;
  return { q, duels: [{ a, b }], then };
}

/** Sets two wheels of the rider's own choosing against each other, in an order the rider is not told. */
export function meetTwo([a, b]: readonly [Side, Side], chance: number): Round {
  // the rider's own go last, as ever
  const turned = a === YOURS || (b !== YOURS && chance >= 0.5);
  return { q: 'mine', duels: [turned ? { a: b, b: a } : { a, b }], then: [] };
}

export function keep(round: Round, side: Side): Round {
  return {
    ...round,
    duels: round.duels.map((d, i, all) => (i === all.length - 1 ? { ...d, kept: side } : d)),
  };
}

/** Whether a wheel beat the rider's own earlier today, which is too soon to ask again. */
const beatYours = (c: Case, side: Side): boolean =>
  c.before.some(({ on, duels }) => {
    const last = duels.at(-1);
    return on === c.today && last?.kept === side && [last.a, last.b].includes(YOURS);
  });

/** The next two to meet, once one of the last two has been kept; or nothing when the question is settled. */
export function onward(round: Round, c: Case): Round | null {
  const last = round.duels.at(-1);
  if (!last?.kept || [last.a, last.b].includes(YOURS)) return null;
  const [next, ...then] = round.then;
  if (next) return { ...round, then, duels: [...round.duels, { a: last.kept, b: next }] };
  if (beatYours(c, last.kept)) return null;
  return { ...round, duels: [...round.duels, { a: last.kept, b: YOURS }] };
}

/** The question to ask next: the first that has not been settled on this bike. */
export function nextQuestion(c: Case): Asked {
  const asked = new Set(c.before.map(({ q }) => q));
  const open = ORDER.filter((q) => begin(q, c) !== null);
  return open.find((q) => q === 'beat' || !asked.has(q)) ?? open[0] ?? 'deep';
}

/** The question in the rider's own words. */
export function titleOf(round: Pick<Round, 'q' | 'duels'>, c: Case): string {
  const from = find(c, champion(c));
  switch (round.q) {
    case 'deep':
      return 'How deep is too deep?';
    case 'light':
      return from ? `Can I get ${depthWords(depthsOf(from))} mm lighter?` : 'Can I get this look lighter?';
    case 'loud':
      return 'Loud logos, or quiet?';
    case 'shallow':
      return 'What if I went shallow?';
    case 'other':
      return `Would ${c.own.use === 'road' ? 'gravel' : 'road'} wheels suit it?`;
    case 'beat':
      return from ? `Does anything beat the ${from.name}?` : 'Does anything beat mine?';
    case 'mine': {
      // in the order of their names, which says nothing of which is on the bike
      const names = [round.duels[0].a, round.duels[0].b]
        .map((side) => find(c, side))
        .map((set) => (set ? `${set.maker} ${set.name}` : 'mine'))
        .sort((p, q) => Number(p === 'mine') - Number(q === 'mine') || q.localeCompare(p));
      return `${names[0]} or ${names[1]}?`;
    }
  }
}

/** How two sides differ, in words, where they do: "6 mm deeper", "264 g heavier". */
function differ(one: Side, other: Side, c: Case): { depth: string | null; weight: string | null } {
  const [p, q] = [depthsAt(c, one), depthsAt(c, other)];
  const [front, rear] = [p.front - q.front, p.rear - q.rear];
  // a depth read off a photo is not to the millimetre
  const read = [one, other].includes(YOURS) && !c.own.id;
  const by = (mm: number) =>
    `${read ? 'about ' : ''}${Math.max(1, Math.round(Math.abs(mm)))} mm ${mm > 0 ? 'deeper' : 'shallower'}`;
  const crossed = front * rear < 0 && !read;
  const most = crossed ? Math.max(Math.abs(front), Math.abs(rear)) : Math.abs(front + rear) / 2;
  const [g, h] = [weightAt(c, one), weightAt(c, other)];
  const more = g !== undefined && h !== undefined ? g - h : 0;
  return {
    depth:
      most < (crossed ? LEVEL_WITHIN_MM : SAME_WITHIN_MM)
        ? null
        : crossed
          ? `${by(front)} in front and ${by(rear)} behind`
          : by((front + rear) / 2),
    weight: Math.abs(more) < 10 ? null : `${grams(Math.abs(more))} g ${more > 0 ? 'heavier' : 'lighter'}`,
  };
}

/** Whether two sides are as deep as each other to the millimetre, front and rear. */
const level = (one: Side, other: Side, c: Case): boolean =>
  depthWords(depthsAt(c, one)) === depthWords(depthsAt(c, other));

/** What a choice made by eye came to, in millimetres and grams. */
export function wentFrom(kept: Side, other: Side, c: Case): string {
  const { depth, weight } = differ(kept, other, c);
  if (depth) return `You went ${depth}${weight ? `, and ${weight}` : ''}.`;
  return `${level(kept, other, c) ? 'The same' : 'About the same'} depth${weight ? `, and ${weight}` : ''}.`;
}

/** Words in a row, as they are said: a, b and c. */
export const listed = (words: readonly string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** What a question came to: the answer to it, and what that means beside the rider's own wheels. */
export interface Answer {
  title: string;
  text: string;
  /** The wheel kept in the end. */
  kept: Side;
  /** The best of the others: the one that was kept until the rider's own came, or that beat them. */
  best: Side;
}

export function answerTo(round: Pick<Round, 'q' | 'duels'>, c: Case): Answer {
  const last = round.duels.at(-1)!;
  const kept = last.kept ?? last.a;
  const best = last.b === YOURS ? last.a : last.a === YOURS ? last.b : kept;
  const lost = [...seenIn([round])].filter((side) => side !== kept && side !== YOURS);
  const name = (side: Side) => find(c, side)?.name ?? 'yours';
  const passed = `You passed on ${listed(lost.map((side) => `the ${name(side)}`))}.`;
  const say = (title: string, text: string): Answer => ({ title, text, kept, best });

  const alike = `${level(best, YOURS, c) ? '' : 'about '}as deep as yours`;
  const beside = differ(best, YOURS, c);
  const versus = [beside.depth && `${beside.depth} than yours`, beside.weight].filter(Boolean).join(', and ');
  const compared = versus
    ? `The ${name(best)} is ${versus}${beside.depth ? '' : ' than yours'}.`
    : `The ${name(best)} is ${alike}.`;

  if (kept === YOURS) {
    switch (round.q) {
      case 'deep': {
        const mm = depthAt(c, YOURS);
        const depths = lost
          .map((side) => depthsOf(find(c, side)!))
          .sort((p, q) => middling(p) - middling(q))
          .map(depthWords);
        const own = c.own.depth ? ` Yours are ${c.own.id ? '' : 'about '}${depthWords(c.own.depth)}.` : '';
        return say(
          lost.some((side) => depthAt(c, side) > mm) ? 'Yours are deep enough.' : 'Yours are not too deep.',
          `You passed on ${listed(depths)} mm.${own}`,
        );
      }
      case 'light': {
        const saves = (weightAt(c, YOURS) ?? 0) - (weightAt(c, best) ?? Infinity);
        return saves > 0
          ? say(
              'Lighter, but not better.',
              `The ${name(best)} would save ${grams(saves)} g. You still kept yours.`,
            )
          : say('Yours are lighter anyway.', compared);
      }
      case 'loud':
        return say(
          LOUD.includes(c.own.id ?? '')
            ? 'Loud enough already.'
            : QUIET.includes(c.own.id ?? '')
              ? 'Quiet enough already.'
              : 'Yours say it right.',
          passed,
        );
      case 'shallow':
        return say('It wants the depth.', compared);
      case 'other':
        return say(`On looks, it’s a ${c.own.use} bike.`, passed);
      case 'beat':
        return say('Nothing yet.', passed);
      case 'mine':
        return say(lost.length > 1 ? 'Neither. Yours.' : 'Yours.', passed);
    }
  }

  switch (round.q) {
    case 'deep': {
      const mm = depthAt(c, kept);
      const words = depthWords(depthsOf(find(c, kept)!));
      return [...lost, YOURS].some((side) => depthAt(c, side) > mm + SAME_WITHIN_MM)
        ? say(`${words} mm is your depth.`, compared)
        : say(`${words} mm, and not too deep.`, compared);
    }
    case 'light': {
      const from = champion(c);
      if (from === YOURS) {
        const saves = (weightAt(c, YOURS) ?? 0) - (weightAt(c, kept) ?? 0);
        const depth = beside.depth ? `${beside.depth} than yours` : alike;
        return say(`Yes: ${grams(saves)} g lighter.`, `The ${name(kept)} is ${depth}.`);
      }
      const other = kept === from ? lost[0] : from;
      const less = differ(kept === from ? other : kept, kept === from ? kept : other, c).weight;
      if (kept === from)
        return say(
          'Lighter, but not better.',
          `The ${name(other)} is ${less}. You still kept the ${name(kept)}.`,
        );
      const own = beside.weight ? `, and ${beside.weight} than yours` : '';
      return say(
        `Yes: ${depthWords(depthsOf(find(c, kept)!))} mm at ${grams(weightAt(c, kept)!)} g.`,
        `The ${name(kept)} is ${less} than the ${name(from)}${own}.`,
      );
    }
    case 'loud':
      return say(QUIET.includes(kept) ? 'Quiet it is.' : 'Loud it is.', compared);
    case 'shallow':
      return say('Shallow suits it.', compared);
    case 'other':
      return say(`On looks, ${c.own.use === 'road' ? 'gravel' : 'road'} wheels suit it.`, compared);
    case 'beat':
      return kept === champion(c)
        ? say('Not this time.', `${passed} The ${name(kept)} stays on.`)
        : say(`Yes: the ${name(kept)}.`, compared);
    case 'mine':
      return say(`The ${name(kept)}.`, compared);
  }
}

/** Closes a question: what met, what was kept and what was said, for next time. */
export const settle = (round: Round, c: Case, on: string): Settled => ({
  q: round.q,
  duels: round.duels,
  said: answerTo(round, c).title,
  on,
});
