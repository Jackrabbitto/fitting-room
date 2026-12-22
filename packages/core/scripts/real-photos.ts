/*
 * Holds the ruler to real photos.
 *
 * The brief's test for milestone M1: on real photos, rim depth within 3 mm of the maker's figure
 * and wheelbase within 1%. Real photos are riders' own, so they are not in the repository. Put
 * them in `.cache/real-photos/` (which git ignores) with a `set.json` beside them saying what each
 * should read, then run `npm run ruler`:
 *
 *   { "photos": [
 *       { "file": "bike.jpg", "faces": "right", "tyreMm": 32, "wheelbaseMm": 973,
 *         "rimDepthMm": { "rear": 55, "front": 49 } },
 *       { "file": "too-oblique.jpg", "expect": "no reading" } ] }
 *
 * `faces` is which way the bike points in the photo: "right" for the usual drive-side shot.
 * Each photo is read twice: knowing nothing, and knowing the tyre's size. The rings found are
 * drawn onto a copy in `.cache/real-photos/read/`: look at them before trusting the numbers.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { measureBike, quarter, readBike, toGray, type BikeMeasure } from '../src/index.ts';

interface Expected {
  file: string;
  faces?: 'left' | 'right';
  tyreMm?: number;
  wheelbaseMm?: number;
  rimDepthMm?: { rear: number; front: number };
  expect?: 'no reading';
  note?: string;
}

const here = dirname(fileURLToPath(import.meta.url));
const folder = join(here, '../../../.cache/real-photos');
let set: { photos: Expected[] };
try {
  set = JSON.parse(readFileSync(join(folder, 'set.json'), 'utf8')) as { photos: Expected[] };
} catch {
  console.log(
    `No real photos to read: ${join(folder, 'set.json')} is not there. See the top of this script.`,
  );
  process.exit(0);
}
mkdirSync(join(folder, 'read'), { recursive: true });

const signed = (v: number, digits = 1) => `${v >= 0 ? '+' : ''}${v.toFixed(digits)}`;
let held = 0;
let asked = 0;

for (const photo of set.photos) {
  const img = await loadImage(join(folder, photo.file));
  const W = img.width;
  const H = img.height;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const gray = toGray(ctx.getImageData(0, 0, W, H).data, W, H);
  const small = quarter(gray, W, H);

  const started = performance.now();
  const blind = readBike(gray, W, H, small, 4);
  const took = performance.now() - started;
  console.log(`\n${photo.file}  ${W} by ${H}${photo.note ? `  (${photo.note})` : ''}`);
  if (photo.expect === 'no reading') {
    asked++;
    if (!blind) held++;
    console.log(
      `  ${blind ? 'MISSED: read two wheels where it should have refused' : 'ok: no reading, as it should be'}`,
    );
    continue;
  }
  if (!blind) {
    asked++;
    console.log('  MISSED: no two wheels found');
    continue;
  }

  const report = (name: string, m: BikeMeasure) => {
    const rear = photo.faces === 'left' ? m.right : m.left;
    const front = photo.faces === 'left' ? m.left : m.right;
    let line = `  ${name}: rims ${rear.rimDepthMm.toFixed(1)} rear, ${front.rimDepthMm.toFixed(1)} front`;
    let ok = true;
    if (photo.rimDepthMm) {
      const dr = rear.rimDepthMm - photo.rimDepthMm.rear;
      const df = front.rimDepthMm - photo.rimDepthMm.front;
      line += ` (${signed(dr)}, ${signed(df)} mm against ${photo.rimDepthMm.rear} and ${photo.rimDepthMm.front})`;
      ok &&= Math.abs(dr) <= 3 && Math.abs(df) <= 3;
    }
    line += `; wheelbase ${m.wheelbaseMm.toFixed(0)}`;
    if (photo.wheelbaseMm) {
      const off = (m.wheelbaseMm / photo.wheelbaseMm - 1) * 100;
      line += ` (${signed(off)}% against ${photo.wheelbaseMm})`;
      ok &&= Math.abs(off) <= 1;
    }
    line += `; by ${rear.ruler}${rear.tyreStandsMm !== null ? `, tyre standing ${rear.tyreStandsMm.toFixed(1)} mm` : ''}`;
    console.log(`${line}  ${ok ? 'ok' : 'OUTSIDE'}`);
    return ok;
  };

  const m = measureBike(blind);
  console.log(
    `  two wheels in ${took.toFixed(0)} ms; camera ${m.tiltDeg.toFixed(0)}° off square; nearer wheel ${(m.nearer * 100).toFixed(1)}% bigger; rings followed ` +
      [blind.left, blind.right]
        .map(
          (w) => `${(w.inner.support * 100).toFixed(0)}/${w.tyre ? (w.tyre.support * 100).toFixed(0) : '-'}%`,
        )
        .join(' and ') +
      ' (rim inner edge / tyre)',
  );
  asked++;
  if (report('knowing nothing  ', m)) held++;
  if (photo.tyreMm) report(`knowing ${photo.tyreMm} mm tyres`, measureBike(blind, { tyreMm: photo.tyreMm }));
  if (photo.wheelbaseMm)
    report('knowing the bike ', measureBike(blind, { tyreMm: photo.tyreMm, wheelbaseMm: photo.wheelbaseMm }));

  // the rings, drawn on a copy: magenta the rim's inner edge, yellow where tyre meets rim, cyan the tyre
  ctx.lineWidth = Math.max(1.5, W / 1000);
  for (const [wheel, measure] of [
    [blind.left, m.left],
    [blind.right, m.right],
  ] as const) {
    for (const [ring, colour] of [
      [wheel.tyre, '#00e5ff'],
      [measure.edgeRead ? measure.edge : null, '#ffe600'],
      [wheel.inner, '#ff2bd6'],
    ] as const) {
      if (!ring) continue;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      ctx.ellipse(ring.cx, ring.cy, ring.r * wheel.shape.q, ring.r, wheel.shape.phi, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const reach = Math.max(
    blind.left.tyre?.r ?? blind.left.inner.r,
    blind.right.tyre?.r ?? blind.right.inner.r,
  );
  const x0 = Math.max(0, blind.left.inner.cx - reach * 1.6);
  const x1 = Math.min(W, blind.right.inner.cx + reach * 1.6);
  const y0 = Math.max(0, Math.min(blind.left.inner.cy, blind.right.inner.cy) - reach * 3);
  const y1 = Math.min(H, Math.max(blind.left.inner.cy, blind.right.inner.cy) + reach * 1.5);
  const k = 1600 / (x1 - x0);
  const out = createCanvas(1600, Math.round((y1 - y0) * k));
  out.getContext('2d').drawImage(canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, 1600, Math.round((y1 - y0) * k));
  writeFileSync(join(folder, 'read', photo.file.replace(/\.\w+$/, '.jpg')), out.toBuffer('image/jpeg', 90));
}

console.log(`\n${held} of ${asked} photos held to the brief's targets, knowing nothing about the bike.`);
