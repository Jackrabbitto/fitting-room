/*
 * The skeleton: where each part of a bike sits, worked out from the numbers on a geometry chart.
 *
 * Everything is in millimetres, in the bike's side view: x runs forward, y runs up, and the
 * bottom bracket is the origin. Both wheels are taken to be the same size, so both axles sit one
 * bottom-bracket drop above the origin.
 *
 * Nothing here is drawn or guessed: every point follows from the chart by trigonometry, so a
 * picture built on these points is true to scale by construction.
 */

export interface Point {
  x: number;
  y: number;
}

/** The numbers of a frame, as a maker's geometry chart gives them. */
export interface FrameGeometry {
  /** Height of the head tube's top above the bottom bracket. */
  stackMm: number;
  /** Distance of the head tube's top ahead of the bottom bracket. */
  reachMm: number;
  /** Head tube angle, from level. */
  headAngleDeg: number;
  /** Seat tube angle, from level. */
  seatAngleDeg: number;
  /** Bottom bracket to rear axle, in a straight line. */
  chainstayMm: number;
  /** How far the bottom bracket sits below the line through the axles. */
  bbDropMm: number;
  /** Fork offset (rake): how far the front axle sits ahead of the steering axis. */
  forkOffsetMm: number;
  /**
   * Fork length, from the axle to the crown race. A chart gives this or the head tube's length;
   * either one fixes the other, so give whichever the chart has.
   */
  forkLengthMm?: number;
  /** Head tube length. Used when the chart gives it; otherwise worked out from the fork's length. */
  headTubeMm?: number;
  /** Bottom bracket to the top of the seat tube. */
  seatTubeMm: number;
}

/** How the handlebar is carried: the parts between the head tube and the bar. */
export interface CockpitSetup {
  /** Height of the headset's top cover, under the spacers. */
  topCoverMm: number;
  /** Total height of the spacers under the stem. */
  spacersMm: number;
  /** Height of the stem's clamp on the steerer. */
  stemClampMm: number;
  /** Stem length, between the steerer's axis and the bar's centre. */
  stemLengthMm: number;
  /** Stem angle, from square to the steerer. Negative points down: -17 is about level. */
  stemAngleDeg: number;
}

export interface FrameSkeleton {
  bb: Point;
  rearAxle: Point;
  frontAxle: Point;
  /** Top of the head tube, on the steering axis: the point stack and reach measure to. */
  headTop: Point;
  /** Bottom of the head tube, on the steering axis: where the fork's crown race sits. */
  headBottom: Point;
  /** Top of the seat tube, on its axis. */
  seatTop: Point;
  /** Unit vector up the steering axis. */
  steererUp: Point;
  /** Unit vector square to the steering axis, pointing forward. */
  steererForward: Point;
  /** Unit vector up the seat tube. */
  seatUp: Point;
  /** Length of the head tube: the chart's, or what a given fork length leaves room for. */
  headTubeMm: number;
  /** Length of the fork, axle to crown race: the chart's, or what a given head tube leaves for it. */
  forkLengthMm: number;
  /** The fork's offset, as given: how far the axle sits ahead of the steering axis. */
  forkOffsetMm: number;
  wheelbaseMm: number;
  /** Bottom bracket to front axle, in a straight line. */
  frontCentreMm: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Lays a frame's chart out as points. */
export function frameSkeleton(g: FrameGeometry): FrameSkeleton {
  const ha = rad(g.headAngleDeg);
  const sa = rad(g.seatAngleDeg);
  const steererUp = { x: -Math.cos(ha), y: Math.sin(ha) };
  const steererForward = { x: Math.sin(ha), y: Math.cos(ha) };
  const seatUp = { x: -Math.cos(sa), y: Math.sin(sa) };

  const rearAxle = { x: -Math.sqrt(g.chainstayMm ** 2 - g.bbDropMm ** 2), y: g.bbDropMm };
  const headTop = { x: g.reachMm, y: g.stackMm };

  // The front axle is one fork offset ahead of the steering axis, and one bottom-bracket drop
  // above the origin. That fixes how far down the axis it sits. The head tube and the fork share
  // that distance between them: a chart gives one, and the other follows.
  const axisToAxle = (g.stackMm + g.forkOffsetMm * Math.cos(ha) - g.bbDropMm) / Math.sin(ha);
  let headTubeMm: number;
  let forkLengthMm: number;
  if (g.headTubeMm !== undefined) {
    headTubeMm = g.headTubeMm;
    forkLengthMm = Math.hypot(axisToAxle - headTubeMm, g.forkOffsetMm);
  } else if (g.forkLengthMm !== undefined) {
    forkLengthMm = g.forkLengthMm;
    headTubeMm = axisToAxle - Math.sqrt(forkLengthMm ** 2 - g.forkOffsetMm ** 2);
  } else {
    throw new Error('A frame needs its fork length or its head tube length.');
  }
  const headBottom = {
    x: headTop.x - steererUp.x * headTubeMm,
    y: headTop.y - steererUp.y * headTubeMm,
  };
  const frontAxle = {
    x: headTop.x - steererUp.x * axisToAxle + steererForward.x * g.forkOffsetMm,
    y: g.bbDropMm,
  };

  return {
    bb: { x: 0, y: 0 },
    rearAxle,
    frontAxle,
    headTop,
    headBottom,
    seatTop: { x: seatUp.x * g.seatTubeMm, y: seatUp.y * g.seatTubeMm },
    steererUp,
    steererForward,
    seatUp,
    headTubeMm,
    forkLengthMm,
    forkOffsetMm: g.forkOffsetMm,
    wheelbaseMm: frontAxle.x - rearAxle.x,
    frontCentreMm: Math.hypot(frontAxle.x, frontAxle.y),
  };
}

export interface CockpitPosition {
  /** Centre of the stem's clamp, on the steering axis. */
  stemBase: Point;
  /** Top of the steerer stack: the stem's upper edge, on the steering axis. */
  stackTop: Point;
  /** Centre of the handlebar where the stem holds it. */
  barClamp: Point;
  /** Unit vector along the stem, from steerer to bar. */
  stemAlong: Point;
  /** The bar's centre measured from the bottom bracket: how far forward, how far up. */
  barReachMm: number;
  barStackMm: number;
}

/** Where a cockpit puts the handlebar on a frame. */
export function cockpitPosition(g: FrameGeometry, c: CockpitSetup): CockpitPosition {
  const s = frameSkeleton(g);
  const up = s.steererUp;
  const forward = s.steererForward;
  const rise = c.topCoverMm + c.spacersMm + c.stemClampMm / 2;
  const stemBase = { x: s.headTop.x + up.x * rise, y: s.headTop.y + up.y * rise };
  const a = rad(c.stemAngleDeg);
  const stemAlong = {
    x: forward.x * Math.cos(a) + up.x * Math.sin(a),
    y: forward.y * Math.cos(a) + up.y * Math.sin(a),
  };
  const barClamp = {
    x: stemBase.x + stemAlong.x * c.stemLengthMm,
    y: stemBase.y + stemAlong.y * c.stemLengthMm,
  };
  const top = rise + c.stemClampMm / 2;
  return {
    stemBase,
    stackTop: { x: s.headTop.x + up.x * top, y: s.headTop.y + up.y * top },
    barClamp,
    stemAlong,
    barReachMm: barClamp.x,
    barStackMm: barClamp.y,
  };
}

/** The top of a saddle set `heightMm` from the bottom bracket, measured along the seat tube. */
export function saddleTop(g: FrameGeometry, heightMm: number): Point {
  const sa = rad(g.seatAngleDeg);
  return { x: -Math.cos(sa) * heightMm, y: Math.sin(sa) * heightMm };
}

/**
 * How far the bar moves when a cockpit changes, in millimetres: forward and up. A preview of
 * where the hands go, not a bike fit.
 */
export function barMove(g: FrameGeometry, from: CockpitSetup, to: CockpitSetup): Point {
  const a = cockpitPosition(g, from);
  const b = cockpitPosition(g, to);
  return { x: b.barReachMm - a.barReachMm, y: b.barStackMm - a.barStackMm };
}
