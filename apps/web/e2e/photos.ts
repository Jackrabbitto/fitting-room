import { createCanvas } from '@napi-rs/canvas';
import type { Page } from '@playwright/test';
import { drawing } from './drawings.ts';

/*
 * Stand-in photos for the checks. Makers' photos are not in the repository, so the photo view is
 * driven with drawings made here: a plain frame over two tyres, the rims that were "lifted out",
 * and a wheel to put in. The numbers in the list are true of these drawings.
 */

const W = 600;
const H = 360;
const REAR = { cx: 150, cy: 240 };
const FRONT = { cx: 450, cy: 240 };
const TYRE = 104;
const EDGE = 97;
const RIM_IN = 80;

function png(
  width: number,
  height: number,
  draw: (c: ReturnType<ReturnType<typeof createCanvas>['getContext']>) => void,
) {
  const canvas = createCanvas(width, height);
  draw(canvas.getContext('2d'));
  return canvas.toBuffer('image/png');
}

const ring = (
  c: Parameters<Parameters<typeof png>[2]>[0],
  x: number,
  y: number,
  outer: number,
  inner: number,
  colour: string,
) => {
  c.fillStyle = colour;
  c.beginPath();
  c.arc(x, y, outer, 0, Math.PI * 2);
  c.arc(x, y, inner, 0, Math.PI * 2, true);
  c.fill('evenodd');
};

/** The bike with its rims lifted out: tyres, and a frame that crosses both wheels. */
const frame = png(W, H, (c) => {
  for (const w of [REAR, FRONT]) ring(c, w.cx, w.cy, TYRE, EDGE, '#222222');
  c.strokeStyle = '#1144cc';
  c.lineWidth = 14;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(REAR.cx, REAR.cy);
  c.lineTo(250, 110);
  c.lineTo(420, 110);
  c.lineTo(FRONT.cx, FRONT.cy);
  c.moveTo(250, 110);
  c.lineTo(300, 240);
  c.lineTo(REAR.cx, REAR.cy);
  c.moveTo(300, 240);
  c.lineTo(420, 110);
  c.stroke();
});

/** The rims it was "shot" with: grey. */
const stock = png(W, H, (c) => {
  for (const w of [REAR, FRONT]) ring(c, w.cx, w.cy, EDGE, RIM_IN, '#777777');
});

/** The wheels to put in are told apart by the colour of their rims. */
export const COLOURS = {
  red: '#cc2222',
  yellow: '#c8ad14',
  green: '#1c9c3a',
  cyan: '#17a5bb',
  blue: '#2a50dc',
  magenta: '#bf2bbf',
} as const;
export type Colour = keyof typeof COLOURS;

/** A wheel to put in: a coloured rim with a white mark at 12 o'clock, and four spokes. A bike's own are grey. */
const wheel = (colour: Colour | 'grey') =>
  png(220, 220, (c) => {
    ring(c, 110, 110, 100, 78, colour === 'grey' ? '#555555' : COLOURS[colour]);
    c.fillStyle = '#ffffff';
    c.fillRect(102, 12, 16, 16);
    c.strokeStyle = '#333333';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(110, 32);
    c.lineTo(110, 188);
    c.moveTo(32, 110);
    c.lineTo(188, 110);
    c.stroke();
  });

const set = (w: { cx: number; cy: number }) => ({
  ...w,
  rimIn: RIM_IN,
  rimEdge: EDGE,
  cutMost: EDGE,
  tyre: TYRE,
  depthMm: 56,
  tyreHeightMm: 23,
});
const shot = (colour: Colour) => ({
  image: `${colour}.png`,
  size: 220,
  cx: 110,
  cy: 110,
  rimOut: 100,
  rimIn: 78,
  depthAsShotMm: 70,
});
const pictured = (maker: string, colour: Colour) => ({
  maker,
  page: 'https://example.com/',
  rear: shot(colour),
  front: shot(colour),
});

const manifest = {
  readOn: '2026-12-22',
  bikes: {
    'cervelo-s5': {
      maker: 'Cervélo',
      shows: 'A stand-in drawing',
      page: 'https://www.cervelo.com/products/s5-frameset-2027',
      image: 'frame.png',
      stock: 'stock.png',
      width: W,
      height: H,
      squash: 1,
      pxPerMm: EDGE / 317,
      wheelbaseMm: 982,
      size: '56',
      sizeNote: null,
      scaleFrom: 'from the chart wheelbase of 982 mm',
      wheels: { rear: set(REAR), front: set(FRONT) },
    },
  },
  wheels: {
    'enve-ses-4-5-pro': pictured('ENVE', 'red'),
    // a gravel wheel, which takes no road tyre
    'enve-g-ses-6-7-pro': pictured('ENVE', 'red'),
  },
};

/** Enough wheels for a row: shallow and deep ones, heavier and lighter, and two for gravel. The sample bike has
 *  the red ones on it. */
const MANY = {
  'enve-ses-4-5-pro': pictured('ENVE', 'red'),
  'zipp-303-firecrest': pictured('Zipp', 'green'),
  'zipp-404-firecrest': pictured('Zipp', 'cyan'),
  'zipp-808-firecrest': pictured('Zipp', 'magenta'),
  'scope-artech-4': pictured('Scope', 'yellow'),
  'scope-artech-6': pictured('Scope', 'blue'),
  // the longest name there is
  'campagnolo-bora-ultra-wto-45': pictured('Campagnolo', 'magenta'),
  'enve-g-ses-6-7-pro': pictured('ENVE', 'red'),
  'enve-g23': pictured('ENVE', 'green'),
};
/** Where the bike is in the drawings of it, as `tools/photos/samples.ts` works it out for a real one. */
const place = {
  ...{ W: 1500, H: 1000 },
  wheels: [
    { cx: 360.9, cy: 598.8, rx: 266.9, ry: 267 },
    { cx: 1139.8, cy: 598.1, rx: 266.9, ry: 266.8 },
  ],
  ...{ rim: 250.1, top: 0 },
};
/** What stands in for a photo until it is here, in the list itself. */
const soft = (one: Buffer) => `data:image/png;base64,${one.toString('base64')}`;
const [aeroad, crux] = [drawing('studio'), drawing('gravel')];
const samples = [
  {
    image: 'bike.png',
    label: 'The stand-in bike',
    bike: 'cervelo-s5',
    size: '54',
    tyreMm: 28,
    wheels: 'enve-ses-4-5-pro',
    place,
  },
  // two bikes as their makers would picture them, on wheels there is no maker's picture of
  {
    image: 'aeroad.png',
    label: 'The stand-in for another bike',
    studio: true,
    soft: soft(aeroad),
    bike: 'canyon-aeroad-cfr',
    tyreMm: 28,
    wheels: 'dt-swiss-arc-1100-dicut-55',
    card: 'own.png',
    place,
  },
  {
    image: 'crux.png',
    label: 'The stand-in for a gravel bike',
    studio: true,
    soft: soft(crux),
    bike: 'specialized-crux-5',
    tyreMm: 45,
    wheels: 'roval-terra-aero-clx',
    card: 'own.png',
    place: { ...place, wheels: place.wheels.map((one) => ({ ...one, rx: 281.7, ry: 281.7 })) },
  },
];

/** Every picture there is a stand-in for, by the name it is asked for under. */
const pictures: Record<string, Buffer> = {
  'frame.png': frame,
  'stock.png': stock,
  'bike.png': drawing('square'),
  'aeroad.png': aeroad,
  'crux.png': crux,
  'own.png': wheel('grey'),
  ...Object.fromEntries(Object.keys(COLOURS).map((colour) => [`${colour}.png`, wheel(colour as Colour)])),
};

/**
 * Serve stand-in photos to the page, or none at all: two wheels for the bench, or many and a sample
 * bike with wheels of its own for the first screen.
 */
export async function photos(page: Page, on: boolean | 'many') {
  // a machine that holds real photos builds a page that asks for the lists: give it empty ones
  const lists: Record<string, unknown> = {
    'manifest.json': {
      ...manifest,
      ...(on === 'many' ? { wheels: MANY } : !on && { bikes: {}, wheels: {} }),
    },
    'samples.json': { samples: on === 'many' ? samples : [] },
  };
  await page.route('**/real/**', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    if (name in lists)
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(lists[name]) });
    const body = on ? pictures[name] : undefined;
    return body
      ? route.fulfill({ contentType: 'image/png', body })
      : route.fulfill({ status: 404, body: 'none' });
  });
}
