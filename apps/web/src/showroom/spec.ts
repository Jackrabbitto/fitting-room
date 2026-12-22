import type { CockpitSetup, FrameGeometry } from '@fitting-room/core';

/*
 * What the showroom can show: one bike, described by numbers. Every number is a real-world
 * measurement in millimetres, and the 3D bike is built from them, so it is true to scale by
 * construction.
 */

export interface FrameSize {
  id: string;
  /** Shown on the size switch. */
  label: string;
  geometry: FrameGeometry;
  /** Where the saddle starts on this size: bottom bracket to saddle top, along the seat tube. */
  saddleHeightMm: number;
  crankMm: number;
  /** Handlebar width, centre to centre at the hoods. */
  barWidthMm: number;
}

/*
 * Three sample frames, small to large. These are made-up geometries with ordinary proportions
 * for an aero road bike. They are not any maker's chart: real bikes join the list with a source
 * for every number.
 */
export const SIZES: readonly FrameSize[] = [
  {
    id: '48',
    label: '48',
    geometry: {
      stackMm: 500,
      reachMm: 370,
      headAngleDeg: 71.5,
      seatAngleDeg: 73.5,
      chainstayMm: 408,
      bbDropMm: 72,
      forkOffsetMm: 55,
      forkLengthMm: 370,
      seatTubeMm: 440,
    },
    saddleHeightMm: 665,
    crankMm: 165,
    barWidthMm: 380,
  },
  {
    id: '54',
    label: '54',
    geometry: {
      stackMm: 545,
      reachMm: 385,
      headAngleDeg: 73,
      seatAngleDeg: 73.5,
      chainstayMm: 410,
      bbDropMm: 70,
      forkOffsetMm: 45,
      forkLengthMm: 370,
      seatTubeMm: 500,
    },
    saddleHeightMm: 730,
    crankMm: 172.5,
    barWidthMm: 400,
  },
  {
    id: '58',
    label: '58',
    geometry: {
      stackMm: 585,
      reachMm: 398,
      headAngleDeg: 73.5,
      seatAngleDeg: 73,
      chainstayMm: 410,
      bbDropMm: 68,
      forkOffsetMm: 43,
      forkLengthMm: 370,
      seatTubeMm: 550,
    },
    saddleHeightMm: 790,
    crankMm: 175,
    barWidthMm: 420,
  },
];

export type FinishId = 'paper' | 'graphite' | 'chrome' | 'blue' | 'pink' | 'green';
export type TapeId = 'black' | 'paper' | 'blue' | 'pink' | 'green' | 'tan';
export type SaddleId = 'black' | 'paper' | 'tan';
export type WheelName = 'rear' | 'front';

/** One bike, as shown. */
export interface BikeSpec {
  size: string;
  rimDepthMm: Record<WheelName, number>;
  tyreWidthMm: number;
  sidewall: 'black' | 'tan';
  spacersMm: number;
  stemLengthMm: number;
  stemAngleDeg: number;
  saddleHeightMm: number;
  saddle: SaddleId;
  /** Bottle cages fitted: none, the down tube's, or both. */
  cages: 0 | 1 | 2;
  bottleMl: 500 | 750;
  finish: FinishId;
  tape: TapeId;
}

export const DEPTH_MIN = 20;
export const DEPTH_MAX = 90;
/** The UCI's rim-height limit for road races, in millimetres, from 1 January 2026. */
export const UCI_LIMIT = 65;

export const TYRE_WIDTHS = [25, 28, 30, 32, 35] as const;
export const SPACER_MAX = 40;
export const SPACER_STEP = 5;
export const STEM_MIN = 80;
export const STEM_MAX = 130;
export const STEM_STEP = 10;
export const STEM_ANGLES = [-17, -12, -6, 6] as const;

/** Parts of the cockpit that this build does not let the rider change. */
export const TOP_COVER_MM = 15;
export const STEM_CLAMP_MM = 40;

export function sizeOf(spec: BikeSpec): FrameSize {
  return SIZES.find((s) => s.id === spec.size) ?? SIZES[0];
}

export function cockpitOf(spec: BikeSpec): CockpitSetup {
  return {
    topCoverMm: TOP_COVER_MM,
    spacersMm: spec.spacersMm,
    stemClampMm: STEM_CLAMP_MM,
    stemLengthMm: spec.stemLengthMm,
    stemAngleDeg: spec.stemAngleDeg,
  };
}

/** The bike the showroom opens on, for a frame size. */
export function startingSpec(sizeId = '54'): BikeSpec {
  const size = SIZES.find((s) => s.id === sizeId) ?? SIZES[1];
  return {
    size: size.id,
    rimDepthMm: { rear: 45, front: 45 },
    tyreWidthMm: 28,
    sidewall: 'black',
    spacersMm: 20,
    stemLengthMm: size.id === '48' ? 90 : size.id === '58' ? 110 : 100,
    stemAngleDeg: -6,
    saddleHeightMm: size.saddleHeightMm,
    saddle: 'black',
    cages: 0,
    bottleMl: 500,
    finish: 'chrome',
    tape: 'black',
  };
}

/** Saddle height range offered on a size, in millimetres. */
export function saddleRange(size: FrameSize): { min: number; max: number } {
  return { min: size.geometry.seatTubeMm + 110, max: size.geometry.seatTubeMm + 330 };
}

/*
 * Wheel numbers. ISO 5775 puts a 700c bead seat at 311 mm radius; the rim's visible edge sits
 * about 6 mm outside it (the same starting assumption the photo ruler uses). A tyre stands about
 * as tall as it is wide.
 */
export const BEAD_SEAT_RADIUS_MM = 311;
export const RIM_EDGE_RADIUS_MM = 317;
export const tyreRadiusMm = (widthMm: number) => BEAD_SEAT_RADIUS_MM + widthMm * 0.97;

const clampDepth = (mm: number) => Math.min(DEPTH_MAX, Math.max(DEPTH_MIN, Math.round(mm)));

/**
 * Sets one rim's depth. With `both`, the other rim moves by the same amount, so a staggered pair
 * stays staggered.
 */
export function withRimDepth(spec: BikeSpec, wheel: WheelName, mm: number, both: boolean): BikeSpec {
  const next = clampDepth(mm);
  const change = next - spec.rimDepthMm[wheel];
  if (!change) return spec;
  const other: WheelName = wheel === 'rear' ? 'front' : 'rear';
  return {
    ...spec,
    rimDepthMm: {
      ...spec.rimDepthMm,
      [wheel]: next,
      [other]: both ? clampDepth(spec.rimDepthMm[other] + change) : spec.rimDepthMm[other],
    } as Record<WheelName, number>,
  };
}

/** Moves a bike onto another frame size: the parts stay, what depends on the frame starts afresh. */
export function withSize(spec: BikeSpec, sizeId: string): BikeSpec {
  const fresh = startingSpec(sizeId);
  return {
    ...spec,
    size: fresh.size,
    stemLengthMm: fresh.stemLengthMm,
    saddleHeightMm: fresh.saddleHeightMm,
  };
}
