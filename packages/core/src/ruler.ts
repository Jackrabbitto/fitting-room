import { RIM_EDGE_RADIUS_MM } from './constants.ts';
import type { Wheel } from './types.ts';

/*
 * The photo as a ruler. Every bike photo holds two objects of known size: its wheels. Scale is
 * read wheel by wheel, and rim depth as a share of the wheel's own radius, so neither depends on
 * how far away the camera stood.
 */

/** Millimetres per photo pixel at this wheel. */
export function mmPerPx(wheel: Pick<Wheel, 'ro'>): number {
  return RIM_EDGE_RADIUS_MM / wheel.ro;
}

/** The rim depth, in millimetres, of a rim whose inner edge sits at radius `ri`. */
export function depthMm(wheel: Pick<Wheel, 'ro'>, ri: number): number {
  return (wheel.ro - ri) * mmPerPx(wheel);
}

/** Where the rim's inner edge sits, in pixels, for a rim `mm` deep. */
export function innerRadiusForDepth(wheel: Pick<Wheel, 'ro'>, mm: number): number {
  return wheel.ro - mm / mmPerPx(wheel);
}

type Hub = Pick<Wheel, 'cx' | 'cy' | 'ro'> & { sx?: number };

/** The distance between the two hubs, in millimetres, with the squeeze taken out. */
export function wheelbaseMm(rear: Hub, front: Hub): number {
  const sx = ((rear.sx || 1) + (front.sx || 1)) / 2;
  const dx = (front.cx - rear.cx) / sx;
  const dy = front.cy - rear.cy;
  return (Math.sqrt(dx * dx + dy * dy) * (mmPerPx(rear) + mmPerPx(front))) / 2;
}

/**
 * 0 when both rims measure the same size in the photo. A few percent means the camera was not
 * square to the bike.
 */
export function squareness(rear: Pick<Wheel, 'ro'>, front: Pick<Wheel, 'ro'>): number {
  return Math.abs(rear.ro - front.ro) / ((rear.ro + front.ro) / 2);
}
