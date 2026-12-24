import { sourcedIn, type Bike, type Build, type Wheelset } from '@fitting-room/catalogue';
import { UCI_LIMIT } from '../showroom/spec.ts';
import {
  AS_IT_IS,
  brought,
  drawnWidth,
  kindOf,
  reportOf,
  shownOn,
  tyresFor,
  type OwnTyre,
} from '../tryon/tyres.ts';
import { depthOf, type Riding } from './row.ts';

/*
 * What is said of a wheel: its maker's numbers and the tyre it is seen on, one line on what they mean for
 * this bike, what to check before buying it, and a message a rider can send to a shop or a friend. Every
 * number is a maker's own, or read off the photo and said to be, and none of it says that a wheel fits.
 */

/** The bike the wheels are on, as far as it is known. */
export interface OnBike {
  use: Riding;
  bike: Bike | null;
  size?: string;
  tyre: OwnTyre | null;
  /** Its two tyres, where one is wider than the other: in front, then behind. */
  tyres?: readonly [number, number];
  /** The widest tyre its frame is sold as taking. */
  widestMm?: number;
  /** The wheels it was photographed with, where somebody has said which they are. */
  own?: Wheelset;
  /** How deep those are: as published, or as read off the photo. */
  depth: { front: number; rear: number } | null;
  /** What it is sold on, where it is as its maker pictures it. */
  build?: Build;
}

export interface Said {
  text: string;
  /** What of it is news, from its beginning: the rest is only what that is compared with. */
  news?: string;
  /** Whether it is a conflict between published numbers. */
  flag: boolean;
}

export interface Numbers {
  depth: string;
  /** The pair's, or null where its maker gives none. */
  weight: string | null;
  tyres: string | null;
  /** Whether those tyres are only what its maker suggests. */
  suggested: boolean;
}

const grams = (g: number): string => `${g.toLocaleString('en-GB')} g`;
export const called = (set: Wheelset): string => `${set.maker} ${set.name}`;

export function numbersOf(set: Wheelset): Numbers {
  const [front, rear] = [set.front.depthMm.value, set.rear.depthMm.value];
  const { from, to } = tyresFor(set);
  return {
    depth: `${front === rear ? front : `${front}/${rear}`} mm`,
    weight: set.weightG ? grams(set.weightG.value) : null,
    tyres: from ? (to ? `${from.mm}–${to.mm} mm` : `${from.mm} mm up`) : null,
    suggested: from?.says === 'suggests',
  };
}

/** One of the three numbers under the wheel in the middle: null where it is not known. */
export interface Figure {
  value: string | null;
  what: string;
}

const middling = ({ front, rear }: { front: number; rear: number }) => Math.round((front + rear) / 2);
const isOwn = (set: Wheelset | null, on: OnBike) => set === null || set.id === on.own?.id;

/** The tyres the bike is seen on with these wheels: its own, or the ones they bring. */
function tyreSeen(set: Wheelset | null, on: OnBike): { wide: string; mm: number } | null {
  const { tyre, tyres } = on;
  if (!tyre) return null;
  const brings = set && !isOwn(set, on) ? shownOn(set, tyre, AS_IT_IS).mm : null;
  if (brings !== null) return { wide: `${brings} mm`, mm: brings };
  const own = tyres ? `${tyres.join('/')}` : tyre.given ? `${tyre.mm}` : `about ${Math.round(tyre.mm)}`;
  return { wide: `${own} mm`, mm: tyre.mm };
}

/**
 * The three numbers of the wheels in the middle of the row: how deep, how heavy, and the tyres they are seen on.
 *
 * @param set null for the wheels a bike came on that nobody has named: then they are as read off its photo
 */
export function figuresOf(set: Wheelset | null, on: OnBike): Figure[] {
  const maker = set && numbersOf(set);
  const tyre = tyreSeen(set, on);
  return [
    { value: maker?.depth ?? (on.depth && `about ${middling(on.depth)} mm`), what: 'rim depth' },
    maker?.weight
      ? { value: maker.weight, what: 'the pair' }
      : { value: null, what: set ? 'weight not given' : 'weight not known' },
    tyre
      ? { value: tyre.wide, what: `${kindOf(tyre.mm)} tyres` }
      : {
          value: maker?.tyres ?? null,
          what: !maker
            ? 'tyres'
            : !maker.tyres
              ? 'tyres not given'
              : maker.suggested
                ? 'tyres it suggests'
                : 'tyres',
        },
  ];
}

const deepest = (set: Wheelset) => Math.max(set.front.depthMm.value, set.rear.depthMm.value);
/** Whether a rim is over what the UCI allows in road races, where that is this bike's riding. */
const overLimit = (set: Wheelset, on: OnBike) => on.use === 'road' && deepest(set) > UCI_LIMIT;

const tyresOn = (set: Wheelset, on: OnBike) =>
  reportOf({
    set,
    bike: on.bike,
    own: on.tyre ?? { mm: 0, given: false },
    pick: on.tyre ? 'auto' : 'own',
    widestMm: on.widestMm,
  });

/** As much as stands on one line of a phone. */
const LINE = 48;

/** How a wheel differs from the ones on the bike before, or nothing where nothing is known of those. */
function beside(set: Wheelset, { own, depth }: OnBike): Said | null {
  const parts: string[] = [];
  const lighter = own?.weightG && set.weightG && own.weightG.value - set.weightG.value;
  if (lighter) parts.push(`${grams(Math.abs(lighter))} ${lighter > 0 ? 'lighter' : 'heavier'}`);
  if (depth) {
    const deeper = Math.round(depthOf(set) - (depth.front + depth.rear) / 2);
    if (deeper) parts.push(`${Math.abs(deeper)} mm ${deeper > 0 ? 'deeper' : 'shallower'}`);
    // read off a photo, and so not to the millimetre
    if (!own && Math.abs(deeper) < 4) return { text: 'About as deep as before.', flag: false };
    if (!own) return { text: `About ${parts[0]} than before.`, news: `About ${parts[0]}`, flag: false };
  }
  if (!parts.length) return null;
  const news = parts.join(', ');
  const named = `${news} than the ${own?.maker}.`;
  const says = own && own.maker !== set.maker && named.length <= LINE;
  return { text: says ? named : `${news} than before.`, news, flag: false };
}

/**
 * The one thing most worth knowing about these wheels on this bike, in a line.
 *
 * @param set null for the wheels a bike came on that nobody has named
 */
export function noteOf(set: Wheelset | null, on: OnBike): Said | null {
  if (!set) return { text: 'Say which these are, to compare weight too.', flag: false };
  if (isOwn(set, on))
    return {
      text: on.build ? 'The wheels it is sold with.' : 'These are the wheels on it now.',
      flag: false,
    };
  const { shown, frame } = tyresOn(set, on);
  const { tyre } = on;
  if (frame?.flag && tyre) {
    const widest = on.bike
      ? `${on.bike.maker} lists ${on.widestMm} mm at most.`
      : `Your frame’s widest is ${on.widestMm} mm.`;
    return { text: `On ${shownOn(set, tyre, AS_IT_IS).mm} mm tyres. ${widest}`, flag: true };
  }
  if (overLimit(set, on)) return { text: `Over the UCI’s ${UCI_LIMIT} mm limit for road races.`, flag: true };
  // a tyre of its own kind that it brings is among the numbers over this line, and needs no words
  const brings = tyre && brought(set, tyre) !== null && drawnWidth(set, tyre, 'auto') !== null;
  if (shown && tyre && !brings) return { text: shown.brief, flag: shown.flag };
  return beside(set, on);
}

/** The numbers of the wheels on the bike now beside those of the one tried, for as far as either is known. */
export function besideNow(set: Wheelset, on: OnBike): { what: string; now: string; new: string }[] {
  const { own, depth } = on;
  const [next, now] = [numbersOf(set), own ? numbersOf(own) : null];
  const read = depth && `about ${middling(depth)} mm`;
  const wide = (one: Wheelset | undefined) => {
    const [front, rear] = [one?.front.internalMm?.value, one?.rear.internalMm?.value];
    return front && rear ? `${front === rear ? front : `${front}/${rear}`} mm` : null;
  };
  const rows: [string, string | null, string | null][] = [
    ['Rim depth', now?.depth ?? read, next.depth],
    ['Weight', now?.weight ?? null, next.weight],
    ['Tyres shown', tyreSeen(null, on)?.wide ?? null, tyreSeen(set, on)?.wide ?? null],
    ['Tyres it takes', now?.tyres ?? null, next.tyres],
    ['Rim, inside', wide(own), wide(set)],
  ];
  return rows.flatMap(([what, was, is]) =>
    was || is ? [{ what, now: was ?? (own ? 'not given' : 'not known'), new: is ?? 'not given' }] : [],
  );
}

/** What to know before buying a wheel, in a few sentences. */
export function checksFor(set: Wheelset, on: OnBike): Said[] {
  const out: Said[] = [];
  const { shown, frame } = tyresOn(set, on);
  const { from, to } = tyresFor(set);
  if (shown && on.tyre) out.push(shown);
  else if (from) {
    const range = to ? `${from.mm} to ${to.mm} mm tyres` : `${from.mm} mm tyres and up`;
    const yours =
      on.tyre &&
      (on.tyre.given ? ` Yours are ${on.tyre.mm} mm.` : ` Yours look about ${Math.round(on.tyre.mm)} mm.`);
    out.push({ text: `${set.maker} ${from.says} ${range} for it.${yours ?? ''}`, flag: false });
  }
  if (frame)
    out.push(frame.flag ? { ...frame, text: `${frame.text} Whether to run it is your call.` } : frame);
  if (overLimit(set, on))
    out.push({
      text: `${deepest(set)} mm is over the UCI’s ${UCI_LIMIT} mm limit for road races.`,
      flag: true,
    });
  out.push({ text: 'Not checked here: price, freehub and brake rotors. Ask the shop.', flag: false });
  return out.map(({ text, flag }) => ({ text, flag }));
}

export interface Page {
  href: string;
  /** The site it is on, for a link's words. */
  site: string;
  readOn: string;
  /** Whether only a search engine's extract of it was read, so that its numbers are to be read again. */
  provisional: boolean;
}

/** The pages a wheel's numbers were read on, and first the one that says a bike is sold on it. */
export function sourcesOf(set: Wheelset, build?: Build): Page[] {
  const pages = new Map<string, Page>();
  for (const [, { source, readOn, how }] of [...(build ? sourcedIn(build) : []), ...sourcedIn(set)]) {
    const was = pages.get(source);
    pages.set(source, {
      href: source,
      site: new URL(source).hostname.replace(/^www\./, ''),
      readOn: was && was.readOn > readOn ? was.readOn : readOn,
      provisional: how === 'extract' || (was?.provisional ?? false),
    });
  }
  return [...pages.values()];
}

/** A wheel tried on, as a message to a shop or a friend. */
export function messageOf(set: Wheelset, on: OnBike): string {
  const bike = on.bike
    ? `my ${on.bike.maker} ${on.bike.name}${on.size ? `, size ${on.size}` : ''}`
    : 'my bike';
  const instead = on.own ? `${on.size && on.bike ? ',' : ''} instead of the ${called(on.own)} on it now` : '';
  const line = (one: Wheelset) => {
    const { depth, weight, tyres } = numbersOf(one);
    const parts = [
      `${depth} deep`,
      weight,
      tyres && (tyres.endsWith(' up') ? `tyres from ${tyres}` : `${tyres} tyres`),
    ];
    return `${called(one)}: ${parts.filter(Boolean).join(', ')}. ${one.rear.depthMm.source}`;
  };
  return [
    `I’m looking at the ${called(set)} for ${bike}${instead}.`,
    '',
    line(set),
    ...(on.own ? [line(on.own)] : []),
    '',
    'Still to find out: price, freehub and brake rotors.',
  ].join('\n');
}
