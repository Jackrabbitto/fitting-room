import type { Bike, Wheelset } from '@fitting-room/catalogue';
import type { SideWall, Tread } from '@fitting-room/core';

/*
 * Which tyre a wheel is shown on, and what is said about it.
 *
 * Nobody runs a road wheel on a gravel tyre, or a gravel wheel on a road one. So a wheel that is for the
 * other kind of riding than the tyres on the bike brings a tyre of its own kind, as wide as its maker
 * suggests. One of the same kind goes on the rider's own tyres, as far as its maker's sizes take them in,
 * and on the nearest size its maker gives where they do not: a widest tyre that is only suggested is
 * mentioned, and changes nothing. Whether a tyre has room in the frame is not this app's to say: it sets
 * the frame maker's widest beside it, and the rider decides.
 */

/** The tyres on the bike in the photo. */
export interface OwnTyre {
  mm: number;
  /** Whether the rider gave the width. Otherwise it was read off the photo, and may be a little out. */
  given: boolean;
  /**
   * Whether only wider tyres can be drawn over them. In a photo taken from an angle their tread
   * shows beside their wall, and a narrower tyre would leave it standing.
   */
  onlyWider?: boolean;
}

/** What the rider has picked: a width, their own tyres, or whatever the wheel needs. */
export type TyrePick = 'auto' | 'own' | number;

/** What is picked on the Tyres tab. */
export interface TyreChoice {
  width: TyrePick;
  wall: SideWall;
  /** Null: whatever suits the width. */
  tread: Tread | null;
}
export const AS_IT_IS: TyreChoice = { width: 'auto', wall: 'own', tread: null };

export interface Limit {
  mm: number;
  /** Whether the maker lists it as a limit, or only suggests it. */
  says: 'lists' | 'suggests';
}

/** The widths to pick from, in millimetres. */
const WIDTHS = [25, 28, 30, 32, 35, 38, 40, 45, 50, 55];
/** What a tyre is for. From this width on it is a gravel tyre, with knobs. */
export type TyreKind = 'road' | 'gravel';
const GRAVEL_FROM_MM = 38;
export const kindOf = (mm: number): TyreKind => (mm >= GRAVEL_FROM_MM ? 'gravel' : 'road');
/** How wide such tyres mostly are, for a wheel whose maker suggests none: as on the bikes in the catalogue. */
const USUAL_MM: Record<TyreKind, number> = { road: 30, gravel: 40 };
/** How far out a width read off a photo may be before it counts as another size. */
const READ_WITHIN_MM = 2;

/** The narrowest and widest tyre a wheel's maker gives for it, where it gives any. */
export function tyresFor(set: Wheelset): { from?: Limit; to?: Limit } {
  const listed = (mm: number | undefined): Limit | undefined => (mm ? { mm, says: 'lists' } : undefined);
  const best = set.tyreBestMm;
  // one suggested width is a favourite, and no limit
  const range = best && best.from.value < best.to.value ? best : undefined;
  const suggested = (mm: number | undefined): Limit | undefined =>
    mm ? { mm, says: 'suggests' } : undefined;
  const from = listed(set.tyreMinMm?.value) ?? suggested(range?.from.value);
  return {
    from,
    // where a narrowest is listed and no widest, the maker leaves the widest to the frame
    to: listed(set.tyreMaxMm?.value) ?? (set.tyreMinMm ? undefined : suggested(range?.to.value)),
  };
}

/** The end of its maker's sizes that a wheel is on, where the tyres on the bike are outside them. */
export interface Need extends Limit {
  end: 'narrowest' | 'widest';
}
export function needed(set: Wheelset, own: OwnTyre): Need | null {
  const { from, to } = tyresFor(set);
  const slack = own.given ? 0 : READ_WITHIN_MM;
  if (from && own.mm < from.mm - slack) return { ...from, end: 'narrowest' };
  if (to && own.mm > to.mm + slack) return { ...to, end: 'widest' };
  return null;
}

/** Whether a wheel is to be shown on that size unasked: not for a widest that is only suggested. */
const insists = (need: Need | null): need is Need =>
  need !== null && (need.end === 'narrowest' || need.says === 'lists');

/**
 * How wide a tyre a wheel brings, where the ones on the bike are for the other kind of riding: the one its
 * maker suggests, or the usual width as far as its maker's sizes go. Null where the bike's own will do.
 */
export function brought(set: Wheelset, own: OwnTyre): number | null {
  if (set.use === 'both' || set.use === kindOf(own.mm)) return null;
  const [least, most] = set.tyreBestMm
    ? [set.tyreBestMm.from.value, set.tyreBestMm.to.value]
    : [set.tyreMinMm?.value ?? 0, set.tyreMaxMm?.value ?? Infinity];
  return Math.min(most, Math.max(least, USUAL_MM[set.use]));
}

/** The width a wheel would be shown on if nobody picks one, whether or not it can be drawn on this photo. */
function wanted(set: Wheelset | null, own: OwnTyre): number {
  if (!set) return own.mm;
  const need = needed(set, own);
  return brought(set, own) ?? (insists(need) ? need.mm : own.mm);
}

/** The width to draw, or null for the tyres in the photo as they are. */
export function drawnWidth(set: Wheelset | null, own: OwnTyre, pick: TyrePick): number | null {
  if (pick === 'own') return null;
  const mm = pick === 'auto' ? wanted(set, own) : pick;
  if (own.onlyWider && mm < own.mm) return null;
  return mm === own.mm && (own.given || pick === 'auto') ? null : mm;
}

/** The widths to offer: the rider's own first, and the one a wheel needs among the rest. */
export function widthsFor(own: OwnTyre, drawn: number | null): ('own' | number)[] {
  const all = new Set(own.onlyWider ? WIDTHS.filter((mm) => mm >= own.mm + 1) : WIDTHS);
  if (own.given) all.delete(own.mm);
  if (drawn !== null) all.add(drawn);
  return ['own', ...[...all].sort((p, q) => p - q)];
}

/**
 * The side walls to offer: the photo's own, those that would change at least one of its tyres, and
 * the ones picked, which may have been picked before the tyres were made out.
 *
 * @param tyres what was made out of each tyre, or nothing where a tyre was not or has not been yet
 */
export function wallsFor(
  tyres: readonly ({ tanWalls: boolean } | null | undefined)[],
  picked: SideWall,
): SideWall[] {
  const read = tyres.flatMap((t) => (t ? [t.tanWalls] : []));
  const offered: Record<SideWall, boolean> = {
    own: true,
    black: read.includes(true),
    tan: read.includes(false) || !read.length,
  };
  return (['own', 'black', 'tan'] as const).filter((wall) => offered[wall] || wall === picked);
}

/** The tread that goes with a width: the photo's own, unless a road tyre gives way to a gravel one or back. */
export function treadFor(ownMm: number, drawn: number | null): Tread {
  if (drawn === null || kindOf(drawn) === kindOf(ownMm)) return 'own';
  return kindOf(drawn) === 'gravel' ? 'knobs' : 'slick';
}

/** The tyres as they are drawn with a wheel on: how wide, or null for the photo's own, and which tread. */
export function shownOn(
  set: Wheelset | null,
  own: OwnTyre,
  choice: TyreChoice,
): { mm: number | null; tread: Tread } {
  const width = drawnWidth(set, own, choice.width);
  return { mm: width, tread: choice.tread ?? treadFor(own.mm, width) };
}

/**
 * What is left of the rider's choice when another wheel goes on: all of it, unless the width picked by
 * hand is one this wheel will not take. Then the wheel brings its own again.
 */
export function carriedOver(choice: TyreChoice, set: Wheelset | null, own: OwnTyre | null): TyreChoice {
  if (choice.width === 'auto' || !set || !own) return choice;
  const picked = choice.width === 'own' ? own : { mm: choice.width, given: true };
  return insists(needed(set, picked)) ? { ...choice, width: 'auto', tread: null } : choice;
}

/** What a wheel's card says of tyres: which it brings, if not the rider's, and if that is over the frame's widest. */
export function tagOf(
  set: Wheelset,
  own: OwnTyre,
  widestMm: number | undefined,
): { text: string; flag: boolean } | null {
  const { from } = tyresFor(set);
  const need = needed(set, own);
  const over = widestMm !== undefined && from !== undefined && from.mm > widestMm;
  if (over) return { text: `${from.mm}+ tyre`, flag: true };
  if (insists(need))
    return { text: need.end === 'narrowest' ? `${need.mm}+ tyre` : `to ${need.mm} tyre`, flag: false };
  const brings = drawnWidth(set, own, 'auto');
  return brings === null ? null : { text: `${brings} tyre`, flag: false };
}

/** The tyres shown, in a few words, or nothing for the ones in the photo as they are. */
export function tyreWords(drawn: number | null, choice: TyreChoice): string | null {
  const words = [
    drawn !== null && mm(drawn),
    choice.wall !== 'own' && `${choice.wall}-wall`,
    choice.tread === 'slick' && 'slick',
    choice.tread === 'knobs' && 'knobbly',
  ].filter(Boolean);
  return words.length ? `${words.join(' ')} tyres` : null;
}

/** A width in words, without a string of decimals. */
const mm = (v: number) => `${Math.round(v * 10) / 10} mm`;

/** Something said about the tyres: in full, and short enough to stand under a wheel's own numbers. */
export interface Said {
  text: string;
  brief: string;
  /** Whether it is a conflict between published numbers. */
  flag: boolean;
}
export interface TyreReport {
  /** Which tyres the wheel is shown on, when that has to be said. */
  shown?: Said;
  /** What is published of the frame, beside the tyre shown. */
  frame?: Said;
  /** Whether naming the bike would say more: a wider tyre is shown, and nothing is known of the frame. */
  ask: boolean;
}

/** What the published numbers say about the tyres shown. Never that they fit. */
export function reportOf({
  set,
  bike,
  own,
  pick,
  widestMm,
}: {
  set: Wheelset | null;
  bike: Bike | null;
  own: OwnTyre;
  pick: TyrePick;
  /** The frame's widest tyre as the rider gives it, for a bike that is not named. */
  widestMm?: number;
}): TyreReport {
  const drawn = drawnWidth(set, own, pick);
  const now: OwnTyre = drawn === null ? own : { mm: drawn, given: true };
  const report: TyreReport = { ask: false };

  const need = set && needed(set, own);
  const outside = set && needed(set, now);
  const brings = pick === 'auto' && set ? brought(set, own) : null;
  const onOwn = own.given
    ? `On your own ${mm(own.mm)} tyres`
    : `On your own tyres, about ${Math.round(own.mm)} mm`;
  if (set && brings !== null && drawn === null) {
    // it brings a narrower one, and only wider ones can be drawn over the tyres in this photo
    const { maker, use } = set;
    const most = outside ? ` ${maker} ${outside.says} ${mm(outside.mm)} as the ${outside.end} for it.` : '';
    report.shown = {
      text: `${onOwn}: a ${use} tyre cannot be drawn on a photo from this angle. One taken from the side shows it.${most}`,
      brief: `On your tyres. A side-on photo shows ${use} ones.`,
      flag: false,
    };
  } else if (outside) {
    const { maker } = set;
    const on = drawn !== null ? `Shown on ${mm(drawn)} tyres` : onOwn;
    report.shown = {
      text: `${on}. ${maker} ${outside.says} ${mm(outside.mm)} as the ${outside.end} for it.`,
      brief: `On ${mm(Math.round(now.mm))} tyres. ${maker} ${outside.says} ${mm(outside.mm)} at ${outside.end === 'widest' ? 'most' : 'least'}.`,
      flag: outside.says === 'lists',
    };
  } else if (set && drawn !== null) {
    const { maker, tyreBestMm: best } = set;
    const isEnd = need !== null && drawn === need.mm;
    const suggested = brings !== null && best;
    const why = isEnd ? `, the ${need.end} ${maker} ${need.says}` : suggested ? `, as ${maker} suggests` : '';
    const kind = brings !== null && !isEnd ? `${set.use} ` : '';
    report.shown = {
      text: `Shown on ${mm(drawn)} ${kind}tyres${why && `${why} for it`}.`,
      brief: `On ${mm(drawn)} ${kind}tyres${why}.`,
      flag: false,
    };
  } else if (drawn !== null) {
    report.shown = {
      text: `Shown on ${mm(drawn)} tyres.`,
      brief: `On ${mm(drawn)} tyres.`,
      flag: false,
    };
  }

  // Only a tyre wider than the one on the bike now raises the question of room in the frame.
  if (drawn === null || drawn <= own.mm) return report;
  const widest = bike?.tyreMaxMm.value ?? widestMm;
  if (widest === undefined) return { ...report, ask: true };
  const says = bike
    ? `${bike.maker} lists ${mm(widest)} as the ${bike.name}’s widest`
    : `You gave ${mm(widest)} as your frame’s widest`;
  const over = drawn - widest;
  const rim = Math.max(set?.front.externalMm?.value ?? 0, set?.rear.externalMm?.value ?? 0);
  const alone = rim > widest ? ` The rim alone is ${mm(rim)} wide.` : '';
  return {
    ...report,
    frame: {
      text: over > 0 ? `${says}: ${mm(over)} less.${alone}` : `${says}.`,
      brief: bike ? `${bike.maker} lists ${mm(widest)} at most.` : `Your frame’s widest: ${mm(widest)}.`,
      flag: over > 0,
    },
  };
}
