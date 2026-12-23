import { claimed, derived, type Reading, type Sourced } from './sourced.ts';

/*
 * Bikes: frames as their makers' geometry charts give them. The showroom draws a generic frame
 * on these numbers. The tube shapes are this app's, never the maker's.
 *
 * Read on 22 December 2026 from search extracts of the makers' pages, because those pages could
 * not be opened from the build session. Each chart was read twice and the reads agreed, but they
 * are provisional until read again from the pages themselves. The widest tyres were read from the
 * makers' own pages on 23 December.
 */

/** One size's row of a geometry chart. Lengths in millimetres, angles in degrees. */
export interface BikeSize {
  /** The size as the maker names it: "54", "M". */
  id: string;
  stackMm: Sourced<number>;
  reachMm: Sourced<number>;
  headAngleDeg: Sourced<number>;
  seatAngleDeg: Sourced<number>;
  chainstayMm: Sourced<number>;
  bbDropMm: Sourced<number>;
  /** Fork offset, or rake. Worked out from the wheelbase where the maker prints none. */
  forkOffsetMm: Sourced<number>;
  headTubeMm: Sourced<number>;
  seatTubeMm: Sourced<number>;
  /** The maker's wheelbase. The drawing's own wheelbase is checked against it. */
  wheelbaseMm: Sourced<number>;
}

/** The kind of frame a bike is drawn as: one of this app's own generic frames. */
export type FrameFamily = 'aero' | 'all-round' | 'gravel';

export interface Bike {
  id: string;
  maker: string;
  name: string;
  family: FrameFamily;
  sizes: BikeSize[];
  /** The widest tyre the maker says the frame takes. */
  tyreMaxMm: Sourced<number>;
  /** Whether the maker sells it with a bar and stem moulded as one. */
  onePieceCockpit?: Sourced<boolean>;
  /** Something a rider should know about this entry. */
  note?: string;
}

const READ_ON = '2026-12-22';
const page = (source: string): Reading => ({ source, readOn: READ_ON, how: 'extract' });
/** A maker's own page, opened and read. */
const read = (source: string): Reading => ({ source, readOn: '2026-12-23', how: 'page' });

/** What a chart must give for a wheelbase to follow from it, or a fork offset from its wheelbase. */
interface Layout {
  stackMm: number;
  reachMm: number;
  headAngleDeg: number;
  chainstayMm: number;
  bbDropMm: number;
  wheelbaseMm: number;
}

/**
 * Fork offset, for a chart that prints none: the one value that gives the chart's own wheelbase
 * from its stack, reach, head angle, chainstay and bottom-bracket drop. To a tenth of a
 * millimetre. It is worked out, not the maker's, and is labelled so wherever it is shown.
 */
export function forkOffsetFromWheelbase(row: Layout): number {
  const head = (row.headAngleDeg * Math.PI) / 180;
  const rearCentre = Math.sqrt(row.chainstayMm ** 2 - row.bbDropMm ** 2);
  const frontCentre = row.wheelbaseMm - rearCentre;
  const offset = (frontCentre - row.reachMm - (row.stackMm - row.bbDropMm) / Math.tan(head)) * Math.sin(head);
  return Math.round(offset * 10) / 10;
}

/** A chart row as printed, in this order. A fork offset the chart does not print is null. */
type Row = [
  size: string,
  stack: number,
  reach: number,
  headAngle: number,
  seatAngle: number,
  chainstay: number,
  bbDrop: number,
  forkOffset: number | null,
  headTube: number,
  seatTube: number,
  wheelbase: number,
];

function chart(from: Reading, rows: Row[]): BikeSize[] {
  return rows.map(
    ([
      id,
      stackMm,
      reachMm,
      headAngleDeg,
      seatAngleDeg,
      chainstayMm,
      bbDropMm,
      offset,
      headTube,
      seatTube,
      wheelbaseMm,
    ]) => ({
      id,
      stackMm: claimed(stackMm, 'mm', from),
      reachMm: claimed(reachMm, 'mm', from),
      headAngleDeg: claimed(headAngleDeg, 'deg', from),
      seatAngleDeg: claimed(seatAngleDeg, 'deg', from),
      chainstayMm: claimed(chainstayMm, 'mm', from),
      bbDropMm: claimed(bbDropMm, 'mm', from),
      forkOffsetMm:
        offset === null
          ? derived(
              forkOffsetFromWheelbase({ stackMm, reachMm, headAngleDeg, chainstayMm, bbDropMm, wheelbaseMm }),
              'mm',
              from,
            )
          : claimed(offset, 'mm', from),
      headTubeMm: claimed(headTube, 'mm', from),
      seatTubeMm: claimed(seatTube, 'mm', from),
      wheelbaseMm: claimed(wheelbaseMm, 'mm', from),
    }),
  );
}

const S5 = page('https://www.cervelo.com/products/s5-frameset-2027');
const AEROAD = page('https://www.canyon.com/en-us/road-bikes/aero-bikes/aeroad/cfr/aeroad-cfr-axs/4478.html');
const GRAIL = page('https://www.canyon.com/en-us/gravel-bikes/race/grail/cfr/grail-cfr-axs/4510.html');
const TARMAC_SL8 = page('https://www.specialized.com/us/en/s-works-tarmac-sl8-sram-red-axs/p/4221554');
const TARMAC_SL9 = page(
  'https://www.specialized.com/us/en/s-works-tarmac-sl9-frameset-fact-12r-carbon/p/4293537',
);
const CRUX_5 = page('https://www.specialized.com/us/en/s-works-crux-5-ltd-built-for-legends/p/4294839');

export const BIKES: readonly Bike[] = [
  {
    id: 'cervelo-s5',
    maker: 'Cervélo',
    name: 'S5',
    family: 'aero',
    sizes: chart(S5, [
      ['48', 496, 367, 71, 73, 405, 74.5, 58.5, 64, 438, 973],
      ['51', 519, 376, 72, 73, 405, 74.5, 52.5, 82, 459, 974],
      ['54', 542, 384, 73, 73, 405, 72, 46.5, 104, 480, 975],
      ['56', 565, 392, 73.5, 73, 405, 72, 43.5, 125, 502, 982],
      ['58', 588, 401, 73.5, 73, 405, 69.5, 43.5, 152, 523, 999],
      ['61', 608, 409, 73.5, 73, 405, 69.5, 43.5, 173, 542, 1013],
    ]),
    tyreMaxMm: claimed(34, 'mm', read('https://www.cervelo.com/collections/s5')),
    onePieceCockpit: claimed(true, undefined, S5),
    note: 'Cervélo gives 34 mm as a tyre measures once fitted, front and rear, and says it may vary with the tyre and the rim.',
  },
  {
    id: 'canyon-aeroad-cfr',
    maker: 'Canyon',
    name: 'Aeroad CFR',
    family: 'aero',
    sizes: chart(AEROAD, [
      ['2XS', 498, 372, 70, 73.5, 410, 70, null, 88, 432, 975],
      ['XS', 520, 378, 71.2, 73.5, 410, 70, null, 107, 462, 979],
      ['S', 539, 390, 72.8, 73.5, 410, 70, null, 121, 492, 982],
      ['M', 560, 393, 73.25, 73.5, 410, 70, null, 142, 522, 988],
      ['L', 580, 401, 73.3, 73.5, 413, 70, null, 162, 552, 1003],
      ['XL', 606, 419, 73.5, 73.5, 415, 70, null, 188, 582, 1029],
      ['2XL', 624, 429, 73.8, 73.5, 415, 70, null, 206, 612, 1042],
    ]),
    tyreMaxMm: claimed(
      32,
      'mm',
      read('https://www.canyon.com/en-us/road-bikes/aero-bikes/aeroad/cfr/aeroad-cfr-axs/4478.html'),
    ),
    note: 'Canyon prints no fork offset, so it is worked out from the chart’s wheelbase. It gives 32 mm as the frame’s widest tyre and 35 as the fork’s: the frame’s is used.',
  },
  {
    id: 'specialized-tarmac-sl9',
    maker: 'Specialized',
    name: 'S-Works Tarmac SL9',
    family: 'all-round',
    sizes: chart(TARMAC_SL9, [
      ['44', 501, 366, 70.5, 75.5, 410, 74, 47, 99, 433, 970],
      ['49', 514, 375, 71.75, 75.5, 410, 74, 47, 109, 445, 973],
      ['52', 527, 380, 72.5, 74, 410, 74, 47, 120, 456, 975],
      ['54', 544, 384, 72.5, 74, 410, 72, 47, 140, 473, 986],
      ['56', 565, 395, 73.5, 73.5, 410, 72, 44, 157, 494, 991],
      ['58', 591, 402, 73.5, 73.5, 410, 72, 44, 184, 515, 1006],
      ['61', 612, 408, 74, 73, 410, 72, 44, 204, 545, 1013],
    ]),
    tyreMaxMm: claimed(
      32,
      'mm',
      read('https://www.specialized.com/az/en/shop/bikes/road-bikes/performance-road-bikes/tarmac'),
    ),
    onePieceCockpit: claimed(
      true,
      undefined,
      page('https://www.specialized.com/us/en/s-works-tarmac-sl9-sram-red-axs/p/4293533'),
    ),
    note: 'The widest tyre is from the filter on Specialized’s Tarmac page: the SL9’s own page gives none.',
  },
  {
    id: 'specialized-tarmac-sl8',
    maker: 'Specialized',
    name: 'S-Works Tarmac SL8',
    family: 'all-round',
    sizes: chart(TARMAC_SL8, [
      ['44', 501, 366, 70.5, 75.5, 410, 74, 47, 99, 433, 970],
      ['49', 514, 375, 71.75, 75.5, 410, 74, 47, 109, 445, 973],
      ['52', 527, 380, 72.5, 74, 410, 74, 47, 120, 456, 975],
      ['54', 544, 384, 73, 74, 410, 72, 44, 137, 473, 978],
      ['56', 565, 395, 73.5, 73.5, 410, 72, 44, 157, 494, 991],
      ['58', 591, 402, 73.5, 73.5, 410, 72, 44, 184, 515, 1006],
      ['61', 612, 408, 74, 73, 410, 72, 44, 204, 545, 1013],
    ]),
    tyreMaxMm: claimed(
      32,
      'mm',
      read('https://www.specialized.com/us/en/s-works-tarmac-sl8-frameset-fact-12r-carbon/p/216956'),
    ),
    onePieceCockpit: claimed(
      true,
      undefined,
      page('https://www.specialized.com/us/en/s-works-tarmac-sl8-sram-red-etap-axs/p/216959'),
    ),
    note: 'The SL9 replaced it in June 2026.',
  },
  {
    id: 'specialized-crux-5',
    maker: 'Specialized',
    name: 'S-Works Crux 5',
    family: 'gravel',
    sizes: chart(CRUX_5, [
      ['49', 530, 375, 70.5, 75.5, 425, 80, 51, 95, 445, 1008],
      ['52', 547, 382, 70.75, 74.5, 425, 80, 51, 110, 456, 1016],
      ['54', 560, 388, 71, 74.5, 425, 78, 51, 125, 473, 1026],
      ['56', 578, 400, 71.5, 74, 425, 78, 51, 142, 497, 1039],
      ['58', 598, 412, 71.5, 74, 425, 78, 51, 163, 515, 1057],
      ['61', 621, 425, 71.5, 74, 425, 78, 51, 188, 545, 1078],
    ]),
    tyreMaxMm: claimed(
      55,
      'mm',
      read('https://www.specialized.com/us/en/s-works-crux-5-sram-red-xplr/p/4294828'),
    ),
    onePieceCockpit: claimed(
      true,
      undefined,
      page('https://www.specialized.com/us/en/s-works-crux-5-sram-red-xplr/p/4294828'),
    ),
    note: 'On size 49 the chart’s wheelbase is 2 mm longer than its other numbers give.',
  },
  {
    id: 'canyon-grail-cfr',
    maker: 'Canyon',
    name: 'Grail CFR',
    family: 'gravel',
    sizes: chart(GRAIL, [
      ['2XS', 525, 372, 68.5, 74.1, 435, 75, null, 98, 432, 1034],
      ['XS', 537, 385, 70, 73.6, 435, 75, null, 103, 462, 1037],
      ['S', 558, 394, 71.5, 73.9, 435, 75, null, 120, 492, 1039],
      ['M', 575, 411, 71.5, 73.8, 435, 75, null, 138, 522, 1062],
      ['L', 598, 427, 71.5, 73.8, 435, 75, null, 162, 552, 1085],
      ['XL', 618, 435, 71.8, 73.8, 435, 75, null, 182, 582, 1097],
      ['2XL', 640, 454, 71.8, 73.8, 435, 75, null, 205, 612, 1123],
    ]),
    tyreMaxMm: claimed(
      57,
      'mm',
      read('https://www.canyon.com/en-us/gravel-bikes/race/grail/cfr/grail-cfr-axs/4510.html'),
    ),
    note: 'Canyon prints no fork offset, so it is worked out from the chart’s wheelbase.',
  },
];
