/*
 * Makes the private preview's sample photos ready, so that each opens with its frame already traced
 * and a wheel goes on at once.
 *
 *     node --experimental-strip-types --no-warnings tools/photos/samples.ts [part of a name ...]
 *
 * For every photo listed in apps/web/public/real/samples.json it does what the app does with a
 * rider's own photo, writes what it found beside the photo, with a small picture of the bike for a
 * list, and notes both files there. What the screen shows until a photo is here goes into the list
 * itself: where the bike is in it, and a very small copy. The photos are riders' own, lent for testing,
 * or the makers' (see studio.ts): they and what is written here are ignored by git.
 *
 * A bike as its maker pictures it may be on wheels there is no picture of by themselves. One of them is
 * cut out of the picture then, for the row of wheels.
 *
 * Three things in the list are for a person to say: `tries`, the wheels a photo is first shown with; `about`,
 * what the list of bikes says of it under its name; and `top`, the highest the bike reaches in it, in pixels
 * of the photo at the size the app works on it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import { BIKES } from '../../packages/catalogue/src/index.ts';
import { wholeWheel, type BikeReading, type BikeStudy } from '../../packages/core/src/index.ts';
import { bikeIn } from '../../apps/web/src/room/place.ts';
import { packStudy } from '../../apps/web/src/tryon/study.ts';
import { openTracer, readAsApp } from './as-app.ts';
import { CUT_OUT, readList, REAL, writeList, type Sample } from './samples-list.ts';

/** How large a wheel's own picture is, in pixels across: as build.py makes the others in the row. */
const CARD = 480;

/** The bike in its photo with little round it, small: one on white on a pale ground, to be seen on a white sheet. */
function bikeAlone(photo: Canvas, { left, right }: BikeReading, studio = false): Buffer {
  const [a, b] = [left, right].map(({ tyre, inner }) => tyre ?? { ...inner, r: 1.3 * inner.r });
  const x = Math.max(0, a.cx - 1.25 * a.r);
  const w = Math.min(photo.width, b.cx + 1.25 * b.r) - x;
  const h = 0.76 * w;
  const y = Math.min(photo.height, Math.max(a.cy + 1.3 * a.r, b.cy + 1.3 * b.r)) - h;
  const small = createCanvas(480, Math.round(0.76 * 480));
  const c = small.getContext('2d');
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, small.width, small.height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(photo, x, y, w, h, 0, 0, small.width, small.height);
  if (studio) {
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = '#eef0f2';
    c.fillRect(0, 0, small.width, small.height);
  }
  return small.toBuffer('image/jpeg', 86);
}

/** The front wheel by itself, out of the picture of a bike without a ground. */
async function wheelAlone(name: string, photoW: number, { bike, measure, front, facesLeft }: BikeStudy) {
  const picture = await loadImage(path.join(CUT_OUT, `${name}.png`));
  const { width: W, height: H } = picture;
  const c = createCanvas(W, H).getContext('2d');
  c.drawImage(picture, 0, 0);
  const side = facesLeft ? 'left' : 'right';
  const { shape, inner } = bike[side];
  const wheel = { shape, cx: inner.cx, cy: inner.cy, inner: inner.r, edge: measure[side].edge };
  const copy = { px: c.getImageData(0, 0, W, H).data, W, H, k: photoW / W };
  const card = createCanvas(CARD, CARD);
  const pen = card.getContext('2d');
  const image = pen.createImageData(CARD, CARD);
  const rear = bike[facesLeft ? 'right' : 'left'].inner;
  image.data.set(wholeWheel(copy, wheel, front.front, CARD, rear).px);
  pen.putImageData(image, 0, 0);
  return card.toBuffer('image/webp', 90);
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
const { wheels } = JSON.parse(readFileSync(path.join(REAL, 'manifest.json'), 'utf8')) as { wheels: object };
const asked = process.argv.slice(2);
const done = new Map<string, Sample>();
for (const sample of readList()) {
  if (asked.length && !asked.some((part) => sample.image.includes(part))) continue;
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
  writeFileSync(path.join(REAL, sample.thumb), bikeAlone(photo.canvas, study.bike, sample.studio));
  sample.place = tenths(bikeIn(photo, study.bike, study.measure, sample.top));
  sample.soft = softened(photo.canvas);
  if (sample.studio && !(sample.wheels! in wheels)) {
    sample.card = `${name}.wheel.webp`;
    writeFileSync(path.join(REAL, sample.card), await wheelAlone(name, photo.W, study));
  }
  done.set(sample.image, sample);
  const { left, right, wheelbaseMm } = study.measure;
  console.log(
    `${sample.image}: wheelbase ${wheelbaseMm.toFixed(0)}, rims ${left.rimDepthMm.toFixed(1)} and ${right.rimDepthMm.toFixed(1)} mm; ` +
      `${[...study.front.rear.parts, ...study.front.front.parts].map((p) => p.name).join(', ')}; ${(text.length / 1024).toFixed(0)} KB`,
  );
}
// as the list is by now: another part of it may have been done at the same time
writeList(readList().map((sample) => done.get(sample.image) ?? sample));
process.exit(0); // the model's threads would keep the script waiting
