import { claimed, type Reading, type Sourced } from './sourced.ts';

/*
 * Wheelsets: the rims a bike can be shown on. Depths, widths, weights and tyre limits are the
 * makers' published ones; where a value was read from a shop's or a magazine's page instead of
 * the maker's, its source says so.
 *
 * Read on 22 December 2026 from search extracts of the pages named, because those pages could
 * not be opened from the build session. They are provisional until read again from the pages.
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
  /** The pair's weight. */
  weightG: Sourced<number>;
  /** Whether the rim is hookless. */
  hookless: Sourced<boolean>;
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
    ...rims(
      [45, 45, ZIPP_303S],
      [23, 23, ZIPP_303S],
      [28, 28, ZIPP_303S],
      [
        24,
        24,
        'https://www.bikemart.com/products/303-s-tubeless-disc-brake-700c-front',
        'https://www.contebikes.com/product/zipp-303-s-tubeless-disc-brake-700c-rear-375234-1.htm',
      ],
    ),
    weightG: claimed(1530, 'g', page(ZIPP_303S)),
    hookless: claimed(true, undefined, page(ZIPP_303S)),
    tyreMinMm: mm(25, 'https://www.cyclingnews.com/news/zipp-goes-wider-with-all-new-303-s-wheelset/'),
    tyreMaxMm: mm(50, 'https://www.sram.com/en/zipp/models/wh-303-stld-a1'),
    lettering: { text: 'ZIPP 303 S', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s service page gives a 45 mm rim; its wheel finder lists 40. Spoke counts and the narrowest tyre are from shops’ and a magazine’s pages.`,
  },
  {
    id: 'zipp-303-firecrest',
    maker: 'Zipp',
    name: '303 Firecrest',
    use: 'road',
    ...rims(
      [40, 40, ZIPP_303FC],
      [25, 25, ZIPP_303FC],
      [30, 30, ZIPP_303FC],
      [
        24,
        24,
        'https://www.bicyclechain.co.uk/shop/components/sub/wheels/zipp-303-firecrest-carbon-tubeless-disc-brake-center-locking-front-24spokes-12x100mm-force-edition-graphic-a1-700c-90919024/option/',
        'https://www.360cycles.ie/zipp-303-firecrest-carbon-tubeless-disc-brake-cent.html',
      ],
    ),
    weightG: claimed(1408, 'g', page(ZIPP_303FC)),
    hookless: claimed(true, undefined, page(ZIPP_303FC)),
    tyreMinMm: mm(28, ZIPP_SPEC_PDF),
    lettering: { text: 'ZIPP 303 FIRECREST', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Zipp’s document gives 30 mm as the narrowest tyre and allows only certain 28 mm tyres. Spoke counts are from shops’ pages.`,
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
    ...rims([22, 22, SCOPE_2], [23, 23, SCOPE_2], [28.8, 28.8, SCOPE_2], [18, 24, SCOPE_2]),
    weightG: claimed(965, 'g', page(SCOPE_2)),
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
    ...rims([45, 45, SCOPE_4G], [28, 28, SCOPE_4G], [38, 38, SCOPE_4G], [18, 24, SCOPE_4G]),
    weightG: claimed(1150, 'g', page(SCOPE_4G)),
    hookless: claimed(true, undefined, page(SCOPE_4G)),
    tyreMinMm: mm(35, SCOPE_4G),
    tyreMaxMm: mm(65, SCOPE_4G),
    lettering: { text: 'SCOPE ARTECH 4.G', repeats: 2, ink: 'light' },
    note: `${UNREAD_DECALS} Scope’s table gives 65 mm as the widest tyre; its text says up to 83.`,
  },
];
