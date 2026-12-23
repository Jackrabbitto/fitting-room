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
 *       { "file": "three-quarters.jpg", "angled": true, "rimDepthMm": { "rear": 55, "front": 49 } },
 *       { "file": "no-bike.jpg", "expect": "no reading" } ] }
 *
 * `faces` is which way the bike points in the photo: "right" for the usual drive-side shot. A photo
 * marked `angled` was taken from well round to one side: a new wheel should still go in at the right
 * size, but a rim's depth is only good to about 8 mm, and the wheelbase means nothing. Names after
 * the command read only the photos they are part of: `npm run ruler -- grass indoors`.
 * Each photo is read as the app reads a rider's own: a first reading of its edges, then a closer
 * look with the segmentation model, which also works out what stands in front of the wheels. What
 * was found is drawn onto a copy in `.cache/real-photos/read/`: the rings, and in pink whatever a
 * new wheel would go in behind. Look at them before trusting the numbers.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { openTracer, readAsApp } from '../../../tools/photos/as-app.ts';
import { measureBike, type BikeMeasure } from '../src/index.ts';

interface Expected {
  file: string;
  faces?: 'left' | 'right';
  tyreMm?: number;
  wheelbaseMm?: number;
  rimDepthMm?: { rear: number; front: number };
  /** Taken from well round to one side: held to less. */
  angled?: boolean;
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
const only = process.argv.slice(2);
const photos = set.photos.filter((p) => !only.length || only.some((name) => p.file.includes(name)));

const signed = (v: number, digits = 1) => `${v >= 0 ? '+' : ''}${v.toFixed(digits)}`;
let held = 0;
let asked = 0;

const tracer = await openTracer();
for (const photo of photos) {
  const seen = await readAsApp(join(folder, photo.file), tracer);
  const { canvas, W, H, first } = seen;
  const ctx = canvas.getContext('2d');
  console.log(`\n${photo.file}  worked on at ${W} by ${H}${photo.note ? `  (${photo.note})` : ''}`);
  asked++;
  if (photo.expect === 'no reading') {
    if (!first) held++;
    console.log(
      `  ${first ? 'MISSED: read two wheels where it should have refused' : 'ok: no reading, as it should be'}`,
    );
    continue;
  }
  if (!first) {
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
      const within = photo.angled ? 8 : 3;
      ok &&= Math.abs(dr) <= within && Math.abs(df) <= within;
    }
    if (photo.angled) ok &&= m.angled;
    else line += `; wheelbase ${m.wheelbaseMm.toFixed(0)}`;
    if (photo.wheelbaseMm && !photo.angled) {
      const off = (m.wheelbaseMm / photo.wheelbaseMm - 1) * 100;
      line += ` (${signed(off)}% against ${photo.wheelbaseMm})`;
      ok &&= Math.abs(off) <= 1;
    }
    line += `; by ${rear.ruler}${rear.tyreStandsMm !== null ? `, tyre standing ${rear.tyreStandsMm.toFixed(1)} mm` : ''}`;
    console.log(`${line}  ${ok ? 'ok' : 'OUTSIDE'}`);
    return ok;
  };

  report(seen.angled ? 'read as angled   ' : 'first reading    ', measureBike(first));
  const started = performance.now();
  const study = await seen.trace();
  const { bike, front } = study;
  const m = study.measure;
  if (report('after a closer look', m)) held++;
  if (photo.wheelbaseMm && !photo.angled)
    report('knowing the bike ', measureBike(bike, { tyreMm: photo.tyreMm, wheelbaseMm: photo.wheelbaseMm }));
  const parts = [...front.rear.parts, ...front.front.parts].map((p) => `${p.name} ${p.score.toFixed(2)}`);
  console.log(
    `  camera ${m.tiltDeg.toFixed(0)}° off square; in front of the wheels: ${parts.join(', ')}; ` +
      `${((performance.now() - started) / 1000).toFixed(1)} s`,
  );

  // what stands in front of the wheels, in pink
  for (const f of [front.rear, front.front]) {
    const box = ctx.getImageData(f.x0, f.y0, f.w, f.h);
    f.a.forEach((v, i) => {
      const a = (v / 255) * 0.5;
      box.data[i * 4] = box.data[i * 4] * (1 - a) + 255 * a;
      box.data[i * 4 + 1] *= 1 - a;
      box.data[i * 4 + 2] = box.data[i * 4 + 2] * (1 - a) + 200 * a;
    });
    ctx.putImageData(box, f.x0, f.y0);
  }
  // the rings, drawn on a copy: magenta the rim's inner edge, yellow where tyre meets rim, cyan the tyre
  ctx.lineWidth = Math.max(1.5, W / 1000);
  for (const [wheel, measure] of [
    [bike.left, m.left],
    [bike.right, m.right],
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
  const reach = Math.max(bike.left.tyre?.r ?? bike.left.inner.r, bike.right.tyre?.r ?? bike.right.inner.r);
  const x0 = Math.max(0, bike.left.inner.cx - reach * 1.6);
  const x1 = Math.min(W, bike.right.inner.cx + reach * 1.6);
  const y0 = Math.max(0, Math.min(bike.left.inner.cy, bike.right.inner.cy) - reach * 3);
  const y1 = Math.min(H, Math.max(bike.left.inner.cy, bike.right.inner.cy) + reach * 1.5);
  const k = 1600 / (x1 - x0);
  const out = createCanvas(1600, Math.round((y1 - y0) * k));
  out.getContext('2d').drawImage(canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, 1600, Math.round((y1 - y0) * k));
  writeFileSync(join(folder, 'read', photo.file.replace(/\.\w+$/, '.jpg')), out.toBuffer('image/jpeg', 90));
}

console.log(`\n${held} of ${asked} photos held to the brief's targets, knowing nothing about the bike.`);
process.exit(0); // the model's threads would keep the script waiting
