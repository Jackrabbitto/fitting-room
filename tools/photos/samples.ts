/*
 * Makes the private preview's sample photos ready, so that each opens with its frame already traced
 * and a wheel goes on at once.
 *
 *     node --experimental-strip-types --no-warnings tools/photos/samples.ts
 *
 * For every photo listed in apps/web/public/real/samples.json it does what the app does with a
 * rider's own photo, writes what it found beside the photo, with a small picture of the bike for a
 * list, and notes both files there. What the screen shows until a photo is here goes into the list
 * itself: where the bike is in it, and a very small copy. The photos are riders' own, lent for testing:
 * they and what is written here are ignored by git.
 *
 * Three things in the list are for a person to say: `tries`, the wheels a photo is first shown with; `about`,
 * what the list of bikes says of it under its name; and `top`, the highest the bike reaches in it, in pixels
 * of the photo at the size the app works on it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { BIKES } from '../../packages/catalogue/src/index.ts';
import type { BikeReading } from '../../packages/core/src/index.ts';
import type { BikeIn } from '../../apps/web/src/room/arrange.ts';
import { bikeIn } from '../../apps/web/src/room/place.ts';
import { packStudy } from '../../apps/web/src/tryon/study.ts';
import { openTracer, readAsApp, ROOT } from './as-app.ts';

const REAL = path.join(ROOT, 'apps', 'web', 'public', 'real');

interface Sample {
  image: string;
  label: string;
  study?: string;
  thumb?: string;
  bike?: string;
  size?: string;
  tyreMm?: number;
  top?: number;
  place?: BikeIn;
  soft?: string;
}

/** The bike in its photo with little round it, small. */
function bikeAlone(photo: Canvas, { left, right }: BikeReading): Buffer {
  const [a, b] = [left, right].map(({ tyre, inner }) => tyre ?? { ...inner, r: 1.3 * inner.r });
  const x = Math.max(0, a.cx - 1.25 * a.r);
  const w = Math.min(photo.width, b.cx + 1.25 * b.r) - x;
  const h = 0.76 * w;
  const y = Math.min(photo.height, Math.max(a.cy + 1.3 * a.r, b.cy + 1.3 * b.r)) - h;
  const small = createCanvas(480, Math.round(0.76 * 480));
  small.getContext('2d').drawImage(photo, x, y, w, h, 0, 0, small.width, small.height);
  return small.toBuffer('image/jpeg', 82);
}

/** The whole photo, very small, as an address that holds the picture itself. */
function softened(photo: Canvas): string {
  const small = createCanvas(64, Math.round((64 * photo.height) / photo.width));
  const c = small.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(photo, 0, 0, small.width, small.height);
  return `data:image/jpeg;base64,${small.toBuffer('image/jpeg', 70).toString('base64')}`;
}

/** Numbers to a tenth of a pixel, which is all a layout can use. */
const tenths = <T>(all: T): T =>
  JSON.parse(
    JSON.stringify(all, (_, one: unknown) => (typeof one === 'number' ? Math.round(one * 10) / 10 : one)),
  );

const tracer = await openTracer();
const list = JSON.parse(readFileSync(path.join(REAL, 'samples.json'), 'utf8')) as { samples: Sample[] };
for (const sample of list.samples) {
  const photo = await readAsApp(path.join(REAL, sample.image), tracer);
  if (!photo.first) {
    console.log(`${sample.image}: no wheels could be read`);
    continue;
  }
  const size = BIKES.find((b) => b.id === sample.bike)?.sizes.find((s) => s.id === sample.size);
  const study = await photo.trace({ tyreMm: sample.tyreMm, wheelbaseMm: size?.wheelbaseMm.value });
  const name = sample.image.replace(/\.[a-z]+$/, '');
  sample.study = `${name}.study.json`;
  const text = JSON.stringify(packStudy(study, photo.W, photo.H));
  writeFileSync(path.join(REAL, sample.study), text);
  sample.thumb = `${name}.thumb.jpg`;
  writeFileSync(path.join(REAL, sample.thumb), bikeAlone(photo.canvas, study.bike));
  sample.place = tenths(bikeIn(photo, study.bike, study.measure, sample.top));
  sample.soft = softened(photo.canvas);
  const { left, right, wheelbaseMm } = study.measure;
  console.log(
    `${sample.image}: wheelbase ${wheelbaseMm.toFixed(0)}, rims ${left.rimDepthMm.toFixed(1)} and ${right.rimDepthMm.toFixed(1)} mm; ` +
      `${[...study.front.rear.parts, ...study.front.front.parts].map((p) => p.name).join(', ')}; ${(text.length / 1024).toFixed(0)} KB`,
  );
}
writeFileSync(path.join(REAL, 'samples.json'), JSON.stringify(list, null, 2) + '\n');
process.exit(0); // the model's threads would keep the script waiting
