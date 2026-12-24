import type { WheelFront } from './front.ts';
import type { Ground } from './ground.ts';
import type { RimWheel } from './rim.ts';
import { toPhoto, toRound } from './shape.ts';
import { oldSpokes, type Strip } from './spokes.ts';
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
 * inside it outward. A maker's own picture of a bike is on a ground of one colour, and there nothing
 * is made up: what is behind the wheel is known.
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
  /** How many spokes were found and taken out, and how many holes the rim has if they could be counted. */
  spokes: number;
  holes: number | null;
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
 * @param ground  the one colour of all that is behind it, in a picture that has one
 */
export function prepareSwap(
  photo: Pixels,
  W: number,
  H: number,
  wheel: RimWheel,
  pxPerMm: number,
  front: WheelFront,
  ground: Ground | null = null,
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
  /** Whether something in front of the wheel hides a place, or the photo ends before it. */
  const hidden = (ux: number, uy: number) => {
    const x = Math.round(cxBox + back.a * ux + back.b * uy - 0.5);
    const y = Math.round(cyBox + back.c * ux + back.d * uy - 0.5);
    return x < 1 || y < 1 || x > w - 2 || y > h - 2 || inFront[y * w + x] > 60;
  };
  const colour = (ux: number, uy: number): RGB => {
    const [x, y] = placeOf(ux, uy);
    const i = (Math.round(y) * w + Math.round(x)) * 4;
    return [orig[i], orig[i + 1], orig[i + 2]];
  };
  /** A strip's width in the photo is a spoke's; in round space, across the short axis, it is more. */
  const widen = (psi: number) => {
    const ax = -Math.sin(psi);
    const ay = Math.cos(psi);
    return 1 / Math.hypot(back.a * ax + back.b * ay, back.c * ax + back.d * ay);
  };
  const { spokes, valves, holes } = oldSpokes({ grey, colour, hidden, widen, inner, keep, k, q: shape.q });
  const hole = new Uint8Array(w * h);
  const strips = [...spokes, ...valves];
  const owner = new Int16Array(w * h).fill(-1);
  const off = new Float32Array(w * h);
  strips.forEach(({ psi, d, half, from, to }, n) => {
    const lc = Math.cos(psi);
    const ls = Math.sin(psi);
    for (let along = from; along <= to; along += 0.6) {
      for (let o = -half; o <= half; o += 0.5) {
        const [x, y] = placeOf(lc * along - ls * (d + o), ls * along + lc * (d + o));
        const i = Math.round(y) * w + Math.round(x);
        if (hole[i] && Math.abs(off[i]) <= Math.abs(o)) continue;
        hole[i] = 1;
        owner[i] = n;
        off[i] = o;
      }
    }
  });
  // what may not lend its colour: the rim itself, and whatever is in front
  const wall = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (rho[i] > inner - 2) wall[i] = 1;
    if (inFront[i] > 24) wall[i] = 1;
    if (hole[i] && (rho[i] > inner - 2 || rho[i] < keep)) hole[i] = 0;
  }
  // Each strip is filled with what lies either side of it, folded over its edges and blended across,
  // so grass stays grass and corrugated iron stays corrugated. Where its two sides go together they
  // are joined instead, so the side of a door stays straight and the seams in it whole.
  const rest = new Uint8Array(w * h);
  const usable = (strip: Strip) => {
    const lc = Math.cos(strip.psi);
    const ls = Math.sin(strip.psi);
    return (along: number, across: number) => {
      const o = strip.d + across;
      const [x, y] = placeOf(lc * along - ls * o, ls * along + lc * o);
      const j = Math.round(y) * w + Math.round(x);
      return hole[j] || wall[j] ? -1 : j;
    };
  };
  const ways = strips.map((strip) => {
    const at = usable(strip);
    const beside = strip.half + widen(strip.psi);
    return { at, beside, slant: joined(strip, beside, at, orig) };
  });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!hole[i]) continue;
      const strip = strips[owner[i]];
      const { at, beside, slant } = ways[owner[i]];
      const o = off[i];
      const th = turn[i] * 2 * Math.PI - strip.psi;
      const along = Math.cos(th) * rho[i];
      const across = rho[i] > NEAR_HUB_MM * k ? slant(along, o) : null;
      let r = 0;
      let g = 0;
      let b = 0;
      let sum = 0;
      for (const side of [1, -1]) {
        const to = across === null ? side * (2 * strip.half + 0.4) - o : side * beside;
        const j = at(along + (across ?? 0) * (to - o), to);
        if (j < 0) continue;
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

  if (ground) {
    const inOpening = Uint8Array.from(rho, (r) => (r > keep && r < fold ? 1 : 0));
    clearTo(ground, bare, w, h, inOpening, LEAST_SOLID_MM * k);
    for (let i = 0; i < w * h; i++) if (rho[i] >= fold && rho[i] <= reach) bare.set(ground, i * 4);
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
    holes,
  };
}

/** What is thinner than this through the opening of a wheel is something of the wheel: a spoke, or its edge. */
const LEAST_SOLID_MM = 5;
/** How far from the ground's colour a pixel is, in grey levels, that is not the ground. */
const NOT_GROUND = 30;

/**
 * Puts the ground back wherever something thin is left over it: the edges of old spokes, which no filling
 * takes out to the last trace. What is thicker was behind the wheel, a brake caliper mostly, and stays.
 *
 * @param of    1 where to look
 * @param least how thick a thing is that stays, in pixels
 */
function clearTo(ground: Ground, px: Uint8ClampedArray, w: number, h: number, of: Uint8Array, least: number) {
  // how far each pixel is inside something that is not the ground, and then how far from what is thick
  const far = w + h;
  const deep = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const off = Math.max(...ground.map((v, c) => Math.abs(px[i * 4 + c] - v)));
    deep[i] = of[i] && off > NOT_GROUND ? far : 0;
  }
  spread(deep, w, h);
  const thick = Float32Array.from(deep, (d) => (d >= least / 2 ? 0 : far));
  spread(thick, w, h);
  for (let i = 0; i < w * h; i++) if (of[i] && thick[i] > least / 2 + 2) px.set(ground, i * 4);
}

/** Lowers each value to the least there is about it and as much more as that is away, in pixels. */
function spread(v: Float32Array, w: number, h: number) {
  const least = (i: number, x: number, y: number, by: 1 | -1) => {
    let now = v[i];
    const beside = x - by >= 0 && x - by < w;
    const above = y - by >= 0 && y - by < h;
    if (beside) now = Math.min(now, v[i - by] + 1);
    if (above) {
      now = Math.min(now, v[i - by * w] + 1);
      if (beside) now = Math.min(now, v[i - by * w - by] + Math.SQRT2);
      if (x + by >= 0 && x + by < w) now = Math.min(now, v[i - by * w + by] + Math.SQRT2);
    }
    v[i] = now;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) least(y * w + x, x, y, 1);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) least(y * w + x, x, y, -1);
}

/** Nearer the hub than this the two sides of a strip are not joined: a brake disc is all edges. */
const NEAR_HUB_MM = 85;
/**
 * In lining up the two sides of a strip, in grey levels: what each pixel of slant costs, what each
 * pixel of change costs, and what a place counts for that cannot be seen. And when they go together
 * well enough to be joined: when they are this nearly the same, or this much nearer than chance.
 */
const JOIN = { slant: 0.15, change: 1.5, unseen: 6, alike: 7, chance: 0.4 };

/**
 * How the picture on one side of a strip goes on to the other: for a place in the strip, how far the
 * line through it moves along the strip for every pixel across, or nothing where the two sides do
 * not go together, as in grass.
 *
 * The two sides are lined up from one end to the other, each place on one with a place on the other
 * and in the same order. So the side of a door, the seam between two planks or the rib of a leaf
 * meets itself across the strip, and none can be left out.
 *
 * @param near how far across it is to what lies right beside the strip
 * @param at   the pixel at a place along and across the strip, or -1 where there is none to go by
 */
function joined(
  { from, to }: Strip,
  near: number,
  at: (along: number, across: number) => number,
  px: Uint8ClampedArray,
): (along: number, across: number) => number | null {
  const most = Math.ceil(3.5 * near); // how far either side may be moved, in half pixels
  const many = 2 * most + 1;
  const first = Math.floor(from);
  const n = Math.ceil(to) + 1 - first;
  if (n < 2) return () => null;
  // the pixels on either side, two to each pixel along
  const side = (o: number) =>
    Int32Array.from({ length: 2 * (n + most) }, (_, i) => at(first + (i - most) / 2, o));
  const one = side(-near);
  const two = side(near);
  // how unlike the two sides are at each place along the middle, for each way they could be moved
  const each = new Float32Array(n * many).fill(JOIN.unseen);
  const seen = new Uint8Array(n * many);
  const chance = new Float32Array(n);
  for (let i = 0; i < n; i++)
    for (let s = 0; s < many; s++) {
      const a = one[2 * (i + most) - s];
      const b = two[2 * i + s];
      if (a >= 0 && b >= 0) {
        seen[i * many + s] = 1;
        each[i * many + s] =
          (Math.abs(px[a * 4] - px[b * 4]) +
            Math.abs(px[a * 4 + 1] - px[b * 4 + 1]) +
            Math.abs(px[a * 4 + 2] - px[b * 4 + 2])) /
          3;
      }
      chance[i] += each[i * many + s] / many;
    }
  // a place is taken with the ones before and after it, so that one pixel's likeness counts for less
  const unlike = each.map((v, j) => ((each[j - many] ?? v) + v + (each[j + many] ?? v)) / 3);
  // the cheapest way along the strip: by how much the sides are moved at each place
  let cost = new Float32Array(many);
  let next = new Float32Array(many);
  const came = new Uint8Array(n * many);
  for (let i = 0; i < n; i++) {
    for (let s = 0; s < many; s++) {
      let least = Infinity;
      // no more than a pixel at each step, so that no two lines cross
      for (let was = Math.max(0, s - 2); was <= Math.min(many - 1, s + 2); was++) {
        const c = cost[was] + (JOIN.change * Math.abs(s - was)) / 2;
        if (c >= least) continue;
        least = c;
        came[i * many + s] = was;
      }
      next[s] = least + unlike[i * many + s] + (JOIN.slant * Math.abs(s - most)) / 2;
    }
    [cost, next] = [next, cost];
  }
  const way = new Int32Array(n);
  let last = cost.indexOf(Math.min(...cost));
  for (let i = n - 1; i >= 0; i--) {
    way[i] = i * many + last;
    last = came[way[i]];
  }
  const goes = Uint8Array.from(way, (_, i) => {
    let left = 0;
    let byChance = 0;
    let count = 0;
    for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j++) {
      if (!seen[way[j]]) continue;
      left += unlike[way[j]];
      byChance += chance[j];
      count++;
    }
    return left < Math.max(JOIN.alike * count, JOIN.chance * byChance) ? 1 : 0;
  });
  return (along, across) => {
    // the line through this place is the one that comes nearest to it
    const reach = Math.ceil(1.75 * Math.abs(across)) + 1;
    const mid = Math.round(along) - first;
    let best = Infinity;
    let line = -1;
    let slant = 0;
    for (let i = Math.max(0, mid - reach); i <= Math.min(n - 1, mid + reach); i++) {
      const leans = ((way[i] % many) - most) / 2 / near;
      const off = Math.abs(first + i + leans * across - along);
      if (off >= best) continue;
      best = off;
      line = i;
      slant = leans;
    }
    return line >= 0 && goes[line] ? slant : null;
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
