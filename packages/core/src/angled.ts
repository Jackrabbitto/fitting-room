import { propose, sidesOf, twoRings } from './outline.ts';
import { planeOf, type Plane } from './plane.ts';
import type { BikeReading, WheelReading } from './read.ts';
import { lookSquare, maskOf, polar, type Segmenter, type View } from './segment.ts';
import { toPhoto, toRound, type Shape } from './shape.ts';
import type { Pixels } from './types.ts';

/*
 * A bike photographed from an angle.
 *
 * From three-quarters a wheel is a narrow ellipse, the nearer wheel can be drawn twice the size of
 * the other, the front one is often turned, and there may be leaves behind every spoke. The first
 * reader, which follows edges round nearly round wheels, has nothing to hold on to. This one asks
 * two questions in turn.
 *
 *   Where could a wheel be?   Every edge votes for a circle's centre, as in the first reader, but in
 *                             copies of the photo squeezed every way a wheel could be. Tyres and
 *                             carbon rims are grey and leaves are not, so an edge counts by how grey
 *                             it is on its greyer side.
 *   Is it one?                The segmentation model looks at the whole photo once and is asked,
 *                             place by place, what is at a ring of points there. A wheel answers
 *                             with a ring; a bush or a wall does not.
 *
 * What comes out is two rings a wheel, good to a few pixels, each wheel on its own. The closer look
 * (outline.ts) then sharpens them on the photo's own edges.
 */

/** The longest side of the small copy the votes are counted on. */
const SMALL = 330;
/** A colour whose strongest and weakest parts differ by less than this is grey enough for a tyre. */
const GREY = 34;

interface Small {
  g: Float32Array;
  /** How far from grey each pixel is. */
  tint: Float32Array;
  W: number;
  H: number;
  /** Photo pixels per pixel of this copy. */
  k: number;
}

function smallCopy(px: Pixels, W: number, H: number): Small {
  const k = Math.max(1, Math.max(W, H) / SMALL);
  const w = Math.floor(W / k);
  const h = Math.floor(H / k);
  const g = new Float32Array(w * h);
  const tint = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * k);
    const y1 = Math.max(y0 + 1, Math.min(H, Math.floor((y + 1) * k)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * k);
      const x1 = Math.max(x0 + 1, Math.min(W, Math.floor((x + 1) * k)));
      let r = 0;
      let gr = 0;
      let b = 0;
      let n = 0;
      for (let j = y0; j < y1; j++) {
        for (let i = x0; i < x1; i++) {
          const o = (j * W + i) * 4;
          r += px[o];
          gr += px[o + 1];
          b += px[o + 2];
          n++;
        }
      }
      r /= n;
      gr /= n;
      b /= n;
      g[y * w + x] = 0.3 * r + 0.59 * gr + 0.11 * b;
      tint[y * w + x] = Math.max(r, gr, b) - Math.min(r, gr, b);
    }
  }
  return { g, tint, W: w, H: h, k };
}

interface Edges {
  n: number;
  x: Float32Array;
  y: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
  weight: Float32Array;
}

/** The small copy's edges, each with the way it faces and how much it says about a wheel. */
function edgesOf({ g, tint, W: w, H: h }: Small, most = 16000): Edges {
  const at: number[] = [];
  const all: number[][] = [];
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const p = y * w + x;
      const gx =
        (g[p + 1 - w] + 2 * g[p + 1] + g[p + 1 + w] - g[p - 1 - w] - 2 * g[p - 1] - g[p - 1 + w]) / 8;
      const gy =
        (g[p + w - 1] + 2 * g[p + w] + g[p + w + 1] - g[p - w - 1] - 2 * g[p - w] - g[p - w + 1]) / 8;
      const m = Math.hypot(gx, gy);
      if (m < 7) continue;
      const nx = gx / m;
      const ny = gy / m;
      const side = (s: number) => tint[Math.round(y + s * ny) * w + Math.round(x + s * nx)];
      const grey = 1 - Math.min(side(2), side(-2)) / GREY;
      if (grey < 0.12) continue;
      const weight = Math.min(m, 30) * grey;
      all.push([x, y, nx, ny, weight]);
      at.push(weight);
    }
  }
  // a photo full of twigs has edges by the ten thousand: the strongest are enough
  let least = 0;
  if (all.length > most) least = at.sort((p, q) => q - p)[most];
  const kept = all.filter((e) => e[4] >= least);
  const pick = (i: number) => Float32Array.from(kept, (e) => e[i]);
  return { n: kept.length, x: pick(0), y: pick(1), nx: pick(2), ny: pick(3), weight: pick(4) };
}

interface Seed {
  /** In the small copy's pixels. */
  x: number;
  y: number;
  shape: Shape;
  score: number;
}

/** The biggest wheel looked for, from hub to edge, as a share of the photo's longer side: one near the camera. */
const BIGGEST = 0.34;

/** The shapes tried: from square-on to about 62 degrees off, narrowed every 15 degrees round. */
const SHAPES: Shape[] = [1, 0.88, 0.77, 0.67, 0.57, 0.48].flatMap((q) =>
  q === 1 ? [{ q, phi: 0 }] : Array.from({ length: 12 }, (_, i) => ({ q, phi: (i * Math.PI) / 12 })),
);

/** Everywhere a wheel's middle may be, likeliest first, each with the shape it was seen in. */
function votesOf(small: Small, edges: Edges): Seed[] {
  const { W: w, H: h } = small;
  const span = Math.max(w, h);
  const rMin = Math.round(0.055 * span);
  const rMax = Math.round(BIGGEST * span);
  const votes = new Float32Array(w * h);
  const found: Seed[] = [];
  const gathered = new Float32Array(w * h);
  for (const shape of SHAPES) {
    votes.fill(0);
    const c = Math.cos(shape.phi);
    const s = Math.sin(shape.phi);
    for (let e = 0; e < edges.n; e++) {
      // the way the edge faces once the squeeze is undone, and that direction back in the photo
      const u = (edges.nx[e] * c + edges.ny[e] * s) * shape.q;
      const v = -edges.nx[e] * s + edges.ny[e] * c;
      const l = Math.hypot(u, v);
      const du = (u / l) * shape.q;
      const dv = v / l;
      const dx = du * c - dv * s;
      const dy = du * s + dv * c;
      const weight = edges.weight[e];
      for (const way of [1, -1]) {
        let ax = edges.x[e] + way * rMin * dx + 0.5;
        let ay = edges.y[e] + way * rMin * dy + 0.5;
        for (let r = rMin; r <= rMax; r++) {
          if (ax >= 0 && ay >= 0 && ax < w && ay < h) votes[(ay | 0) * w + (ax | 0)] += weight;
          ax += way * dx;
          ay += way * dy;
        }
      }
    }
    // gathered over 5 by 5, across and then down
    for (let y = 0; y < h; y++) {
      for (let x = 2; x < w - 2; x++) {
        const p = y * w + x;
        gathered[p] = votes[p - 2] + votes[p - 1] + votes[p] + votes[p + 1] + votes[p + 2];
      }
    }
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const p = y * w + x;
        votes[p] =
          gathered[p - 2 * w] + gathered[p - w] + gathered[p] + gathered[p + w] + gathered[p + 2 * w];
      }
    }
    for (let y = 4; y < h - 4; y++) {
      for (let x = 4; x < w - 4; x++) {
        const v = votes[y * w + x];
        if (v <= votes[y * w + x - 1] || v <= votes[y * w + x + 1]) continue;
        let top = true;
        for (let j = -3; j <= 3 && top; j++)
          for (let i = -3; i <= 3; i++) if (votes[(y + j) * w + x + i] > v) top = false;
        if (top) found.push({ x, y, shape, score: v });
      }
    }
  }
  return found.sort((p, q) => q.score - p.score);
}

/** The likeliest places, well apart from each other. */
function apart(found: readonly Seed[], span: number, most: number): Seed[] {
  const kept: Seed[] = [];
  for (const seed of found) {
    if (kept.length >= most) break;
    if (kept.every((k) => Math.hypot(k.x - seed.x, k.y - seed.y) > 0.045 * span)) kept.push(seed);
  }
  return kept;
}

/** The likeliest places near a tap, unlike each other in place or in shape. A finger is not exact. */
function around(found: readonly Seed[], tap: { x: number; y: number }, span: number, most: number): Seed[] {
  const kept: Seed[] = [];
  for (const seed of found) {
    if (kept.length >= most) break;
    if (Math.hypot(seed.x - tap.x, seed.y - tap.y) > 0.07 * span) continue;
    const fresh = kept.every(
      (k) =>
        Math.hypot(k.x - seed.x, k.y - seed.y) > 0.02 * span || Math.abs(k.shape.q - seed.shape.q) > 0.15,
    );
    if (fresh) kept.push(seed);
  }
  return kept;
}

/**
 * How big the wheel at a seed may be: pairs of radii, the rim's inner edge and the tyre's outer.
 *
 * @param like the bike's other wheel's proportion, inner to outer, once that is known: a pair of
 *             wheels is seldom far from alike
 */
function radiiAt(edges: Edges, seed: Seed, span: number, like?: number): { inner: number; outer: number }[] {
  const round = toRound(seed.shape);
  const back = toPhoto(seed.shape);
  const rMax = Math.ceil(BIGGEST * span);
  const mass = new Float32Array(rMax + 4);
  for (let e = 0; e < edges.n; e++) {
    const dx = edges.x[e] - seed.x;
    const dy = edges.y[e] - seed.y;
    const u = round.a * dx + round.b * dy;
    const v = round.c * dx + round.d * dy;
    const r = Math.hypot(u, v);
    if (r < 6 || r > rMax) continue;
    const nu = back.a * edges.nx[e] + back.c * edges.ny[e];
    const nv = back.b * edges.nx[e] + back.d * edges.ny[e];
    const face = Math.abs(nu * u + nv * v) / (r * Math.hypot(nu, nv));
    if (face > 0.93) mass[Math.round(r)] += (edges.weight[e] * (face - 0.93)) / 0.07 / r;
  }
  const at = (r: number) => (mass[r - 2] + 2 * mass[r - 1] + 3 * mass[r] + 2 * mass[r + 1] + mass[r + 2]) / 9;
  const pairs: { inner: number; outer: number; score: number }[] = [];
  for (let outer = Math.round(0.07 * span); outer <= rMax; outer++) {
    const least = like ? like - 0.05 : 0.66;
    const most = like ? like + 0.05 : 0.92;
    for (let inner = Math.round(outer * least); inner <= outer * most; inner++) {
      pairs.push({ inner, outer, score: at(inner) + at(outer) });
    }
  }
  pairs.sort((p, q) => q.score - p.score);
  const kept: typeof pairs = [];
  for (const p of pairs) {
    if (kept.length >= 3) break;
    if (kept.every((k) => Math.abs(k.outer / p.outer - 1) > 0.1)) kept.push(p);
  }
  return kept;
}

/** A tyre's outer edge is about this far from the hub, on road and gravel bikes alike. */
const TYRE_MM = 345;

/**
 * Directions round a wheel where its band is grey: where rim or tyre probably shows, with nothing
 * coloured in front of it. In degrees, as `polar` counts them.
 */
export function greyDirections(
  px: Pixels,
  W: number,
  H: number,
  plane: Plane,
  mm: number,
  every = 10,
): number[] {
  const out: number[] = [];
  for (let deg = 0; deg < 360; deg += every) {
    const [x, y] = plane.toPhoto(...polar(mm, deg));
    if (x < 6 || y < 6 || x > W - 7 || y > H - 7) continue;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let j = -2; j <= 2; j++) {
      for (let i = -2; i <= 2; i++) {
        const o = (Math.round(y + j) * W + Math.round(x + i)) * 4;
        r += px[o];
        g += px[o + 1];
        b += px[o + 2];
        n++;
      }
    }
    if ((Math.max(r, g, b) - Math.min(r, g, b)) / n < GREY) out.push(deg);
  }
  return out;
}

/** Up to so many of a list of directions, spread as evenly round as it allows. */
export function spread(directions: readonly number[], most: number): number[] {
  if (directions.length <= most) return [...directions];
  const out: number[] = [];
  for (let i = 0; i < most; i++) out.push(directions[Math.floor((i * directions.length) / most)]);
  return out;
}

/** How much a mask looks like a wheel's ring, by the share of directions it does so in. */
function ringLike<E>(
  view: View<E>,
  m: Float32Array,
  mid: number,
  tyre: number,
  W: number,
  H: number,
): number {
  let score = 0;
  let n = 0;
  for (let deg = 0; deg < 360; deg += 6) {
    const [x, y] = view.plane.toPhoto(...polar(mid, deg));
    if (x < 0 || y < 0 || x > W || y > H) continue;
    n++;
    if (view.value(m, polar(mid, deg)) > 0) score++;
    if (view.value(m, polar(tyre * 0.56, deg)) > 0) score -= 0.6;
    if (view.value(m, polar(tyre * 1.14, deg)) > 0) score -= 0.6;
  }
  // a wheel mostly out of the picture is not one to go on
  return n < 30 ? 0 : score / n;
}

/** A wheel confirmed by the model, on its own. */
interface Confirmed {
  wheel: WheelReading;
  score: number;
}

const readingOf = (rings: Rings): Pick<WheelReading, 'shape' | 'inner' | 'tyre' | 'between'> => ({
  shape: rings.shape,
  inner: { ...rings.inner, support: rings.innerSupport, strength: 20 },
  tyre: { ...rings.outer, support: rings.outerSupport, strength: 20 },
  between: [],
});

async function confirm<E>(
  whole: View<E>,
  px: Pixels,
  W: number,
  H: number,
  at: { x: number; y: number; shape: Shape; inner: number; outer: number },
  /** How many different sets of places to ask about, and how much of a ring is enough. */
  tries = 1,
  enough = 0.4,
): Promise<Confirmed | null> {
  let view = whole.over(planeOf({ cx: at.x, cy: at.y, shape: at.shape }, at.outer / TYRE_MM));
  let middle = ((at.inner / at.outer + 1) / 2) * TYRE_MM;
  let best: { rings: Rings; score: number } | null = null;
  // The first place was a guess, and a wheel part out of the picture pulls a guess inward. What is
  // found says better where to point, so it is asked about again, until the answer stays put.
  for (let round = 0; round < 4; round++) {
    const seen = await ringAt(view, px, W, H, middle, tries);
    if (!seen || seen.score < (round ? 0.3 : enough)) break;
    const fit = ringsOf(view, seen.m, middle, W, H);
    if (!fit) break;
    const { rings, plane, mid } = fit;
    const score =
      ringLike(whole.over(plane), seen.m, mid, TYRE_MM, W, H) + rings.innerSupport + rings.outerSupport;
    const moved: number = best
      ? Math.hypot(rings.outer.cx - best.rings.outer.cx, rings.outer.cy - best.rings.outer.cy) +
        Math.abs(rings.outer.r - best.rings.outer.r)
      : Infinity;
    if (!best || score > best.score - 0.15) best = { rings, score };
    else break;
    if (moved < 0.02 * rings.outer.r) break;
    view = whole.over(plane);
    middle = mid;
  }
  if (!best) return null;
  const { rings, score } = best;
  const share = rings.inner.r / rings.outer.r;
  if (rings.innerSupport < 0.3 || rings.outerSupport < 0.25 || share < 0.62 || share > 0.94) return null;
  return { wheel: readingOf(rings), score };
}

/** The most ring-like of the model's answers about places on a wheel's band. */
async function ringAt<E>(
  view: View<E>,
  px: Pixels,
  W: number,
  H: number,
  middle: number,
  tries: number,
): Promise<{ m: Float32Array; score: number } | null> {
  const grey = greyDirections(px, W, H, view.plane, middle, tries > 1 ? 6 : 10);
  if (grey.length < 4) return null;
  let best: { m: Float32Array; score: number } | null = null;
  for (let t = 0; t < tries; t++) {
    // a different set each time: some of these places are a stay or a crank, which is grey too
    const some = spread(grey.slice(Math.floor((t * grey.length) / 8 / tries)), t % 2 ? 5 : 8);
    const answer = await view.ask(
      some.map((d) => polar(middle, d)),
      [45, 135, 225, 315].map((d) => polar(TYRE_MM * 0.5, d)),
    );
    for (let j = 0; j < 4; j++) {
      const m = maskOf(answer, j);
      const score = ringLike(view, m, middle, TYRE_MM, W, H);
      if (!best || score > best.score) best = { m: m.slice(), score };
    }
  }
  return best;
}

type Rings = NonNullable<ReturnType<typeof twoRings>>;

/** A ring's two sides as ellipses, found again from each new middle until they settle. */
function ringsOf<E>(
  first: View<E>,
  m: Float32Array,
  middle: number,
  W: number,
  H: number,
): { rings: Rings; plane: Plane; mid: number } | null {
  let view = first;
  let mid = middle;
  let rings: Rings | null = null;
  for (let pass = 0; pass < 3; pass++) {
    const k = view.plane.pxPerMm;
    const sides = sidesOf(view, m, mid, { W, H });
    if (sides.inner.x.length < 24 || sides.outer.x.length < 24) break;
    const [cx, cy] = view.plane.toPhoto(0, 0);
    const start = propose(
      sides.inner,
      sides.outer,
      3 * k + 2,
      { cx, cy, r: TYRE_MM * k },
      { q: 0.42, off: pass ? 0.16 : 0.26 },
    );
    const next = start && twoRings(sides.inner, sides.outer, start.shape, 3 * k + 1.5, 180, start);
    if (!next) break;
    rings = next;
    view = view.over(
      planeOf({ cx: next.inner.cx, cy: next.inner.cy, shape: next.shape }, next.outer.r / TYRE_MM),
    );
    mid = ((next.inner.r / next.outer.r + 1) / 2) * TYRE_MM;
  }
  return rings && { rings, plane: view.plane, mid };
}

/** A score above this is a wheel seen plainly. */
const PLAIN = 1.9;

const proportion = (w: WheelReading) => w.inner.r / (w.tyre?.r ?? w.inner.r);

/** Whether two wheels could be one bike's: apart, and not wildly different in size. */
function couldPair(a: WheelReading, b: WheelReading): boolean {
  const ra = a.tyre?.r ?? 0;
  const rb = b.tyre?.r ?? 0;
  const apart = Math.hypot(a.inner.cx - b.inner.cx, a.inner.cy - b.inner.cy);
  return (
    Math.max(ra, rb) / Math.min(ra, rb) < 2.6 &&
    apart > 0.95 * ((ra + rb) / 2) &&
    apart < 4.4 * Math.max(ra, rb)
  );
}

/** The likeliest two wheels of one bike among those confirmed, or none. */
function pairUp(sure: readonly Confirmed[]): BikeReading | null {
  let best: { a: WheelReading; b: WheelReading; score: number } | null = null;
  for (const a of sure) {
    for (const b of sure) {
      if (a === b || a.wheel.inner.cx >= b.wheel.inner.cx || !couldPair(a.wheel, b.wheel)) continue;
      const score = a.score + b.score;
      if (!best || score > best.score) best = { a: a.wheel, b: b.wheel, score };
    }
  }
  return best && { left: best.a, right: best.b };
}

/**
 * Reads both wheels of a bike photographed from an angle, or none if two cannot be made out.
 *
 * @param near the middle of each wheel, where the rider has pointed them out
 * @param step called as it goes, with how far along it is, 0 to 1
 */
export async function readAngled<E>(
  px: Pixels,
  W: number,
  H: number,
  seg: Segmenter<E>,
  { near, step }: { near?: readonly { x: number; y: number }[]; step?: (share: number) => void } = {},
): Promise<BikeReading | null> {
  const small = smallCopy(px, W, H);
  const span = Math.max(small.W, small.H);
  const edges = edgesOf(small);
  const votes = votesOf(small, edges);
  step?.(0.3);
  const whole = await lookSquare(
    seg,
    px,
    W,
    H,
    { cx: W / 2, cy: H / 2, half: Math.max(W, H) / 2 },
    planeOf({ cx: W / 2, cy: H / 2, shape: { q: 1, phi: 0 } }, 1),
  );
  step?.(0.6);

  const inPhoto = (seed: Seed, radii: { inner: number; outer: number }) => ({
    x: seed.x * small.k,
    y: seed.y * small.k,
    shape: seed.shape,
    inner: radii.inner * small.k,
    outer: radii.outer * small.k,
  });
  /** A look of its own at one place: for a wheel half hidden by flowers, or by the frame. */
  const closer = async (seed: Seed, like?: number): Promise<Confirmed | null> => {
    const [radii] = radiiAt(edges, seed, span, like);
    if (!radii) return null;
    const at = inPhoto(seed, radii);
    const square = { cx: at.x, cy: at.y, half: 1.4 * at.outer };
    const view = await lookSquare(seg, px, W, H, square, planeOf({ cx: at.x, cy: at.y, shape: at.shape }, 1));
    const one = await confirm(view, px, W, H, at, 4, 0.32);
    // a bike's two wheels have much the same proportions
    return one && (!like || Math.abs(proportion(one.wheel) - like) < 0.08) ? one : null;
  };

  if (near) {
    const wheels: Confirmed[] = [];
    for (const [i, tap] of near.entries()) {
      const seeds = around(votes, { x: tap.x / small.k, y: tap.y / small.k }, span, 5);
      let best: Confirmed | null = null;
      for (const seed of seeds) {
        for (const radii of radiiAt(edges, seed, span)) {
          const one = await confirm(whole, px, W, H, inPhoto(seed, radii));
          if (one && (!best || one.score > best.score)) best = one;
        }
        if (best && best.score > PLAIN) break;
      }
      for (const seed of seeds.slice(0, 2)) best ??= await closer(seed);
      if (!best) return null;
      wheels.push(best);
      step?.(0.6 + (0.4 * (i + 1)) / near.length);
    }
    return pairUp(wheels);
  }

  const seeds = apart(votes, span, 12);
  const sure: Confirmed[] = [];
  for (const [i, seed] of seeds.entries()) {
    const within = ({ wheel }: Confirmed) =>
      Math.hypot(wheel.inner.cx - seed.x * small.k, wheel.inner.cy - seed.y * small.k) <
      0.6 * (wheel.tyre?.r ?? 0);
    for (const radii of radiiAt(edges, seed, span)) {
      if (sure.some(within)) break; // another place inside a wheel already found
      const one = await confirm(whole, px, W, H, inPhoto(seed, radii));
      if (one) sure.push(one);
    }
    step?.(0.6 + (0.3 * (i + 1)) / seeds.length);
    // two plain wheels that make a bike: no need to look any further
    if (pairUp(sure.filter((c) => c.score > PLAIN))) break;
  }
  const found = pairUp(sure);
  if (found || !sure.length) return found;

  // one wheel is plain and the other is not
  const one = sure.reduce((p, q) => (q.score > p.score ? q : p));
  const like = proportion(one.wheel);
  let looks = 0;
  for (const seed of seeds) {
    if (looks >= 3) break;
    const [radii] = radiiAt(edges, seed, span, like);
    if (!radii) continue;
    const at = inPhoto(seed, radii);
    const stand = { cx: at.x, cy: at.y, r: at.outer, support: 0, strength: 0 };
    if (!couldPair(one.wheel, { shape: at.shape, inner: stand, tyre: stand, between: [] })) continue;
    looks++;
    const other = await closer(seed, like);
    const pair = other && pairUp([one, other]);
    if (pair) return pair;
  }
  return null;
}
