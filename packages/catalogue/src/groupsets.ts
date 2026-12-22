import { claimed, type Reading, type Sourced } from './sourced.ts';

/*
 * Groupsets: the gears a bike can be shown with. Tooth counts are the makers' published ones.
 *
 * Read on 22 December 2026 from search extracts of the makers' pages, because those pages could
 * not be opened from the build session. They are provisional until read again from the pages.
 */

export interface Groupset {
  id: string;
  maker: string;
  name: string;
  /** Sprockets on the cassette. */
  speeds: number;
  /** Chainrings the maker lists, by teeth, largest first: pairs, or single rings. */
  chainrings: Sourced<number[]>[];
  /** Cassettes the maker lists, each as its sprockets by teeth, smallest first. */
  cassettes: Sourced<number[]>[];
  /** Which of each the showroom starts on. */
  startOn: { chainrings: number; cassette: number };
  /** Something a rider should know that the picture does not show. */
  note?: string;
}

const READ_ON = '2026-12-22';
const from = (source: string): Reading => ({ source, readOn: READ_ON, how: 'extract' });
const teeth = (values: number[], source: string) => claimed(values, undefined, from(source));

const DURA_ACE_CRANK = 'https://bike.shimano.com/en-US/product/component/dura-ace-r9200/FC-R9200.html';
const DURA_ACE_CASSETTE = 'https://bike.shimano.com/en-US/product/component/dura-ace-r9200/CS-R9200-12.html';
const SUPER_RECORD_CRANK = 'https://www.campagnolo.com/ee-en/super-record-13-crankset/CFCSUPERRECORD13.html';
const SUPER_RECORD_CASSETTE =
  'https://www.campagnolo.com/us-en/super-record-13-sprockets/CCSSUPERRECORD13.html';
const RED_CRANK = 'https://www.sram.com/en/sram/models/fc-red-e1';
const RED_CASSETTE = 'https://www.sram.com/en/sram/models/cs-xg-1290-e1';
const RED_XPLR_CRANK = 'https://www.sram.com/en/service/models/fc-red-1w-e1';
const RED_XPLR_CASSETTE = 'https://www.sram.com/en/sram/models/cs-xg-1391-e1';

export const GROUPSETS: readonly Groupset[] = [
  {
    id: 'shimano-dura-ace-r9200',
    maker: 'Shimano',
    name: 'Dura-Ace R9200',
    speeds: 12,
    chainrings: [
      teeth([54, 40], DURA_ACE_CRANK),
      teeth([52, 36], DURA_ACE_CRANK),
      teeth([50, 34], DURA_ACE_CRANK),
    ],
    cassettes: [
      teeth([11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30], DURA_ACE_CASSETTE),
      teeth([11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34], DURA_ACE_CASSETTE),
    ],
    startOn: { chainrings: 1, cassette: 0 },
  },
  {
    id: 'campagnolo-super-record-13',
    maker: 'Campagnolo',
    name: 'Super Record 13',
    speeds: 13,
    chainrings: [
      teeth([55, 39], SUPER_RECORD_CRANK),
      teeth([54, 39], SUPER_RECORD_CRANK),
      teeth([53, 39], SUPER_RECORD_CRANK),
      teeth([52, 36], SUPER_RECORD_CRANK),
      teeth([50, 34], SUPER_RECORD_CRANK),
      teeth([48, 32], SUPER_RECORD_CRANK),
      teeth([45, 29], SUPER_RECORD_CRANK),
    ],
    cassettes: [
      teeth([10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 23, 26, 29], SUPER_RECORD_CASSETTE),
      teeth([10, 11, 12, 13, 14, 15, 16, 18, 20, 23, 26, 29, 33], SUPER_RECORD_CASSETTE),
      teeth([11, 12, 13, 14, 15, 16, 17, 18, 20, 23, 26, 29, 32], SUPER_RECORD_CASSETTE),
      teeth([11, 12, 13, 14, 15, 16, 18, 20, 23, 26, 29, 32, 36], SUPER_RECORD_CASSETTE),
    ],
    startOn: { chainrings: 3, cassette: 0 },
  },
  {
    id: 'sram-red-axs-e1',
    maker: 'SRAM',
    name: 'Red AXS',
    speeds: 12,
    chainrings: [teeth([50, 37], RED_CRANK), teeth([48, 35], RED_CRANK), teeth([46, 33], RED_CRANK)],
    cassettes: [
      teeth([10, 11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 28], RED_CASSETTE),
      teeth([10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30], RED_CASSETTE),
      teeth([10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 33], RED_CASSETTE),
      teeth([10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36], RED_CASSETTE),
    ],
    startOn: { chainrings: 0, cassette: 2 },
  },
  {
    id: 'sram-red-xplr-axs-e1',
    maker: 'SRAM',
    name: 'Red XPLR AXS',
    speeds: 13,
    chainrings: [
      teeth([46], RED_XPLR_CRANK),
      teeth([44], RED_XPLR_CRANK),
      teeth([42], RED_XPLR_CRANK),
      teeth([40], RED_XPLR_CRANK),
      teeth([38], RED_XPLR_CRANK),
    ],
    cassettes: [teeth([10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46], RED_XPLR_CASSETTE)],
    startOn: { chainrings: 2, cassette: 0 },
    note: 'One chainring and no front derailleur. Its rear derailleur bolts straight to the frame, which has to be made for it.',
  },
];
