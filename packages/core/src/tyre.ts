import type { WheelFront } from './front.ts';
import type { Ground } from './ground.ts';
import { toPhoto, toRound, type Shape } from './shape.ts';
import type { Pixels } from './types.ts';

/*
 * Another tyre on a wheel in a rider's photo.
 *
 * The tyre is the photo's own. It is unrolled, the bits hidden behind the fork and the frame filled
 * from either side, and drawn back at the height the new width stands: taller for a wider tyre, over
 * what lay past the old one but behind the frame; lower for a narrower one, with what lay past the
 * old tyre drawn in after it, so a shadow on the ground stays under the tyre. In a maker's own picture
 * of a bike, on a ground of one colour, that ground is what a lower one leaves, and nothing is moved.
 *
 * Two things are this app's own drawing, and no maker's: the knobs of a gravel tyre, where a road
 * tyre in the photo gives way to one, and tan side walls. Both take the light of the tyre in the
 * photo.
 */

/** A wheel's tyre as the photo shows it: the two rings it lies between, in photo pixels. */
export interface TyreWheel {
  shape: Shape;
  /** Where tyre meets rim. */
  edge: { cx: number; cy: number; r: number };
  /** The tyre's outer edge. */
  tyre: { cx: number; cy: number; r: number };
}

export type Tread = 'own' | 'slick' | 'knobs';
export type SideWall = 'own' | 'black' | 'tan';

/** What to draw. */
export interface TyreLook {
  /** How far the new tyre stands past the rim's edge, in photo pixels along the wheel's long axis. */
  tall: number;
  tread: Tread;
  wall: SideWall;
  /**
   * Whether the rim beside it is the one in the photo. The tan of its old wall shows over that one's
   * edge, and black walls have to cover it; nothing of a new rim is to be covered.
   */
  ownRim?: boolean;
}

export interface TyreLayer {
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** How far the photo's own tyre stands past the rim's edge, in photo pixels. */
  tall: number;
  pxPerMm: number;
  /** Every pixel a tyre may cover: its place in the box. */
  at: Int32Array;
  /** How far across the tyre each of them is: 0 where it meets the rim, 1 at its edge, and on past it. */
  across: Float32Array;
  /** Its direction from the hub, in turns. */
  turn: Float32Array;
  /** How much of it stands in front of any tyre, 0 to 255. */
  front: Uint8Array;
  /**
   * On a ground of one colour, at the edges of what is in front: the photo's own colour, and how much of it is
   * the ground's light, RGBA. Clear anywhere else, and empty in any other photo.
   */
  edges: Uint8Array;
  /** The tyre unrolled, RGB: `turns` directions by `rows` places across it. */
  strip: Float32Array;
  turns: number;
  rows: number;
  /** The same without lettering or tread, on a coarse grid: `EVEN_TURNS` by `EVEN_ROWS`. */
  even: Float32Array;
  /** Its usual brightness. */
  usual: number;
  /** What lies past the tyre, unrolled: `farTurns` by `farRows`, from its edge to `far` past it. */
  past: Float32Array;
  farTurns: number;
  farRows: number;
  far: number;
  /** Where the old tyre really ends, all the way round, in the terms of `across`: 1 or a little more. */
  ends: Float32Array;
  /**
   * And how far out what lies past it can be drawn in from: as far as `far`, or to whatever has to
   * stay where it is, the frame beside the tyre or the photo's own edge.
   */
  stops: Float32Array;
  /** The one colour of all that is behind the bike, in a picture that has one. Nothing is drawn in from past it then. */
  ground: Ground | null;
  /** What white comes out as in this photo. */
  white: readonly [number, number, number];
  /** Whether the tyre in the photo has tan side walls, or cream or brown ones. */
  tanWalls: boolean;
  /** How far in over the rim's edge their tan shows, all the way round, in photo pixels. */
  tanIn: Float32Array;
}

const EVEN_TURNS = 180;
const EVEN_ROWS = 8;
/** The tallest tyre that can be drawn, past the rim's edge, in millimetres: a 60 mm one. */
const MOST_MM = 57;
/**
 * How far past the old tyre the surroundings are drawn in after a lower one, in millimetres. Much
 * nearer, and what fills the gap is pulled out so far that gravel looks smeared.
 */
const FAR_MM = 100;
/** Directions this near the frame, in degrees, may meet it further out than it was looked for. */
const NEAR_FRAME_DEG = 30;
/**
 * The old tyre may reach this far past the ring the ruler fits to it, by its knobs or by the ring
 * being a little out: at least the first, and the second at most. None of it is to be left behind.
 */
const PAST_MM = [4, 15] as const;
/** The surroundings are kept at more than the photo's own fineness, as they are drawn from twice over. */
const FINE = 1.5;
/** Where a tyre's side wall gives way to its tread, as a share of its height. */
const SHOULDER = 0.68;
/** Where a gravel tyre's outer knobs begin, as a share of its height. */
const KNOBS_FROM = 0.77;
/** How much warmer in colour than its tread a tyre's walls are, at least, if they are tan: see `tanWalled`. */
const TAN_FROM = 0.09;
/** The rim's edge is not read to better than this, in millimetres: a tan wall may show that far inside it. */
const TAN_IN_MM = 3;
/** A gravel tyre's knobs: from one to the next, in millimetres, along the tyre's edge. */
const KNOB_MM = 9.5;

const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Fills the unknown cells of an unrolled ring from the known ones either side, row by row. */
function fillRound(v: Float32Array, known: Uint8Array, turns: number, rows: number) {
  const empty: number[] = [];
  for (let r = 0; r < rows; r++) {
    const seen: number[] = [];
    for (let j = 0; j < turns; j++) if (known[j * rows + r]) seen.push(j);
    if (!seen.length) {
      empty.push(r);
      continue;
    }
    seen.forEach((a, n) => {
      const b = seen[(n + 1) % seen.length];
      const gap = (b - a + turns) % turns || turns;
      for (let s = 1; s < gap; s++) {
        const o = (((a + s) % turns) * rows + r) * 3;
        const f = s / gap;
        for (let c = 0; c < 3; c++)
          v[o + c] = v[(a * rows + r) * 3 + c] * (1 - f) + v[(b * rows + r) * 3 + c] * f;
      }
    });
  }
  // a row with nothing known anywhere takes after its neighbour
  for (const r of empty) {
    const from = Array.from({ length: rows }, (_, i) => i)
      .filter((i) => !empty.includes(i))
      .sort((p, q) => Math.abs(p - r) - Math.abs(q - r))[0];
    if (from === undefined) continue;
    for (let j = 0; j < turns; j++)
      for (let c = 0; c < 3; c++) v[(j * rows + r) * 3 + c] = v[(j * rows + from) * 3 + c];
  }
}

/**
 * Strikes out the stretches of an evened tyre that are not the tyre's own colour: print that fills
 * the whole stretch, or grass it was seen through. They are far off its usual tint, or far brighter
 * than the tyre some way either side. The light on a tyre changes too, but slowly.
 */
function doubt(even: Float32Array, sure: Uint8Array) {
  const middle = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1];
  for (let r = 0; r < EVEN_ROWS; r++) {
    const known: number[] = [];
    for (let j = 0; j < EVEN_TURNS; j++) if (sure[j * EVEN_ROWS + r]) known.push(j);
    if (known.length < 12) continue;
    const of = (j: number) => {
      const o = (j * EVEN_ROWS + r) * 3;
      const l = lum(even[o], even[o + 1], even[o + 2]);
      return { l, warm: (even[o] - even[o + 1]) / (l + 12), cool: (even[o + 1] - even[o + 2]) / (l + 12) };
    };
    const all = known.map((j) => ({ j, ...of(j) }));
    const warm = middle(all.map((c) => c.warm));
    const cool = middle(all.map((c) => c.cool));
    for (const c of all) {
      const about = all.filter((d) => {
        const off = Math.abs(d.j - c.j);
        return Math.min(off, EVEN_TURNS - off) <= 24;
      });
      const usual = middle(about.map((d) => d.l));
      if (Math.hypot(c.warm - warm, c.cool - cool) > 0.2 || c.l > 1.5 * usual + 8)
        sure[c.j * EVEN_ROWS + r] = 0;
    }
  }
}

/**
 * Whether a tyre has tan side walls, or cream or brown ones: warmer in colour than its tread, for two
 * thirds of the way round. How bright they are says nothing. Low sun turns the walls of a black tyre
 * far paler than its tread, and brown walls in shade are no paler than theirs. Nor is one warm side
 * enough: sunlight is warm, and shade is lit by a blue sky.
 *
 * In 84 readings of black tyres, on riders' photos and makers', none came to more than 0.03. A real
 * tan pair came to 0.34 and 0.36, and tan, cream and brown walls painted on the black ones to at
 * least 0.15.
 *
 * @param even as read, before any of it is doubted: what is far off the usual tint is what this is about
 */
function tanWalled(even: Float32Array, sure: Uint8Array, white: readonly [number, number, number]): boolean {
  /** The usual warmth of some rows of a stretch, in the photo's own white, or nothing if none was seen. */
  const warmth = (j: number, from: number, to: number) => {
    const all: number[] = [];
    for (let o = j * EVEN_ROWS + from; o < j * EVEN_ROWS + to; o++) {
      if (!sure[o]) continue;
      const [r, g, b] = white.map((w, c) => (even[o * 3 + c] * 255) / Math.max(1, w));
      all.push((r - b) / (lum(r, g, b) + 24));
    }
    all.sort((p, q) => p - q);
    return all.length ? (all[(all.length - 1) >> 1] + all[all.length >> 1]) / 2 : NaN;
  };
  const warmer = Array.from({ length: EVEN_TURNS }, (_, j) => warmth(j, 1, 5) - warmth(j, 6, EVEN_ROWS))
    .filter((v) => !Number.isNaN(v))
    .sort((p, q) => p - q);
  return warmer.length > 0 && warmer[Math.floor(warmer.length / 3)] > TAN_FROM;
}

/**
 * How far in over the rim's edge the tan of a tyre's walls shows in each direction, in photo pixels.
 * A camera blurs the two together there, and the edge is read a little out: painted black from the
 * edge as read, a tan wall leaves a bright line round the rim.
 *
 * @param rim the ring just inside the edge, unrolled from the edge inward, `steps` to `inPx`
 */
function tanOverRim(
  rim: { v: Float32Array; known: Uint8Array },
  steps: number,
  inPx: number,
  even: Float32Array,
  white: readonly [number, number, number],
): Float32Array {
  const warmth = (v: Float32Array, o: number) => {
    const [r, g, b] = white.map((w, c) => (v[o * 3 + c] * 255) / Math.max(1, w));
    return (r - b) / (lum(r, g, b) + 24);
  };
  const middle = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1] ?? 0;
  const turns = rim.known.length / steps;
  const deep: number[] = [];
  for (let j = 0; j < turns; j++)
    if (rim.known[(j + 1) * steps - 1]) deep.push(warmth(rim.v, (j + 1) * steps - 1));
  const wall = middle(Array.from({ length: EVEN_TURNS }, (_, j) => warmth(even, j * EVEN_ROWS + 3)));
  const bare = middle(deep);
  const tan = bare + 0.12 * (wall - bare);
  const reach = Float32Array.from({ length: turns }, (_, j) => {
    let r = 0;
    while (r < steps && rim.known[j * steps + r] && warmth(rim.v, j * steps + r) > tan) r++;
    return (r * inPx) / steps;
  });
  return evenly(reach, 4, 3, Math.max);
}

/** Gives an unrolled picture back the edge that being drawn from twice over takes off it. */
function crisp(v: Float32Array, turns: number, rows: number) {
  const was = v.slice();
  for (let j = 0; j < turns; j++) {
    const before = ((j + turns - 1) % turns) * rows;
    const after = ((j + 1) % turns) * rows;
    for (let r = 1; r < rows - 1; r++) {
      const o = j * rows + r;
      for (let c = 0; c < 3; c++) {
        const about =
          (was[(o - 1) * 3 + c] +
            was[(o + 1) * 3 + c] +
            was[(before + r) * 3 + c] +
            was[(after + r) * 3 + c]) /
          4;
        v[o * 3 + c] = clamp(was[o * 3 + c] + 1.1 * (was[o * 3 + c] - about), 0, 255);
      }
    }
  }
}

const NEAR_TURNS = 720;
const NEAR_ROWS = 60;

/** The largest (or smallest) of a ring of numbers within `about` places of each, then evened over `over`. */
function evenly(
  v: Float32Array,
  about: number,
  over: number,
  pick: (p: number, q: number) => number,
): Float32Array {
  const n = v.length;
  const picked = v.map((first, j) => {
    let most = first;
    for (let d = -about; d <= about; d++) most = pick(most, v[(j + d + n) % n]);
    return most;
  });
  return picked.map((_, j) => {
    let sum = 0;
    for (let d = -over; d <= over; d++) sum += picked[(j + d + n) % n];
    return sum / (2 * over + 1);
  });
}

/** Reads one of a wheel's masks at a pixel of the photo: 0 outside its box. */
const maskAt =
  ({ x0, y0, w, h }: WheelFront, mask: Uint8Array) =>
  (x: number, y: number): number =>
    x < x0 || y < y0 || x >= x0 + w || y >= y0 + h ? 0 : mask[(y - y0) * w + x - x0];

/**
 * How far past the ring fitted to it the old tyre reaches in each direction, in millimetres: to
 * where the photo turns from the tyre's brightness to that of what is behind it, and stays there.
 * Where it never does within reach, it is a shadow on the ground, which should stay.
 *
 * @param near the first `2 * PAST_MM[1]` millimetres past the ring, unrolled
 */
function tyreEnds(near: Float32Array, known: Uint8Array, even: Float32Array): Float32Array {
  const [least, most] = PAST_MM;
  const step = (2 * most) / NEAR_ROWS;
  const found = new Float32Array(NEAR_TURNS).fill(least);
  for (let j = 0; j < NEAR_TURNS; j++) {
    const l = Array.from({ length: NEAR_ROWS }, (_, r) => {
      const o = j * NEAR_ROWS + r;
      return known[o] ? lum(near[o * 3], near[o * 3 + 1], near[o * 3 + 2]) : NaN;
    });
    const beyond = l
      .slice(NEAR_ROWS >> 1)
      .filter((v) => !Number.isNaN(v))
      .sort((p, q) => p - q);
    if (beyond.length < 10) continue;
    const e = (Math.floor((j * EVEN_TURNS) / NEAR_TURNS) * EVEN_ROWS + EVEN_ROWS - 2) * 3;
    const tyre = lum(even[e], even[e + 1], even[e + 2]);
    const behind = beyond[beyond.length >> 1];
    if (Math.abs(behind - tyre) < 12) continue; // the same shade: nothing left behind would show
    const half = (behind + tyre) / 2;
    const past = (v: number) => (behind > tyre ? v > half : v < half);
    const hold = Math.ceil(2.5 / step);
    for (let r = 0; r * step < most; r++) {
      if (!l.slice(r, r + hold).every((v) => past(v))) continue;
      found[j] = Math.max(least, r * step + 1);
      break;
    }
  }
  // The furthest within some degrees, so that what is between two knobs goes with them; then evened,
  // so that one direction is not drawn in from much further out than the next.
  return evenly(found, 18, 12, Math.max);
}

/** How far from a ground's colour, in grey levels, is still the ground: there the last of a tyre's blur is gone. */
const GROUND_WITHIN = 14;
/** Two knobs differ by no more than this, in millimetres: what stands out further is a part of the bike. */
const KNOB_MORE_MM = 3;
/** The furthest found this many directions to either side counts, so that knobs go whole. */
const KNOB_WAYS = 3;

/**
 * The same on a ground of one colour, where it can be told to the pixel: out to the first of the ground.
 * Where a part of the bike is right behind the tyre there is none of it so near, and the tyre is taken to
 * end where it usually does.
 */
function tyreEndsOn(ground: Ground, near: Float32Array, known: Uint8Array): Float32Array {
  const step = (2 * PAST_MM[1]) / NEAR_ROWS;
  const found = Float32Array.from({ length: NEAR_TURNS }, (_, j) => {
    for (let r = 0; r * step < PAST_MM[1] && known[j * NEAR_ROWS + r]; r++) {
      const o = (j * NEAR_ROWS + r) * 3;
      if (ground.every((v, c) => Math.abs(near[o + c] - v) < GROUND_WITHIN)) return r * step;
    }
    return Infinity;
  });
  const seen = found.filter(Number.isFinite).sort();
  const usual = seen.length ? seen[seen.length >> 1] : PAST_MM[0];
  return evenly(
    found.map((mm) => (mm > usual + KNOB_MORE_MM ? usual : mm)),
    KNOB_WAYS,
    0,
    Math.max,
  );
}

/** How far a part's soft edge reaches, in photo pixels. */
const SOFT_PX = 2;
/** What was not traced as the bike is a part of it only if it is this far from the ground's colour, in grey levels. */
const PLAINLY = 70;
/** Of a piece as pale as the ground, how much has to have been traced as the bike for it to be lettering on it. */
const LETTERING = 0.8;

/**
 * Which pixels of a box are bare ground, of those that may be. The colour says where it ends to the pixel, and
 * the tracing, which is out by a few at an edge, which pieces of that colour are the bike's own.
 *
 * @param pale   1 where a pixel is of the ground's colour
 * @param traced whether a place was traced as the bike
 */
function bareGround(pale: Uint8Array, w: number, h: number, traced: (i: number) => boolean): Uint8Array {
  const bare = Uint8Array.from(pale);
  const met = new Uint8Array(w * h);
  const piece = new Int32Array(w * h);
  for (let from = 0; from < w * h; from++) {
    if (!pale[from] || met[from]) continue;
    let size = 0;
    const add = (i: number) => {
      if (!pale[i] || met[i]) return;
      met[i] = 1;
      piece[size++] = i;
    };
    add(from);
    let on = 0;
    for (let n = 0; n < size; n++) {
      const i = piece[n];
      if (traced(i)) on++;
      if (i % w) add(i - 1);
      if (i % w < w - 1) add(i + 1);
      if (i >= w) add(i - w);
      if (i < w * (h - 1)) add(i + w);
    }
    if (on > size * LETTERING) for (let n = 0; n < size; n++) bare[piece[n]] = 0;
  }
  return bare;
}

/**
 * What a wider tyre goes behind on such a ground. All there is past the old one is the bike, and at the edges
 * of its parts some of the ground's light is in the photo's own pixels: the new tyre is to have that share.
 *
 * @param of    the pixels a tyre may cover: their places in the box, how far across the tyre each is, whether
 *              it is past the old one, and how much of it stands in front, which is put right here
 * @param hides how much of a photo pixel was traced as the bike
 * @returns the photo's own colour at those edges, and how much of it is the ground's light: `TyreLayer.edges`
 */
function litEdges(
  [r, g, b]: Ground,
  photo: Pixels,
  W: number,
  { x0, y0, w, h }: { x0: number; y0: number; w: number; h: number },
  of: { at: number[]; across: number[]; hidden: number[]; tall: number; isPast: (n: number) => boolean },
  hides: (x: number, y: number) => number,
): Uint8Array {
  const { at, across, hidden } = of;
  const inPhoto = (i: number) => ((y0 + Math.floor(i / w)) * W + x0 + (i % w)) * 4;
  const traced = (i: number) => hides(x0 + (i % w), y0 + Math.floor(i / w)) > 127;
  const off = Uint8Array.from({ length: w * h }, (_, i) => {
    const o = inPhoto(i);
    return Math.max(Math.abs(photo[o] - r), Math.abs(photo[o + 1] - g), Math.abs(photo[o + 2] - b));
  });
  // from the old tyre's own soft edge outward
  const from = 1 - (2 * SOFT_PX) / of.tall;
  const pale = new Uint8Array(w * h);
  at.forEach((i, n) => (pale[i] = across[n] > from && off[i] < GROUND_WITHIN ? 1 : 0));
  const bare = bareGround(pale, w, h, traced);
  const edges = new Uint8Array(at.length * 4);
  at.forEach((i, n) => {
    if (across[n] <= from) return;
    if (bare[i]) {
      hidden[n] = 0;
      return;
    }
    let [most, lit, known] = [0, false, false];
    for (let dy = -SOFT_PX; dy <= SOFT_PX; dy++) {
      for (let dx = -SOFT_PX; dx <= SOFT_PX; dx++) {
        const j = i + dy * w + dx;
        if (j < 0 || j >= w * h) continue;
        most = Math.max(most, off[j]);
        lit ||= bare[j] > 0;
        known ||= traced(j);
      }
    }
    // neither traced nor plain to see, it is the last of the old tyre's blur
    if (of.isPast(n)) hidden[n] = known || most >= PLAINLY ? 255 : 0;
    if (!lit || !hidden[n]) return;
    const o = inPhoto(i);
    edges.set([photo[o], photo[o + 1], photo[o + 2], 255 * (1 - off[i] / most)], n * 4);
  });
  return edges;
}

/**
 * Makes a wheel's tyre ready to be drawn at another width.
 *
 * @param pxPerMm photo pixels per millimetre at this wheel
 * @param front   what stands in front of the wheel, and what of the frame lies past the tyre
 * @param white   what white comes out as in this photo
 * @param ground  the one colour of all that is behind the bike, in a picture that has one
 */
export function prepareTyre(
  photo: Pixels,
  W: number,
  H: number,
  { shape, edge, tyre }: TyreWheel,
  pxPerMm: number,
  front: WheelFront,
  white: readonly [number, number, number],
  ground: Ground | null = null,
): TyreLayer {
  const R = edge.r;
  const tall = Math.max(4, tyre.r - R);
  const round = toRound(shape);
  const back = toPhoto(shape);
  // the outer ring's centre, from the inner one's, in round space
  const ex = round.a * (tyre.cx - edge.cx) + round.b * (tyre.cy - edge.cy);
  const ey = round.c * (tyre.cx - edge.cx) + round.d * (tyre.cy - edge.cy);
  const far = (FAR_MM * pxPerMm) / tall;
  const inPx = 2 + TAN_IN_MM * pxPerMm;
  const most = Math.max((MOST_MM * pxPerMm) / tall, 1 + far) + 2 / tall;

  const reach = R + most * tall + most * Math.hypot(ex, ey);
  const c = Math.cos(shape.phi);
  const s = Math.sin(shape.phi);
  const halfW = reach * Math.hypot(shape.q * c, s);
  const halfH = reach * Math.hypot(shape.q * s, c);
  const x0 = Math.max(0, Math.floor(edge.cx - halfW));
  const y0 = Math.max(0, Math.floor(edge.cy - halfH));
  const w = Math.max(1, Math.min(W, Math.ceil(edge.cx + halfW)) - x0);
  const h = Math.max(1, Math.min(H, Math.ceil(edge.cy + halfH)) - y0);

  /** How much of a photo pixel is taken up by something in front of a tyre. */
  const [over, by] = [maskAt(front, front.a), maskAt(front, front.beside)];
  const hides = (x: number, y: number): number => Math.max(over(x, y), by(x, y));

  // --- every pixel a tyre may cover, and where across the tyre it lies
  const at: number[] = [];
  const across: number[] = [];
  const turn: number[] = [];
  const hidden: number[] = [];
  const A = ex * ex + ey * ey - tall * tall;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x0 + x + 0.5 - edge.cx;
      const dy = y0 + y + 0.5 - edge.cy;
      const ux = round.a * dx + round.b * dy;
      const uy = round.c * dx + round.d * dy;
      // the ring through this pixel, of those between the tyre's two and on past them
      const B = ux * ex + uy * ey + R * tall;
      const C = ux * ux + uy * uy - R * R;
      const D = B * B - A * C;
      if (D < 0) continue; // two rings that cross leave places outside them that none passes through
      const t = C / (B + Math.sqrt(D));
      if (!(t >= -(inPx + 1) / tall && t <= most)) continue;
      const a = Math.atan2(uy - t * ey, ux - t * ex) / (2 * Math.PI);
      at.push(y * w + x);
      across.push(t);
      turn.push(a < 0 ? a + 1 : a);
      hidden.push(hides(x0 + x, y0 + y));
    }
  }

  // --- the tyre, and what lies past it, unrolled
  const turns = Math.round(clamp(2 * Math.PI * tyre.r, 720, 4096));
  const rows = Math.max(6, Math.ceil(tall));
  const farTurns = Math.round(turns * FINE);
  const farRows = Math.max(4, Math.ceil(far * tall * FINE));
  /** Where a place across the tyre is in the photo, along a direction from the hub. */
  const placeOf = (t: number, ac: number, as: number): [number, number] => {
    const ux = t * ex + (R + t * tall) * ac;
    const uy = t * ey + (R + t * tall) * as;
    return [edge.cx + back.a * ux + back.b * uy, edge.cy + back.c * ux + back.d * uy];
  };
  const unroll = (
    turns: number,
    n: number,
    from: number | Float32Array,
    to: number,
    hides: (x: number, y: number) => number,
  ) => {
    const v = new Float32Array(turns * n * 3);
    const known = new Uint8Array(turns * n);
    for (let j = 0; j < turns; j++) {
      const a = (2 * Math.PI * (j + 0.5)) / turns;
      const ac = Math.cos(a);
      const as = Math.sin(a);
      const start = typeof from === 'number' ? from : from[Math.floor((j * from.length) / turns)];
      for (let r = 0; r < n; r++) {
        const t = start + ((to - start) * (r + 0.5)) / n;
        const place = placeOf(t, ac, as);
        const px = place[0] - 0.5;
        const py = place[1] - 0.5;
        if (px < 0 || py < 0 || px > W - 1.001 || py > H - 1.001) continue;
        const xi = px | 0;
        const yi = py | 0;
        if (hides(xi, yi) + hides(xi + 1, yi) + hides(xi, yi + 1) + hides(xi + 1, yi + 1) > 120) continue;
        const fx = px - xi;
        const fy = py - yi;
        const o = (yi * W + xi) * 4;
        const q = o + W * 4;
        known[j * n + r] = 1;
        for (let ch = 0; ch < 3; ch++)
          v[(j * n + r) * 3 + ch] =
            (photo[o + ch] * (1 - fx) + photo[o + 4 + ch] * fx) * (1 - fy) +
            (photo[q + ch] * (1 - fx) + photo[q + 4 + ch] * fx) * fy;
      }
    }
    return { v, known };
  };
  // clear of both its edges, which are blurred into what is either side
  const blur = Math.min(0.12, 1.3 / tall);
  const own = unroll(turns, rows, blur, 1 - blur, hides);

  // --- the tyre with its lettering and tread evened out: the darker part of each stretch, since
  // what is printed on a tyre is paler than it
  const even = new Float32Array(EVEN_TURNS * EVEN_ROWS * 3);
  const sure = new Uint8Array(EVEN_TURNS * EVEN_ROWS);
  const wide = turns / EVEN_TURNS;
  for (let j = 0; j < EVEN_TURNS; j++) {
    for (let r = 0; r < EVEN_ROWS; r++) {
      const cells: number[] = [];
      const r0 = Math.floor((r * rows) / EVEN_ROWS);
      const r1 = Math.max(r0 + 1, Math.floor(((r + 1) * rows) / EVEN_ROWS));
      const step = Math.max(1, Math.floor(wide / 4));
      for (let g = Math.floor((j - 1.5) * wide); g < (j + 2.5) * wide; g += step) {
        const col = (((g % turns) + turns) % turns) * rows;
        for (let q = r0; q < r1; q++) if (own.known[col + q]) cells.push(col + q);
      }
      if (cells.length < 6) continue;
      const bright = (o: number) => lum(own.v[o * 3], own.v[o * 3 + 1], own.v[o * 3 + 2]);
      cells.sort((p, q) => bright(p) - bright(q));
      const mid = cells.slice(Math.floor(cells.length * 0.2), Math.max(1, Math.ceil(cells.length * 0.55)));
      sure[j * EVEN_ROWS + r] = 1;
      for (let ch = 0; ch < 3; ch++)
        even[(j * EVEN_ROWS + r) * 3 + ch] = mid.reduce((t, o) => t + own.v[o * 3 + ch], 0) / mid.length;
    }
  }
  const tanWalls = tanWalled(even, sure, white);
  const steps = Math.ceil(2 * inPx);
  const tanIn = tanWalls
    ? tanOverRim(unroll(NEAR_TURNS, steps, 0, -inPx / tall, hides), steps, inPx, even, white)
    : new Float32Array(NEAR_TURNS);
  doubt(even, sure);
  fillRound(own.v, own.known, turns, rows);
  fillRound(even, sure, EVEN_TURNS, EVEN_ROWS);

  // --- what lies past it, from where the old tyre really ends in each direction
  const near = unroll(NEAR_TURNS, NEAR_ROWS, 1, 1 + (PAST_MM[1] * 2 * pxPerMm) / tall, hides);
  const past = ground ? tyreEndsOn(ground, near.v, near.known) : tyreEnds(near.v, near.known, even);
  const ends = past.map((mm) => 1 + (1.6 + mm * pxPerMm) / tall);
  const isPast = (n: number) => across[n] > ends[Math.floor(turn[n] * NEAR_TURNS) % NEAR_TURNS];
  const edges = ground
    ? litEdges(ground, photo, W, { x0, y0, w, h }, { at, across, hidden, tall, isPast }, hides)
    : new Uint8Array(0);
  /** How far out from the old tyre's end, in each direction, before a place where nothing may be moved. */
  const until = (stays: (x: number, y: number, way: number) => boolean) =>
    ends.map((end, way) => {
      const a = (2 * Math.PI * (way + 0.5)) / NEAR_TURNS;
      const [ac, as] = [Math.cos(a), Math.sin(a)];
      for (let t = 1; t < 1 + far; t += 0.7 / tall) {
        const [x, y] = placeOf(t, ac, as).map(Math.floor);
        if (stays(x, y, way)) return Math.max(end, t);
      }
      return 1 + far;
    });
  const beside = maskAt(front, front.beside);
  const framed = evenly(
    until((x, y) => beside(x, y) > 127).map((t) => (t < 1 + far ? 1 : 0)),
    Math.round((NEAR_FRAME_DEG * NEAR_TURNS) / 360),
    0,
    Math.max,
  );
  const lookedAt = (x: number, y: number) =>
    x >= front.x0 && y >= front.y0 && x < front.x0 + front.w && y < front.y0 + front.h;
  const stops = ground
    ? ends
    : evenly(
        until(
          (x, y, way) =>
            x < 0 || y < 0 || x >= W || y >= H || beside(x, y) > 127 || (framed[way] > 0 && !lookedAt(x, y)),
        ),
        4,
        6,
        Math.min,
      );
  // the frame's own colours count here: a dark gap beside it is what a lower tyre leaves more of
  const beyond = unroll(farTurns, farRows, ends, 1 + far, maskAt(front, front.a));
  fillRound(beyond.v, beyond.known, farTurns, farRows);
  crisp(beyond.v, farTurns, farRows);

  const bright = Array.from({ length: EVEN_TURNS * EVEN_ROWS }, (_, o) =>
    lum(even[o * 3], even[o * 3 + 1], even[o * 3 + 2]),
  ).sort((p, q) => p - q);
  return {
    x0,
    y0,
    w,
    h,
    tall,
    pxPerMm,
    at: Int32Array.from(at),
    across: Float32Array.from(across),
    turn: Float32Array.from(turn),
    front: Uint8Array.from(hidden),
    edges,
    strip: own.v,
    turns,
    rows,
    even,
    usual: bright[bright.length >> 1],
    past: beyond.v,
    farTurns,
    farRows,
    far,
    ends,
    stops,
    ground,
    white,
    tanWalls,
    tanIn,
  };
}

/** An unrolled ring's colour between its cells: `turn` in turns, `across` from 0 to 1. */
function lookUp(
  v: Float32Array,
  turns: number,
  rows: number,
  turn: number,
  across: number,
  out: Float32Array,
) {
  const j = turn * turns - 0.5 + turns;
  const r = clamp(across * rows - 0.5, 0, rows - 1.001);
  const j0 = Math.floor(j);
  const r0 = Math.floor(r);
  const fj = j - j0;
  const fr = r - r0;
  const a = ((j0 % turns) * rows + r0) * 3;
  const b = (((j0 + 1) % turns) * rows + r0) * 3;
  for (let c = 0; c < 3; c++)
    out[c] =
      (v[a + c] * (1 - fr) + v[a + 3 + c] * fr) * (1 - fj) + (v[b + c] * (1 - fr) + v[b + 3 + c] * fr) * fj;
}

/** Whether a tyre's colour at one spot is far from its evened colour there: print, not rubber. */
function strayed(at: Float32Array, even: Float32Array): boolean {
  const a = lum(at[0], at[1], at[2]);
  const e = lum(even[0], even[1], even[2]);
  const warm = (at[0] - at[1]) / (a + 12) - (even[0] - even[1]) / (e + 12);
  const cool = (at[1] - at[2]) / (a + 12) - (even[1] - even[2]) / (e + 12);
  return Math.hypot(warm, cool) > 0.2 || a > 2.2 * e + 24;
}

/** 0 below `from`, 1 above `to`, and eased between. */
const ease = (v: number, from: number, to: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Draws the tyre at another width, or with other side walls.
 *
 * @param out the box's pixels, RGBA, `w * h * 4` long, to lay over the photo: clear wherever the
 *            photo stands as it is
 * @returns whether there is anything to lay over it at all
 */
export function renderTyre(layer: TyreLayer, look: TyreLook, out: Uint8ClampedArray): boolean {
  const { tall, at, across, turn, front, strip, turns, rows, even, past, far, ends, stops, pxPerMm } = layer;
  const { tanIn, ground, edges } = layer;
  out.fill(0);
  const wall = look.wall === 'black' && !layer.tanWalls ? 'own' : look.wall;
  const g = look.tall / tall;
  /** Where across the old tyre its tread begins: well clear of the shoulder, if that is still half tan. */
  const tread = layer.tanWalls ? 0.82 : SHOULDER + 0.06;
  if (Math.abs(look.tall - tall) < 0.4 && look.tread === 'own' && wall === 'own') return false;

  // a ring of whole knobs, each as long as on a real tyre whatever the photo's size
  const edgeMm = 317 + look.tall / pxPerMm;
  const knobs = Math.round((2 * Math.PI * edgeMm) / KNOB_MM);
  const knobPx = KNOB_MM * pxPerMm;
  /** A step this wide, in knobs, is one photo pixel. */
  const soft = 0.7 / knobPx;
  const plain = 1 - clamp((knobPx - 2.4) / 2, 0, 1); // too small to draw: only their average shade
  const brightest = Math.max(1, lum(layer.white[0], layer.white[1], layer.white[2]));
  /** No two knobs catch the light quite alike: a share of brightness for each, the same every time. */
  const lit = (k: number) => {
    const v = Math.sin((((k % knobs) + knobs) % knobs) * 12.9898) * 43758.5453;
    return 0.9 + 0.2 * (v - Math.floor(v));
  };
  const tan = [0.69, 0.54, 0.38].map((v, c) => v * layer.white[c]);
  const got = new Float32Array(3);
  const base = new Float32Array(3);
  const colour = [0, 0, 0];

  for (let n = 0; n < at.length; n++) {
    const f = front[n];
    /** Of what is in front here, how much is the light of the ground behind it. */
    const light = ground ? edges[n * 4 + 3] / 255 : 0;
    if (f >= 255 && !light) continue;
    const t = across[n];
    const th = turn[n];
    const way = Math.floor(th * ends.length) % ends.length;
    // On a new wheel, half a pixel: where rim and tyre meet, each covers half of what was there before
    // them, and the tan would show through.
    const lap = wall !== 'black' ? 0 : look.ownRim ? tanIn[way] : 0.5;
    const inner = clamp(t * tall + lap + 0.5, 0, 1);
    if (inner <= 0) continue;
    let edge = g;
    const here = t / g; // how far across the new tyre
    let shade = 1;
    if (look.tread === 'knobs' && here > KNOBS_FROM - 0.12) {
      // Two staggered rows: big blocks on the shoulder that make the tyre's outline, a long one and a
      // short one in turn, and small ones inside.
      const row = (place: number, from: number, to: number, uneven: number) => {
        const v = th * knobs + place;
        const k = Math.floor(v);
        const u = v - k;
        const trim = k % 2 ? uneven : 0;
        const on =
          ease(u, from + trim - soft, from + trim + soft) * (1 - ease(u, to - trim - soft, to - trim + soft));
        return { on: on * (1 - plain) + (to - from - uneven) * plain, lit: lit(k + place * 7) };
      };
      const big = row(0, 0.1, 0.76, 0.07);
      const small = row(0.5, 0.2, 0.66, 0.05);
      const outer = ease(here, KNOBS_FROM, KNOBS_FROM + 0.05);
      const within =
        ease(here, KNOBS_FROM - 0.12, KNOBS_FROM - 0.07) * (1 - ease(here, KNOBS_FROM - 0.03, KNOBS_FROM));
      // in full sun the gaps between knobs are lit too, and nothing like as dark as in shade
      lookUp(even, EVEN_TURNS, EVEN_ROWS, th, here, got);
      const plainly = clamp(1.1 - (1.1 * lum(got[0], got[1], got[2])) / brightest, 0.5, 1);
      shade =
        1 +
        plainly *
          (outer * (big.on * (0.36 + 0.3 * big.lit) - 0.36) +
            within * (small.on * (0.2 + 0.3 * small.lit) - 0.2));
      // between two blocks the tyre's edge drops back
      edge -= ((1 - big.on) * 1.8 * pxPerMm) / tall;
    }
    const cover = clamp((edge - t) * tall + 0.5, 0, 1);

    if (cover > 0) {
      if (look.tread === 'own') lookUp(strip, turns, rows, th, here, base);
      else lookUp(even, EVEN_TURNS, EVEN_ROWS, th, here, base);
      if (wall !== 'own') {
        // the tread's own colour, all the way in, and tan over it where that is wanted
        lookUp(even, EVEN_TURNS, EVEN_ROWS, th, tread + (1 - tread) * here, got);
        // what was printed on the old side wall is not on this one, nor over the shoulder from it
        if (strayed(base, got)) base.set(got);
        const inWall = 1 - ease(here, SHOULDER - 0.05, SHOULDER + 0.03);
        const light = clamp(0.5 + (0.5 * lum(got[0], got[1], got[2])) / Math.max(6, layer.usual), 0.55, 1.35);
        // round, not flat: darkest where it tucks in to the rim and where it turns under the tread
        const turned = 0.68 + 0.36 * Math.sin(Math.PI * clamp(0.1 + (0.82 * here) / SHOULDER, 0, 1));
        for (let c = 0; c < 3; c++) {
          const side = wall === 'tan' ? tan[c] * light * turned : got[c];
          base[c] += (side - base[c]) * inWall;
        }
      }
      for (let c = 0; c < 3; c++) colour[c] = shade === 1 ? base[c] : base[c] * shade + (shade - 1) * 9;
    }
    let alpha = cover;
    const end = ends[way];
    const stop = stops[way];
    if (g < end && t < stop) {
      // Where the old tyre stood past the new one, what lay past it is drawn in, closing up toward the
      // edge of what was moved, where nothing has moved at all.
      const u = (Math.max(t, g) - g) / (stop - g);
      if (ground) got.set(ground);
      else lookUp(past, layer.farTurns, layer.farRows, th, (u * (stop - end)) / (1 + far - end), got);
      for (let c = 0; c < 3; c++) colour[c] = got[c] + (colour[c] - got[c]) * cover;
      alpha = 1;
    }
    alpha *= inner;
    if (ground && light) {
      for (let c = 0; c < 3; c++) {
        const was = edges[n * 4 + c];
        const behind = (1 - f / 255) * (colour[c] - was) + (f / 255) * light * (colour[c] - ground[c]);
        colour[c] = was + alpha * behind;
      }
      alpha = 1;
    } else alpha *= 1 - f / 255;
    if (alpha <= 0) continue;
    const o = at[n] * 4;
    out[o] = colour[0];
    out[o + 1] = colour[1];
    out[o + 2] = colour[2];
    out[o + 3] = alpha * 255;
  }
  return true;
}
