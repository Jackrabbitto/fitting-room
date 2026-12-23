import { type Plane } from './plane.ts';
import type { WheelReading } from './read.ts';
import type { Pixels } from './types.ts';

/*
 * Asking a segmentation model about one wheel.
 *
 * The model (MobileSAM) is small enough to run on a phone, and does: the photo goes nowhere. It
 * looks at a square of the photo round a wheel once, and then answers questions of the form "what
 * thing is at this point, and not at that one?" with a coarse mask. Everything here speaks in
 * millimetres in the bike's plane, so a question can be "what is 200 mm out from the hub, toward
 * the crown?" whatever the photo.
 */

/** Side of the square picture the model looks at, and of the masks it answers with. */
export const SEGMENT_INPUT = 1024;
export const SEGMENT_MASK = 256;

export interface SegmentAnswer {
  /** Four readings of the question, each `SEGMENT_MASK` squared: above 0 is the thing asked about. */
  masks: Float32Array;
  /** How good the model thinks each one is, 0 to 1. */
  iou: Float32Array;
}

/** The segmentation model, however it is run. */
export interface Segmenter<E = unknown> {
  /** Takes in a picture: RGB, 0 to 255, one plane after another, `SEGMENT_INPUT` squared. */
  look(rgb: Float32Array): Promise<E>;
  /** What is at the points marked 1 and not at the points marked 0, given in the picture's pixels. */
  ask(
    seen: E,
    points: readonly (readonly [number, number])[],
    labels: readonly (0 | 1)[],
  ): Promise<SegmentAnswer>;
}

/** A place in the bike's plane, in millimetres. */
export type P2 = readonly [number, number];

export const M = SEGMENT_MASK;
/** The square looked at reaches this many tyre radii from the hub. */
const REACH = 1.3;

/** One wheel as the model sees it. */
export class View<E> {
  readonly plane: Plane;
  asked = 0;
  private readonly seg: Segmenter<E>;
  private readonly seen: E;
  private readonly cx: number;
  private readonly cy: number;
  /** Model pixels per photo pixel. */
  private readonly k: number;

  constructor(seg: Segmenter<E>, seen: E, plane: Plane, cx: number, cy: number, k: number) {
    this.seg = seg;
    this.seen = seen;
    this.plane = plane;
    this.cx = cx;
    this.cy = cy;
    this.k = k;
  }

  /** Millimetres in the bike's plane to the model's pixels. */
  private at(p: P2): [number, number] {
    const [x, y] = this.plane.toPhoto(p[0], p[1]);
    return [SEGMENT_INPUT / 2 + (x - this.cx) * this.k, SEGMENT_INPUT / 2 + (y - this.cy) * this.k];
  }

  /** The same look at the wheel, once its place and scale are better known. */
  over(plane: Plane): View<E> {
    return new View(this.seg, this.seen, plane, this.cx, this.cy, this.k);
  }

  /** Asks what is at `yes` and not at `no`, both in millimetres. */
  async ask(yes: readonly P2[], no: readonly P2[]): Promise<SegmentAnswer> {
    this.asked++;
    return this.seg.ask(
      this.seen,
      [...yes, ...no].map((p) => this.at(p)),
      [...yes.map(() => 1 as const), ...no.map(() => 0 as const)],
    );
  }

  /** A mask's value at a photo pixel, between its own coarse cells. Far negative outside the view. */
  valueAt(mask: Float32Array, px: number, py: number): number {
    const s = (M / SEGMENT_INPUT) * this.k;
    const x = M / 2 + (px - this.cx) * s - 0.5;
    const y = M / 2 + (py - this.cy) * s - 0.5;
    if (x < 0 || y < 0 || x > M - 1.001 || y > M - 1.001) return -20;
    const xi = x | 0;
    const yi = y | 0;
    const fx = x - xi;
    const fy = y - yi;
    const o = yi * M + xi;
    return (
      (mask[o] * (1 - fx) + mask[o + 1] * fx) * (1 - fy) +
      (mask[o + M] * (1 - fx) + mask[o + M + 1] * fx) * fy
    );
  }

  value(mask: Float32Array, p: P2): number {
    const [x, y] = this.plane.toPhoto(p[0], p[1]);
    return this.valueAt(mask, x, y);
  }

  /** A mask's area in the bike's plane, in square millimetres, and its middle. */
  extent(mask: Float32Array): { area: number; x: number; y: number } {
    let n = 0;
    let sx = 0;
    let sy = 0;
    const s = (M / SEGMENT_INPUT) * this.k;
    for (let j = 0; j < M; j += 2) {
      for (let i = 0; i < M; i += 2) {
        if (mask[j * M + i] <= 0) continue;
        n++;
        sx += i;
        sy += j;
      }
    }
    if (!n) return { area: 0, x: 0, y: 0 };
    const [x, y] = this.plane.fromPhoto(
      this.cx + (sx / n + 0.5 - M / 2) / s,
      this.cy + (sy / n + 0.5 - M / 2) / s,
    );
    // a cell's area in the photo, over how much of the photo a square millimetre of the plane takes up
    const [ox, oy] = this.plane.toPhoto(0, 0);
    const [ax, ay] = this.plane.toPhoto(1, 0);
    const [bx, by] = this.plane.toPhoto(0, 1);
    const mm2 = Math.abs((ax - ox) * (by - oy) - (ay - oy) * (bx - ox));
    return { area: (n * (2 / s) ** 2) / mm2, x, y };
  }
}

export function lookAt<E>(
  seg: Segmenter<E>,
  px: Pixels,
  W: number,
  H: number,
  wheel: WheelReading,
  plane: Plane,
): Promise<View<E>> {
  const half = (wheel.tyre?.r ?? wheel.inner.r * 1.3) * REACH;
  return lookSquare(seg, px, W, H, { cx: wheel.inner.cx, cy: wheel.inner.cy, half }, plane);
}

/** Has the model look at any square of the photo. */
export async function lookSquare<E>(
  seg: Segmenter<E>,
  px: Pixels,
  W: number,
  H: number,
  square: { cx: number; cy: number; half: number },
  plane: Plane,
): Promise<View<E>> {
  const { cx, cy } = square;
  const k = SEGMENT_INPUT / (2 * square.half);
  const n = SEGMENT_INPUT * SEGMENT_INPUT;
  const rgb = new Float32Array(3 * n);
  for (let j = 0; j < SEGMENT_INPUT; j++) {
    const y = Math.min(H - 1.001, Math.max(0, cy + (j + 0.5 - SEGMENT_INPUT / 2) / k - 0.5));
    const yi = y | 0;
    const fy = y - yi;
    for (let i = 0; i < SEGMENT_INPUT; i++) {
      const x = Math.min(W - 1.001, Math.max(0, cx + (i + 0.5 - SEGMENT_INPUT / 2) / k - 0.5));
      const xi = x | 0;
      const fx = x - xi;
      const p = (yi * W + xi) * 4;
      const q = p + W * 4;
      const o = j * SEGMENT_INPUT + i;
      for (let c = 0; c < 3; c++) {
        rgb[c * n + o] =
          (px[p + c] * (1 - fx) + px[p + 4 + c] * fx) * (1 - fy) +
          (px[q + c] * (1 - fx) + px[q + 4 + c] * fx) * fy;
      }
    }
  }
  return new View(seg, await seg.look(rgb), plane, cx, cy, k);
}

export const polar = (r: number, deg: number): P2 => [
  r * Math.cos((deg * Math.PI) / 180),
  r * Math.sin((deg * Math.PI) / 180),
];
export const maskOf = (a: SegmentAnswer, j: number) => a.masks.subarray(j * M * M, (j + 1) * M * M);
