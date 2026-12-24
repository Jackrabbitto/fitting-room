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

// Reading real photos: wheels as ellipses at a slant, each ring with its own centre.
export { corrected, ROUND, shapeOf, shortening, tiltDeg, toPhoto, toRound } from './shape.ts';
export type { Matrix2, Shape } from './shape.ts';
export { locateWheels } from './locate.ts';
export type { WheelSeed } from './locate.ts';
export { ringField } from './field.ts';
export type { RingField } from './field.ts';
export { circleThrough, edgePoints, findRings, radiusAt, unwrap } from './trace.ts';
export type { Circle, EdgePoint, Ring, RingSearch, Strip } from './trace.ts';
export { readBike, readWheel } from './read.ts';
export type { BikeReading, Known, RingReading, WheelReading, WheelTrace } from './read.ts';
export { innerRadius, measureBike, tyreStandsMm, tyreWidthMm } from './measure.ts';
export type { BikeMeasure, KnownSizes, Ruler, WheelMeasure } from './measure.ts';
export { prepareRim, renderRim, rimLimits } from './rim.ts';
export type { FrontMask, RimLayer, RimWheel } from './rim.ts';

// A closer look: what stands in front of each wheel, and another wheel put in behind it.
export { planeAt } from './plane.ts';
export type { Plane } from './plane.ts';
export { lookAt, SEGMENT_INPUT, SEGMENT_MASK } from './segment.ts';
export type { SegmentAnswer, Segmenter, View } from './segment.ts';
export { findFront, unrolled } from './front.ts';
export type { BikeFront, WheelFront } from './front.ts';
export { sharpen } from './outline.ts';
export type { GreyPhoto } from './outline.ts';
export { readAngled } from './angled.ts';
export { studyBike } from './study.ts';
export type { BikeStudy } from './study.ts';
export { flatGround } from './ground.ts';
export type { Ground } from './ground.ts';
export { prepareSwap, readyPicture, renderSwap } from './swap.ts';
export type { ReadyPicture, SwapLayer, WheelPicture } from './swap.ts';
export { prepareTyre, renderTyre } from './tyre.ts';
export type { SideWall, Tread, TyreLayer, TyreLook, TyreWheel } from './tyre.ts';
export { wholeWheel } from './whole.ts';
export type { Copy, Whole } from './whole.ts';
