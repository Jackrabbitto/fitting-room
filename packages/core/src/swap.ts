import type { WheelFront } from './front.ts';
import type { RimWheel } from './rim.ts';
import { toPhoto, toRound } from './shape.ts';
import type { Pixels } from './types.ts';

/*
 * Another wheel put into a rider's photo.
 *
 * The rider's own rim and spokes come out; the maker's own photo of the new wheel goes in: rim,
 * lettering, spokes and all. Its size is not guessed. Its outer edge goes where the rider's tyre
 * meets the rim, its inner edge where the maker's published depth puts it, and it is laid down in
 * the same slanted ellipse the rider's wheel is seen in. Whatever stands in front of the wheel is
 * kept to the pixel, and so is everything outside the rim.
 *
 * Two things have to be made up, and both are small. Behind the old spokes: they are found as the
 * straight lines they are, and each is filled from the wall either side of it. Behind the old rim,
 * when the new one is shallower: a ring the photo never showed, filled by folding what lies just
 * inside it outward.
 *
 * The maker's photo was taken in a studio. Its blacks and whites are carried to the photo's own:
 * what the old rim's black and its white lettering came out as in this light; and the new rim is
 * given the old one's light, brighter where that was brighter.
 */

/** A maker's photo of a wheel, seen square-on and cut off its backdrop. */
export interface WheelPicture {
  w: number;
  h: number;
  /** RGBA, not premultiplied. */
  px: Pixels;
  /** Its centre, and the radii of its rim's outer and inner edges, in its own pixels. */
  cx: number;
  cy: number;
  rimOut: number;
  rimIn: number;
}

interface Level {
  w: number;
  h: number;
  /** RGBA, premultiplied, 0 to 255. */
  px: Float32Array;
}

/** A wheel picture made ready: at several sizes, so it can be drawn small without sparkling. */
export interface ReadyPicture {
  picture: WheelPicture;
  levels: Level[];
  /** What black and white came out as in the maker's studio, on the rim. */
  black: [number, number, number];
  white: [number, number, number];
}

type RGB = [number, number, number];
const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;

const median = (v: number[]) => {
  if (!v.length) return 0;
  v.sort((a, b) => a - b);
  return v[v.length >> 1];
};

/** The plain colour of a rim and the colour of its lettering, from pixels sampled over it. */
function blackAndWhite(samples: number[][], spare: RGB): { base: RGB; white: RGB; lettered: boolean } {
  const of = (list: number[][]): RGB => [0, 1, 2].map((c) => median(list.map((s) => s[c]))) as RGB;
  const base = of(samples);
  const l0 = lum(...base);
  const bright = samples.filter((s) => lum(s[0], s[1], s[2]) > l0 + 65);
  if (bright.length > samples.length * 0.015) {
    // the lettering's own white: the brighter half, clear of its blurred edges
    bright.sort((a, b) => lum(b[0], b[1], b[2]) - lum(a[0], a[1], a[2]));
    return { base, white: of(bright.slice(0, Math.max(1, bright.length >> 1))), lettered: true };
  }
  return { base, white: spare, lettered: false };
}

/** Makes a maker's wheel picture ready to draw. */
export function readyPicture(picture: WheelPicture): ReadyPicture {
  const { w, h, px } = picture;
  const first = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const a = px[i * 4 + 3] / 255;
    first[i * 4] = px[i * 4] * a;
    first[i * 4 + 1] = px[i * 4 + 1] * a;
    first[i * 4 + 2] = px[i * 4 + 2] * a;
    first[i * 4 + 3] = px[i * 4 + 3];
  }
  const levels: Level[] = [{ w, h, px: first }];
  while (levels.length < 4 && levels[levels.length - 1].w > 160) {
    const from = levels[levels.length - 1];
    const nw = from.w >> 1;
    const nh = from.h >> 1;
    const to = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        const a = (y * 2 * from.w + x * 2) * 4;
        const b = a + from.w * 4;
        for (let c = 0; c < 4; c++)
          to[(y * nw + x) * 4 + c] =
            (from.px[a + c] + from.px[a + 4 + c] + from.px[b + c] + from.px[b + 4 + c]) / 4;
      }
    }
    levels.push({ w: nw, h: nh, px: to });
  }
  const samples: number[][] = [];
  const depth = picture.rimOut - picture.rimIn;
  for (let deg = 0; deg < 360; deg += 1) {
    const c = Math.cos((deg * Math.PI) / 180);
    const s = Math.sin((deg * Math.PI) / 180);
    for (let k = 0.12; k < 0.9; k += 0.06) {
      const r = picture.rimIn + depth * k;
      const x = Math.min(w - 1, Math.max(0, Math.round(picture.cx + c * r - 0.5)));
      const y = Math.min(h - 1, Math.max(0, Math.round(picture.cy + s * r - 0.5)));
      const o = (y * w + x) * 4;
      if (px[o + 3] > 200) samples.push([px[o], px[o + 1], px[o + 2]]);
    }
  }
  const { base, white } = blackAndWhite(samples, [240, 240, 240]);
  // A rim that is not black (a coloured one, bare metal, a pale finish) keeps its colour: its black
  // is the studio's. Black carbon under studio lights comes out as bright as 107, and never more
  // than a shade off grey, on the makers' photos so far.
  const coloured = Math.max(...base) - Math.min(...base) > 30;
  const black: RGB = coloured || lum(...base) > 150 ? [34, 34, 36] : base;
  return { picture, levels, black, white };
}

/** The light on a rim is read in this many directions, and at this many depths. */
const LIGHT_TURNS = 180;
const LIGHT_ACROSS = 6;

/**
 * The light on the old rim, without its lettering: low sun along one side, shade on the other, the
 * shadow of a leaf. Where lettering or something in front hides the rim, it runs on from either side.
 *
 * @param cells  the rim's pixels, by direction and depth
 * @param sector the same pixels' brightness, in 36 directions
 */
function lightOn(
  cells: number[][],
  sector: number[][],
  px: Uint8ClampedArray,
  grey: Float32Array,
  base: RGB,
): Float32Array {
  // How bright the bare rim is round about: the darker part of a wide stretch, since lettering is
  // paler than the rim and never covers most of one.
  const usual = lum(...base);
  const bare = sector.map((_, s) => {
    const all = [-1, 0, 1].flatMap((d) => sector[(s + d + 36) % 36]);
    if (all.length < 12) return NaN;
    all.sort((a, b) => a - b);
    return all[Math.floor(all.length * 0.25)];
  });
  const n = LIGHT_TURNS * LIGHT_ACROSS;
  const known = new Uint8Array(n);
  let v = new Float32Array(n * 3);
  for (let c = 0; c < n; c++) {
    const near = bare[Math.floor((Math.floor(c / LIGHT_ACROSS) / LIGHT_TURNS) * 36)];
    const plain = cells[c].filter((i) => grey[i] < (near === near ? near : usual) + 48);
    if (plain.length < Math.max(2, 0.3 * cells[c].length)) continue;
    known[c] = 1;
    for (let ch = 0; ch < 3; ch++) v[c * 3 + ch] = median(plain.map((i) => px[i * 4 + ch])) - base[ch];
  }
  const beside = (c: number): number[] => {
    const t = Math.floor(c / LIGHT_ACROSS);
    const a = c % LIGHT_ACROSS;
    const out = [
      ((t + 1) % LIGHT_TURNS) * LIGHT_ACROSS + a,
      ((t + LIGHT_TURNS - 1) % LIGHT_TURNS) * LIGHT_ACROSS + a,
    ];
    if (a > 0) out.push(c - 1);
    if (a < LIGHT_ACROSS - 1) out.push(c + 1);
    return out;
  };
  // what is hidden, inward from what is seen
  const open: number[] = [];
  for (let c = 0; c < n; c++) if (!known[c]) open.push(c);
  let left = open;
  while (left.length && left.length < n) {
    const done: number[] = [];
    const later: number[] = [];
    for (const c of left) {
      const from = beside(c).filter((q) => known[q]);
      if (!from.length) later.push(c);
      else {
        for (let ch = 0; ch < 3; ch++)
          v[c * 3 + ch] = from.reduce((t, q) => t + v[q * 3 + ch], 0) / from.length;
        done.push(c);
      }
    }
    for (const c of done) known[c] = 1;
    left = later;
  }
  // evened out: more so where it was hidden, so no edge of the old lettering is left in it
  const even = (cells: Iterable<number>) => {
    const next = v.slice();
    for (const c of cells) {
      const from = beside(c);
      for (let ch = 0; ch < 3; ch++)
        next[c * 3 + ch] =
          (2 * v[c * 3 + ch] + from.reduce((t, q) => t + v[q * 3 + ch], 0)) / (2 + from.length);
    }
    v = next;
  };
  for (let pass = 0; pass < 40; pass++) even(open);
  for (let pass = 0; pass < 5; pass++) even(known.keys());
  return v;
}

/** The rider's wheel made ready for another to go in. */
export interface SwapLayer {
  wheel: RimWheel;
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** The box as photographed, RGBA. */
  orig: Uint8ClampedArray;
  /** The box with the rider's rim and spokes taken out, RGBA. */
  bare: Uint8ClampedArray;
  /** How much of each pixel stands in front of the wheel, 0 to 255. */
  front: Uint8Array;
  /** Each pixel's distance from the wheel's centre in round space, and its direction, in turns. */
  rho: Float32Array;
  turn: Float32Array;
  /** The offset between the outer edge's centre and the wheel's, in round space. */
  ex: number;
  ey: number;
  /** Inside this the bike's own hub, cassette and all are kept. */
  keep: number;
  /** What black and white came out as on the rider's own rim. */
  black: RGB;
  white: RGB;
  /**
   * How much brighter or darker than usual the old rim was, in red, green and blue: by direction,
   * and then by how far in from its outer edge. `LIGHT_TURNS * LIGHT_ACROSS * 3` long.
   */
  light: Float32Array;
  /** How far in from the outer edge the light was read, in photo pixels. */
  lightDeep: number;
  /** How many spokes were found and taken out, and where the valve was: for the checks. */
  spokes: number;
  valves: readonly { turn: number; score: number }[];
}

/** A straight line across the wheel, as a spoke lies: its direction and how far it passes from the centre. */
interface Line {
  psi: number;
  d: number;
  score: number;
}

/**
 * Finds the rider's spokes: straight lines out from near the hub to the rim, each unlike what lies
 * either side of it. A silver spoke can be brighter than the wall behind it at the top and darker
 * than the ground at the bottom, so each third of a line is judged on its own.
 */
function findSpokes(
  grey: (ux: number, uy: number) => number,
  hidden: (ux: number, uy: number) => boolean,
  rFrom: number,
  rTo: number,
  k: number,
  /** How many times wider a line that runs this way is in round space than in the photo. */
  widen: (psi: number) => number,
  /** How far from the centre a spoke's line may pass, in millimetres. */
  offMm: number,
): Line[] {
  const nPsi = 1440;
  const dMost = offMm * k;
  const dStep = Math.max(0.75, 1.4 * k);
  const nD = 2 * Math.floor(dMost / dStep) + 1;
  const score = new Float32Array(nPsi * nD);
  const step = Math.max(1.5, (rTo - rFrom) / 60);
  for (let a = 0; a < nPsi; a++) {
    const psi = (2 * Math.PI * a) / nPsi;
    const c = Math.cos(psi);
    const s = Math.sin(psi);
    const side = Math.max(2.2, 3.4 * k) * widen(psi);
    for (let b = 0; b < nD; b++) {
      const d = (b - (nD - 1) / 2) * dStep;
      const sums = [0, 0, 0];
      const counts = [0, 0, 0];
      for (let r = rFrom; r <= rTo; r += step) {
        const along = Math.sqrt(Math.max(0, r * r - d * d));
        const ux = c * along - s * d;
        const uy = s * along + c * d;
        if (hidden(ux, uy)) continue;
        const here = grey(ux, uy);
        const p = grey(ux - s * side, uy + c * side);
        const q = grey(ux + s * side, uy - c * side);
        // unlike both sides, the same way
        const u = here - p;
        const v = here - q;
        const ridge = u > 0 && v > 0 ? Math.min(u, v) : u < 0 && v < 0 ? Math.max(u, v) : 0;
        const third = Math.min(2, Math.floor((3 * (r - rFrom)) / (rTo - rFrom + 1e-6)));
        sums[third] += Math.max(-45, Math.min(45, ridge));
        counts[third]++;
      }
      let total = 0;
      let used = 0;
      for (let t = 0; t < 3; t++) {
        if (counts[t] < 4) continue;
        total += Math.abs(sums[t] / counts[t]);
        used++;
      }
      score[a * nD + b] = used >= 1 ? (total / used) * (used === 1 ? 0.7 : 1) : 0;
    }
  }
  const usual = median(Array.from(score).filter((_, i) => i % 7 === 0));
  const order = Array.from(score.keys())
    .filter((i) => score[i] > Math.max(3.2, usual * 3))
    .sort((p, q) => score[q] - score[p]);
  const found: Line[] = [];
  const round = (g: number) => {
    const a = Math.abs(g) % (2 * Math.PI);
    return a > Math.PI ? 2 * Math.PI - a : a;
  };
  const dirAt = (l: { psi: number; d: number }, r: number) =>
    l.psi + Math.asin(Math.max(-1, Math.min(1, l.d / r)));
  for (const i of order) {
    // A wheel has at most a few dozen, all much alike: stop where the scores fall away.
    if (found.length >= 28) break;
    if (found.length >= 8 && score[i] < 0.45 * found[Math.min(9, found.length - 1)].score) break;
    const line = {
      psi: (2 * Math.PI * Math.floor(i / nD)) / nPsi,
      d: ((i % nD) - (nD - 1) / 2) * dStep,
      score: score[i],
    };
    // The same spoke again runs beside one already found the whole way. Two spokes that meet at
    // the rim part company toward the hub.
    const same = found.some((f) => {
      const gap = (r: number) => round(dirAt(f, r) - dirAt(line, r)) * r;
      const near = gap(rFrom + 0.15 * (rTo - rFrom));
      const mid = gap((rFrom + rTo) / 2);
      const far = gap(rTo);
      const wide = 4.6 * k + 1.2;
      return (mid < wide && (near < wide || far < wide)) || Math.min(near, far) + mid < wide;
    });
    if (!same) found.push(line);
  }
  return found;
}

/** Fills the marked pixels of a box from the unmarked ones around them. */
function fillFrom(
  px: Uint8ClampedArray,
  w: number,
  h: number,
  hole: Uint8Array,
  wall: Uint8Array,
  passes: number,
) {
  // `hole`: 1 where a pixel is wanted. `wall`: 1 where a pixel may not lend its colour.
  const known = new Uint8Array(w * h);
  const at: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (hole[i]) at.push(i);
    else if (!wall[i]) known[i] = 1;
  }
  // inward, ring by ring, each pixel from the neighbours that have a colour already
  let left = at;
  for (let ring = 0; ring < 64 && left.length; ring++) {
    const later: number[] = [];
    const done: number[] = [];
    for (const i of left) {
      const x = i % w;
      const y = (i / w) | 0;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const qx = x + dx;
          const qy = y + dy;
          if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
          const q = qy * w + qx;
          if (!known[q]) continue;
          const f = dx && dy ? 0.7 : 1;
          r += px[q * 4] * f;
          g += px[q * 4 + 1] * f;
          b += px[q * 4 + 2] * f;
          n += f;
        }
      }
      if (n < 1.4) later.push(i);
      else {
        px[i * 4] = r / n;
        px[i * 4 + 1] = g / n;
        px[i * 4 + 2] = b / n;
        done.push(i);
      }
    }
    for (const i of done) known[i] = 1;
    if (!done.length) break;
    left = later;
  }
  // then evened out, so the fill runs smoothly from one side to the other
  for (let pass = 0; pass < passes; pass++) {
    for (const i of at) {
      const x = i % w;
      const y = (i / w) | 0;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const qx = x + dx;
        const qy = y + dy;
        if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
        const q = qy * w + qx;
        if (!known[q]) continue;
        r += px[q * 4];
        g += px[q * 4 + 1];
        b += px[q * 4 + 2];
        n++;
      }
      if (n) {
        px[i * 4] = r / n;
        px[i * 4 + 1] = g / n;
        px[i * 4 + 2] = b / n;
      }
    }
  }
}

/**
 * Makes the rider's wheel ready: takes its rim and spokes out, and reads the light on it.
 *
 * @param pxPerMm photo pixels per millimetre at this wheel
 * @param front   what stands in front of it
 */
export function prepareSwap(
  photo: Pixels,
  W: number,
  H: number,
  wheel: RimWheel,
  pxPerMm: number,
  front: WheelFront,
): SwapLayer {
  const { shape } = wheel;
  const R = wheel.edge.r;
  const k = pxPerMm;
  const round = toRound(shape);
  const back = toPhoto(shape);
  const ox = wheel.edge.cx - wheel.cx;
  const oy = wheel.edge.cy - wheel.cy;
  const ex = round.a * ox + round.b * oy;
  const ey = round.c * ox + round.d * oy;
  const reach = R + Math.hypot(ex, ey) + 12 * k + 3;
  const c = Math.cos(shape.phi);
  const s = Math.sin(shape.phi);
  const halfW = reach * Math.hypot(shape.q * c, s);
  const halfH = reach * Math.hypot(shape.q * s, c);
  const x0 = Math.max(0, Math.floor(wheel.cx - halfW));
  const y0 = Math.max(0, Math.floor(wheel.cy - halfH));
  const w = Math.max(1, Math.min(W, Math.ceil(wheel.cx + halfW)) - x0);
  const h = Math.max(1, Math.min(H, Math.ceil(wheel.cy + halfH)) - y0);

  const orig = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((y0 + y) * W + x0) * 4;
    orig.set(photo.subarray(from, from + w * 4), y * w * 4);
  }
  const inFront = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y0 + y - front.y0;
    if (fy < 0 || fy >= front.h) continue;
    for (let x = 0; x < w; x++) {
      const fx = x0 + x - front.x0;
      if (fx >= 0 && fx < front.w) inFront[y * w + x] = front.a[fy * front.w + fx];
    }
  }
  const rho = new Float32Array(w * h);
  const turn = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const py = y0 + y + 0.5 - wheel.cy;
    for (let x = 0; x < w; x++) {
      const px = x0 + x + 0.5 - wheel.cx;
      const ux = round.a * px + round.b * py;
      const uy = round.c * px + round.d * py;
      rho[y * w + x] = Math.hypot(ux, uy);
      const t = Math.atan2(uy, ux) / (2 * Math.PI);
      turn[y * w + x] = t < 0 ? t + 1 : t;
    }
  }

  const keep = front.hubMm * k;
  const inner = wheel.inner;
  const bare = new Uint8ClampedArray(orig);

  // --- the spokes, as lines, out of what shows through the wheel
  const cxBox = wheel.cx - x0;
  const cyBox = wheel.cy - y0;
  const placeOf = (ux: number, uy: number): [number, number] => [
    Math.min(w - 1.001, Math.max(0, cxBox + back.a * ux + back.b * uy - 0.5)),
    Math.min(h - 1.001, Math.max(0, cyBox + back.c * ux + back.d * uy - 0.5)),
  ];
  const greyBox = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) greyBox[i] = lum(orig[i * 4], orig[i * 4 + 1], orig[i * 4 + 2]);
  const grey = (ux: number, uy: number) => {
    const [x, y] = placeOf(ux, uy);
    const xi = x | 0;
    const yi = y | 0;
    const fx = x - xi;
    const fy = y - yi;
    const o = yi * w + xi;
    return (
      (greyBox[o] * (1 - fx) + greyBox[o + 1] * fx) * (1 - fy) +
      (greyBox[o + w] * (1 - fx) + greyBox[o + w + 1] * fx) * fy
    );
  };
  const hidden = (ux: number, uy: number) => {
    const [x, y] = placeOf(ux, uy);
    return inFront[Math.round(y) * w + Math.round(x)] > 60;
  };
  /** A strip's width in the photo is a spoke's; in round space, across the short axis, it is more. */
  const widen = (psi: number) => {
    const ax = -Math.sin(psi);
    const ay = Math.cos(psi);
    return 1 / Math.hypot(back.a * ax + back.b * ay, back.c * ax + back.d * ay);
  };
  // Spokes leave the hub from two flanges, some way either side of the wheel's own plane. From an
  // angle each set is seen shifted to its side, so its lines pass further from the centre.
  const slant = Math.sqrt(Math.max(0, 1 - shape.q * shape.q)) / shape.q;
  const offMm = 34 + 30 * Math.max(0, slant - 0.35);
  const spokes = findSpokes(
    grey,
    hidden,
    Math.max(keep, 40 * k, (offMm + 6) * k) + 2,
    inner - 4 * k,
    k,
    widen,
    offMm,
  );
  const hole = new Uint8Array(w * h);
  /** Each strip to be filled: a line, and how far either side of it. */
  const strips: { psi: number; d: number; half: number }[] = spokes.map((l) => ({
    psi: l.psi,
    d: l.d,
    half: (1.7 * k + 0.8) * widen(l.psi), // half a spoke, and the blur at its edges
  }));
  const owner = new Int16Array(w * h).fill(-1);
  const off = new Float32Array(w * h);
  const mark = (n: number, rFrom: number, rTo: number) => {
    const { psi, d, half } = strips[n];
    const lc = Math.cos(psi);
    const ls = Math.sin(psi);
    for (let r = Math.max(rFrom, Math.abs(d) + 1); r <= rTo; r += 0.6) {
      const along = Math.sqrt(Math.max(0, r * r - d * d));
      for (let o = -half; o <= half; o += 0.5) {
        const [x, y] = placeOf(lc * along - ls * (d + o), ls * along + lc * (d + o));
        const i = Math.round(y) * w + Math.round(x);
        if (hole[i] && Math.abs(off[i]) <= Math.abs(o)) continue;
        hole[i] = 1;
        owner[i] = n;
        off[i] = o;
      }
    }
  };
  strips.forEach((_, n) => mark(n, keep, inner + 1));

  // --- the valve: a stub in from the rim, thicker than a spoke, and often a colour of its own
  const colour = (ux: number, uy: number): RGB => {
    const [x, y] = placeOf(ux, uy);
    const i = (Math.round(y) * w + Math.round(x)) * 4;
    return [orig[i], orig[i + 1], orig[i + 2]];
  };
  const apart = (p: RGB, q: RGB) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / Math.sqrt(3);
  /** How unlike both its sides a stub this wide is, all the way across: a spoke is too thin to pass. */
  const stands = (vc: number, vs: number, r: number) => {
    const p = colour(vc * r - vs * 7.5 * k, vs * r + vc * 7.5 * k);
    const q = colour(vc * r + vs * 7.5 * k, vs * r - vc * 7.5 * k);
    let least = Infinity;
    for (const o of [-1.9, 0, 1.9]) {
      const mid = colour(vc * r - vs * o * k, vs * r + vc * o * k);
      least = Math.min(least, apart(mid, p), apart(mid, q));
    }
    return Math.max(0, least - 0.4 * apart(p, q));
  };
  const stub = Math.min(inner * 0.3, 26 * k);
  const stubs: { turn: number; score: number }[] = [];
  for (let deg = 0; deg < 360; deg += 0.5) {
    const vc = Math.cos((deg * Math.PI) / 180);
    const vs = Math.sin((deg * Math.PI) / 180);
    const line: number[] = [];
    for (let r = inner - stub; r < inner - 4 * k; r += 1)
      if (!hidden(vc * r, vs * r)) line.push(stands(vc, vs, r));
    if (line.length < stub * 0.4) continue;
    // most of its length has to stand out, not one bright pebble
    const score = median(line);
    if (score > 9) stubs.push({ turn: deg, score });
  }
  stubs.sort((p, q) => q.score - p.score);
  // One is the valve. Something in the background can look as much like one, and among leaves many
  // things do, so the next likeliest go too: a bit of wall filled with the wall beside it is not
  // missed, a second valve would be.
  const valves = stubs.slice(0, 1);
  for (const t of stubs) {
    const apartFrom = (v: { turn: number }) => Math.abs(((t.turn - v.turn + 540) % 360) - 180) > 8;
    if (valves.length < 4 && valves.every(apartFrom) && t.score > 0.4 * valves[0].score) valves.push(t);
  }
  for (const valve of valves) {
    const psi = (valve.turn * Math.PI) / 180;
    const vc = Math.cos(psi);
    const vs = Math.sin(psi);
    // in from the rim for as long as it goes on standing out
    let end = inner - stub;
    let gap = 0;
    while (end > inner * 0.62 && gap < 4 * k + 2) {
      end--;
      gap = stands(vc, vs, end) > valve.score * 0.4 ? 0 : gap + 1;
    }
    strips.push({ psi, d: 0, half: 4.8 * k + 1 });
    mark(strips.length - 1, end + gap - 3 * k, inner + 1);
  }
  // what may not lend its colour: the rim itself, and whatever is in front
  const wall = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (rho[i] > inner - 2) wall[i] = 1;
    if (inFront[i] > 24) wall[i] = 1;
    if (hole[i] && (rho[i] > inner - 2 || rho[i] < keep)) hole[i] = 0;
  }
  // Each strip is filled with what lies either side of it, folded over its edges and blended across,
  // so grass stays grass and corrugated iron stays corrugated.
  const rest = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!hole[i]) continue;
      const strip = strips[owner[i]];
      const lc = Math.cos(strip.psi);
      const ls = Math.sin(strip.psi);
      const o = off[i];
      let r = 0;
      let g = 0;
      let b = 0;
      let sum = 0;
      for (const side of [1, -1]) {
        const over = side * (2 * strip.half - side * o + 0.4) - o; // how far across, from here
        const [sx, sy] = placeOf(
          Math.cos(turn[i] * 2 * Math.PI) * rho[i] - ls * over,
          Math.sin(turn[i] * 2 * Math.PI) * rho[i] + lc * over,
        );
        const j = Math.round(sy) * w + Math.round(sx);
        if (hole[j] || wall[j]) continue;
        const f = 0.5 + (side * o) / (2 * strip.half) + 0.02;
        r += orig[j * 4] * f;
        g += orig[j * 4 + 1] * f;
        b += orig[j * 4 + 2] * f;
        sum += f;
      }
      if (sum > 0.05) {
        bare[i * 4] = r / sum;
        bare[i * 4 + 1] = g / sum;
        bare[i * 4 + 2] = b / sum;
      } else rest[i] = 1;
    }
  }
  fillFrom(bare, w, h, rest, wall, 16);

  // --- behind the old rim: what lies just inside it, folded outward
  // Seen from one side, the far part of the rim shows its inner wall as well, a few millimetres of
  // dark inside the edge that was read. The fold starts clear of it.
  const fold = inner - 2.5 - 11 * k * Math.sqrt(Math.max(0, 1 - shape.q * shape.q));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (rho[i] <= fold || rho[i] > reach) continue;
      const r = 2 * fold - rho[i];
      const th = turn[i] * 2 * Math.PI;
      const [fx0, fy0] = placeOf(Math.cos(th) * r, Math.sin(th) * r);
      const xi = fx0 | 0;
      const yi = fy0 | 0;
      const fx = fx0 - xi;
      const fy = fy0 - yi;
      const a = (yi * w + xi) * 4;
      const b = a + w * 4;
      for (let ch = 0; ch < 3; ch++)
        bare[i * 4 + ch] =
          (bare[a + ch] * (1 - fx) + bare[a + 4 + ch] * fx) * (1 - fy) +
          (bare[b + ch] * (1 - fx) + bare[b + 4 + ch] * fx) * fy;
    }
  }

  // --- the light on the old rim
  const samples: number[][] = [];
  const lightDeep = R - inner;
  const cells: number[][] = Array.from({ length: LIGHT_TURNS * LIGHT_ACROSS }, () => []);
  const sector: number[][] = Array.from({ length: 36 }, () => []);
  for (let i = 0; i < w * h; i++) {
    if (inFront[i] > 8 || rho[i] < inner + 2.5 * k) continue;
    const th = turn[i] * 2 * Math.PI;
    const fromEdge = Math.hypot(Math.cos(th) * rho[i] - ex, Math.sin(th) * rho[i] - ey);
    if (fromEdge > R - 5 * k) continue;
    if (x0 + (i % w) < 2 || x0 + (i % w) > W - 3 || y0 + i / w < 2 || y0 + i / w > H - 3) continue;
    samples.push([orig[i * 4], orig[i * 4 + 1], orig[i * 4 + 2]]);
    const across = Math.min(LIGHT_ACROSS - 1, Math.floor(((R - fromEdge) / lightDeep) * LIGHT_ACROSS));
    cells[Math.min(LIGHT_TURNS - 1, Math.floor(turn[i] * LIGHT_TURNS)) * LIGHT_ACROSS + across].push(i);
    sector[Math.min(35, Math.floor(turn[i] * 36))].push(greyBox[i]);
  }
  const bright: number[] = [];
  for (let i = 0; i < w * h; i += 5) bright.push(greyBox[i]);
  bright.sort((a, b) => a - b);
  const top = Math.min(236, Math.max(150, bright[Math.floor(bright.length * 0.985)] ?? 210));
  const { base, white } = blackAndWhite(samples, [top, top, top]);
  const usual = lum(...base);
  const light = lightOn(cells, sector, orig, greyBox, base);

  // --- the old lettering, where the new rim will not cover it
  const letters = new Uint8Array(w * h);
  const l0 = usual;
  const tint = (o: number) =>
    Math.max(orig[o], orig[o + 1], orig[o + 2]) - Math.min(orig[o], orig[o + 1], orig[o + 2]);
  const inkTint = Math.max(...white) - Math.min(...white);
  for (let i = 0; i < w * h; i++) {
    const th = turn[i] * 2 * Math.PI;
    const fromEdge = Math.hypot(Math.cos(th) * rho[i] - ex, Math.sin(th) * rho[i] - ey);
    if (
      fromEdge > R - 2 &&
      fromEdge < R + 9 * k &&
      greyBox[i] > l0 + 34 &&
      inFront[i] < 60 &&
      tint(i * 4) < inkTint + 34
    )
      letters[i] = 1;
  }
  clearLetters(bare, orig, w, h, letters, rho, turn, ex, ey, R, k, inFront);

  return {
    wheel,
    x0,
    y0,
    w,
    h,
    orig,
    bare,
    front: inFront,
    rho,
    turn,
    ex,
    ey,
    keep,
    black: base,
    white,
    light,
    lightDeep,
    spokes: spokes.length,
    valves,
  };
}

/**
 * Lettering that runs a little past the line drawn for the rim's edge would be left behind as
 * white crumbs beside the new rim. What is bright there and touches the line is painted over with
 * the tyre's own black next to it. A tyre's own lettering stands clear of the line and is left.
 */
function clearLetters(
  bare: Uint8ClampedArray,
  orig: Uint8ClampedArray,
  w: number,
  h: number,
  letters: Uint8Array,
  rho: Float32Array,
  turn: Float32Array,
  ex: number,
  ey: number,
  R: number,
  k: number,
  front: Uint8Array,
) {
  const edgeOf = (i: number) => {
    const th = turn[i] * 2 * Math.PI;
    return Math.hypot(Math.cos(th) * rho[i] - ex, Math.sin(th) * rho[i] - ey);
  };
  // outside the line the box is the photo's own, apart from these crumbs
  for (let i = 0; i < w * h; i++) {
    if (edgeOf(i) >= R - 1) {
      bare[i * 4] = orig[i * 4];
      bare[i * 4 + 1] = orig[i * 4 + 1];
      bare[i * 4 + 2] = orig[i * 4 + 2];
    }
  }
  const seen = new Uint8Array(w * h);
  const crumbs = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (!letters[start] || seen[start]) continue;
    const group = [start];
    seen[start] = 1;
    let touches = false;
    for (let g = 0; g < group.length; g++) {
      const i = group[g];
      if (edgeOf(i) < R + 1.2) touches = true;
      const x = i % w;
      const y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const qx = x + dx;
          const qy = y + dy;
          if (qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
          const q = qy * w + qx;
          if (letters[q] && !seen[q]) {
            seen[q] = 1;
            group.push(q);
          }
        }
      }
    }
    if (touches) {
      for (const i of group) {
        const x = i % w;
        const y = (i / w) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const qx = x + dx;
            const qy = y + dy;
            if (qx >= 0 && qy >= 0 && qx < w && qy < h && front[qy * w + qx] < 60) crumbs[qy * w + qx] = 1;
          }
        }
      }
    }
  }
  const wall = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const e = edgeOf(i);
    if (e < R - 1) {
      crumbs[i] = 0;
      wall[i] = 1; // the old rim, or what was folded over it
    }
    if (front[i] > 24 || e > R + 16 * k) wall[i] = 1;
  }
  fillFrom(bare, w, h, crumbs, wall, 10);
}

/** The picture's colour at a place, at the size it is being drawn: premultiplied RGBA. */
function look(ready: ReadyPicture, x: number, y: number, shrink: number, out: Float32Array) {
  const deep = Math.max(0, Math.min(ready.levels.length - 1, Math.log2(Math.max(1, shrink))));
  const l0 = Math.floor(deep);
  const f = deep - l0;
  out[0] = out[1] = out[2] = out[3] = 0;
  for (let n = 0; n < 2; n++) {
    const part = n === 0 ? 1 - f : f;
    if (part <= 0) continue;
    const level = ready.levels[Math.min(ready.levels.length - 1, l0 + n)];
    const s = level.w / ready.picture.w;
    const px = Math.min(level.w - 1.001, Math.max(0, x * s - 0.5));
    const py = Math.min(level.h - 1.001, Math.max(0, y * s - 0.5));
    const xi = px | 0;
    const yi = py | 0;
    const fx = px - xi;
    const fy = py - yi;
    const a = (yi * level.w + xi) * 4;
    const b = a + level.w * 4;
    const w00 = (1 - fx) * (1 - fy) * part;
    const w01 = fx * (1 - fy) * part;
    const w10 = (1 - fx) * fy * part;
    const w11 = fx * fy * part;
    for (let c = 0; c < 4; c++)
      out[c] +=
        level.px[a + c] * w00 + level.px[a + 4 + c] * w01 + level.px[b + c] * w10 + level.px[b + 4 + c] * w11;
  }
}

/**
 * Draws a maker's wheel into the rider's photo.
 *
 * @param inner where the new rim's inner edge goes, in photo pixels along the wheel's long axis
 * @param out   the box's pixels, RGBA, `w * h * 4` long: every pixel is written
 */
export function renderSwap(
  layer: SwapLayer,
  ready: ReadyPicture,
  inner: number,
  out: Uint8ClampedArray,
): void {
  const { w, h, orig, bare, front, rho, turn, ex, ey, keep, wheel, light, lightDeep } = layer;
  const pic = ready.picture;
  const R = wheel.edge.r;
  const band = R - inner;
  const A = ex * ex + ey * ey - band * band;
  // The maker's picture in this photo's light: its black is the old rim's black, and it varies about
  // that as much as this photo is bright, which is told by what white came out as in each.
  const gain = [0, 1, 2].map((c) =>
    Math.min(1.25, Math.max(0.3, layer.white[c] / Math.max(120, ready.white[c]))),
  );
  const tone = (v: number, c: number) => {
    const from = v - ready.black[c];
    // what is darker than the rim's own black has little room left below it here
    return layer.black[c] + from * gain[c] * (from < 0 ? 0.45 : 1);
  };
  const shrink = pic.rimOut / R;
  const got = new Float32Array(4);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    let red = orig[o];
    let green = orig[o + 1];
    let blue = orig[o + 2];
    const f = front[i];
    const r = rho[i];
    if (f < 255 && r > keep - 1) {
      const th = turn[i] * 2 * Math.PI;
      const ux = Math.cos(th) * r;
      const uy = Math.sin(th) * r;
      const inside = R - Math.hypot(ux - ex, uy - ey) + 0.5;
      let nr = bare[o];
      let ng = bare[o + 1];
      let nb = bare[o + 2];
      if (inside > 0) {
        // how far across the new rim this is: under 0 is inside its inner edge, among the spokes
        const B = ux * ex + uy * ey + inner * band;
        const C = r * r - inner * inner;
        const t = (B - Math.sqrt(Math.max(0, B * B - A * C))) / A;
        const at = t <= 0 ? (r / inner) * pic.rimIn : pic.rimIn + Math.min(1, t) * (pic.rimOut - pic.rimIn);
        look(ready, pic.cx + Math.cos(th) * at, pic.cy + Math.sin(th) * at, shrink, got);
        const alpha = (got[3] / 255) * Math.min(1, inside);
        if (alpha > 0.004) {
          // the old rim's light at this place, between the four nearest places it was read
          const tt = turn[i] * LIGHT_TURNS + LIGHT_TURNS - 0.5;
          const ta = Math.min(LIGHT_ACROSS - 1, Math.max(0, (inside / lightDeep) * LIGHT_ACROSS - 0.5));
          const t0 = Math.floor(tt);
          const a0 = Math.min(LIGHT_ACROSS - 2, Math.floor(ta));
          const ft = tt - t0;
          const fa = ta - a0;
          const p = ((t0 % LIGHT_TURNS) * LIGHT_ACROSS + a0) * 3;
          const q = (((t0 + 1) % LIGHT_TURNS) * LIGHT_ACROSS + a0) * 3;
          const add = (ch: number) =>
            0.85 *
            ((light[p + ch] * (1 - fa) + light[p + 3 + ch] * fa) * (1 - ft) +
              (light[q + ch] * (1 - fa) + light[q + 3 + ch] * fa) * ft);
          const un = 255 / Math.max(1, got[3]);
          nr += (tone(got[0] * un, 0) + add(0) - nr) * alpha;
          ng += (tone(got[1] * un, 1) + add(1) - ng) * alpha;
          nb += (tone(got[2] * un, 2) + add(2) - nb) * alpha;
        }
      }
      // eased into the bike's own hub, over a couple of pixels
      const into = Math.min(1, (r - keep + 1) / 2) * (1 - f / 255);
      red += (nr - red) * into;
      green += (ng - green) * into;
      blue += (nb - blue) * into;
    }
    out[o] = red;
    out[o + 1] = green;
    out[o + 2] = blue;
    out[o + 3] = 255;
  }
}
