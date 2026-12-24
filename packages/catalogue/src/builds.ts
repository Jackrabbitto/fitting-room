import { claimed, type Reading, type Sourced } from './sourced.ts';

/*
 * Bikes as their makers sell and picture them: the wheels and the tyres each comes on. This is what a bike
 * chosen from the list starts with, and what any other wheel on it is compared with.
 *
 * Read on 24 December 2026 from the makers' own pages. Cervélo's could not be opened: its line is a search
 * extract of the page named, and provisional.
 */

export interface Build {
  /** The bike, by its id among the bikes. */
  bike: string;
  /** What the maker calls it as sold. */
  name: string;
  /** Its wheels, by their id among the wheelsets, and the words the maker has for them. */
  wheels: string;
  listed: Sourced<string>;
  /** Its tyres: how wide, and what they are. */
  tyreMm: { front: Sourced<number>; rear: Sourced<number> };
  tyres: Sourced<string>;
  /** What the page left open, and how it was settled. */
  note?: string;
}

const read = (source: string): Reading => ({ source, readOn: '2026-12-24', how: 'page' });

/** @param tyre how wide it is: in front, then behind, where the two differ */
function build(
  bike: string,
  name: string,
  from: Reading,
  [wheels, listed]: [id: string, words: string],
  [tyre, tyres]: [mm: number | [number, number], words: string],
): Build {
  const [front, rear] = typeof tyre === 'number' ? [tyre, tyre] : tyre;
  return {
    bike,
    name,
    wheels,
    listed: claimed(listed, undefined, from),
    tyreMm: { front: claimed(front, 'mm', from), rear: claimed(rear, 'mm', from) },
    tyres: claimed(tyres, undefined, from),
  };
}

export const BUILDS: readonly Build[] = [
  build(
    'cervelo-s5',
    'S5 Dura-Ace Di2',
    {
      source: 'https://www.cervelo.com/pages/product-support/s-5-2026',
      readOn: '2026-12-24',
      how: 'extract',
    },
    ['reserve-57-64', 'Reserve 57TA, Reserve 64TA, DT Swiss 180'],
    [29, 'Vittoria Corsa Pro TLR G2.0 700x29c'],
  ),
  {
    ...build(
      'canyon-aeroad-cfr',
      'Aeroad CFR AXS',
      read('https://www.canyon.com/en-us/road-bikes/aero-bikes/aeroad/cfr/aeroad-cfr-axs/4478.html'),
      ['dt-swiss-arc-1100-dicut-55', 'DT Swiss ARC 1100 DICUT db 55'],
      [[26, 28], 'Continental Aero 111, 26 mm; Grand Prix 5000 S TR, 28 mm'],
    ),
    note: 'Canyon’s page lists the two tyres and not which is in front: their names were read off its picture.',
  },
  build(
    'canyon-grail-cfr',
    'Grail CFR AXS',
    read('https://www.canyon.com/en-us/gravel-bikes/race/grail/cfr/grail-cfr-axs/4510.html'),
    ['dt-swiss-grc-1100-dicut-50', 'DT Swiss GRC 1100 50'],
    [45, 'Schwalbe G-One RS Pro, 45 mm'],
  ),
  build(
    'specialized-tarmac-sl9',
    'S-Works Tarmac SL9, SRAM Red AXS',
    read('https://www.specialized.com/us/en/s-works-tarmac-sl9-sram-red-axs/p/4293533'),
    ['roval-rapide-clx-iii', 'Roval Rapide CLX III'],
    [30, 'Cotton TLR, 700x30'],
  ),
  build(
    'specialized-tarmac-sl8',
    'S-Works Tarmac SL8, SRAM Red AXS',
    read('https://www.specialized.com/us/en/s-works-tarmac-sl8-sram-red-axs/p/4221554'),
    ['roval-rapide-clx-iii', 'Roval Rapide CLX III'],
    [28, 'S-Works Turbo TLR Race Tire, 700x28c'],
  ),
  build(
    'specialized-crux-5',
    'S-Works Crux 5, SRAM Red XPLR',
    read('https://www.specialized.com/us/en/s-works-crux-5-sram-red-xplr/p/4294828'),
    ['roval-terra-aero-clx', 'Roval Terra Aero CLX'],
    [45, 'Pathfinder 700x45'],
  ),
];
