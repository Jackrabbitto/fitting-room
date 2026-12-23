import {
  quarter,
  readBike,
  readWheel,
  toGray,
  type BikeMeasure,
  type BikeReading,
  type GrayImage,
  type RimWheel,
  type WheelMeasure,
  type WheelReading,
} from '@fitting-room/core';
import type { PhotoPixels } from './photo.ts';

/* The ruler step, as the page uses it: a photo in, two wheels out. */

/**
 * A photo's brightness, at the size the ruler reads and as a small copy: made once, used for
 * every reading of it.
 */
export interface Grey {
  g: Float32Array;
  W: number;
  H: number;
  small: GrayImage;
  /** Working-photo pixels per pixel read: readings are handed back in the working photo's pixels. */
  k: number;
}

const SMALL = 4;

export function greyOf(photo: PhotoPixels, finer?: PhotoPixels): Grey {
  const from = finer ?? photo;
  const g = toGray(from.px, from.W, from.H);
  return { g, W: from.W, H: from.H, small: quarter(g, from.W, from.H), k: photo.W / from.W };
}

const ringIn = <T extends { cx: number; cy: number; r: number }>(ring: T, k: number): T => ({
  ...ring,
  cx: ring.cx * k,
  cy: ring.cy * k,
  r: ring.r * k,
});

/** A wheel read on the finer copy, in the working photo's pixels. */
function wheelIn(w: WheelReading, k: number): WheelReading {
  if (k === 1) return w;
  return {
    shape: w.shape,
    inner: ringIn(w.inner, k),
    tyre: w.tyre ? ringIn(w.tyre, k) : null,
    between: w.between.map((ring) => ringIn(ring, k)),
  };
}

/** Both wheels, found with no help. */
export function read(grey: Grey): BikeReading | null {
  const bike = readBike(grey.g, grey.W, grey.H, grey.small, SMALL);
  return bike && { left: wheelIn(bike.left, grey.k), right: wheelIn(bike.right, grey.k) };
}

/** Both wheels, each from a tap near its hub: for a photo the reader could not make out alone. */
export function readFromTaps(
  grey: Grey,
  a: { x: number; y: number },
  b: { x: number; y: number },
): BikeReading | null {
  const near = (p: { x: number; y: number }) => ({ x: p.x / grey.k, y: p.y / grey.k });
  const first = readWheel(grey.g, grey.W, grey.H, grey.small, SMALL, near(a));
  const second = readWheel(grey.g, grey.W, grey.H, grey.small, SMALL, near(b));
  if (!first || !second) return null;
  const one = wheelIn(first, grey.k);
  const two = wheelIn(second, grey.k);
  return one.inner.cx <= two.inner.cx ? { left: one, right: two } : { left: two, right: one };
}

/** A wheel as the rim morph needs it, from its reading and its measure. */
export function rimWheel(reading: WheelReading, measure: WheelMeasure): RimWheel {
  return {
    shape: reading.shape,
    cx: reading.inner.cx,
    cy: reading.inner.cy,
    inner: reading.inner.r,
    edge: { cx: measure.edge.cx, cy: measure.edge.cy, r: measure.edge.r },
  };
}

/**
 * The part of the photo the bike takes up, with room round it, in photo pixels.
 *
 * @param room how much of it, in tyre radii: beside the wheels, and above the hubs
 */
export function bikeBox(
  photo: { W: number; H: number },
  bike: BikeReading,
  room = { beside: 0.3, above: 3.1 },
): { x: number; y: number; w: number; h: number } {
  // Each wheel by its own size: from an angle the nearer one is drawn a good deal bigger. A saddle
  // and bars stand up to about three tyre radii above the hub they are over.
  const reach = [bike.left, bike.right].map(({ inner, tyre, shape }) => {
    const r = tyre?.r ?? inner.r * 1.3;
    const across = r * Math.hypot(shape.q * Math.cos(shape.phi), Math.sin(shape.phi));
    return {
      x0: inner.cx - across - room.beside * r,
      x1: inner.cx + across + room.beside * r,
      y0: inner.cy - room.above * r,
      y1: inner.cy + 1.3 * r,
    };
  });
  const x0 = Math.max(0, Math.min(...reach.map((b) => b.x0)));
  const x1 = Math.min(photo.W, Math.max(...reach.map((b) => b.x1)));
  const y0 = Math.max(0, Math.min(...reach.map((b) => b.y0)));
  const y1 = Math.min(photo.H, Math.max(...reach.map((b) => b.y1)));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The part of the photo one wheel takes up, with a little room round it. */
export function wheelBox(
  photo: { W: number; H: number },
  { inner, tyre, shape }: WheelReading,
): { x: number; y: number; w: number; h: number } {
  const r = 1.08 * (tyre?.r ?? inner.r * 1.3);
  const across = r * Math.hypot(shape.q * Math.cos(shape.phi), Math.sin(shape.phi));
  const x0 = Math.max(0, inner.cx - across);
  const y0 = Math.max(0, inner.cy - r);
  return {
    x: x0,
    y: y0,
    w: Math.min(photo.W, inner.cx + across) - x0,
    h: Math.min(photo.H, inner.cy + r) - y0,
  };
}

export type { BikeMeasure, BikeReading };
