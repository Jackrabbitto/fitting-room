import { claimed, type Reading, type Sourced } from './sourced.ts';

/*
 * Wheelsets: the rims a bike can be shown on. Depths, widths, weights and tyre limits are the
 * makers' published ones; where a value was read from a shop's or a magazine's page instead of
 * the maker's, its source says so.
 *
 * The first ones were read on 22 December 2026 from search extracts of the pages named, because
 * those pages could not be opened then: they are provisional until read again from the pages.
 * Those built with `pair` were read on 23 December 2026 from the makers' own pages.
 */

/** One rim's numbers. A pair can differ front to rear. */
export interface RimNumbers {
  depthMm: Sourced<number>;
  /** Across the outside of the rim at its widest. */
  externalMm: Sourced<number>;
  /** Between the bead hooks, or between the walls of a hookless rim. */
  internalMm: Sourced<number>;
  spokes: Sourced<number>;
}

export interface Wheelset {
  id: string;
  maker: string;
  name: string;
  /** What the maker sells it for. */
  use: 'road' | 'gravel';
  front: RimNumbers;
  rear: RimNumbers;
  /** The pair's weight, where the maker gives one. */
  weightG?: Sourced<number>;
  /** Whether the rim is hookless, where that was read. */
  hookless?: Sourced<boolean>;
  /** The narrowest and widest tyres the maker lists for the rim, where it lists them. */
  tyreMinMm?: Sourced<number>;
  tyreMaxMm?: Sourced<number>;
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
const mm = (value: number, source: string) => claimed(value, 'mm', page(source));
const count = (value: number, source: string) => claimed(value, 'count', page(source));

/** A pair of rims from one row of numbers each: [front, rear, where it was read]. */
function rims(
  depth: [number, number, string],
  internal: [number, number, string],
  external: [number, number, string],
  spokes: [number, number, string, string?],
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
      spokes: count(spokes[1], spokes[3] ?? spokes[2]),
    },
  };
}

/** A pair whose numbers were read from the maker's own pages: front, then rear. */
function pair(
  numbers: {
    depth: [number, number];
    internal: [number, number];
    external: [number, number];
    spokes: [number, number];
  },
  /** The page, and any other the maker gives the outer widths or the spokes on. */
  source: string,
  others: { external?: string; spokes?: string } = {},
): { front: RimNumbers; rear: RimNumbers } {
  const one = (i: 0 | 1): RimNumbers => ({
    depthMm: claimed(numbers.depth[i], 'mm', read(source)),
    internalMm: claimed(numbers.internal[i], 'mm', read(source)),
    externalMm: claimed(numbers.external[i], 'mm', read(others.external ?? source)),
    spokes: claimed(numbers.spokes[i], 'count', read(others.spokes ?? source)),
  });
  return { front: one(0), rear: one(1) };
}

const ENVE_45 = 'https://enve.com/products/ses-4-5-pro';
const ENVE_67 = 'https://enve.com/products/ses-6-7-pro';
const ENVE_G67 = 'https://enve.com/products/g-ses-6-7-pro';
const ZIPP_303S = 'https://www.sram.com/en/service/models/wh-303-stld-a1';
const ZIPP_303FC = 'https://www.sram.com/en/service/models/wh-303-ftld-a1';
const ZIPP_303XPLR = 'https://www.sram.com/en/zipp/models/wh-303-xpsw-a1';
const ZIPP_SPEC_PDF =
  'https://www.sram.com/globalassets/document-hierarchy/frame-fit-specifications/zipp/zipp-wheel-and-hub-specifications.pdf';
const SCOPE_2 = 'https://www.scopecycling.com/product/artech-2/';
const SCOPE_4 = 'https://www.scopecycling.com/product/artech-4/';
const SCOPE_6 = 'https://www.scopecycling.com/product/artech-6/';
const SCOPE_4G = 'https://www.scopecycling.com/product/artech-4g/';

const ENVE_DECALS = 'ENVE says its SES wheels carry three decals a side, in silver or white.';
const UNREAD_DECALS = 'How many decals it carries, and where, was not read: the name is set twice a side.';

export const WHEELSETS: readonly Wheelset[] = [
  {
    id: 'enve-ses-4-5-pro',
    maker: 'ENVE',
    name: 'SES 4.5 Pro',
    use: 'road',
    ...rims(
      [49, 55, ENVE_45],
      [23.5, 23.5, 'https://eu.enve.com/collections/ses-4-5-pro'],
      [30.8, 30.8, ENVE_45],
      [24, 24, ENVE_45],
    ),
    weightG: claimed(1295, 'g', page(ENVE_45)),
    hookless: claimed(false, undefined, page(ENVE_45)),
    tyreMinMm: mm(28, ENVE_45),
    lettering: { text: 'ENVE SES 4.5 PRO', repeats: 3, ink: 'light' },
    note: `${ENVE_DECALS} ENVE’s tables give the inner width as 23.5 mm; its spec table’s contour name reads 23. The rim has a 0.5 mm hook.`,
  },
  {
    id: 'enve-ses-6-7-pro',
    maker: 'ENVE',
    name: 'SES 6.7 Pro',
    use: 'road',
    ...rims(
      [59, 65, ENVE_67],
      [22.5, 22.5, ENVE_67],
      [30.5, 30.5, 'https://www.backcountry.com/enve-ses-6.7-pro-wheel'],
      [24, 24, ENVE_67],
    ),
    weightG: claimed(1495, 'g', page(ENVE_67)),
    hookless: claimed(false, undefined, page(ENVE_67)),
    tyreMinMm: mm(28, 'https://enve.com/collections/ses-pro-road-wheels'),
    lettering: { text: 'ENVE SES 6.7 PRO', repeats: 3, ink: 'light' },
    note: `${ENVE_DECALS} The outer width is a shop’s figure: it was not found on ENVE’s own page.`,
  },
  {
    id: 'enve-g-ses-6-7-pro',
    maker: 'ENVE',
    name: 'G SES 6.7 Pro',
    use: 'gravel',
    ...rims(
      [60, 67, ENVE_G67],
      [35, 35, ENVE_G67],
      [
        42.6,
        42.6,
        'https://www.cyclingnews.com/cycling-tech-components/wheels-tyres/the-fastest-gravel-wheels-ever-built-enves-new-g-ses-gravel-wheels-take-rim-widths-to-a-new-level/',
      ],
      [24, 24, ENVE_G67],
    ),
    weightG: claimed(1580, 'g', page(ENVE_G67)),
    hookless: claimed(true, undefined, page(ENVE_G67)),
    tyreMinMm: mm(44, ENVE_G67),
    tyreMaxMm: mm(52, ENVE_G67),
    lettering: { text: 'ENVE G SES 6.7 PRO', repeats: 3, ink: 'light' },
    note: `${ENVE_DECALS} The outer width is a magazine’s figure: ENVE’s own table does not give it. 52 mm is the top of ENVE’s recommended tyre range, not a stated limit.`,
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
    hookless: claimed(true, undefined, page(ZIPP_303S)),
    tyreMinMm: mm(25, 'https://www.cyclingnews.com/news/zipp-goes-wider-with-all-new-303-s-wheelset/'),
    tyreMaxMm: mm(50, 'https://www.sram.com/en/zipp/models/wh-303-stld-a1'),
    lettering: { text: 'ZIPP 303 S', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s service page gives a 45 mm rim; its wheel finder lists 40. The narrowest tyre is from a magazine’s page.`,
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
    hookless: claimed(true, undefined, page(ZIPP_303FC)),
    tyreMinMm: mm(28, ZIPP_SPEC_PDF),
    lettering: { text: 'ZIPP 303 FIRECREST', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s document gives 30 mm as the narrowest tyre and allows only certain 28 mm tyres.`,
  },
  {
    id: 'zipp-303-xplr-sw',
    maker: 'Zipp',
    name: '303 XPLR SW',
    use: 'gravel',
    ...rims(
      [54, 54, ZIPP_303XPLR],
      [32, 32, ZIPP_303XPLR],
      [40, 40, ZIPP_303XPLR],
      [24, 24, 'https://shop.sram.com/collections/wheels-gravel/products/303-xplr-sw'],
    ),
    weightG: claimed(1452, 'g', page(ZIPP_303XPLR)),
    hookless: claimed(true, undefined, page(ZIPP_303XPLR)),
    tyreMinMm: mm(40, ZIPP_303XPLR),
    tyreMaxMm: mm(61, ZIPP_303XPLR),
    lettering: { text: 'ZIPP 303 XPLR SW', repeats: 2, ink: 'light' },
    note: UNREAD_DECALS,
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
    hookless: claimed(false, undefined, page(SCOPE_2)),
    tyreMinMm: mm(28, SCOPE_2),
    tyreMaxMm: mm(65, SCOPE_2),
    lettering: { text: 'SCOPE ARTECH 2', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} A rim this shallow has no room for it.`,
  },
  {
    id: 'scope-artech-4',
    maker: 'Scope',
    name: 'Artech 4',
    use: 'road',
    ...rims([45, 45, SCOPE_4], [23, 23, SCOPE_4], [31, 31, SCOPE_4], [18, 24, SCOPE_4]),
    weightG: claimed(1120, 'g', page(SCOPE_4)),
    hookless: claimed(false, undefined, page(SCOPE_4)),
    tyreMinMm: mm(28, SCOPE_4),
    tyreMaxMm: mm(65, SCOPE_4),
    lettering: { text: 'SCOPE ARTECH 4', repeats: 2, ink: 'light' },
    note: UNREAD_DECALS,
  },
  {
    id: 'scope-artech-6',
    maker: 'Scope',
    name: 'Artech 6',
    use: 'road',
    ...rims([65, 65, SCOPE_6], [23, 23, SCOPE_6], [31, 31, SCOPE_6], [18, 24, SCOPE_6]),
    weightG: claimed(1244, 'g', page(SCOPE_6)),
    hookless: claimed(false, undefined, page(SCOPE_6)),
    tyreMinMm: mm(28, SCOPE_6),
    tyreMaxMm: mm(65, SCOPE_6),
    lettering: { text: 'SCOPE ARTECH 6', repeats: 2, ink: 'light' },
    note: UNREAD_DECALS,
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
    hookless: claimed(true, undefined, page(SCOPE_4G)),
    tyreMinMm: mm(35, SCOPE_4G),
    tyreMaxMm: mm(65, SCOPE_4G),
    lettering: { text: 'SCOPE ARTECH 4.G', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Scope’s table gives 65 mm as the widest tyre; its text says up to 83.`,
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
    lettering: { text: 'ENVE SES 2.3', repeats: 2, ink: 'light' },
    note: UNREAD_DECALS,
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
    lettering: { text: 'ENVE SES 3.4', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} 1,380 g is ENVE’s headline weight; its table says 1,420 with tape and valves.`,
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
    lettering: { text: 'ENVE SES 4.5', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} 1,432 g is ENVE’s headline weight; its table says 1,493 with tape, valves and decals.`,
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
    lettering: { text: 'ZIPP 202 NSW', repeats: 2, ink: 'light' },
    note: UNREAD_DECALS,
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
    lettering: { text: 'ZIPP 303 SW', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The outer width is from Zipp’s specification document: the page does not give one.`,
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
    lettering: { text: 'ZIPP 353 NSW', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The rim’s inner edge is wavy: Zipp’s text says 35 to 40 mm, its table 40.`,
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
    lettering: { text: 'ZIPP 404 S', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s document gives 20 spokes front and rear; its photo of the rear wheel shows 24. The page gives 29 mm outside, the document 28.`,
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
    lettering: { text: 'ZIPP 303 XPLR S', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s page gives no weight for this version.`,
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
    lettering: { text: 'RESERVE 34|37 SL', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes lock rings, valves and tape. Reserve’s photo is of the rear wheel: it stands in for the front, at the front’s depth.`,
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
    lettering: { text: 'RESERVE 42|49 SL', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes lock rings, valves and tape. Reserve’s photo is of the rear wheel: it stands in for the front, at the front’s depth.`,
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
    lettering: { text: 'RESERVE 57|64 SL', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The weight includes lock rings, valves and tape. Reserve’s photo is of the rear wheel: it stands in for the front, at the front’s depth.`,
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
    lettering: { text: 'CAMPAGNOLO BORA WTO 45', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The C23 disc-brake version. The page gives one spoke count for the pair.`,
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
    lettering: { text: 'CAMPAGNOLO BORA WTO 60', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The C23 disc-brake version. The page gives one spoke count for the pair.`,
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
    lettering: { text: 'ROVAL RAPIDE CLX III', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} The front rim is the deeper one. The weight includes valves and tape.`,
  },
];
