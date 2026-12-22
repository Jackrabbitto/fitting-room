/**
 * A wheel in photo pixels, as the morph needs it.
 *
 * A wheel is fitted as an ellipse. Radii are measured vertically; a radius times `sx` gives the
 * same ring's half-width.
 */
export interface Wheel {
  /** Centre, in photo pixels. */
  cx: number;
  cy: number;
  /**
   * The squeeze: the wheel's width over its height. 1 when the camera was square to the bike,
   * under 1 when it stood off to one side, over 1 when it was tilted up or down.
   */
  sx: number;
  /** Rim outer edge: the visible line where tyre meets rim. It never moves. */
  ro: number;
  /** Rim inner edge as photographed. */
  ri0: number;
  /** Edge of the hub zone, which is never touched. */
  rf: number;
}

/** A wheel as the ruler step measures it from a photo. */
export interface MeasuredWheel extends Wheel {
  /** Tyre outer edge. */
  rt: number;
  /** The strongest whole ring found: what to look for when finding this wheel again. */
  rs: number;
  /** False when no clear rim edge showed up and a typical proportion stands in for it. */
  sure: boolean;
}

/** A greyscale image: one brightness value per pixel, row by row. */
export interface GrayImage {
  g: Float32Array;
  W: number;
  H: number;
}

/** A rough tap on a wheel's hub, in photo pixels. */
export interface Tap {
  x: number;
  y: number;
}

/** RGBA pixels of a whole photo, four bytes per pixel, as a canvas hands them over. */
export type Pixels = Uint8ClampedArray | Uint8Array;
