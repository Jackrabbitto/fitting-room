import { sourcedIn, type Bike, type Wheelset } from '@fitting-room/catalogue';
import { UCI_LIMIT } from '../showroom/spec.ts';
import { reportOf, tyresFor, type OwnTyre } from '../tryon/tyres.ts';
import { depthOf, type Riding } from './row.ts';

/*
 * What is said of a wheel: its maker's numbers, one line on what they mean for this bike, what to check
 * before buying it, and a message a rider can send to a shop or a friend. Every number is a maker's own,
 * and none of it says that a wheel fits.
 */

/** The bike the wheels are on, as far as it is known. */
export interface OnBike {
  use: Riding;
  bike: Bike | null;
  size?: string;
  tyre: OwnTyre | null;
  /** The widest tyre its frame is sold as taking. */
  widestMm?: number;
  /** The wheels it was photographed with, where somebody has said which they are. */
  own?: Wheelset;
  /** How deep those are: as published, or as read off the photo. */
  depth: { front: number; rear: number } | null;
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

/** The one thing most worth knowing about this wheel on this bike, in a line. */
export function noteOf(set: Wheelset, on: OnBike): Said | null {
  if (set.id === on.own?.id) return { text: 'These are the wheels on it now.', flag: false };
  const { shown, frame } = tyresOn(set, on);
  const { from } = tyresFor(set);
  if (shown && frame?.flag && from) {
    const widest = on.bike
      ? `${on.bike.maker} lists ${on.widestMm} mm at most.`
      : `Your frame’s widest is ${on.widestMm} mm.`;
    return { text: `On ${from.mm} mm tyres. ${widest}`, flag: true };
  }
  if (overLimit(set, on)) return { text: `Over the UCI’s ${UCI_LIMIT} mm limit for road races.`, flag: true };
  if (shown && on.tyre) return { text: shown.brief, flag: shown.flag };
  return beside(set, on);
}

/** The numbers of the wheels on the bike now beside those of the one tried, for as far as either is known. */
export function besideNow(
  set: Wheelset,
  { own, depth }: OnBike,
): { what: string; now: string; new: string }[] {
  const [next, now] = [numbersOf(set), own ? numbersOf(own) : null];
  const read = depth && `about ${Math.round((depth.front + depth.rear) / 2)} mm`;
  const wide = (one: Wheelset | undefined) => {
    const [front, rear] = [one?.front.internalMm?.value, one?.rear.internalMm?.value];
    return front && rear ? `${front === rear ? front : `${front}/${rear}`} mm` : null;
  };
  const rows: [string, string | null, string | null][] = [
    ['Rim depth', now?.depth ?? read, next.depth],
    ['Weight', now?.weight ?? null, next.weight],
    ['Tyres', now?.tyres ?? null, next.tyres],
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

/** The pages a wheel's numbers were read on. */
export function sourcesOf(set: Wheelset): Page[] {
  const pages = new Map<string, Page>();
  for (const [, { source, readOn, how }] of sourcedIn(set)) {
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
