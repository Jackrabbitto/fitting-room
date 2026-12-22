import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  prepareRim,
  renderRim,
  type BikeMeasure,
  type BikeReading,
  type RimLayer,
  type RimWheel,
} from '@fitting-room/core';
import type { WorkingPhoto } from './photo.ts';

/*
 * The photo, with its rims redrawn.
 *
 * The photo is kept at its working size on a canvas out of sight, where each wheel's box is
 * redrawn as a slider moves. What is on screen is a view of that canvas: framed on the bike, so
 * a small bike in a tall photo still fills the screen. Press and hold shows the photo as it was
 * taken.
 */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Props {
  photo: WorkingPhoto;
  /** The wheels that can be redrawn: none until the photo has been read. */
  wheels: readonly RimWheel[];
  /** Each wheel's rim inner edge as wanted, in pixels along its long axis. */
  inner: readonly number[];
  /** Show the photo as it was taken. */
  original: boolean;
  /** The rings the ruler found, to draw over the photo, or none. */
  rings: { reading: BikeReading; measure: BikeMeasure } | null;
  /** The part of the photo to frame, or none for all of it. */
  frame: Box | null;
  /** Places the rider has tapped, in photo pixels. */
  taps: readonly { x: number; y: number }[];
  /** A quick tap on the photo, in photo pixels. */
  onTap?: (x: number, y: number) => void;
  /** Pressing and holding the photo, and letting go. */
  onHold: (held: boolean) => void;
  label: string;
}

const HOLD_MS = 170;
const RING = '#46e463';

export function PhotoView({
  photo,
  wheels,
  inner,
  original,
  rings,
  frame,
  taps,
  onTap,
  onHold,
  label,
}: Props) {
  const view = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  /** How the photo is laid on the screen: photo pixel (sx, sy) at the view's corner, k screen pixels per photo pixel. */
  const lay = useRef({ sx: 0, sy: 0, k: 1 });
  const press = useRef<{ x: number; y: number; timer: number; held: boolean } | null>(null);

  useEffect(() => {
    const el = view.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // The photo at its working size, out of sight.
  const work = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = photo.W;
    canvas.height = photo.H;
    canvas.getContext('2d')?.putImageData(photo.pixels, 0, 0);
    return canvas;
  }, [photo]);

  // Each wheel made ready once: its pixels listed and its rim unrolled.
  const layers = useMemo(
    () =>
      wheels.map((wheel): { layer: RimLayer; box: ImageData } => {
        const layer = prepareRim(photo.pixels.data, photo.W, photo.H, wheel);
        const box = new ImageData(layer.w, layer.h);
        box.data.set(layer.orig);
        return { layer, box };
      }),
    [photo, wheels],
  );

  useEffect(() => {
    const el = view.current;
    const c = el?.getContext('2d');
    const w = work.getContext('2d');
    if (!el || !c || !w || !size.w || !size.h) return;

    // the wheels, at the depth wanted
    w.putImageData(photo.pixels, 0, 0);
    layers.forEach(({ layer, box }, i) => {
      renderRim(layer, original ? layer.wheel.inner : (inner[i] ?? layer.wheel.inner), box.data);
      w.putImageData(box, layer.x0, layer.y0);
    });

    // the view: as much of the photo as holds the frame, in the screen's own shape
    const f = frame ?? { x: 0, y: 0, w: photo.W, h: photo.H };
    const k = Math.min(size.w / f.w, size.h / f.h);
    const seenW = size.w / k;
    const seenH = size.h / k;
    const place = (mid: number, seen: number, all: number) =>
      seen >= all ? (all - seen) / 2 : Math.min(all - seen, Math.max(0, mid - seen / 2));
    const sx = place(f.x + f.w / 2, seenW, photo.W);
    const sy = place(f.y + f.h / 2, seenH, photo.H);
    lay.current = { sx, sy, k };

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (el.width !== Math.round(size.w * dpr)) el.width = Math.round(size.w * dpr);
    if (el.height !== Math.round(size.h * dpr)) el.height = Math.round(size.h * dpr);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, el.width, el.height);
    c.setTransform(dpr * k, 0, 0, dpr * k, -sx * k * dpr, -sy * k * dpr);
    c.imageSmoothingQuality = 'high';
    c.drawImage(work, 0, 0);

    if (rings && !original) {
      c.strokeStyle = RING;
      c.fillStyle = RING;
      for (const [wheel, measure] of [
        [rings.reading.left, rings.measure.left],
        [rings.reading.right, rings.measure.right],
      ] as const) {
        const ring = (
          r: { cx: number; cy: number; r: number },
          width: number,
          dash: number[],
          alpha: number,
        ) => {
          c.globalAlpha = alpha;
          c.lineWidth = width / k;
          c.setLineDash(dash.map((d) => d / k));
          c.beginPath();
          c.ellipse(r.cx, r.cy, r.r * wheel.shape.q, r.r, wheel.shape.phi, 0, Math.PI * 2);
          c.stroke();
        };
        if (wheel.tyre) ring(wheel.tyre, 1.25, [], 0.55);
        // where tyre meets rim: a line when it was read off the photo, dashes when it was placed
        ring(measure.edge, 1.25, measure.edgeRead ? [] : [5, 4], 0.8);
        ring(wheel.inner, 1.75, [], 1);
        c.setLineDash([]);
        c.beginPath();
        c.arc(wheel.inner.cx, wheel.inner.cy, 2.5 / k, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    for (const tap of taps) {
      c.strokeStyle = RING;
      c.lineWidth = 2 / k;
      c.beginPath();
      c.arc(tap.x, tap.y, 12 / k, 0, Math.PI * 2);
      c.stroke();
    }
  }, [photo, work, layers, inner, original, rings, frame, taps, size]);

  const letGo = () => {
    const p = press.current;
    press.current = null;
    if (!p) return null;
    window.clearTimeout(p.timer);
    if (p.held) onHold(false);
    return p;
  };

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const state = {
      x: e.clientX,
      y: e.clientY,
      held: false,
      timer: window.setTimeout(() => {
        state.held = true;
        onHold(true);
      }, HOLD_MS),
    };
    press.current = state;
  };

  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = letGo();
    if (!p || p.held || !onTap) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) return;
    const edge = e.currentTarget.getBoundingClientRect();
    const { sx, sy, k } = lay.current;
    onTap(sx + (e.clientX - edge.left) / k, sy + (e.clientY - edge.top) / k);
  };

  return (
    <canvas
      ref={view}
      className="photo-view"
      role="img"
      aria-label={label}
      data-testid="photo"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={letGo}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
