import { RIM_EDGE_RADIUS_MM } from '../showroom/spec.ts';
import type { WheelPhoto, WheelPlace } from './manifest.ts';

/*
 * Laying a wheel's photo onto a bike's photo, at true scale. The bike photo's wheel is the ruler:
 * where its rim meets its tyre is 317 mm from the hub.
 */

/**
 * How big to draw a wheel photo on a bike photo. Its rim must reach under the tyre all the way
 * round: that comes first. Where the maker's rim depth is known and leaves room, the rim's inner
 * edge is put where that depth says, so the depth seen is the published one: a wheel photographed
 * from close looks a little deeper than it is.
 */
export function wheelScale(place: WheelPlace, wheel: WheelPhoto, depthMm?: number): number {
  const cover = (place.cutMost + 1) / wheel.rimOut;
  if (depthMm === undefined) return cover;
  const byDepth = (place.rimEdge * (RIM_EDGE_RADIUS_MM - depthMm)) / RIM_EDGE_RADIUS_MM / wheel.rimIn;
  return Math.max(cover, byDepth);
}

/** A 2D canvas transform: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Transform = [a: number, b: number, c: number, d: number, e: number, f: number];

/**
 * The transform that lays a wheel photo where a bike photo's wheel is: turned about its hub,
 * sized, flattened as the bike photo is flattened, and moved onto the hub.
 */
export function wheelTransform(
  place: WheelPlace,
  wheel: WheelPhoto,
  squash: number,
  depthMm?: number,
  turnDeg = 0,
): Transform {
  const s = wheelScale(place, wheel, depthMm);
  const t = (turnDeg * Math.PI) / 180;
  const cos = Math.cos(t) * s;
  const sin = Math.sin(t) * s;
  // clockwise on screen, where y runs down
  const a = cos;
  const c = -sin;
  const b = sin * squash;
  const d = cos * squash;
  return [a, b, c, d, place.cx - (a * wheel.cx + c * wheel.cy), place.cy - (b * wheel.cx + d * wheel.cy)];
}

/** Where a point of the wheel photo lands on the bike photo. */
export function through(m: Transform, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** A box fitted inside another, centred, keeping its shape. */
export function fit(
  width: number,
  height: number,
  into: { left: number; top: number; width: number; height: number },
  margin = 0,
): { x: number; y: number; scale: number } {
  const w = Math.max(1, into.width - 2 * margin);
  const h = Math.max(1, into.height - 2 * margin);
  const scale = Math.min(w / width, h / height);
  return {
    scale,
    x: into.left + (into.width - width * scale) / 2,
    y: into.top + (into.height - height * scale) / 2,
  };
}
