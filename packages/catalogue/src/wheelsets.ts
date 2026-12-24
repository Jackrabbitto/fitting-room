import { claimed, derived, type Reading, type Sourced } from './sourced.ts';

/*
 * Wheelsets: the rims a bike can be shown on. Depths, widths, weights and tyre limits are the
 * makers' published ones; where a value was read from a shop's or a magazine's page instead of
 * the maker's, its source says so.
 *
 * The first ones were read on 22 December 2026 from search extracts of the pages named, because
 * those pages could not be opened then: they are provisional until read again from the pages. That
 * leaves a few outer widths and spoke counts. Everything else was read on 23 December 2026 from the
 * makers' own pages and manuals, but for the last three. Those are what some of the bikes in bikes.ts
 * are sold on, and there is no maker's picture of them by themselves yet: they can be on a bike, and are
 * not offered for one.
 */

/** One rim's numbers. A pair can differ front to rear. */
export interface RimNumbers {
  depthMm: Sourced<number>;
  /** Across the outside of the rim at its widest, where the maker gives it. */
  externalMm?: Sourced<number>;
  /** Between the bead hooks, or between the walls of a hookless rim, where the maker gives it. */
  internalMm?: Sourced<number>;
  spokes: Sourced<number>;
}

export interface Wheelset {
  id: string;
  maker: string;
  name: string;
  /** What the maker sells it for. */
  use: 'road' | 'gravel' | 'both';
  front: RimNumbers;
  rear: RimNumbers;
  /** The pair's weight, where the maker gives one. */
  weightG?: Sourced<number>;
  /** Whether the rim is hookless, where that was read. */
  hookless?: Sourced<boolean>;
  /** The narrowest and widest tyres the maker lists for the rim, where it lists them. */
  tyreMinMm?: Sourced<number>;
  tyreMaxMm?: Sourced<number>;
  /** The tyres the maker suggests for the rim, from and to: one width twice where it names one. */
  tyreBestMm?: { from: Sourced<number>; to: Sourced<number> };
  /**
   * How the name is set on the rim in the showroom: this app's own lettering. It is never the
   * maker's artwork. The count follows the maker's decals where that was read.
   */
  lettering: { text: string; repeats: number; ink: 'light' | 'dark' };
  /** Where the sources disagree, or what could not be read. */
  note?: string;
}

const READ_ON = '2026-12-22';
/** A maker's own page, opened and read. */
const read = (source: string): Reading => ({ source, readOn: '2026-12-23', how: 'page' });
const page = (source: string): Reading => ({ source, readOn: READ_ON, how: 'extract' });
/** Where a number was read: an address by itself is a search extract of that page. */
type From = string | Reading;
const reading = (from: From): Reading => (typeof from === 'string' ? page(from) : from);
const mm = (value: number, from: From) => claimed(value, 'mm', reading(from));
const count = (value: number, from: From) => claimed(value, 'count', reading(from));

/** A pair of rims from one row of numbers each: [front, rear, where it was read]. */
function rims(
  depth: [number, number, From],
  internal: [number, number, From],
  external: [number, number, From],
  spokes: [number, number, From],
): { front: RimNumbers; rear: RimNumbers } {
  return {
    front: {
      depthMm: mm(depth[0], depth[2]),
      internalMm: mm(internal[0], internal[2]),
      externalMm: mm(external[0], external[2]),
      spokes: count(spokes[0], spokes[2]),
    },
    rear: {
      depthMm: mm(depth[1], depth[2]),
      internalMm: mm(internal[1], internal[2]),
      externalMm: mm(external[1], external[2]),
      spokes: count(spokes[1], spokes[2]),
    },
  };
}

/** A pair whose numbers were read from the maker's own pages: front, then rear. */
function pair(
  numbers: {
    depth: [number, number];
    internal?: [number, number];
    external?: [number, number];
    spokes: [number, number];
  },
  /** The page, and any other the maker gives one of the numbers on. */
  source: string,
  others: { depth?: string; internal?: string; external?: string; spokes?: string } = {},
): { front: RimNumbers; rear: RimNumbers } {
  const one = (i: 0 | 1): RimNumbers => ({
    depthMm: claimed(numbers.depth[i], 'mm', read(others.depth ?? source)),
    internalMm: numbers.internal && claimed(numbers.internal[i], 'mm', read(others.internal ?? source)),
    externalMm: numbers.external && claimed(numbers.external[i], 'mm', read(others.external ?? source)),
    spokes: claimed(numbers.spokes[i], 'count', read(others.spokes ?? source)),
  });
  return { front: one(0), rear: one(1) };
}

/** The same, where the maker gives no spoke count: they were counted in its own pictures of the wheels. */
function counted({ front, rear }: { front: RimNumbers; rear: RimNumbers }) {
  const one = (rim: RimNumbers): RimNumbers => ({ ...rim, spokes: { ...rim.spokes, kind: 'measured' } });
  return { front: one(front), rear: one(rear) };
}

/** What a maker says of tyres on a rim, read from its own pages. What it does not say is left out. */
function tyres(
  says: {
    /** The narrowest and widest it lists. */
    least?: number;
    most?: number;
    /** What it suggests: one width, or from one to another. */
    best?: number | [number, number];
    hookless?: boolean;
  },
  /** The page, and any other the maker gives one of them on. */
  source: string,
  others: { least?: string; most?: string; best?: string; hookless?: string } = {},
): Pick<Wheelset, 'tyreMinMm' | 'tyreMaxMm' | 'tyreBestMm' | 'hookless'> {
  const wide = (value: number, from = source) => claimed(value, 'mm', read(from));
  const [from, to] = typeof says.best === 'number' ? [says.best, says.best] : (says.best ?? []);
  return {
    ...(says.least && { tyreMinMm: wide(says.least, others.least) }),
    ...(says.most && { tyreMaxMm: wide(says.most, others.most) }),
    ...(from && to && { tyreBestMm: { from: wide(from, others.best), to: wide(to, others.best) } }),
    ...(says.hookless !== undefined && {
      hookless: claimed(says.hookless, undefined, read(others.hookless ?? source)),
    }),
  };
}

const ENVE_45 = 'https://enve.com/products/ses-4-5-pro';
const ENVE_67 = 'https://enve.com/products/ses-6-7-pro';
const ENVE_G67 = 'https://enve.com/products/g-ses-6-7-pro';
/** ENVE's pages that set its Pro road wheels, and its deep gravel wheels, side by side in a table. */
const ENVE_SES_PRO = 'https://enve.com/collections/ses-pro-road-wheels';
const ENVE_G_SES = 'https://enve.com/collections/g-ses-wheels';
const ZIPP_303S = 'https://www.sram.com/en/service/models/wh-303-stld-a1';
const ZIPP_303FC = 'https://www.sram.com/en/service/models/wh-303-ftld-a1';
const ZIPP_303XPLR = 'https://www.sram.com/en/zipp/models/wh-303-xpsw-a1';
const ZIPP_SPEC_PDF =
  'https://www.sram.com/globalassets/document-hierarchy/frame-fit-specifications/zipp/zipp-wheel-and-hub-specifications.pdf';
/** Zipp's manual, whose table lists the tyre sizes each of its wheels takes. */
const ZIPP_MANUAL = 'https://docs.sram.com/en-US/publications/6s97VpCp9fBhUto8eMea31';
/** ENVE's page of tyre sizes for its hooked and hookless road wheels. */
const ENVE_TYRES = 'https://enve.com/pages/tire-compatibility';
/** Campagnolo's manual for the C23 disc-brake rims, whose table 2.2 allows 25 to 41 mm. */
const BORA_MANUAL =
  'https://www.campagnolo.com/on/demandware.static/-/Library-Sites-campagnoloLibrary/default/dwa3916ccf/pdf/User_manual_Bora_Ultra_WTO_Campagnolo_Rev00_05_2023.pdf';
const SCOPE_2 = 'https://www.scopecycling.com/product/artech-2/';
const SCOPE_4 = 'https://www.scopecycling.com/product/artech-4/';
const SCOPE_6 = 'https://www.scopecycling.com/product/artech-6/';
const SCOPE_4G = 'https://www.scopecycling.com/product/artech-4g/';
const SCOPE_R4G = 'https://www.scopecycling.com/product/r4-g/';
const ENVE_G23 = 'https://enve.com/products/g23';
const ENVE_G45 = 'https://enve.com/products/g-ses-4-5';
const ENVE_G45_PRO = 'https://enve.com/products/g-ses-4-5-pro';
const ENVE_AR40 = 'https://enve.com/products/ar40';
const CADEX_MAX_50 = 'https://www.cadex-cycling.com/us/cadex-max-50-2025';
const CADEX_ULTRA_50 = 'https://www.cadex-cycling.com/us/cadex-ultra-50-disc-tubeless';
const CADEX_GXR = 'https://www.cadex-cycling.com/us/cadex-max-gxr-wheelsystem-2026';
const CADEX_AR_35 = 'https://www.cadex-cycling.com/us/cadex-ar-35-wheelsystem';
const ROVAL_TERRA_CLX = 'https://www.specialized.com/us/en/roval-terra-clx-iii/p/1000256343';
const ROVAL_TERRA_CL = 'https://www.specialized.com/us/en/roval-terra-cl-iii/p/1000256366';
const ROVAL_AERO_CLX = 'https://www.specialized.com/us/en/roval-terra-aero-clx/p/1000256274';
const ROVAL_AERO_CL = 'https://www.specialized.com/us/en/roval-terra-aero-cl/p/1000256302';
/** Trek's own pages: one for each wheel, one that sets them side by side, and one of answers. */
const TREK_ROAD_WHEELS =
  'https://www.trekbikes.com/us/en_US/equipment/cycling-components/bike-wheels/road-bike-wheels';
const BONTRAGER_RSL_51 = `${TREK_ROAD_WHEELS}/bontrager-aeolus-rsl-51-tlr-disc-road-wheel/p/34500/`;
const BONTRAGER_RSL_75 = `${TREK_ROAD_WHEELS}/bontrager-aeolus-rsl-75-tlr-disc-road-wheel/p/34502/`;
const BONTRAGER_RSL_37V = `${TREK_ROAD_WHEELS}/bontrager-aeolus-rsl-37v-tlr-disc-road-wheel/p/33732/`;
const BONTRAGER_PRO_37V = `${TREK_ROAD_WHEELS}/bontrager-aeolus-pro-37v-disc-tlr-road-wheel/p/44492/`;
const AEOLUS = 'https://www.trekbikes.com/us/en_US/aeolus-wheels/';
const AEOLUS_37V = 'https://www.trekbikes.com/us/en_US/FAQ/aeolus-pro-37v-49v-wheels/';

const ENVE_DECALS = 'ENVE says its SES wheels carry three decals a side, in silver or white.';
const UNREAD_DECALS = 'How many decals it carries, and where, was not read: the name is set twice a side.';
const CADEX_TYRES = 'Cadex suggests tyre sizes and gives no limits.';
const SCOPE_PHOTO = 'Scope’s photo is of the front wheel: it stands in for the rear, which has 24 spokes.';
/** What Canyon lists of the wheels on two of its bikes, and Reserve of the ones on the S5: read on 24 December. */
const AEROAD = 'https://www.canyon.com/en-us/road-bikes/aero-bikes/aeroad/cfr/aeroad-cfr-axs/4478.html';
const GRAIL = 'https://www.canyon.com/en-us/gravel-bikes/race/grail/cfr/grail-cfr-axs/4510.html';
const onCanyon = (source: string): Reading => ({ source, readOn: '2026-12-24', how: 'page' });
const RESERVE_57_64: Reading = {
  source: 'https://reservewheels.com/products/57-64-turbulent-aero',
  readOn: '2026-12-24',
  how: 'extract',
};
const TREK_UNREAD = (what: string) =>
  `Not read on Trek’s pages: ${what}. The spokes were counted in its pictures.`;

export const WHEELSETS: readonly Wheelset[] = [
  {
    id: 'enve-ses-4-5-pro',
    maker: 'ENVE',
    name: 'SES 4.5 Pro',
    use: 'road',
    ...rims(
      [49, 55, read(ENVE_SES_PRO)],
      [23.5, 23.5, read(ENVE_SES_PRO)],
      [30.8, 30.8, ENVE_45],
      [24, 24, ENVE_45],
    ),
    weightG: claimed(1295, 'g', read(ENVE_SES_PRO)),
    ...tyres({ least: 28, best: 28, hookless: false }, ENVE_TYRES, { best: ENVE_45 }),
    lettering: { text: 'ENVE SES 4.5 PRO', repeats: 3, ink: 'light' },
    note: `${ENVE_DECALS} ENVE’s tables give the inner width as 23.5 mm; its spec table’s contour name reads 23. The rim has a 0.5 mm hook. ENVE gives no widest tyre.`,
  },
  {
    id: 'enve-ses-6-7-pro',
    maker: 'ENVE',
    name: 'SES 6.7 Pro',
    use: 'road',
    ...rims(
      [59, 65, read(ENVE_SES_PRO)],
      [22.5, 22.5, read(ENVE_SES_PRO)],
      [30.5, 30.5, 'https://www.backcountry.com/enve-ses-6.7-pro-wheel'],
      [24, 24, ENVE_67],
    ),
    weightG: claimed(1495, 'g', read(ENVE_SES_PRO)),
    ...tyres({ least: 25, best: 28, hookless: false }, ENVE_67, { least: ENVE_TYRES }),
    lettering: { text: 'ENVE SES 6.7 PRO', repeats: 3, ink: 'light' },
    note: `${ENVE_DECALS} The outer width is a shop’s figure: it was not found on ENVE’s own page. ENVE’s page says there is no widest tyre, only less gain past the suggested one. Its tyre tables say 25 mm at least; its page of Pro wheels says 28, or 27 for its own tyres.`,
  },
  {
    id: 'enve-g-ses-6-7-pro',
    maker: 'ENVE',
    name: 'G SES 6.7 Pro',
    use: 'gravel',
    ...rims(
      [60, 67, read(ENVE_G_SES)],
      [35, 35, read(ENVE_G_SES)],
      [
        42.6,
        42.6,
        'https://www.cyclingnews.com/cycling-tech-components/wheels-tyres/the-fastest-gravel-wheels-ever-built-enves-new-g-ses-gravel-wheels-take-rim-widths-to-a-new-level/',
      ],
      [24, 24, ENVE_G67],
    ),
    weightG: claimed(1580, 'g', read(ENVE_G_SES)),
    ...tyres({ least: 44, best: [44, 52], hookless: true }, ENVE_G67),
    lettering: { text: 'ENVE G SES 6.7 PRO', repeats: 3, ink: 'light' },
    note: `${ENVE_DECALS} The outer width is a magazine’s figure: ENVE’s own table does not give it. ENVE suggests 44 to 52 mm tyres and gives no widest.`,
  },
  {
    id: 'zipp-303-s',
    maker: 'Zipp',
    name: '303 S',
    use: 'road',
    ...pair(
      { depth: [45, 45], internal: [23, 23], external: [28, 28], spokes: [24, 24] },
      'https://www.sram.com/en/service/models/wh-303-stld-a1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1530, 'g', read('https://www.sram.com/en/service/models/wh-303-stld-a1')),
    ...tyres({ least: 28, most: 44, hookless: true }, ZIPP_MANUAL, { hookless: ZIPP_303S }),
    lettering: { text: 'ZIPP 303 S', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s service page gives a 45 mm rim; its wheel finder lists 40. Zipp’s manual lists 28 to 44 mm tyres; its specification document says 25 at least.`,
  },
  {
    id: 'zipp-303-firecrest',
    maker: 'Zipp',
    name: '303 Firecrest',
    use: 'road',
    ...pair(
      { depth: [40, 40], internal: [25, 25], external: [30, 30], spokes: [24, 24] },
      'https://www.sram.com/en/service/models/wh-303-ftld-a1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1408, 'g', read('https://www.sram.com/en/service/models/wh-303-ftld-a1')),
    ...tyres({ least: 29, most: 44, hookless: true }, ZIPP_MANUAL, { hookless: ZIPP_303FC }),
    lettering: { text: 'ZIPP 303 FIRECREST', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s manual lists 29 to 44 mm tyres; its specification document says 30 at least, and only certain 28 mm tyres.`,
  },
  {
    id: 'zipp-303-xplr-sw',
    maker: 'Zipp',
    name: '303 XPLR SW',
    use: 'gravel',
    ...rims(
      [54, 54, read(ZIPP_303XPLR)],
      [32, 32, read(ZIPP_303XPLR)],
      [40, 40, read(ZIPP_303XPLR)],
      [24, 24, 'https://shop.sram.com/collections/wheels-gravel/products/303-xplr-sw'],
    ),
    weightG: claimed(1452, 'g', read(ZIPP_303XPLR)),
    ...tyres({ least: 40, most: 61, hookless: true }, ZIPP_303XPLR),
    lettering: { text: 'ZIPP 303 XPLR SW', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp allows only tyres it has approved. Its compatibility page stops at 60 mm.`,
  },
  {
    id: 'scope-artech-2',
    maker: 'Scope',
    name: 'Artech 2',
    use: 'road',
    ...pair(
      { depth: [22, 22], internal: [23, 23], external: [28.8, 28.8], spokes: [18, 24] },
      'https://www.scopecycling.com/product/artech-2/',
    ),
    weightG: claimed(965, 'g', read('https://www.scopecycling.com/product/artech-2/')),
    ...tyres({ least: 28, most: 65, best: 28, hookless: false }, SCOPE_2),
    lettering: { text: 'SCOPE ARTECH 2', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} A rim this shallow has no room for it. ${SCOPE_PHOTO}`,
  },
  {
    id: 'scope-artech-4',
    maker: 'Scope',
    name: 'Artech 4',
    use: 'road',
    ...pair({ depth: [45, 45], internal: [23, 23], external: [31, 31], spokes: [18, 24] }, SCOPE_4),
    weightG: claimed(1120, 'g', read(SCOPE_4)),
    ...tyres({ least: 28, most: 65, best: 28, hookless: false }, SCOPE_4),
    lettering: { text: 'SCOPE ARTECH 4', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ${SCOPE_PHOTO}`,
  },
  {
    id: 'scope-artech-6',
    maker: 'Scope',
    name: 'Artech 6',
    use: 'road',
    ...pair({ depth: [65, 65], internal: [23, 23], external: [31, 31], spokes: [18, 24] }, SCOPE_6),
    weightG: claimed(1244, 'g', read(SCOPE_6)),
    ...tyres({ least: 28, most: 65, best: 28, hookless: false }, SCOPE_6),
    lettering: { text: 'SCOPE ARTECH 6', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ${SCOPE_PHOTO}`,
  },
  {
    id: 'scope-artech-4g',
    maker: 'Scope',
    name: 'Artech 4.G',
    use: 'gravel',
    ...pair(
      { depth: [45, 45], internal: [28, 28], external: [38, 38], spokes: [18, 24] },
      'https://www.scopecycling.com/product/artech-4g/',
    ),
    weightG: claimed(1150, 'g', read('https://www.scopecycling.com/product/artech-4g/')),
    ...tyres({ least: 35, most: 65, best: 40, hookless: true }, SCOPE_4G),
    lettering: { text: 'SCOPE ARTECH 4.G', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Scope’s table gives 65 mm as the widest tyre; its text says up to 83. ${SCOPE_PHOTO}`,
  },
  {
    id: 'enve-ses-2-3',
    maker: 'ENVE',
    name: 'SES 2.3',
    use: 'road',
    ...pair(
      { depth: [28, 32], internal: [21, 21], external: [25, 25], spokes: [24, 24] },
      'https://enve.com/products/ses-2-3',
    ),
    weightG: claimed(1248, 'g', read('https://enve.com/products/ses-2-3')),
    ...tyres({ least: 28, best: 28, hookless: true }, ENVE_TYRES),
    lettering: { text: 'ENVE SES 2.3', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ENVE’s tables say 28 mm at least; the wheel’s feature list says 25. ENVE gives no widest tyre.`,
  },
  {
    id: 'enve-ses-3-4',
    maker: 'ENVE',
    name: 'SES 3.4',
    use: 'road',
    ...pair(
      { depth: [39, 43], internal: [25, 25], external: [32, 32], spokes: [24, 24] },
      'https://enve.com/products/ses-3-4',
    ),
    weightG: claimed(1380, 'g', read('https://enve.com/products/ses-3-4')),
    ...tyres({ least: 29, best: 29, hookless: true }, ENVE_TYRES),
    lettering: { text: 'ENVE SES 3.4', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} 1,380 g is ENVE’s headline weight; its table says 1,420 with tape and valves. ENVE gives no widest tyre.`,
  },
  {
    id: 'enve-ses-4-5',
    maker: 'ENVE',
    name: 'SES 4.5',
    use: 'road',
    ...pair(
      { depth: [50, 56], internal: [25, 25], external: [32, 32], spokes: [24, 24] },
      'https://enve.com/products/ses-4-5',
    ),
    weightG: claimed(1432, 'g', read('https://enve.com/products/ses-4-5')),
    ...tyres({ least: 29, best: 29, hookless: true }, ENVE_TYRES),
    lettering: { text: 'ENVE SES 4.5', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} 1,432 g is ENVE’s headline weight; its table says 1,493 with tape, valves and decals, and its page of Pro wheels says 1,450. ENVE gives no widest tyre.`,
  },
  {
    id: 'zipp-202-nsw',
    maker: 'Zipp',
    name: '202 NSW',
    use: 'road',
    ...pair(
      { depth: [35, 35], internal: [23, 23], external: [27.5, 27.5], spokes: [20, 20] },
      'https://www.sram.com/en/zipp/models/wh-202-nsw-a1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1090, 'g', read('https://www.sram.com/en/zipp/models/wh-202-nsw-a1')),
    ...tyres({ least: 28, most: 35, hookless: true }, 'https://www.sram.com/en/zipp/models/wh-202-nsw-a1'),
    lettering: { text: 'ZIPP 202 NSW', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The page allows tyres to 35 mm; the table in Zipp’s manual stops at 32.`,
  },
  {
    id: 'zipp-303-sw',
    maker: 'Zipp',
    name: '303 SW',
    use: 'road',
    ...pair(
      { depth: [40, 40], internal: [25, 25], external: [33, 33], spokes: [20, 20] },
      'https://www.sram.com/en/zipp/models/wh-303-sw-a1',
      { external: ZIPP_SPEC_PDF, spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1440, 'g', read('https://www.sram.com/en/zipp/models/wh-303-sw-a1')),
    ...tyres(
      { least: 30, most: 55, best: [30, 35], hookless: true },
      'https://www.sram.com/en/zipp/models/wh-303-sw-a1',
    ),
    lettering: { text: 'ZIPP 303 SW', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The outer width is from Zipp’s specification document: the page does not give one. The page allows 30 to 55 mm tyres; the table in Zipp’s manual runs from 29 to 44.`,
  },
  {
    id: 'zipp-353-nsw',
    maker: 'Zipp',
    name: '353 NSW',
    use: 'road',
    ...pair(
      { depth: [40, 40], internal: [25, 25], external: [30, 30], spokes: [20, 20] },
      'https://www.sram.com/en/zipp/models/wh-353-nsw-b1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1310, 'g', read('https://www.sram.com/en/zipp/models/wh-353-nsw-b1')),
    ...tyres(
      { least: 29, most: 49, best: 30, hookless: true },
      'https://www.sram.com/en/zipp/models/wh-353-nsw-b1',
    ),
    lettering: { text: 'ZIPP 353 NSW', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The rim’s inner edge is wavy: Zipp’s text says 35 to 40 mm, its table 40. The page allows 29 to 49 mm tyres; the table in Zipp’s manual stops at 39.`,
  },
  {
    id: 'zipp-404-s',
    maker: 'Zipp',
    name: '404 S',
    use: 'road',
    ...pair(
      { depth: [50, 50], internal: [23, 23], external: [29, 29], spokes: [20, 20] },
      'https://www.sram.com/en/zipp/models/wh-404-s-a1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1585, 'g', read('https://www.sram.com/en/zipp/models/wh-404-s-a1')),
    ...tyres({ least: 28, most: 39, hookless: true }, ZIPP_MANUAL, {
      least: ZIPP_SPEC_PDF,
      hookless: 'https://www.sram.com/en/zipp/models/wh-404-s-a1',
    }),
    lettering: { text: 'ZIPP 404 S', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s document gives 20 spokes front and rear; its photo of the rear wheel shows 24. The page gives 29 mm outside, the document 28. The widest tyre is from Zipp’s manual.`,
  },
  {
    id: 'zipp-404-firecrest',
    maker: 'Zipp',
    name: '404 Firecrest',
    use: 'road',
    ...pair(
      { depth: [58, 58], internal: [23, 23], external: [28, 28], spokes: [24, 24] },
      'https://www.sram.com/en/zipp/models/wh-404-ftld-b1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1559, 'g', read('https://www.sram.com/en/zipp/models/wh-404-ftld-b1')),
    ...tyres({ least: 28, most: 35, hookless: true }, 'https://www.sram.com/en/zipp/models/wh-404-ftld-b1'),
    lettering: { text: 'ZIPP 404 FIRECREST', repeats: 2, ink: 'light' },
    note: UNREAD_DECALS,
  },
  {
    id: 'zipp-454-nsw',
    maker: 'Zipp',
    name: '454 NSW',
    use: 'road',
    ...pair(
      { depth: [58, 58], internal: [23, 23], external: [28, 28], spokes: [24, 24] },
      'https://www.sram.com/en/zipp/models/wh-454-ntld-c1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1400, 'g', read('https://www.sram.com/en/zipp/models/wh-454-ntld-c1')),
    ...tyres(
      { least: 28, most: 35, best: 28, hookless: true },
      'https://www.sram.com/en/zipp/models/wh-454-ntld-c1',
    ),
    lettering: { text: 'ZIPP 454 NSW', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The rim’s inner edge is wavy: Zipp’s text says 53 to 58 mm, its table 58. The weight is from the page’s feature list.`,
  },
  {
    id: 'zipp-808-firecrest',
    maker: 'Zipp',
    name: '808 Firecrest',
    use: 'road',
    ...pair(
      { depth: [80, 80], internal: [23, 23], external: [27, 27], spokes: [20, 20] },
      'https://www.sram.com/en/zipp/models/wh-808-ftld-b1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    weightG: claimed(1635, 'g', read('https://www.sram.com/en/zipp/models/wh-808-ftld-b1')),
    ...tyres({ least: 28, most: 32, hookless: true }, 'https://www.sram.com/en/zipp/models/wh-808-ftld-b1'),
    lettering: { text: 'ZIPP 808 FIRECREST', repeats: 2, ink: 'light' },
    note: UNREAD_DECALS,
  },
  {
    id: 'zipp-303-xplr-s',
    maker: 'Zipp',
    name: '303 XPLR S',
    use: 'gravel',
    ...pair(
      { depth: [54, 54], internal: [32, 32], external: [40, 40], spokes: [24, 24] },
      'https://www.sram.com/en/zipp/models/wh-303-xps-b1',
      { spokes: ZIPP_SPEC_PDF },
    ),
    ...tyres({ least: 40, most: 61, hookless: true }, 'https://www.sram.com/en/zipp/models/wh-303-xps-b1'),
    lettering: { text: 'ZIPP 303 XPLR S', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s page gives no weight for this version. Zipp allows only tyres it has approved, and its compatibility page stops at 60 mm.`,
  },
  {
    id: 'reserve-34-37-sl',
    maker: 'Reserve',
    name: '34|37 SL',
    use: 'road',
    ...pair(
      { depth: [34, 37], internal: [22.8, 22], external: [29.8, 29.5], spokes: [24, 24] },
      'https://reservewheels.com/products/34-37-sl-turbulent-aero',
    ),
    weightG: claimed(1140, 'g', read('https://reservewheels.com/products/34-37-sl-turbulent-aero')),
    ...tyres(
      { best: [25, 38], hookless: false },
      'https://reservewheels.com/products/34-37-sl-turbulent-aero',
    ),
    lettering: { text: 'RESERVE 34|37 SL', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes lock rings, valves and tape. The rim has small hooks. Reserve suggests tyre sizes and gives no limits. Reserve’s photo is of the rear wheel: it stands in for the front, at the front’s depth.`,
  },
  {
    id: 'reserve-42-49-sl',
    maker: 'Reserve',
    name: '42|49 SL',
    use: 'road',
    ...pair(
      { depth: [42, 49], internal: [25.4, 24.8], external: [34.4, 32.1], spokes: [24, 24] },
      'https://reservewheels.com/products/42-49-sl-turbulent-aero',
    ),
    weightG: claimed(1297, 'g', read('https://reservewheels.com/products/42-49-sl-turbulent-aero')),
    ...tyres(
      { best: [29, 40], hookless: false },
      'https://reservewheels.com/products/42-49-sl-turbulent-aero',
    ),
    lettering: { text: 'RESERVE 42|49 SL', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes lock rings, valves and tape. The rim has small hooks. Reserve suggests tyre sizes and gives no limits. Reserve’s photo is of the rear wheel: it stands in for the front, at the front’s depth.`,
  },
  {
    id: 'reserve-57-64-sl',
    maker: 'Reserve',
    name: '57|64 SL',
    use: 'road',
    ...pair(
      { depth: [57, 64], internal: [25.4, 24.4], external: [34.3, 32.5], spokes: [24, 24] },
      'https://reservewheels.com/products/57-64-sl-turbulent-aero',
    ),
    weightG: claimed(1470, 'g', read('https://reservewheels.com/products/57-64-sl-turbulent-aero')),
    ...tyres(
      { best: [29, 40], hookless: false },
      'https://reservewheels.com/products/57-64-sl-turbulent-aero',
    ),
    lettering: { text: 'RESERVE 57|64 SL', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes lock rings, valves and tape. The rim has small hooks. Reserve suggests tyre sizes and gives no limits. Reserve’s photo is of the rear wheel: it stands in for the front, at the front’s depth.`,
  },
  {
    id: 'campagnolo-bora-ultra-wto-45',
    maker: 'Campagnolo',
    name: 'Bora Ultra WTO 45',
    use: 'road',
    ...pair(
      { depth: [45, 45], internal: [23, 23], external: [28.4, 28.4], spokes: [21, 21] },
      'https://www.campagnolo.com/us-en/bora-ultra-wto-45-c23-disc-brake/WWRBORAULTRAWTO45C23DB.html',
    ),
    weightG: claimed(
      1325,
      'g',
      read('https://www.campagnolo.com/us-en/bora-ultra-wto-45-c23-disc-brake/WWRBORAULTRAWTO45C23DB.html'),
    ),
    ...tyres(
      { least: 25, most: 41, best: [28, 35], hookless: false },
      'https://www.campagnolo.com/us-en/bora-ultra-wto-45-c23-disc-brake/WWRBORAULTRAWTO45C23DB.html',
      { least: BORA_MANUAL, most: BORA_MANUAL },
    ),
    lettering: { text: 'CAMPAGNOLO BORA WTO 45', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The C23 disc-brake version. The page gives one spoke count for the pair. The narrowest and widest tyres are from the manual’s table.`,
  },
  {
    id: 'campagnolo-bora-ultra-wto-60',
    maker: 'Campagnolo',
    name: 'Bora Ultra WTO 60',
    use: 'road',
    ...pair(
      { depth: [60, 60], internal: [23, 23], external: [28.4, 28.4], spokes: [21, 21] },
      'https://www.campagnolo.com/us-en/bora-ultra-wto-60-c23-disc-brake/WWRBORAULTRAWTO60C23DB.html',
    ),
    weightG: claimed(
      1395,
      'g',
      read('https://www.campagnolo.com/us-en/bora-ultra-wto-60-c23-disc-brake/WWRBORAULTRAWTO60C23DB.html'),
    ),
    ...tyres(
      { least: 25, most: 41, best: [28, 35], hookless: false },
      'https://www.campagnolo.com/us-en/bora-ultra-wto-60-c23-disc-brake/WWRBORAULTRAWTO60C23DB.html',
      { least: BORA_MANUAL, most: BORA_MANUAL },
    ),
    lettering: { text: 'CAMPAGNOLO BORA WTO 60', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The C23 disc-brake version. The page gives one spoke count for the pair. The narrowest and widest tyres are from the manual’s table.`,
  },
  {
    id: 'roval-rapide-clx-iii',
    maker: 'Roval',
    name: 'Rapide CLX III',
    use: 'road',
    ...pair(
      { depth: [51, 48], internal: [21, 21], external: [35, 31.3], spokes: [18, 24] },
      'https://www.specialized.com/us/en/roval-rapide-clx-iii/p/1000256237',
    ),
    weightG: claimed(1305, 'g', read('https://www.specialized.com/us/en/roval-rapide-clx-iii/p/1000256237')),
    ...tyres(
      { least: 24, most: 38, best: 28, hookless: false },
      'https://www.specialized.com/us/en/roval-rapide-clx-iii/p/1000256237',
    ),
    lettering: { text: 'ROVAL RAPIDE CLX III', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The front rim is the deeper one. The weight includes valves and tape.`,
  },
  {
    id: 'cadex-max-50',
    maker: 'Cadex',
    name: 'Max 50',
    use: 'road',
    ...pair({ depth: [50, 50], internal: [22.4, 22.4], external: [30, 30], spokes: [16, 24] }, CADEX_MAX_50),
    weightG: claimed(1290, 'g', read(CADEX_MAX_50)),
    ...tyres({ best: [25, 32], hookless: true }, CADEX_MAX_50),
    lettering: { text: 'CADEX MAX 50', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes valves and tape. ${CADEX_TYRES}`,
  },
  {
    id: 'cadex-ultra-50',
    maker: 'Cadex',
    name: 'Ultra 50',
    use: 'road',
    ...pair(
      { depth: [50, 50], internal: [22.4, 22.4], external: [30, 30], spokes: [21, 24] },
      CADEX_ULTRA_50,
    ),
    weightG: claimed(1349, 'g', read(CADEX_ULTRA_50)),
    ...tyres({ best: [25, 32], hookless: true }, CADEX_ULTRA_50),
    lettering: { text: 'CADEX ULTRA 50', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ${CADEX_TYRES}`,
  },
  {
    id: 'bontrager-aeolus-rsl-51',
    maker: 'Bontrager',
    name: 'Aeolus RSL 51',
    use: 'road',
    ...counted(pair({ depth: [51, 51], internal: [23, 23], spokes: [24, 24] }, BONTRAGER_RSL_51)),
    lettering: { text: 'BONTRAGER RSL 51', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ${TREK_UNREAD('the outer width, the weight and any tyre limits')}`,
  },
  {
    id: 'bontrager-aeolus-rsl-75',
    maker: 'Bontrager',
    name: 'Aeolus RSL 75',
    use: 'road',
    ...counted(pair({ depth: [75, 75], spokes: [24, 24] }, BONTRAGER_RSL_75, { depth: AEOLUS })),
    lettering: { text: 'BONTRAGER RSL 75', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ${TREK_UNREAD('both widths, the weight and any tyre limits')}`,
  },
  {
    id: 'bontrager-aeolus-rsl-37v',
    maker: 'Bontrager',
    name: 'Aeolus RSL 37V',
    use: 'both',
    ...counted(pair({ depth: [37, 37], internal: [25, 25], spokes: [24, 24] }, BONTRAGER_RSL_37V)),
    lettering: { text: 'BONTRAGER RSL 37V', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ${TREK_UNREAD('the outer width, the weight and any tyre limits')}`,
  },
  {
    id: 'bontrager-aeolus-pro-37v',
    maker: 'Bontrager',
    name: 'Aeolus Pro 37V',
    use: 'both',
    ...counted(
      pair({ depth: [37, 37], internal: [25, 25], spokes: [24, 24] }, BONTRAGER_PRO_37V, {
        depth: AEOLUS,
        internal: AEOLUS_37V,
      }),
    ),
    ...tyres({ least: 28 }, AEOLUS_37V),
    lettering: { text: 'BONTRAGER PRO 37V', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Trek calls 28 mm the smallest tyre it recommends for it, and gives no widest: that depends on the bike, it says. ${TREK_UNREAD('the outer width and the weight')}`,
  },
  {
    id: 'enve-g23',
    maker: 'ENVE',
    name: 'G23',
    use: 'gravel',
    ...pair({ depth: [25, 25], internal: [23, 23], external: [31.5, 31.5], spokes: [24, 24] }, ENVE_G23),
    weightG: claimed(1262, 'g', read(ENVE_G23)),
    ...tyres({ least: 28, best: [33, 45], hookless: true }, ENVE_G23, { hookless: ENVE_TYRES }),
    lettering: { text: 'ENVE G23', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ENVE’s table accepts tyres to 50 mm in front and “52+” at the rear, and its page of tyre sizes says 33 to 52, so no widest is given here.`,
  },
  {
    id: 'enve-g-ses-4-5',
    maker: 'ENVE',
    name: 'G SES 4.5',
    use: 'gravel',
    ...pair({ depth: [49, 55], internal: [30, 30], spokes: [24, 24] }, ENVE_G45),
    weightG: claimed(1565, 'g', read(ENVE_G45)),
    ...tyres({ least: 40, best: [44, 52], hookless: true }, ENVE_G45),
    lettering: { text: 'ENVE G SES 4.5', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes valves and tape. ENVE’s page gives no outer width and no widest tyre.`,
  },
  {
    id: 'enve-g-ses-4-5-pro',
    maker: 'ENVE',
    name: 'G SES 4.5 Pro',
    use: 'gravel',
    ...pair({ depth: [49, 55], internal: [30, 30], spokes: [24, 24] }, ENVE_G45_PRO),
    weightG: claimed(1480, 'g', read(ENVE_G45_PRO)),
    ...tyres({ least: 40, best: [44, 52], hookless: true }, ENVE_G45_PRO),
    lettering: { text: 'ENVE G SES 4.5 PRO', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes valves and tape. ENVE’s page gives no outer width and no widest tyre.`,
  },
  {
    id: 'enve-ar40',
    maker: 'ENVE',
    name: 'AR40',
    use: 'both',
    ...pair({ depth: [40, 40], internal: [25, 25], spokes: [24, 24] }, ENVE_AR40),
    weightG: claimed(1515, 'g', read(ENVE_AR40)),
    ...tyres({ least: 29, best: [29, 52], hookless: true }, ENVE_AR40),
    lettering: { text: 'ENVE AR40', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes valves and tape. ENVE’s headline names a 27 mm tyre as its fastest; its table says 29 at least. It gives no outer width and no widest tyre.`,
  },
  {
    id: 'cadex-max-gxr',
    maker: 'Cadex',
    name: 'Max GXR',
    use: 'gravel',
    ...pair({ depth: [50, 50], internal: [25, 25], external: [35, 35], spokes: [16, 24] }, CADEX_GXR),
    weightG: claimed(1320, 'g', read(CADEX_GXR)),
    ...tyres({ best: [40, 57], hookless: true }, CADEX_GXR),
    lettering: { text: 'CADEX MAX GXR', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes valves and tape. ${CADEX_TYRES}`,
  },
  {
    id: 'cadex-ar-35',
    maker: 'Cadex',
    name: 'AR 35',
    use: 'both',
    ...pair({ depth: [35, 35], internal: [25, 25], external: [31, 31], spokes: [21, 24] }, CADEX_AR_35),
    weightG: claimed(1270, 'g', read(CADEX_AR_35)),
    ...tyres({ best: [28, 45], hookless: true }, CADEX_AR_35),
    lettering: { text: 'CADEX AR 35', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} ${CADEX_TYRES}`,
  },
  {
    id: 'roval-terra-clx-iii',
    maker: 'Roval',
    name: 'Terra CLX III',
    use: 'gravel',
    ...pair(
      { depth: [25.5, 25.5], internal: [27, 27], external: [38, 38], spokes: [21, 24] },
      ROVAL_TERRA_CLX,
    ),
    weightG: claimed(1079, 'g', read(ROVAL_TERRA_CLX)),
    ...tyres({ least: 35, most: 60, best: 45, hookless: false }, ROVAL_TERRA_CLX),
    lettering: { text: 'ROVAL TERRA CLX III', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes valves and tape.`,
  },
  {
    id: 'roval-terra-cl-iii',
    maker: 'Roval',
    name: 'Terra CL III',
    use: 'gravel',
    ...pair(
      { depth: [25.5, 25.5], internal: [27, 27], external: [38, 38], spokes: [21, 24] },
      ROVAL_TERRA_CL,
    ),
    weightG: claimed(1263, 'g', read(ROVAL_TERRA_CL)),
    ...tyres({ least: 35, most: 60, best: 45, hookless: false }, ROVAL_TERRA_CL),
    lettering: { text: 'ROVAL TERRA CL III', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes valves and tape.`,
  },
  {
    id: 'roval-terra-aero-clx',
    maker: 'Roval',
    name: 'Terra Aero CLX',
    use: 'gravel',
    ...pair(
      { depth: [50, 45], internal: [27, 27], external: [38.5, 38.4], spokes: [18, 24] },
      ROVAL_AERO_CLX,
    ),
    weightG: claimed(1340, 'g', read(ROVAL_AERO_CLX)),
    ...tyres({ least: 35, most: 60, best: 45, hookless: false }, ROVAL_AERO_CLX),
    lettering: { text: 'ROVAL TERRA AERO CLX', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The front rim is the deeper one. The weight includes valves and tape.`,
  },
  {
    id: 'roval-terra-aero-cl',
    maker: 'Roval',
    name: 'Terra Aero CL',
    use: 'gravel',
    ...pair({ depth: [50, 45], internal: [27, 27], external: [38.5, 38.4], spokes: [21, 24] }, ROVAL_AERO_CL),
    weightG: claimed(1608, 'g', read(ROVAL_AERO_CL)),
    ...tyres({ least: 35, most: 60, best: 45, hookless: false }, ROVAL_AERO_CL),
    lettering: { text: 'ROVAL TERRA AERO CL', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The front rim is the deeper one. The weight includes valves and tape.`,
  },
  {
    id: 'scope-r4g',
    maker: 'Scope',
    name: 'R4.G',
    use: 'gravel',
    ...pair({ depth: [45, 45], internal: [28, 28], external: [38, 38], spokes: [21, 24] }, SCOPE_R4G),
    weightG: claimed(1439, 'g', read(SCOPE_R4G)),
    ...tyres({ least: 35, most: 65, best: 40, hookless: true }, SCOPE_R4G),
    lettering: { text: 'SCOPE R4.G', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight is without valves and tape. ${SCOPE_PHOTO}`,
  },
  {
    id: 'reserve-57-64',
    maker: 'Reserve',
    name: '57|64',
    use: 'road',
    ...rims(
      [57, 64, RESERVE_57_64],
      [25.4, 24.4, RESERVE_57_64],
      [34.3, 32.5, RESERVE_57_64],
      [24, 24, RESERVE_57_64],
    ),
    weightG: claimed(1554, 'g', RESERVE_57_64),
    hookless: claimed(false, undefined, RESERVE_57_64),
    tyreBestMm: { from: mm(29, RESERVE_57_64), to: mm(40, RESERVE_57_64) },
    lettering: { text: 'RESERVE 57|64', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight is with the DT Swiss 180 hubs that Cervélo lists on the S5; another of Reserve’s own listings gives 1,524 g with them. The rim has small hooks. Reserve suggests tyre sizes and gives no limits.`,
  },
  {
    id: 'dt-swiss-arc-1100-dicut-55',
    maker: 'DT Swiss',
    name: 'ARC 1100 Dicut 55',
    use: 'road',
    ...counted({
      front: {
        depthMm: mm(55, onCanyon(AEROAD)),
        internalMm: mm(22, onCanyon(AEROAD)),
        spokes: count(20, onCanyon(AEROAD)),
      },
      rear: {
        depthMm: mm(55, onCanyon(AEROAD)),
        internalMm: mm(22, onCanyon(AEROAD)),
        spokes: count(24, onCanyon(AEROAD)),
      },
    }),
    weightG: derived(1480, 'g', onCanyon(AEROAD)),
    lettering: { text: 'DT SWISS ARC 1100', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} As Canyon lists them on the Aeroad CFR: 687 g in front and 793 g behind, which add up to the pair’s weight here. Not read: the rim’s outer width and its tyre sizes. The spokes were counted in Canyon’s picture.`,
  },
  {
    id: 'dt-swiss-grc-1100-dicut-50',
    maker: 'DT Swiss',
    name: 'GRC 1100 Dicut 50',
    use: 'gravel',
    ...counted({
      front: {
        depthMm: mm(50, onCanyon(GRAIL)),
        internalMm: mm(24, onCanyon(GRAIL)),
        spokes: count(24, onCanyon(GRAIL)),
      },
      rear: {
        depthMm: mm(50, onCanyon(GRAIL)),
        internalMm: mm(24, onCanyon(GRAIL)),
        spokes: count(24, onCanyon(GRAIL)),
      },
    }),
    weightG: derived(1651, 'g', onCanyon(GRAIL)),
    lettering: { text: 'DT SWISS GRC 1100', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} As Canyon lists them on the Grail CFR: 747 g in front and 904 g behind, which add up to the pair’s weight here. Not read: the rim’s outer width and its tyre sizes. The spokes were counted in Canyon’s picture.`,
  },
];
