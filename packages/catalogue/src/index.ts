/*
 * The catalogue: real bikes and parts, as numbers, each saying where it was read and when.
 *
 * Makers' names here identify their products. Nothing in the app is the makers' artwork, and the
 * app is not affiliated with any of them.
 */
export { FRESH_FOR_MONTHS, claimed, derived, faults, sourcedIn } from './sourced.ts';
export type { How, Kind, Reading, Sourced, Unit } from './sourced.ts';
export { GROUPSETS } from './groupsets.ts';
export type { Groupset } from './groupsets.ts';
export { WHEELSETS } from './wheelsets.ts';
export type { RimNumbers, Wheelset } from './wheelsets.ts';
export { BIKES, forkOffsetFromWheelbase } from './bikes.ts';
export type { Bike, BikeSize, FrameFamily } from './bikes.ts';
export { BUILDS } from './builds.ts';
export type { Build } from './builds.ts';
