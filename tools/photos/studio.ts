/*
 * Lays out the makers' own pictures of whole bikes for the try-on screen: every bike at one size, on one
 * white ground, which the screen takes for its own: the bike stands in the room, with no photo round it.
 *
 *     node --experimental-strip-types --no-warnings tools/photos/studio.ts
 *     node --experimental-strip-types --no-warnings tools/photos/samples.ts studio
 *
 * The pictures are the ones named under `studio` in sources.json, fetched once and kept in .cache/photos.
 * What a bike is sold on, its wheels and its tyres, comes from the catalogue. The second command reads and
 * traces them as it does any sample photo. They are the makers' property: they and all that is made of
 * them here are ignored by git, and shown only in the founder's private preview.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { createCanvas, loadImage, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import { BIKES, BUILDS } from '../../packages/catalogue/src/index.ts';
import { solve } from '../../packages/core/src/trace.ts';
import { ROOT } from './as-app.ts';
import { CUT_OUT, REAL, readList, writeList, type Sample } from './samples-list.ts';

const CACHE = path.join(ROOT, '.cache', 'photos');

/** The picture's size, how much of its width the bike takes, and where the floor is in it. */
const W = 1800;
const H = 1296;
const ACROSS = 1640;
const FLOOR = 0.93;
/** White, so that laid over any light it leaves that light as it is wherever there is no bike. */
const GROUND = '#ffffff';
/** The bike without a ground is kept this much finer, for its wheels to be cut out of. */
const FINER = 1.6;
/** Between the chain and the shadow under it a tyre stands clear: so far below its middle, as shares of its height. */
const CLEAR = [0.6, 0.78];

/** A maker's file, from the cache or its site. One every few seconds: these are shops, not servers for us. */
async function fetched(url: string): Promise<Buffer> {
  const file = path.join(CACHE, createHash('sha256').update(url).digest('hex').slice(0, 20));
  if (!existsSync(file) || statSync(file).size < 1000) {
    await pause(4000);
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`could not fetch ${url}: ${answer.status}`);
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
  }
  return readFileSync(file);
}

/** Where the bike is in a picture without a ground: all that is not see-through. */
function boundsOf(picture: Canvas) {
  const { width: w, height: h } = picture;
  const { data } = picture.getContext('2d').getImageData(0, 0, w, h);
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 200) continue;
      [x0, x1] = [Math.min(x0, x), Math.max(x1, x + 1)];
      [y0, y1] = [Math.min(y0, y), Math.max(y1, y + 1)];
    }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** A point in a picture. */
type Point = readonly [number, number];

/**
 * The ellipse nearest to all of these points, as what says how far outside it a point is, in pixels. It is
 * let out until all but the furthest few of them are in it, for the knobs of a tyre.
 */
function ellipseThrough(points: readonly Point[]): (x: number, y: number) => number {
  const n = points.length;
  const [mx, my] = [0, 1].map((i) => points.reduce((sum, p) => sum + p[i], 0) / n);
  const unit = Math.max(...points.map(([x, y]) => Math.hypot(x - mx, y - my)));
  const terms = (x: number, y: number) => [x * x, x * y, y * y, x, y];
  // five numbers that make those terms come to 1 on every point, as nearly as can be
  const A = terms(0, 0).map(() => terms(0, 0));
  const f = terms(0, 0);
  for (const [x, y] of points) {
    const row = terms((x - mx) / unit, (y - my) / unit);
    row.forEach((v, i) => {
      f[i] += v;
      row.forEach((u, j) => (A[i][j] += v * u));
    });
  }
  if (!solve(A, f)) throw new Error('no ellipse goes through a tyre');
  const past = (px: number, py: number) => {
    const [x, y] = [(px - mx) / unit, (py - my) / unit];
    const over = terms(x, y).reduce((sum, v, i) => sum + v * f[i], -1);
    const steep = Math.hypot(2 * f[0] * x + f[1] * y + f[3], f[1] * x + 2 * f[2] * y + f[4]);
    return (over / steep) * unit;
  };
  const out = points.map(([x, y]) => past(x, y)).sort((p, q) => p - q);
  const [least, most] = [out[Math.floor(0.02 * n)], out[Math.floor(0.98 * n)]];
  // knobs are no more than a few millimetres of a wheel's 700: beyond that something else was taken for it
  if (most - least > 0.02 * unit)
    throw new Error(`a tyre's edge is ${(most - least).toFixed(0)} px out of round`);
  return (x, y) => past(x, y) - Math.max(0, most);
}

/**
 * A maker's picture without the shadow it has under the bike. The screen throws one of its own, which goes up
 * with the tyre when a lower one is put on; the picture's would stay behind. Near the floor the bike is no
 * more than its two tyres, so what is outside the round of both of them there is shadow.
 */
function unshadowed(picture: Image): Canvas {
  const { width: w, height: h } = picture;
  const canvas = createCanvas(w, h);
  const c = canvas.getContext('2d');
  c.drawImage(picture, 0, 0);
  const image = c.getImageData(0, 0, w, h);
  const solid = (x: number, y: number) => image.data[(y * w + x) * 4 + 3] >= 128;
  const { x: left, y: top, w: long, h: tall } = boundsOf(canvas);
  /** Where a row's first solid pixel begins, going from one place towards another. */
  const edge = (y: number, from: number, to: number): Point[] => {
    const step = Math.sign(to - from);
    for (let x = from; x !== to; x += step) if (solid(x, y)) return [[step > 0 ? x : x + 1, y + 0.5]];
    return [];
  };
  const rows = (from: number, to: number) =>
    Array.from({ length: Math.round(to - from) }, (_, i) => Math.round(from) + i);
  const between = Math.round(left + long / 2);
  /** The round of the tyre on one side, and the row its middle is on. */
  const tyre = (side: number) => {
    // nothing else of a bike reaches as far out as a tyre does there, and it does so at its middle's height
    const outer = rows(top + tall * 0.2, top + tall * 0.95).flatMap((y) => edge(y, side, between));
    const furthest = side ? Math.max(...outer.map(([x]) => x)) : Math.min(...outer.map(([x]) => x));
    const level = outer.filter(([x]) => Math.abs(x - furthest) <= 1);
    const middle = level.reduce((sum, [, y]) => sum + y, 0) / level.length;
    const r = top + tall - middle;
    // its other edge is behind the frame and the chain, but for a stretch under them
    const inner = rows(middle + CLEAR[0] * r, middle + CLEAR[1] * r).flatMap((y) => edge(y, between, side));
    const beside = outer.filter(([, y]) => y > middle - 0.4 * r && y < middle + CLEAR[1] * r);
    return { past: ellipseThrough([...beside, ...inner]), from: middle + 0.72 * r };
  };
  const both = [tyre(0), tyre(w - 1)];
  for (let y = Math.ceil(Math.max(...both.map(({ from }) => from))); y < h; y++)
    for (let x = 0; x < w; x++) {
      const outside = Math.min(...both.map(({ past }) => past(x + 0.5, y + 0.5)));
      image.data[(y * w + x) * 4 + 3] *= Math.min(1, Math.max(0, 0.5 - outside));
    }
  c.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Draws a picture at a scale of its own with its corner at a place. It is halved first as often as it is
 * twice too large, so that no fine line is skipped.
 */
function put(c: SKRSContext2D, picture: Canvas, scale: number, x: number, y: number) {
  let from = picture;
  let k = scale;
  for (; k < 0.5; k *= 2) {
    const half: Canvas = createCanvas(Math.ceil(from.width / 2), Math.ceil(from.height / 2));
    const pen = half.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(from, 0, 0, from.width / 2, from.height / 2);
    from = half;
  }
  c.imageSmoothingQuality = 'high';
  c.drawImage(from, x, y, from.width * k, from.height * k);
}

const sources = JSON.parse(readFileSync(path.join(import.meta.dirname, 'sources.json'), 'utf8')) as {
  studio: { bike: string; image: string }[];
};
mkdirSync(CACHE, { recursive: true });
mkdirSync(CUT_OUT, { recursive: true });
const made: Sample[] = [];
for (const { bike: id, image } of sources.studio) {
  const bike = BIKES.find((one) => one.id === id);
  const build = BUILDS.find((one) => one.bike === id);
  if (!bike || !build) throw new Error(`${id} is not in the catalogue as it is sold`);
  const picture = unshadowed(await loadImage(await fetched(image)));
  const at = boundsOf(picture);
  const lay = (fine: number, ground?: string) => {
    const canvas = createCanvas(Math.round(W * fine), Math.round(H * fine));
    const c = canvas.getContext('2d');
    if (ground) {
      c.fillStyle = ground;
      c.fillRect(0, 0, canvas.width, canvas.height);
    }
    const k = (ACROSS * fine) / at.w;
    put(c, picture, k, ((W - ACROSS) / 2) * fine - k * at.x, H * FLOOR * fine - k * (at.y + at.h));
    return canvas;
  };
  const name = `studio-${id}`;
  writeFileSync(path.join(REAL, `${name}.jpg`), lay(1, GROUND).toBuffer('image/jpeg', 93));
  writeFileSync(path.join(CUT_OUT, `${name}.png`), lay(FINER).toBuffer('image/png'));
  const top = Math.round(H * FLOOR - (at.h * ACROSS) / at.w);
  made.push({
    image: `${name}.jpg`,
    label: `${bike.maker} ${bike.name}, as ${bike.maker} pictures it`,
    studio: true,
    bike: id,
    tyreMm: build.tyreMm.rear.value,
    wheels: build.wheels,
    top,
  });
  console.log(`${name}: ${picture.width} by ${picture.height}, the bike ${at.w} by ${at.h}, top at ${top}`);
}
// in front of the riders' photos, which stay as they are
const list = readList();
writeList([...made, ...list.filter(({ image }) => !image.startsWith('studio-'))]);
