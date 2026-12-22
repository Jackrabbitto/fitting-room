import {
  HUB_ZONE,
  buildWheelMap,
  depthMm,
  innerRadiusForDepth,
  renderWheel,
  type Wheel,
  type WheelMap,
} from '@fitting-room/core';
import { drawSampleBike } from '@fitting-room/sample-bike';
import { WHEELS, clamp, type Depths, type WheelName } from '../lib/tape.ts';

/*
 * The try-on engine: holds one photo and its two measured wheels, and redraws the wheels at any
 * rim depth. All the geometry is the core's; this file only moves pixels between the core and a
 * canvas. Nothing here leaves the device.
 */

/** Working size of the sample picture, in pixels. */
const SAMPLE_W = 1600;
const SAMPLE_H = 1000;

export class TryOn {
  readonly W: number;
  readonly H: number;
  readonly wheels: Record<WheelName, Wheel>;
  /** Each rim's depth as measured in the photo, in millimetres. */
  readonly measured: Depths;
  /** How long the last redraw took, in milliseconds. */
  lastRedrawMs = 0;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly src: ImageData;
  private readonly out: ImageData;
  private readonly maps: Record<WheelName, WheelMap>;
  private readonly drawn: Partial<Record<WheelName, number>> = {};

  private constructor(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    wheels: Record<WheelName, Wheel>,
  ) {
    this.ctx = ctx;
    this.W = W;
    this.H = H;
    this.src = ctx.getImageData(0, 0, W, H);
    this.out = new ImageData(new Uint8ClampedArray(this.src.data), W, H);
    this.wheels = wheels;
    this.maps = {
      rear: buildWheelMap(W, H, wheels.rear),
      front: buildWheelMap(W, H, wheels.front),
    };
    this.measured = {
      rear: depthMm(wheels.rear, wheels.rear.ri0),
      front: depthMm(wheels.front, wheels.front.ri0),
    };
  }

  /** Draws the sample bike on the canvas and gets it ready to try on. */
  static sample(canvas: HTMLCanvasElement): TryOn {
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('This browser gave no 2D canvas to draw on.');
    const drawn = drawSampleBike(ctx, SAMPLE_W, SAMPLE_H);
    const wheel = (w: (typeof drawn)['rear']): Wheel => ({
      cx: w.cx,
      cy: w.cy,
      sx: w.sx || 1,
      ro: w.ro,
      ri0: w.ri0,
      rf: w.ro * HUB_ZONE,
    });
    return new TryOn(ctx, SAMPLE_W, SAMPLE_H, {
      rear: wheel(drawn.rear),
      front: wheel(drawn.front),
    });
  }

  /** Where a rim's inner edge goes for a depth, kept clear of the hub zone and the rim edge. */
  private innerRadius(name: WheelName, mm: number): number {
    const w = this.wheels[name];
    return clamp(innerRadiusForDepth(w, mm), w.rf + 6, w.ro - 2);
  }

  /**
   * Shows both rims at the given depths. Only a wheel whose depth changed is redrawn, and only
   * its own box of the canvas is touched. Returns whether anything was redrawn.
   */
  redraw(depths: Depths): boolean {
    const t0 = performance.now();
    let changed = false;
    for (const name of WHEELS) {
      const ri1 = this.innerRadius(name, depths[name]);
      if (this.drawn[name] === ri1) continue;
      const map = this.maps[name];
      renderWheel(this.src.data, this.out.data, this.W, this.H, map, this.wheels[name], ri1);
      this.drawn[name] = ri1;
      if (map.w > 0 && map.h > 0) this.ctx.putImageData(this.out, 0, 0, map.x0, map.y0, map.w, map.h);
      changed = true;
    }
    if (changed) this.lastRedrawMs = performance.now() - t0;
    return changed;
  }
}
