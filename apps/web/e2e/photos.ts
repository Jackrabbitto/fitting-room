import { createCanvas } from '@napi-rs/canvas';
import type { Page } from '@playwright/test';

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

/** A wheel to put in: a red rim with a white mark at 12 o'clock, and four spokes. */
const wheel = png(220, 220, (c) => {
  ring(c, 110, 110, 100, 78, '#cc2222');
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

const place = (w: { cx: number; cy: number }) => ({
  ...w,
  rimIn: RIM_IN,
  rimEdge: EDGE,
  cutMost: EDGE,
  tyre: TYRE,
  depthMm: 56,
  tyreHeightMm: 23,
});
const shot = { image: 'wheel.png', size: 220, cx: 110, cy: 110, rimOut: 100, rimIn: 78, depthAsShotMm: 70 };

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
      wheels: { rear: place(REAR), front: place(FRONT) },
    },
  },
  wheels: {
    'enve-ses-4-5-pro': {
      maker: 'ENVE',
      page: 'https://enve.com/products/ses-4-5-pro',
      rear: shot,
      front: shot,
    },
    // a gravel wheel, which takes no road tyre
    'enve-g-ses-6-7-pro': {
      maker: 'ENVE',
      page: 'https://enve.com/products/g-ses-6-7-pro',
      rear: shot,
      front: shot,
    },
  },
};

/** Serve stand-in photos to the page, or none at all. */
export async function photos(page: Page, on: boolean) {
  await page.route('**/real/**', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    if (!on) {
      // a machine that holds real photos builds a page that asks for the list: give it an empty one
      return name === 'manifest.json'
        ? route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify({ readOn: '', bikes: {}, wheels: {} }),
          })
        : route.fulfill({ status: 404, body: 'none' });
    }
    if (name === 'manifest.json')
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(manifest) });
    const body = { 'frame.png': frame, 'stock.png': stock, 'wheel.png': wheel }[name ?? ''];
    return body
      ? route.fulfill({ contentType: 'image/png', body })
      : route.fulfill({ status: 404, body: 'none' });
  });
}
