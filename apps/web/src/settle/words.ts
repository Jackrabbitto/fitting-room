import type { Bike, Wheelset } from '@fitting-room/catalogue';
import { UCI_LIMIT } from '../showroom/spec.ts';
import { YOURS } from '../tryon/own.ts';
import { reportOf, tyresFor, type OwnTyre } from '../tryon/tyres.ts';
import {
  depthsOf,
  depthWords,
  grams,
  listed,
  seenIn,
  type Case,
  type Round,
  type Side,
} from './questions.ts';

/*
 * What is said of a wheel once it has been picked by eye: its maker's numbers and their limits, what to
 * check before buying it, and a message a rider can send to a shop or a friend. Every number is a
 * maker's own, and none of it says that a wheel fits.
 */

/** The bike the wheels are on, as far as it is known. */
export interface OnBike {
  bike: Bike | null;
  size?: string;
  tyre: OwnTyre | null;
  /** The widest tyre its frame is sold as taking. */
  widestMm?: number;
}

/** What a wheel's card says of it. */
export interface Facts {
  /** Its maker, after "On it now" where it is the rider's own. */
  maker: string;
  name: string;
  /** Maker and name, for where it stands alone. */
  full: string;
  /** Front and rear, or one number where they are the same: null while the rider's own have not been read. */
  depth: string | null;
  /** The pair's, in grams, where its maker gives one. */
  weight: string | null;
  tyres: string | null;
  /** A published number this wheel is at odds with. */
  flag: string | null;
  /** The page its numbers were read on. */
  source: string | null;
}

const find = (c: Case, side: Side): Wheelset | undefined => c.pool.find((w) => w.id === side);
/** The wheels on the bike, where the rider has said which they are. */
const ownSet = (c: Case) => (c.own.id ? find(c, c.own.id) : undefined);

/** The tyres a wheel's maker gives for it, in words. */
function tyreWords(set: Wheelset): string | null {
  const { from, to } = tyresFor(set);
  if (from && to) {
    const range = `${from.mm} to ${to.mm} mm`;
    return from.says === 'lists' ? `${range} tyres` : `Best on ${range}`;
  }
  return from ? `${from.mm} mm tyres and up` : null;
}

const deepest = (set: Wheelset) => Math.max(set.front.depthMm.value, set.rear.depthMm.value);
/** Whether a rim is over what the UCI allows in road races, where that is this bike's riding. */
const overLimit = (set: Wheelset, c: Case) => c.own.use === 'road' && deepest(set) > UCI_LIMIT;

export function factsOf(side: Side, c: Case, on: OnBike): Facts {
  const set = side === YOURS ? ownSet(c) : find(c, side);
  const own = side === YOURS;
  if (!set) {
    return {
      maker: 'On it now',
      name: 'Your own',
      full: 'Your own',
      depth: c.own.depth && `About ${depthWords(c.own.depth)}`,
      weight: null,
      tyres: null,
      flag: null,
      source: null,
    };
  }
  const narrowest = tyresFor(set).from?.mm;
  const tooWide = !own && on.widestMm !== undefined && narrowest !== undefined && narrowest > on.widestMm;
  return {
    maker: own ? `On it now: ${set.maker}` : set.maker,
    name: set.name,
    full: `${set.maker} ${set.name}`,
    depth: depthWords(depthsOf(set)),
    weight: set.weightG ? grams(set.weightG.value) : null,
    tyres: tyreWords(set),
    flag: tooWide
      ? `Your frame: ${on.widestMm} mm at most`
      : overLimit(set, c)
        ? 'Not for UCI road races'
        : null,
    source: set.rear.depthMm.source,
  };
}

/** What to know before buying a wheel, in a few sentences: the ones flagged are published numbers at odds. */
export function beforeYouBuy(set: Wheelset, c: Case, on: OnBike): { text: string; flag: boolean }[] {
  const out: { text: string; flag: boolean }[] = [];
  const { shown, frame } = reportOf({
    set,
    bike: on.bike,
    own: on.tyre ?? { mm: 0, given: false },
    pick: on.tyre ? 'auto' : 'own',
    widestMm: on.widestMm,
  });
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
  if (overLimit(set, c))
    out.push({
      text: `${deepest(set)} mm is over the UCI’s ${UCI_LIMIT} mm limit for road races.`,
      flag: true,
    });
  out.push({ text: 'Not checked here: price, freehub and brake rotors. Ask the shop.', flag: false });
  return out.map(({ text, flag }) => ({ text, flag }));
}

/** What was settled, as a message to a shop or a friend. */
export function messageOf(round: Pick<Round, 'duels'>, c: Case, on: OnBike): string {
  const last = round.duels.at(-1)!;
  const kept = last.kept ?? last.a;
  const own = ownSet(c);
  const called = (set: Wheelset) => `the ${set.maker} ${set.name}`;
  const bike = on.bike
    ? `my ${on.bike.maker} ${on.bike.name}${on.size ? `, size ${on.size}` : ''}`
    : 'my bike';
  const mine = own ? `${called(own)} on it now` : 'my own wheels';
  const met = [...seenIn([round])].flatMap((side) => find(c, side) ?? []);
  const line = (set: Wheelset) => {
    const facts = factsOf(set.id, c, on);
    const parts = [`${facts.depth} mm deep`, facts.weight && `${facts.weight} g`, facts.tyres?.toLowerCase()];
    return `${set.maker} ${set.name}: ${parts.filter(Boolean).join(', ')}. ${facts.source}`;
  };
  const chosen = find(c, kept);
  if (!chosen) {
    return [
      `I tried ${listed(met.map(called))} on ${bike}, and I’m keeping ${mine}.`,
      '',
      ...[...(own ? [own] : []), ...met].map(line),
    ].join('\n');
  }
  const others = met.filter((set) => set !== chosen);
  return [
    `For ${bike}, I’d go for ${called(chosen)} over ${mine}.`,
    '',
    line(chosen),
    ...(own ? [line(own)] : []),
    '',
    ...(others.length ? [`I also tried ${listed(others.map(called))}.`] : []),
    'Still to find out: price, freehub and brake rotors.',
  ].join('\n');
}
