import { RIM_EDGE_RADIUS_MM } from './constants.ts';
import { findBreaks, type Breaks } from './gaps.ts';
import type { Plane } from './plane.ts';
import type { WheelReading } from './read.ts';
import type { FrontMask, RimWheel } from './rim.ts';
import { M, maskOf, polar, type P2, type SegmentAnswer, type View } from './segment.ts';
import { toPhoto } from './shape.ts';
import { solve } from './trace.ts';
import type { Pixels } from './types.ts';

/*
 * What stands in front of a wheel: the fork, the stays, the chainring and crank, the chain, the
 * cassette and the derailleur. A new wheel has to go in behind all of them.
 *
 * Colour does not settle it: a black fork over a black rim is the usual case. So a small open
 * segmentation model (MobileSAM) is asked, on the device, "what thing is at this point?". It
 * answers well when it is pointed at the right place, and the right places are known: every bike is
 * much the same drawing, and the ruler has already said where the wheels are and how big. Each
 * answer is held against what the part has to look like (a fork blade is a straight thing of
 * steady width running from hub to crown) before it is believed, and the straight parts are redrawn
 * from their own two edges, so they come out clean. The model draws nothing and moves nothing.
 *
 * The chain is too thin for the model. It leaves the chainring at a tangent and runs straight, so
 * it is looked for along those lines.
 */

/** What stands in front of one wheel, over a box of the photo. */
export interface WheelFront {
  /** The box, in photo pixels. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** 0 where the wheel, or what shows through it, is seen; 255 where something is in front. */
  a: Uint8Array;
  /** Which parts were found, and how sure each is, for saying so and for looking at when it goes wrong. */
  parts: { name: string; score: number }[];
  /** The chainring's circle, in millimetres from the hub, when it was made out. */
  ring?: { x: number; y: number; r: number };
  /**
   * How far out from the hub the bike's own middle is kept: past the cassette at the rear, just
   * the axle at the front. In millimetres.
   */
  hubMm: number;
}

export interface BikeFront {
  rear: WheelFront;
  front: WheelFront;
}

/** A straight part of the bike: a line in the bike's plane, and its two edges as they run along it. */
interface Bar {
  from: P2;
  to: P2;
  /** Each edge's distance off the line, in millimetres, as `a + b t + c t²` for t from 0 to 1 along it. */
  left: [number, number, number];
  right: [number, number, number];
  /** The stretch over which the edges were seen. Beyond it they run on straight. */
  seen: [number, number];
  /** The model's own answer, for the end about the axle, which is not straight. */
  m: Float32Array;
  score: number;
}

/** Where a mask crosses a line, step by step along it: its two sides, in millimetres off the line. */
function crossings<E>(
  view: View<E>,
  m: Float32Array,
  from: P2,
  to: P2,
  ts: readonly number[],
  half: number,
): ({ t: number; lo: number; hi: number } | null)[] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const step = 1.5;
  const n = Math.floor(half / step);
  return ts.map((t) => {
    const cx = from[0] + dx * t;
    const cy = from[1] + dy * t;
    const v: number[] = [];
    for (let i = -n; i <= n; i++) v.push(view.value(m, [cx + nx * i * step, cy + ny * i * step]));
    // the run of mask nearest the line
    let at = -1;
    for (let d = 0; d <= n && at < 0; d++) {
      if (v[n + d] > 0) at = n + d;
      else if (v[n - d] > 0) at = n - d;
    }
    if (at < 0) return null;
    let lo = at;
    let hi = at;
    while (lo > 0 && v[lo - 1] > 0) lo--;
    while (hi < v.length - 1 && v[hi + 1] > 0) hi++;
    // to a fraction of a step, where the mask passes through 0
    const edge = (inside: number, outside: number) =>
      outside < 0 || outside >= v.length
        ? inside
        : inside + (outside - inside) * (v[inside] / (v[inside] - v[outside]));
    return { t, lo: (edge(lo, lo - 1) - n) * step, hi: (edge(hi, hi + 1) - n) * step };
  });
}

/** A curve `a + b t + c t²` through most of a set of points, leaving out those that stand apart. */
function curve(ts: number[], vs: number[], order: 2 | 3): [number, number, number] | null {
  let keep = ts.map(() => true);
  let fit: number[] | null = null;
  for (let pass = 0; pass < 4; pass++) {
    const A = Array.from({ length: order }, () => new Array<number>(order).fill(0));
    const b = new Array<number>(order).fill(0);
    let n = 0;
    ts.forEach((t, i) => {
      if (!keep[i]) return;
      n++;
      const row = [1, t, t * t].slice(0, order);
      row.forEach((p, r) => {
        b[r] += p * vs[i];
        row.forEach((q, s) => (A[r][s] += p * q));
      });
    });
    if (n < order + 1 || !solve(A, b)) return null;
    fit = b;
    const res = ts.map((t, i) => Math.abs(vs[i] - (b[0] + b[1] * t + (b[2] ?? 0) * t * t)));
    const typical = res.filter((_, i) => keep[i]).sort((p, q) => p - q)[n >> 1];
    keep = res.map((r) => r <= Math.max(1.2, 2.5 * typical));
  }
  return fit ? [fit[0], fit[1], fit[2] ?? 0] : null;
}

interface BarSearch {
  /** The lines it may lie along. */
  lines: { from: P2; to: P2 }[];
  /** Where along the line to point the model, as shares of its length. */
  point: readonly number[];
  /** Places known to be wheel. */
  not: readonly P2[];
  /** How wide it may be, in millimetres. */
  narrow: number;
  wide: number;
  /** Where along the line to look at its width, and over what stretch its edges are wanted. */
  look: readonly number[];
}

/** How much a mask looks like a straight part of steady width along a line, 0 to 1. */
function likeness<E>(
  view: View<E>,
  m: Float32Array,
  iou: number,
  line: { from: P2; to: P2 },
  s: BarSearch,
): number {
  const cuts = crossings(view, m, line.from, line.to, s.look, s.wide * 1.1);
  const widths: number[] = [];
  let ok = 0;
  for (const c of cuts) {
    if (!c) continue;
    const w = c.hi - c.lo;
    widths.push(w);
    if (w >= s.narrow && w <= s.wide && Math.abs(c.hi + c.lo) / 2 <= 0.6 * s.wide) ok++;
  }
  if (!widths.length) return 0;
  const mid = widths.slice().sort((p, q) => p - q)[widths.length >> 1];
  const uneven = widths.reduce((t, w) => t + Math.min(1, Math.abs(w - mid) / mid), 0) / widths.length;
  return (ok / s.look.length) * iou * (1 - 0.5 * uneven);
}

const toward = (dy: number): { from: P2; to: P2 } => ({ from: [0, dy], to: [403, -72 + dy] });

/** Places on the rear rim and tyre where nothing stands in front of them. */
const REAR_CLEAR: readonly P2[] = [polar(290, 100), polar(290, 160), polar(290, -70)];

/** The chainstay: from the rear hub to the bottom bracket, on every bike much the same. */
const CHAINSTAY: BarSearch = {
  lines: [toward(6), toward(-6), toward(18), toward(-16)],
  point: [0.42, 0.62],
  not: REAR_CLEAR,
  narrow: 9,
  wide: 58,
  look: [0.28, 0.36, 0.44, 0.52, 0.6, 0.68],
};

/**
 * How much a wheel looks like a rear one, 0 to 1: whether a chainstay runs from its hub toward the
 * other wheel. Only a rear wheel has one, so this says which way the bike faces.
 */
export async function rearness<E>(view: View<E>): Promise<number> {
  let best = 0;
  for (const line of CHAINSTAY.lines.slice(0, 3)) {
    const answer = await view.ask(
      CHAINSTAY.point.map((t): P2 => [
        line.from[0] + (line.to[0] - line.from[0]) * t,
        line.from[1] + (line.to[1] - line.from[1]) * t,
      ]),
      CHAINSTAY.not,
    );
    for (let j = 0; j < 4; j++)
      best = Math.max(best, likeness(view, maskOf(answer, j), answer.iou[j], line, CHAINSTAY));
    if (best > 0.8) break;
  }
  return best;
}

/** Finds one straight part. Asks along each line, keeps the best answer, then asks again about that one. */
async function findBar<E>(view: View<E>, s: BarSearch): Promise<Bar | null> {
  let best: { score: number; m: Float32Array; line: { from: P2; to: P2 } } | null = null;
  const along = (l: { from: P2; to: P2 }, t: number): P2 => [
    l.from[0] + (l.to[0] - l.from[0]) * t,
    l.from[1] + (l.to[1] - l.from[1]) * t,
  ];
  for (const line of s.lines) {
    const answer = await view.ask(
      s.point.map((t) => along(line, t)),
      s.not,
    );
    for (let j = 0; j < 4; j++) {
      const m = maskOf(answer, j);
      const score: number = likeness(view, m, answer.iou[j], line, s);
      if (!best || score > best.score) best = { score, m: m.slice(), line };
    }
    if (best && best.score > 0.86) break;
  }
  if (!best || best.score < 0.35) return null;

  // Again, pointing down the middle of what was found and saying what lies either side is not it.
  // Kept only if it looks more like the part than the first answer did.
  const cuts = crossings(view, best.m, best.line.from, best.line.to, s.look, s.wide);
  const dx = best.line.to[0] - best.line.from[0];
  const dy = best.line.to[1] - best.line.from[1];
  const len = Math.hypot(dx, dy);
  const off = (t: number, d: number): P2 => {
    const c = along((best as { line: { from: P2; to: P2 } }).line, t);
    return [c[0] - (dy / len) * d, c[1] + (dx / len) * d];
  };
  const good = cuts.filter(
    (c): c is NonNullable<typeof c> => !!c && c.hi - c.lo >= s.narrow && c.hi - c.lo <= s.wide,
  );
  if (good.length >= 3) {
    const picks = [good[0], good[good.length >> 1], good[good.length - 1]];
    const beside = picks.slice(1).flatMap((c) => [off(c.t, c.lo - 14), off(c.t, c.hi + 14)]);
    const answer = await view.ask(
      picks.map((c) => off(c.t, (c.lo + c.hi) / 2)),
      [...s.not, ...beside],
    );
    for (let j = 0; j < 4; j++) {
      const m = maskOf(answer, j);
      const score: number = likeness(view, m, answer.iou[j], best.line, s);
      if (score > best.score + 0.01) best = { score, m: m.slice(), line: best.line };
    }
  }

  // Its two edges, as smooth curves along it.
  const from = s.look[0];
  const to = s.look[s.look.length - 1];
  const ts = Array.from({ length: 28 }, (_, i) => from + ((to - from) * i) / 27);
  const fine = crossings(view, best.m, best.line.from, best.line.to, ts, s.wide).filter(
    (c): c is NonNullable<typeof c> => !!c && c.hi - c.lo >= s.narrow * 0.8 && c.hi - c.lo <= s.wide * 1.05,
  );
  if (fine.length < 8) return null;
  const left = curve(
    fine.map((c) => c.t),
    fine.map((c) => c.lo),
    3,
  );
  const right = curve(
    fine.map((c) => c.t),
    fine.map((c) => c.hi),
    3,
  );
  if (!left || !right) return null;
  return {
    from: best.line.from,
    to: best.line.to,
    left,
    right,
    seen: [fine[0].t, fine[fine.length - 1].t],
    m: best.m,
    score: best.score,
  };
}

const at = (c: readonly [number, number, number], t: number) => c[0] + c[1] * t + c[2] * t * t;

/** Where a bar's two edges are at a step along it: on their curves where seen, running on straight beyond. */
function edgesAt(b: Bar, t: number): [number, number] {
  const u = Math.min(b.seen[1], Math.max(b.seen[0], t));
  const l = at(b.left, u);
  const r = at(b.right, u);
  if (u === t) return [l, r];
  // beyond what was seen: the same width, going the way its middle was going
  const w = 0.12;
  const v = t > u ? u - w : u + w;
  const drift = ((l + r) / 2 - (at(b.left, v) + at(b.right, v)) / 2) / (u - v);
  return [l + drift * (t - u), r + drift * (t - u)];
}

/** A round part: a disc in the bike's plane. */
interface Disc {
  x: number;
  y: number;
  r: number;
}

/** The circle round a mask, from the parts of its outline that lie toward the wheel. */
function discOf<E>(view: View<E>, m: Float32Array, x: number, y: number, most: number): Disc | null {
  let d: Disc = { x, y, r: most };
  for (let pass = 0; pass < 4; pass++) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let deg = 75; deg <= 285; deg += 5) {
      const [ux, uy] = polar(1, deg);
      let r = most * 1.25;
      while (r > 25 && view.value(m, [d.x + ux * r, d.y + uy * r]) <= 0) r -= 1.5;
      if (r <= 25) continue;
      xs.push(d.x + ux * r);
      ys.push(d.y + uy * r);
    }
    if (xs.length < 14) return null;
    // a circle by least squares, twice, the second time without what stands apart (a crank arm)
    let use = xs.map(() => true);
    for (let again = 0; again < 3; again++) {
      const A = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ];
      const b = [0, 0, 0];
      xs.forEach((px, i) => {
        if (!use[i]) return;
        const row = [px - x, ys[i] - y, 1];
        const z = (px - x) ** 2 + (ys[i] - y) ** 2;
        row.forEach((p, r) => {
          b[r] += p * z;
          row.forEach((q, s) => (A[r][s] += p * q));
        });
      });
      if (!solve(A, b)) return null;
      const cx = b[0] / 2;
      const cy = b[1] / 2;
      d = { x: x + cx, y: y + cy, r: Math.sqrt(Math.max(0, b[2] + cx * cx + cy * cy)) };
      const res = xs.map((px, i) => Math.abs(Math.hypot(px - d.x, ys[i] - d.y) - d.r));
      const typical = res.slice().sort((p, q) => p - q)[res.length >> 1];
      use = res.map((v) => v <= Math.max(3, 2.5 * typical));
    }
  }
  return d;
}

/** A run of chain: a straight band across the wheel. */
interface Run {
  from: P2;
  to: P2;
  score: number;
}

/** How wide a chain is seen from the side. */
const CHAIN_MM = 8.6;

/**
 * Looks for a run of chain between the chainring and the back of the bike: the straight line, of
 * those the chain could take, along which the photo has something of a chain's width that is
 * unlike what lies either side of it.
 */
function findChain(
  px: Pixels,
  W: number,
  H: number,
  plane: Plane,
  ring: Disc,
  upper: boolean,
  cassetteMm: number,
): Run | null {
  const sample = (p: P2, out: number[]) => {
    const [x0, y0] = plane.toPhoto(p[0], p[1]);
    const x = Math.min(W - 1.001, Math.max(0, x0 - 0.5));
    const y = Math.min(H - 1.001, Math.max(0, y0 - 0.5));
    const xi = x | 0;
    const yi = y | 0;
    const fx = x - xi;
    const fy = y - yi;
    const o = (yi * W + xi) * 4;
    const q = o + W * 4;
    for (let c = 0; c < 3; c++)
      out[c] =
        (px[o + c] * (1 - fx) + px[o + 4 + c] * fx) * (1 - fy) +
        (px[q + c] * (1 - fx) + px[q + 4 + c] * fx) * fy;
  };
  // brightness and colour over the patch of the wheel a chain can cross, on a grid in the plane
  const x0 = 95;
  const x1 = Math.min(335, ring.x - ring.r * 0.5);
  const step = 2;
  const nx = Math.floor((x1 - x0) / step) + 1;
  const yLow = upper ? -60 : ring.y - ring.r - 60;
  const yHigh = upper ? ring.y + ring.r + 60 : ring.y - ring.r * 0.4;
  const ny = Math.floor((yHigh - yLow) / 1) + 1;
  const grid = new Float32Array(nx * ny * 3);
  const c3 = [0, 0, 0];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      sample([x0 + i * step, yLow + j], c3);
      const o = (i * ny + j) * 3;
      grid[o] = c3[0];
      grid[o + 1] = c3[1];
      grid[o + 2] = c3[2];
    }
  }
  // running sums down each column, so a band's average costs nothing
  const sums = new Float32Array(nx * (ny + 1) * 3);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      for (let c = 0; c < 3; c++)
        sums[(i * (ny + 1) + j + 1) * 3 + c] = sums[(i * (ny + 1) + j) * 3 + c] + grid[(i * ny + j) * 3 + c];
    }
  }
  const band = (i: number, y: number, from: number, to: number, c: number) => {
    const a = Math.max(0, Math.min(ny, Math.round(y + from - yLow)));
    const b = Math.max(0, Math.min(ny, Math.round(y + to - yLow)));
    if (b <= a) return NaN;
    return (sums[(i * (ny + 1) + b) * 3 + c] - sums[(i * (ny + 1) + a) * 3 + c]) / (b - a);
  };
  const h = CHAIN_MM / 2;
  // The chain may be on the smaller ring, and it stands nearer the camera than the wheel does, so
  // from above it is seen lower: either way the top run can lie well under the big ring's top.
  const edgeY = upper ? ring.y + ring.r : ring.y - ring.r;
  /**
   * How much a line looks like chain: unlike both its sides, all the way along, and gritty. `most`
   * is as much as any one place may count for. `ya` is the line's height straight above or below
   * the chainring's middle.
   */
  const like = (ya: number, slope: number, most: number): number => {
    let sum = 0;
    let n = 0;
    let grit = 0;
    for (let i = 0; i < nx; i += 1) {
      const x = x0 + i * step;
      const y = ya + slope * (ring.x - x);
      if (y - h - 8 < yLow || y + h + 8 > yHigh) continue;
      let up = 0;
      let down = 0;
      let own = 0;
      for (let c = 0; c < 3; c++) {
        const mid = band(i, y, -h, h, c);
        up += Math.abs(mid - band(i, y, h + 1.5, h + 6.5, c));
        down += Math.abs(mid - band(i, y, -h - 6.5, -h - 1.5, c));
        if (i > 1) own += Math.abs(mid - band(i - 2, y + slope * 2 * step, -h, h, c));
      }
      if (!(up >= 0) || !(down >= 0)) continue;
      // unlike both sides: an edge of something wide differs on one side only
      sum += Math.min(most, Math.min(up, down) / 3);
      grit += Math.min(most * 0.75, own / 3);
      n++;
    }
    return n < nx * 0.6 ? 0 : sum / n + 0.6 * (grit / n);
  };
  let best: { ya: number; slope: number; score: number } | null = null;
  for (let ya = edgeY - 40; ya <= edgeY + 20; ya += 1.5) {
    for (let slope = -0.3; slope <= 0.3; slope += 0.01) {
      // Above the rear hub the top run has to be on some cog of the cassette; the bottom run has
      // to be down where the derailleur's lower pulley hangs.
      const end = ya + slope * ring.x;
      if (upper ? end < -12 || end > cassetteMm + 6 : end < -245 || end > -142) continue;
      // No one place may count for much here: a gap between white letters is a dark line too, and
      // a very plain one, but only for a few centimetres, and the chain runs the whole way.
      const score = like(ya, slope, 12);
      if (!best || score > best.score) best = { ya, slope, score };
    }
  }
  if (!best || best.score <= 4) return null;
  // Close by, how strongly it stands out says where its middle is.
  let fine = { ...best, score: like(best.ya, best.slope, 30) };
  for (let da = -6; da <= 6; da += 0.75) {
    for (let ds = -0.024; ds <= 0.0241; ds += 0.006) {
      const score = like(best.ya + da, best.slope + ds, 30);
      if (score > fine.score) fine = { ya: best.ya + da, slope: best.slope + ds, score };
    }
  }
  return {
    from: [28, fine.ya + fine.slope * (ring.x - 28)],
    to: [ring.x, fine.ya],
    score: best.score,
  };
}

/**
 * How far out the cassette's cogs go, by their own look: ring on ring of teeth and gaps, so the
 * photo changes sharply from one radius to the next, and then stops doing so. Only answers where
 * what lies beyond is much plainer than the cogs are.
 */
function cogsReach(px: Pixels, W: number, H: number, plane: Plane): number | null {
  const first = 24;
  const last = 135;
  const change = new Float32Array(last - first + 1);
  const grey = (p: P2) => {
    const [x0, y0] = plane.toPhoto(p[0], p[1]);
    const x = Math.min(W - 1, Math.max(0, Math.round(x0 - 0.5)));
    const y = Math.min(H - 1, Math.max(0, Math.round(y0 - 0.5)));
    const o = (y * W + x) * 4;
    return 0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2];
  };
  const reach = Math.max(1, 0.8 / plane.pxPerMm);
  for (let r = first; r <= last; r++) {
    let sum = 0;
    let n = 0;
    for (let deg = 95; deg <= 175; deg += 1) {
      sum += Math.min(60, Math.abs(grey(polar(r + reach, deg)) - grey(polar(r - reach, deg))));
      n++;
    }
    change[r - first] = sum / n;
  }
  const mean = (a: number, b: number) => {
    let t = 0;
    for (let r = a; r <= b; r++) t += change[r - first];
    return t / (b - a + 1);
  };
  let best: number | null = null;
  let bestDrop = 2.2;
  for (let r = 50; r <= 106; r++) {
    const drop = mean(r - 9, r) / Math.max(1.5, mean(r + 4, r + 22));
    if (drop > bestDrop) {
      bestDrop = drop;
      best = r;
    }
  }
  return best;
}

/** Fills in the box's mask, part by part. */
class Painter {
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  readonly a: Uint8Array;
  private readonly plane: Plane;

  constructor(W: number, H: number, wheel: WheelReading, plane: Plane) {
    const r = (wheel.tyre?.r ?? wheel.inner.r * 1.3) * 1.12;
    this.x0 = Math.max(0, Math.floor(wheel.inner.cx - r));
    this.y0 = Math.max(0, Math.floor(wheel.inner.cy - r));
    this.w = Math.min(W, Math.ceil(wheel.inner.cx + r)) - this.x0;
    this.h = Math.min(H, Math.ceil(wheel.inner.cy + r)) - this.y0;
    this.a = new Uint8Array(this.w * this.h);
    this.plane = plane;
  }

  /** Marks each pixel by how far inside a part it is, in photo pixels: in full from half a pixel in. */
  private each(inside: (x: number, y: number, px: number, py: number) => number) {
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        const o = j * this.w + i;
        if (this.a[o] === 255) continue;
        const px = this.x0 + i + 0.5;
        const py = this.y0 + j + 0.5;
        const [x, y] = this.plane.fromPhoto(px, py);
        const d = inside(x, y, px, py) + 0.5;
        if (d <= 0) continue;
        const v = d >= 1 ? 255 : Math.round(d * 255);
        if (v > this.a[o]) this.a[o] = v;
      }
    }
  }

  bar(b: Bar, tFrom: number, tTo: number) {
    const dx = b.to[0] - b.from[0];
    const dy = b.to[1] - b.from[1];
    const len = Math.hypot(dx, dy);
    const k = this.plane.pxPerMm;
    this.each((x, y) => {
      const rx = x - b.from[0];
      const ry = y - b.from[1];
      const t = (rx * dx + ry * dy) / (len * len);
      if (t < tFrom || t > tTo) return -9;
      const d = (-rx * dy + ry * dx) / len;
      const [l, r] = edgesAt(b, t);
      return Math.min(d - l, r - d) * k;
    });
  }

  band(r: Run, width: number) {
    const dx = r.to[0] - r.from[0];
    const dy = r.to[1] - r.from[1];
    const len = Math.hypot(dx, dy);
    this.each((x, y) => {
      const rx = x - r.from[0];
      const ry = y - r.from[1];
      const t = (rx * dx + ry * dy) / (len * len);
      if (t < 0 || t > 1) return -9;
      return (width / 2 - Math.abs(-rx * dy + ry * dx) / len) * this.plane.pxPerMm;
    });
  }

  disc(d: Disc, grow: number) {
    this.each((x, y) => (d.r + grow - Math.hypot(x - d.x, y - d.y)) * this.plane.pxPerMm);
  }

  /**
   * Marks whatever breaks the wheel's ring. On the ring itself a pixel is in front if its colour is
   * none a wheel has, or if the model puts it in the thing and not in the ring; and the rim's own
   * white lettering, where a thing's mask ran over it, is handed back to the rim.
   */
  breaks<E>(view: View<E>, W: number, wheel: WheelReading, ring: Float32Array, found: Breaks) {
    const { w, h, plane } = this;
    const { things, coloured, pale } = found;
    const extra = new Uint8Array(w * h);
    /** 0 off the ring, 1 on the rim, 2 on the tyre; and how far across the ring, 0 to 255. */
    const zone = new Uint8Array(w * h);
    const across = new Uint8Array(w * h);
    /** How far off the ring a pixel is, in millimetres, and its direction from the hub in degrees. */
    const away = new Float32Array(w * h);
    const turn = new Uint16Array(w * h);
    const inner = wheel.inner.r / plane.pxPerMm;
    const outer = (wheel.tyre?.r ?? wheel.inner.r * 1.3) / plane.pxPerMm;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const o = j * w + i;
        const px = this.x0 + i + 0.5;
        const py = this.y0 + j + 0.5;
        const [x, y] = plane.fromPhoto(px, py);
        const r = Math.hypot(x, y);
        away[o] = r <= inner ? inner - r : Math.max(0, r - outer);
        turn[o] = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
        if (r > inner && r < outer) {
          zone[o] = r < RIM_EDGE_RADIUS_MM + 4 ? 1 : 2;
          across[o] = Math.round((255 * (r - inner)) / (outer - inner));
          if (coloured(((this.y0 + j) * W + this.x0 + i) * 4)) {
            extra[o] = 255;
            continue;
          }
          if (view.valueAt(ring, px, py) > 0) continue;
        }
        let v = 0;
        for (const t of things) v = Math.max(v, view.valueAt(t.m, px, py) * 0.6 + 0.5);
        if (v > 0) extra[o] = v >= 1 ? 255 : Math.round(v * 255);
      }
    }
    /** Goes over the patches of a kind that start on the rim, with what borders each. */
    const patches = (
      kind: (o: number) => boolean,
      see: (patch: number[], border: number[]) => void,
      from: (o: number) => boolean,
    ) => {
      const seen = new Uint8Array(w * h);
      for (let start = 0; start < w * h; start++) {
        if (seen[start] || !from(start) || !kind(start)) continue;
        const patch = [start];
        const border: number[] = [];
        seen[start] = 1;
        for (let g = 0; g < patch.length; g++) {
          const o = patch[g];
          const i = o % w;
          for (const q of [i > 0 ? o - 1 : -1, i < w - 1 ? o + 1 : -1, o - w, o + w]) {
            if (q < 0 || q >= w * h || seen[q]) continue;
            if (kind(q)) {
              seen[q] = 1;
              patch.push(q);
            } else border.push(q);
          }
        }
        see(patch, border);
      }
    };
    const onRing = (o: number) => zone[o] > 0;
    const mm2 = (pixels: number) => pixels / (plane.pxPerMm ** 2 * wheel.shape.q);

    // the lettering: pale patches that keep to the rim, with more rim round them than petal
    patches(
      (o) => extra[o] > 0 && pale(((this.y0 + ((o / w) | 0)) * W + this.x0 + (o % w)) * 4),
      (patch, border) => {
        if (patch.some((o) => zone[o] !== 1)) return;
        const rim = border.filter((o) => !extra[o] && !this.a[o]).length;
        if (rim > 0.3 * border.length) for (const o of patch) extra[o] = 0;
      },
      (o) => zone[o] === 1,
    );
    // what only just comes over the ring's inner edge is behind the wheel, and the edge is a little out
    patches(
      (o) => extra[o] > 0 && onRing(o),
      (patch) => {
        if (patch.every((o) => across[o] < 40)) for (const o of patch) extra[o] = 0;
      },
      onRing,
    );
    // What fills much of the wheel's opening is behind the wheel, seen through it, even where the
    // same lawn or hedge also comes up in front of the tyre. Only the part next to where it crosses
    // the ring is taken to be in front.
    const crossed = [new Uint8Array(360), new Uint8Array(360)];
    for (let o = 0; o < w * h; o++) {
      if (!onRing(o) || extra[o] < 128) continue;
      const side = across[o] < 50 ? 0 : across[o] > 205 ? 1 : -1;
      if (side >= 0) for (let d = -2; d <= 2; d++) crossed[side][(turn[o] + d + 360) % 360] = 1;
    }
    const opening = Math.PI * inner * inner;
    const seen = new Uint8Array(w * h);
    const off = (o: number) => extra[o] > 0 && !onRing(o);
    for (let o = 0; o < w * h; o++) {
      if (seen[o] || !off(o)) continue;
      const patch = [o];
      seen[o] = 1;
      for (let g = 0; g < patch.length; g++) {
        const at = patch[g];
        const i = at % w;
        for (const q of [i > 0 ? at - 1 : -1, i < w - 1 ? at + 1 : -1, at - w, at + w]) {
          if (q < 0 || q >= w * h || seen[q] || !off(q)) continue;
          seen[q] = 1;
          patch.push(q);
        }
      }
      if (mm2(patch.length) < 0.12 * opening) continue;
      for (const q of patch) {
        const [x, y] = plane.fromPhoto(this.x0 + (q % w) + 0.5, this.y0 + ((q / w) | 0) + 0.5);
        const side = Math.hypot(x, y) < inner ? 0 : 1;
        if (away[q] > 16 || !crossed[side][turn[q]]) extra[q] = 0;
      }
    }
    for (let o = 0; o < w * h; o++) if (extra[o] > this.a[o]) this.a[o] = extra[o];
    // a fleck on its own is a glint, not a thing, and a small gap within a thing is the same again
    patches(
      (o) => this.a[o] > 0 && onRing(o),
      (patch, border) => {
        if (mm2(patch.length) < 40 && border.every((o) => !this.a[o])) for (const o of patch) this.a[o] = 0;
      },
      onRing,
    );
    patches(
      (o) => this.a[o] < 128 && onRing(o),
      (patch, border) => {
        if (mm2(patch.length) < 140 && border.every((o) => this.a[o] >= 128))
          for (const o of patch) this.a[o] = 255;
      },
      onRing,
    );
  }

  /** A mask as the model gave it, where `where` allows. */
  mask<E>(view: View<E>, m: Float32Array, where: (x: number, y: number) => boolean) {
    this.each((x, y, px, py) => (where(x, y) ? view.valueAt(m, px, py) * 0.6 : -9));
  }
}

/** A mask without anything under about three of its cells wide: spokes that came along with a part. */
function withoutThreads(m: Float32Array): Float32Array {
  const low = new Float32Array(m.length).fill(-20);
  for (let y = 1; y < M - 1; y++) {
    for (let x = 1; x < M - 1; x++) {
      let v = Infinity;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) v = Math.min(v, m[(y + j) * M + x + i]);
      low[y * M + x] = v;
    }
  }
  const out = new Float32Array(m.length).fill(-20);
  for (let y = 1; y < M - 1; y++) {
    for (let x = 1; x < M - 1; x++) {
      let v = -Infinity;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) v = Math.max(v, low[(y + j) * M + x + i]);
      out[y * M + x] = Math.min(m[y * M + x], v);
    }
  }
  return out;
}

/** The best of an answer's four masks that is about the right size and in about the right place. */
function pick<E>(
  view: View<E>,
  answer: SegmentAnswer,
  least: number,
  most: number,
  near: (x: number, y: number) => boolean,
): { m: Float32Array; score: number } | null {
  let best: { m: Float32Array; score: number } | null = null;
  for (let j = 0; j < 4; j++) {
    const m = maskOf(answer, j);
    const e = view.extent(m);
    if (e.area < least || e.area > most || !near(e.x, e.y)) continue;
    if (!best || answer.iou[j] > best.score) best = { m: m.slice(), score: answer.iou[j] };
  }
  return best;
}

/**
 * Finds what stands in front of both wheels.
 *
 * @param rearW, frontW the bike's wheels as read, and `rv`, `fv` the model's look at each
 * @param step called as each part is looked for, with how far along this job is, 0 to 1
 */
export async function findFront<E>(
  px: Pixels,
  W: number,
  H: number,
  rearW: WheelReading,
  frontW: WheelReading,
  rv: View<E>,
  fv: View<E>,
  step?: (share: number) => void,
  how: { angled?: boolean; rearRing?: Float32Array; frontRing?: Float32Array } = {},
): Promise<BikeFront> {
  const rearPlane = rv.plane;
  const frontPlane = fv.plane;
  const { angled = false } = how;
  /**
   * How far something this many millimetres nearer the camera than a wheel's middle is seen to
   * stand off to one side, in that wheel's plane. Nothing much from square-on; from an angle a
   * fork blade is seen well to one side of the wheel it holds.
   */
  const aside = (w: WheelReading, plane: Plane, mm: number): P2 => {
    const { q, phi } = w.shape;
    const off = mm * plane.pxPerMm * Math.sqrt(Math.max(0, 1 - q * q));
    return plane.fromPhoto(w.inner.cx + Math.cos(phi) * off, w.inner.cy + Math.sin(phi) * off);
  };
  // Seen from ahead of the bike, what is nearer stands back along it; from behind, forward.
  const back = (w: WheelReading, plane: Plane, mm: number): P2 => {
    const [x, y] = aside(w, plane, mm);
    const fromAhead = frontW.inner.r > rearW.inner.r;
    return x < 0 === fromAhead ? [x, y] : [-x, -y];
  };
  const shifted = (l: { from: P2; to: P2 }, by: P2) => ({
    from: [l.from[0] + by[0], l.from[1] + by[1]] as P2,
    to: [l.to[0] + by[0], l.to[1] + by[1]] as P2,
  });

  // --- the front wheel: the fork
  const forkTo = (lean: number): { from: P2; to: P2 } => ({ from: [0, 0], to: polar(376, lean) });
  const near = back(frontW, frontPlane, 52);
  const fork = await findBar(fv, {
    // from an angle, or on a turned wheel, a fork leans every way and stands off to one side
    lines: angled
      ? [104, 94, 114, 84, 124].flatMap((lean) =>
          [near, [0, 0] as P2, [-near[0], -near[1]] as P2].map((by) => shifted(forkTo(lean), by)),
        )
      : [forkTo(115), forkTo(110), forkTo(120)],
    point: [0.4, 0.8],
    not: angled
      ? [polar(290, 50), polar(290, 165), polar(290, 5)]
      : [polar(290, 80), polar(290, 150), polar(290, 20)],
    narrow: 11,
    wide: 78,
    look: [0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.9],
  });
  step?.(0.2);
  const fp = new Painter(W, H, frontW, frontPlane);
  const frontParts: WheelFront['parts'] = [];
  if (fork) {
    fp.bar(fork, 0.08, 1.02);
    // the blade's end, rounded about the axle. It stands nearer the camera than the wheel's middle,
    // so in a photo taken from one side it does not end quite where the wheel's centre is.
    const [hx, hy] = fork.from;
    fp.mask(fv, withoutThreads(fork.m), (x, y) => Math.hypot(x - hx, y - hy) < 75);
    frontParts.push({ name: 'fork', score: fork.score });
  }

  // --- the rear wheel
  const not = REAR_CLEAR;
  const rp = new Painter(W, H, rearW, rearPlane);
  const rearParts: WheelFront['parts'] = [];

  // the seat stay: somewhere between a dropped stay's low angle and a classic frame's steep one
  const stayTo = (deg: number): { from: P2; to: P2 } => ({ from: [0, 0], to: polar(345, deg) });
  const nearRear = back(rearW, rearPlane, 58);
  const stays = [50, 44, 56, 38, 62, 32, 68, 27].map(stayTo);
  const stay = await findBar(rv, {
    // the near stay, not the far one seen through the wheel
    lines: angled ? stays.map((l) => shifted(l, nearRear)) : stays,
    point: [0.62],
    not,
    narrow: 9,
    wide: 56,
    look: [0.3, 0.42, 0.54, 0.65, 0.75, 0.85, 0.94],
  });
  if (stay) {
    rp.bar(stay, 0.1, 1.02);
    const [hx, hy] = stay.from;
    rp.mask(rv, withoutThreads(stay.m), (x, y) => Math.hypot(x - hx, y - hy) < 80);
    rearParts.push({ name: 'seat stay', score: stay.score });
  }
  step?.(0.5);

  const chainstay = await findBar(
    rv,
    angled
      ? {
          ...CHAINSTAY,
          lines: [nearRear, [nearRear[0] / 2, nearRear[1] / 2] as P2].flatMap((by) =>
            CHAINSTAY.lines.slice(0, 3).map((l) => shifted(l, by)),
          ),
        }
      : CHAINSTAY,
  );
  if (chainstay) {
    rp.bar(chainstay, 0.1, 0.92);
    const [hx, hy] = chainstay.from;
    rp.mask(rv, withoutThreads(chainstay.m), (x, y) => Math.hypot(x - hx, y - hy) < 80);
    rearParts.push({ name: 'chainstay', score: chainstay.score });
  }
  step?.(0.65);

  // the chainring and crank, from the bottom bracket
  const ringAnswer = await rv.ask(
    [
      [403, -72],
      [345, -62],
      [350, -112],
    ],
    [...not, polar(210, 60)],
  );
  const ring = pick(rv, ringAnswer, 9000, 62000, (x, y) => Math.hypot(x - 403, y + 72) < 70);
  const disc = ring ? discOf(rv, ring.m, 403, -72, 110) : null;
  if (ring) {
    rp.mask(rv, ring.m, (x) => x > 215);
    rearParts.push({ name: 'chainring and crank', score: ring.score });
  }
  if (disc && disc.r > 50 && disc.r < 135) rp.disc(disc, 2.5); // the teeth, which the model trims
  step?.(0.72);

  // the cassette: the roundest thing about the hub, on the side where nothing else is in front of it
  let hubMm = 70;
  let roundest = 0;
  for (const yes of [
    [
      [-35, 20],
      [-20, 45],
      [-45, -5],
    ],
    [
      [-52, 12],
      [-8, 56],
    ],
    [[-30, 34]],
  ] as P2[][]) {
    const answer = await rv.ask(yes, [...not, polar(165, 130), polar(165, 200)]);
    for (let q = 0; q < 4; q++) {
      const m = maskOf(answer, q);
      const reach: number[] = [];
      for (let deg = 95; deg <= 200; deg += 5) {
        let r = 125;
        while (r > 15 && rv.value(m, polar(r, deg)) <= 0) r -= 1.5;
        reach.push(r);
      }
      const sorted = reach.slice().sort((a, b) => a - b);
      const mid = sorted[sorted.length >> 1];
      if (mid < 38 || mid > 106) continue;
      const out = reach.reduce((t, r) => t + Math.min(1, Math.abs(r - mid) / (0.25 * mid)), 0) / reach.length;
      const score = answer.iou[q] * (1 - out);
      if (score > roundest) {
        roundest = score;
        hubMm = mid + 2;
      }
    }
    if (roundest > 0.8) break;
  }
  const cogs = cogsReach(px, W, H, rearPlane);
  if (cogs && cogs > hubMm + 4) {
    // a big skeleton cog the model took for background
    hubMm = Math.min(108, cogs + 1.5);
    roundest = Math.max(roundest, 0.6);
  }
  if (roundest > 0.35) rearParts.push({ name: 'cassette', score: roundest });
  else hubMm = 70; // not made out: about an ordinary cassette
  rp.disc({ x: 0, y: 0, r: hubMm }, 0);
  step?.(0.82);

  // the derailleur: whatever is found hanging under the hub, short of the rim
  const hanging: { m: Float32Array; score: number }[] = [];
  for (const p of [
    [8, -58],
    [25, -125],
    [-28, -72],
    [5, -100],
  ] as const) {
    const answer = await rv.ask([p], [...not, polar(235, -90), polar(205, -20)]);
    const found = pick(rv, answer, 1400, 24000, (x, y) => y < -28 && Math.hypot(x, y) < 185);
    if (found && found.score > 0.7) hanging.push({ m: withoutThreads(found.m), score: found.score });
  }
  for (const part of hanging) rp.mask(rv, part.m, (x, y) => y < 10 && Math.hypot(x, y) < 235);
  if (hanging.length) rearParts.push({ name: 'derailleur', score: Math.max(...hanging.map((q) => q.score)) });
  step?.(0.95);

  // the chain, top run and bottom
  if (disc && disc.r > 40) {
    for (const upper of [true, false]) {
      const run = findChain(px, W, H, rearPlane, disc, upper, hubMm);
      if (!run) continue;
      rp.band(run, CHAIN_MM);
      rearParts.push({ name: upper ? 'upper chain' : 'lower chain', score: run.score / 17 });
    }
  }
  step?.(1);

  // --- and whatever else breaks the ring of either wheel
  for (const [painter, view, wheel, ring, parts] of [
    [fp, fv, frontW, how.frontRing, frontParts],
    [rp, rv, rearW, how.rearRing, rearParts],
  ] as const) {
    if (!ring) continue;
    const found = await findBreaks(view, px, W, H, wheel, ring);
    painter.breaks(view, W, wheel, ring, found);
    if (found.things.length)
      parts.push({
        name: `${found.things.length} more`,
        score: Math.min(...found.things.map((t) => t.score)),
      });
  }

  const { x0, y0, w, h, a } = rp;
  return {
    rear: { x0, y0, w, h, a, parts: rearParts, ring: disc ?? undefined, hubMm },
    front: { x0: fp.x0, y0: fp.y0, w: fp.w, h: fp.h, a: fp.a, parts: frontParts, hubMm: angled ? 40 : 13 },
  };
}

/**
 * What stands in front of a wheel, unrolled about its centre: the form the rim slider keeps it in,
 * so a fork or a chain stays put while the rim behind it changes depth.
 */
export function unrolled(front: WheelFront, wheel: RimWheel): FrontMask {
  const R = wheel.edge.r;
  const nTheta = Math.min(2048, Math.max(360, Math.ceil(2 * Math.PI * R)));
  const rFrom = Math.max(0, Math.floor(R * 0.2));
  const nR = Math.ceil(R + 4) - rFrom;
  const back = toPhoto(wheel.shape);
  const a = new Uint8Array(nTheta * nR);
  for (let j = 0; j < nTheta; j++) {
    const th = (2 * Math.PI * j) / nTheta;
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    for (let m = 0; m < nR; m++) {
      const r = rFrom + m;
      const x = Math.floor(wheel.cx + (back.a * ux + back.b * uy) * r) - front.x0;
      const y = Math.floor(wheel.cy + (back.c * ux + back.d * uy) * r) - front.y0;
      if (x >= 0 && y >= 0 && x < front.w && y < front.h) a[j * nR + m] = front.a[y * front.w + x];
    }
  }
  return { nTheta, rFrom, nR, a };
}

/** The chain's top and bottom runs, where they can be made out. */
export const chainRuns = (px: Pixels, W: number, H: number, plane: Plane, ring: Disc, cassetteMm: number) =>
  [true, false].map((upper) => findChain(px, W, H, plane, ring, upper, cassetteMm));
