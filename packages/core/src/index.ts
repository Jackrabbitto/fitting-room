/*
 * Fitting Room core: the photo as a ruler, and the rim-depth morph.
 *
 * Pure functions over plain numbers and typed arrays. Nothing here touches a page, a canvas or
 * the network, so it runs the same in a browser, in Node and in a native app later.
 *
 * Geometry never comes from a generative model: the photo is measured here, and every change is
 * computed here.
 */
export { BEAD_SEAT_RADIUS_MM, FLANGE_HEIGHT_MM, HUB_ZONE, RIM_EDGE_RADIUS_MM } from './constants.ts';
export type { GrayImage, MeasuredWheel, Pixels, Tap, Wheel } from './types.ts';

export { depthMm, innerRadiusForDepth, mmPerPx, squareness, wheelbaseMm } from './ruler.ts';

export { buildWheelMap, renderWheel, sourceRadius } from './morph.ts';
export type { WheelMap } from './morph.ts';

export { halve, quarter, sampleGray, toGray } from './image.ts';

export { bestShift, maxOf, medianOf, outermostPeak, peakIn, ringProfile } from './rings.ts';
export type { Peak, RingProfile, RingProfileOptions, Shift } from './rings.ts';

export {
  coarseCentre,
  fitBothWheels,
  mediumCentre,
  readRings,
  refineEllipse,
  refitWheel,
  settleCentre,
  snapRadius,
} from './find.ts';
export type { BikeFit, CentreGuess, EllipseFit } from './find.ts';

export { barMove, cockpitPosition, frameSkeleton, saddleTop } from './skeleton.ts';
export type { CockpitPosition, CockpitSetup, FrameGeometry, FrameSkeleton, Point } from './skeleton.ts';
