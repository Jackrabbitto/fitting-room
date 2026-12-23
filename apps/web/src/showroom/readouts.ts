import { BIKES, type How, type Sourced } from '@fitting-room/catalogue';
import { barMove, frameSkeleton } from '@fitting-room/core';
import { bottleFit } from './parts/extras.ts';
import {
  UCI_LIMIT,
  cockpitOf,
  frameOf,
  gearingOf,
  groupsetOf,
  sizeOf,
  startingSpec,
  wheelsetOf,
  type BikeSpec,
} from './spec.ts';

/*
 * The numbers shown beside the bike. Each is worked out from the spec, never read off the
 * picture, and each says what it is: a measurement, or a preview of one.
 */

const signed = (mm: number) => {
  const r = Math.round(mm);
  return r === 0 ? '0' : (r > 0 ? '+' : '\u2212') + Math.abs(r);
};

/** Wheelbase of the frame shown, in millimetres. */
export function wheelbase(spec: BikeSpec): number {
  return Math.round(frameSkeleton(sizeOf(spec).geometry).wheelbaseMm);
}

/**
 * How far the bar has moved from where this size starts: forward and up, in millimetres, signed
 * for display. A preview of where the hands go, not a bike fit.
 */
export function barChange(spec: BikeSpec): { reach: string; stack: string; moved: boolean } {
  const start = startingSpec(spec.size, spec.bike);
  const move = barMove(sizeOf(spec).geometry, cockpitOf(start), cockpitOf(spec));
  return {
    reach: signed(move.x),
    stack: signed(move.y),
    moved: Math.round(move.x) !== 0 || Math.round(move.y) !== 0,
  };
}

/** How much seatpost shows above the frame, in millimetres. */
export function postShowing(spec: BikeSpec): number {
  return Math.round(spec.saddleHeightMm - 50 - sizeOf(spec).geometry.seatTubeMm);
}

/**
 * Whether the UCI's road-race rim limit has anything to say about this bike: it does not, on a
 * gravel frame or a wheelset sold for gravel.
 */
export function uciApplies(spec: BikeSpec): boolean {
  return frameOf(spec).family !== 'gravel' && wheelsetOf(spec)?.use !== 'gravel';
}

/** Whether a rim is deeper than the UCI allows in road races, where that limit applies. */
export function overUci(spec: BikeSpec, wheel: 'rear' | 'front'): boolean {
  return uciApplies(spec) && spec.rimDepthMm[wheel] > UCI_LIMIT;
}

/** Whether either rim is deeper than the UCI allows in road races. */
export function overUciLimit(spec: BikeSpec): boolean {
  return overUci(spec, 'rear') || overUci(spec, 'front');
}

export interface Report {
  text: string;
  /** True when the numbers show a conflict. */
  flag: boolean;
}

/**
 * What the side view shows about the bottles. It can show an overlap, or none; it cannot show
 * that a bottle fits, because clearance across the bike is not in a side view.
 */
export function bottleReport(spec: BikeSpec): Report | null {
  if (spec.cages === 0) return null;
  const fit = bottleFit(frameSkeleton(sizeOf(spec).geometry), spec);
  const between = fit.betweenBottlesMm;
  const under = fit.underTopTubeMm ?? 0;
  if (between !== undefined && between < 0) {
    return { text: `In the side view the two bottles overlap by ${Math.round(-between)} mm.`, flag: true };
  }
  if (under < 0) {
    return {
      text: `In the side view a bottle overlaps the top tube by ${Math.round(-under)} mm.`,
      flag: true,
    };
  }
  const parts = [`${Math.round(under)} mm under the top tube`];
  if (between !== undefined) parts.unshift(`${Math.round(between)} mm between bottles`);
  return { text: `Side view: ${parts.join(', ')}.`, flag: false };
}

/** The gears, as a rider says them: "52/36", "11–30", "2 × 12". */
export function gears(spec: BikeSpec): { rings: string; cassette: string; count: string } {
  const g = gearingOf(spec);
  return {
    rings: g.chainrings.join('/'),
    cassette: `${g.cassette[0]}\u2013${g.cassette[g.cassette.length - 1]}`,
    count: `${g.chainrings.length}\u00d7${g.cassette.length}`,
  };
}

/**
 * What published numbers say about the tyre fitted: a conflict with the rim maker's tyre sizes
 * or the frame maker's clearance, or none. With no named frame or wheelset nothing is published
 * to hold the tyre against, and nothing is said. It never says a tyre fits.
 */
export function tyreReport(spec: BikeSpec): Report | null {
  const tyre = spec.tyreWidthMm;
  const frame = frameOf(spec);
  const wheels = wheelsetOf(spec);
  const found: string[] = [];
  if (wheels?.tyreMinMm && tyre < wheels.tyreMinMm.value) {
    found.push(`${wheels.maker}’s narrowest tyre for this rim is ${wheels.tyreMinMm.value} mm`);
  }
  if (wheels?.tyreMaxMm && tyre > wheels.tyreMaxMm.value) {
    found.push(`${wheels.maker}’s widest tyre for this rim is ${wheels.tyreMaxMm.value} mm`);
  }
  if (frame.maker && frame.tyreMaxMm !== undefined && tyre > frame.tyreMaxMm) {
    found.push(`${frame.maker}’s widest tyre for this frame is ${frame.tyreMaxMm} mm`);
  }
  if (found.length) return { text: `${found.join(', and ')}. A ${tyre} is fitted.`, flag: true };
  const published = wheels?.tyreMinMm ?? wheels?.tyreMaxMm ?? (frame.maker ? frame.tyreMaxMm : undefined);
  if (published === undefined) return null;
  return { text: `Published tyre sizes show no conflict with a ${tyre} mm tyre.`, flag: false };
}

/** Numbers read from one page on one day. */
export interface SourcePage {
  /** The site, as a rider would say it: "enve.com". */
  host: string;
  url: string;
  /** The day it was read: "22 Dec 2026". */
  readOn: string;
  how: How;
  /** What was read there: "Stack 542 mm". */
  items: string[];
}

/** Where one named part's numbers came from. */
export interface SourceGroup {
  part: string;
  pages: SourcePage[];
  note?: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso: string) =>
  `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];

function group(part: string, read: [string, Sourced<unknown>][], note?: string): SourceGroup {
  const pages = new Map<string, SourcePage>();
  for (const [what, s] of read) {
    const key = `${s.source}|${s.readOn}|${s.how}`;
    const page = pages.get(key) ?? {
      host: host(s.source),
      url: s.source,
      readOn: day(s.readOn),
      how: s.how,
      items: [],
    };
    page.items.push(s.kind === 'derived' ? `${what} (worked out)` : what);
    pages.set(key, page);
  }
  return { part, pages: [...pages.values()], note };
}

/**
 * Where every published number on the bike shown was read, and when. Made-up parts have none:
 * the sample frame, a rim dialled by hand and the plain gears are not in this list.
 */
export function sourcesOf(spec: BikeSpec): SourceGroup[] {
  const out: SourceGroup[] = [];
  const bike = BIKES.find((b) => b.id === spec.bike);
  const row = bike?.sizes.find((s) => s.id === sizeOf(spec).id);
  if (bike && row) {
    const read: [string, Sourced<unknown>][] = [
      [`Stack ${row.stackMm.value} mm`, row.stackMm],
      [`Reach ${row.reachMm.value} mm`, row.reachMm],
      [`Head angle ${row.headAngleDeg.value}°`, row.headAngleDeg],
      [`Seat angle ${row.seatAngleDeg.value}°`, row.seatAngleDeg],
      [`Chainstay ${row.chainstayMm.value} mm`, row.chainstayMm],
      [`BB drop ${row.bbDropMm.value} mm`, row.bbDropMm],
      [`Fork offset ${row.forkOffsetMm.value} mm`, row.forkOffsetMm],
      [`Head tube ${row.headTubeMm.value} mm`, row.headTubeMm],
      [`Seat tube ${row.seatTubeMm.value} mm`, row.seatTubeMm],
      [`Wheelbase ${row.wheelbaseMm.value} mm`, row.wheelbaseMm],
      [`Widest tyre ${bike.tyreMaxMm.value} mm`, bike.tyreMaxMm],
    ];
    if (bike.onePieceCockpit) read.push(['Sold with a one-piece bar and stem', bike.onePieceCockpit]);
    out.push(group(`${bike.maker} ${bike.name}, size ${row.id}`, read, bike.note));
  }
  const wheels = wheelsetOf(spec);
  if (wheels) {
    const { front, rear } = wheels;
    const pair = (
      name: string,
      f: Sourced<number>,
      r: Sourced<number>,
      unit: string,
    ): [string, Sourced<unknown>][] =>
      f.value === r.value && f.source === r.source
        ? [[`${name} ${f.value}${unit}`, f]]
        : [
            [`${name} ${f.value}${unit} front`, f],
            [`${name} ${r.value}${unit} rear`, r],
          ];
    const read: [string, Sourced<unknown>][] = [
      ...pair('Rim depth', front.depthMm, rear.depthMm, ' mm'),
      ...pair('Inner width', front.internalMm, rear.internalMm, ' mm'),
      ...pair('Outer width', front.externalMm, rear.externalMm, ' mm'),
      ...pair('Spokes', front.spokes, rear.spokes, ''),
    ];
    if (wheels.weightG) read.push([`Pair ${wheels.weightG.value} g`, wheels.weightG]);
    if (wheels.hookless) read.push([wheels.hookless.value ? 'Hookless rim' : 'Hooked rim', wheels.hookless]);
    if (wheels.tyreMinMm) read.push([`Narrowest tyre ${wheels.tyreMinMm.value} mm`, wheels.tyreMinMm]);
    if (wheels.tyreMaxMm) read.push([`Widest tyre ${wheels.tyreMaxMm.value} mm`, wheels.tyreMaxMm]);
    out.push(group(`${wheels.maker} ${wheels.name}`, read, wheels.note));
  }
  const set = groupsetOf(spec);
  if (set) {
    const rings = set.chainrings[spec.chainrings] ?? set.chainrings[set.startOn.chainrings];
    const cogs = set.cassettes[spec.cassette] ?? set.cassettes[set.startOn.cassette];
    out.push(
      group(
        `${set.maker} ${set.name}`,
        [
          [`Chainrings ${rings.value.join('/')}`, rings],
          [`Cassette ${cogs.value.join('-')}`, cogs],
        ],
        set.note,
      ),
    );
  }
  return out;
}
