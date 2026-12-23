import {
  BIKES,
  GROUPSETS,
  WHEELSETS,
  type Bike,
  type FrameFamily,
  type Groupset,
  type RimNumbers,
  type Wheelset,
} from '@fitting-room/catalogue';
import type { CockpitSetup, FrameGeometry } from '@fitting-room/core';

export type { FrameFamily };

/*
 * What the showroom can show: one bike, described by numbers. Every number is a real-world
 * measurement in millimetres, and the 3D bike is built from them, so it is true to scale by
 * construction.
 *
 * A bike is a frame (a made-up sample, or a real one from the catalogue's geometry charts) with
 * parts on it. Named parts bring their makers' numbers; the shapes are always this app's own.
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
  /** The stem the size starts on. */
  stemLengthMm: number;
  /** The maker's own wheelbase for the size, on a real frame: the drawing is held against it. */
  claimedWheelbaseMm?: number;
}

/** A frame the showroom can stand on its floor: every size of one bike. */
export interface Frame {
  id: string;
  /** Who makes it. A sample has no maker. */
  maker?: string;
  name: string;
  /** Which of the app's own generic frames it is drawn as. */
  family: FrameFamily;
  sizes: readonly FrameSize[];
  startSize: string;
  /** Tyre widths offered on it, and the one it starts on. */
  tyreWidths: readonly number[];
  startTyreMm: number;
  /** The widest tyre the maker says the frame takes, where it says. */
  tyreMaxMm?: number;
  /** Whether the maker sells it with a bar and stem moulded as one. */
  onePiece?: boolean;
}

/*
 * Seven sample frames, small to large. These are made-up geometries with ordinary proportions
 * for a road bike. They are not any maker's chart: real bikes join the catalogue with a source
 * for every number.
 */
const sample = (
  id: string,
  stackMm: number,
  reachMm: number,
  headAngleDeg: number,
  seatAngleDeg: number,
  chainstayMm: number,
  bbDropMm: number,
  forkOffsetMm: number,
  seatTubeMm: number,
  saddleHeightMm: number,
  crankMm: number,
  barWidthMm: number,
  stemLengthMm: number,
): FrameSize => ({
  id,
  label: id,
  geometry: {
    stackMm,
    reachMm,
    headAngleDeg,
    seatAngleDeg,
    chainstayMm,
    bbDropMm,
    forkOffsetMm,
    forkLengthMm: 370,
    seatTubeMm,
  },
  saddleHeightMm,
  crankMm,
  barWidthMm,
  stemLengthMm,
});

export const SIZES: readonly FrameSize[] = [
  sample('44', 485, 362, 70.5, 75.0, 408, 74, 58, 400, 620, 165, 360, 90),
  sample('49', 502, 371, 71.5, 74.0, 408, 72, 55, 440, 665, 165, 380, 90),
  sample('50', 512, 376, 72.0, 74.0, 408, 72, 52, 455, 680, 170, 380, 90),
  sample('52', 527, 380, 72.5, 73.5, 410, 71, 47, 475, 705, 170, 400, 100),
  sample('54', 545, 385, 73.0, 73.5, 410, 70, 45, 500, 730, 172.5, 400, 100),
  sample('56', 565, 392, 73.3, 73.2, 410, 69, 44, 525, 760, 172.5, 420, 110),
  sample('58', 585, 398, 73.5, 73.0, 410, 68, 43, 550, 790, 175, 420, 110),
];

export const ROAD_TYRES = [25, 28, 30, 32, 35] as const;
export const GRAVEL_TYRES = [35, 40, 45, 50] as const;

/** The frame the showroom opens on. Its numbers are made up, and it says so. */
export const SAMPLE: Frame = {
  id: 'sample',
  name: 'Sample frame',
  family: 'aero',
  sizes: SIZES,
  startSize: '54',
  tyreWidths: ROAD_TYRES,
  startTyreMm: 28,
};

const round5 = (mm: number) => Math.round(mm / 5) * 5;

/**
 * Where a rider's own parts start on a real frame: ordinary values for a frame of that height.
 * These are this app's starting points for the rider to change. They are not the maker's build.
 */
export function ordinaryFit(
  stackMm: number,
): Pick<FrameSize, 'saddleHeightMm' | 'crankMm' | 'barWidthMm' | 'stemLengthMm'> {
  return {
    saddleHeightMm: round5(1.25 * stackMm + 49),
    crankMm: stackMm < 520 ? 165 : stackMm < 550 ? 170 : stackMm < 580 ? 172.5 : 175,
    barWidthMm: stackMm < 500 ? 360 : stackMm < 520 ? 380 : stackMm < 560 ? 400 : stackMm < 590 ? 420 : 440,
    stemLengthMm: stackMm < 520 ? 90 : stackMm < 570 ? 100 : 110,
  };
}

/** A catalogue bike as a frame: its chart's numbers, with the rider's parts at ordinary values. */
function fromCatalogue(bike: Bike): Frame {
  const sizes = bike.sizes.map((row): FrameSize => ({
    id: row.id,
    label: row.id,
    geometry: {
      stackMm: row.stackMm.value,
      reachMm: row.reachMm.value,
      headAngleDeg: row.headAngleDeg.value,
      seatAngleDeg: row.seatAngleDeg.value,
      chainstayMm: row.chainstayMm.value,
      bbDropMm: row.bbDropMm.value,
      forkOffsetMm: row.forkOffsetMm.value,
      headTubeMm: row.headTubeMm.value,
      seatTubeMm: row.seatTubeMm.value,
    },
    ...ordinaryFit(row.stackMm.value),
    claimedWheelbaseMm: row.wheelbaseMm.value,
  }));
  const gravel = bike.family === 'gravel';
  return {
    id: bike.id,
    maker: bike.maker,
    name: bike.name,
    family: bike.family,
    sizes,
    startSize: nearestSize(sizes, SIZES[4].geometry).id,
    tyreWidths: gravel ? GRAVEL_TYRES : ROAD_TYRES,
    startTyreMm: gravel ? 45 : 28,
    tyreMaxMm: bike.tyreMaxMm.value,
    onePiece: bike.onePieceCockpit?.value,
  };
}

/** The size that puts the bar nearest where another frame has it: the same rider, another bike. */
function nearestSize(sizes: readonly FrameSize[], like: FrameGeometry): FrameSize {
  const away = (s: FrameSize) =>
    Math.hypot(s.geometry.stackMm - like.stackMm, s.geometry.reachMm - like.reachMm);
  return sizes.reduce((best, s) => (away(s) < away(best) ? s : best));
}

/** Every frame on offer: the sample, then the real bikes. */
export const FRAMES: readonly Frame[] = [SAMPLE, ...BIKES.map(fromCatalogue)];

export type FinishId = 'paper' | 'graphite' | 'chrome' | 'blue' | 'pink' | 'green';
export type TapeId = 'black' | 'paper' | 'blue' | 'pink' | 'green' | 'tan';
export type SaddleId = 'black' | 'paper' | 'tan';
export type WheelName = 'rear' | 'front';
export type CockpitKind = 'two-piece' | 'one-piece';

/** A rim's two widths, in millimetres: across its outside, and between its bead hooks. */
export interface RimWidth {
  externalMm: number;
  internalMm: number;
}
/** What a rim measures when no wheelset is named: ordinary for a modern road rim. */
export const PLAIN_RIM: RimWidth = { externalMm: 28.4, internalMm: 21 };

/** The gears a drivetrain is drawn with. */
export interface Gearing {
  /** Chainrings by teeth, largest first: one or two. */
  chainrings: readonly number[];
  /** Sprockets by teeth, smallest first. */
  cassette: readonly number[];
}
/** The gears when no groupset is named: an ordinary two-ring, twelve-sprocket road set. */
export const PLAIN_GEARING: Gearing = {
  chainrings: [52, 36],
  cassette: [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30],
};

/** One bike, as shown. */
export interface BikeSpec {
  /** The frame: the sample, or a real bike from the catalogue. */
  bike: string;
  size: string;
  /** A named wheelset, which sets the rims' depths and widths. With none, any depth can be dialled. */
  wheelset: string | null;
  rimDepthMm: Record<WheelName, number>;
  tyreWidthMm: number;
  sidewall: 'black' | 'tan';
  /** A named groupset, and which of its chainrings and cassettes are fitted. With none, a plain set. */
  groupset: string | null;
  chainrings: number;
  cassette: number;
  /** Bar and stem as two parts, or moulded as one. */
  cockpit: CockpitKind;
  spacersMm: number;
  stemLengthMm: number;
  stemAngleDeg: number;
  /** Handlebar width, centre to centre at the hoods. */
  barWidthMm: number;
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

export const SPACER_MAX = 40;
export const SPACER_STEP = 5;
export const STEM_MIN = 80;
export const STEM_MAX = 130;
export const STEM_STEP = 10;
export const STEM_ANGLES = [-17, -12, -6, 6] as const;
/** A one-piece bar and stem comes at one angle: its maker's. This sample's is -6 degrees. */
export const ONE_PIECE_ANGLE = -6;
export const BAR_WIDTH_MIN = 360;
export const BAR_WIDTH_MAX = 440;
export const BAR_WIDTH_STEP = 20;

/** Parts of the cockpit that this build does not let the rider change. */
export const TOP_COVER_MM = 15;
export const STEM_CLAMP_MM = 40;

export function frameOf(spec: Pick<BikeSpec, 'bike'>): Frame {
  return FRAMES.find((f) => f.id === spec.bike) ?? SAMPLE;
}

export function sizeOf(spec: Pick<BikeSpec, 'bike' | 'size'>): FrameSize {
  const frame = frameOf(spec);
  return (
    frame.sizes.find((s) => s.id === spec.size) ??
    frame.sizes.find((s) => s.id === frame.startSize) ??
    frame.sizes[0]
  );
}

/** A wheelset whose rims can be drawn in the round: one whose maker gives both their widths. */
export type DrawnWheelset = Wheelset & Record<WheelName, Required<RimNumbers>>;
const canBeDrawn = (w: Wheelset): w is DrawnWheelset =>
  [w.front, w.rear].every((rim) => rim.externalMm && rim.internalMm);
export const SHOWROOM_WHEELS: readonly DrawnWheelset[] = WHEELSETS.filter(canBeDrawn);

export function wheelsetOf(spec: Pick<BikeSpec, 'wheelset'>): DrawnWheelset | null {
  return SHOWROOM_WHEELS.find((w) => w.id === spec.wheelset) ?? null;
}

export function groupsetOf(spec: Pick<BikeSpec, 'groupset'>): Groupset | null {
  return GROUPSETS.find((g) => g.id === spec.groupset) ?? null;
}

/** A rim's widths: the named wheelset's, or a plain rim's. */
export function rimWidthOf(spec: BikeSpec, wheel: WheelName): RimWidth {
  const set = wheelsetOf(spec);
  if (!set) return PLAIN_RIM;
  return { externalMm: set[wheel].externalMm.value, internalMm: set[wheel].internalMm.value };
}

/** The chainrings and cassette fitted: the named groupset's chosen ones, or the plain set. */
export function gearingOf(spec: BikeSpec): Gearing {
  const set = groupsetOf(spec);
  if (!set) return PLAIN_GEARING;
  return {
    chainrings: (set.chainrings[spec.chainrings] ?? set.chainrings[set.startOn.chainrings]).value,
    cassette: (set.cassettes[spec.cassette] ?? set.cassettes[set.startOn.cassette]).value,
  };
}

export function cockpitOf(spec: BikeSpec): CockpitSetup {
  return {
    topCoverMm: TOP_COVER_MM,
    spacersMm: spec.spacersMm,
    stemClampMm: STEM_CLAMP_MM,
    stemLengthMm: spec.stemLengthMm,
    stemAngleDeg: spec.cockpit === 'one-piece' ? ONE_PIECE_ANGLE : spec.stemAngleDeg,
  };
}

/** The bike the showroom opens on, for a frame and one of its sizes. */
export function startingSpec(sizeId?: string, bikeId = SAMPLE.id): BikeSpec {
  const frame = frameOf({ bike: bikeId });
  const size = sizeOf({ bike: frame.id, size: sizeId ?? frame.startSize });
  return {
    bike: frame.id,
    size: size.id,
    wheelset: null,
    rimDepthMm: { rear: 45, front: 45 },
    tyreWidthMm: frame.startTyreMm,
    sidewall: 'black',
    groupset: null,
    chainrings: 0,
    cassette: 0,
    cockpit: 'two-piece',
    spacersMm: 20,
    stemLengthMm: size.stemLengthMm,
    stemAngleDeg: -6,
    barWidthMm: size.barWidthMm,
    saddleHeightMm: size.saddleHeightMm,
    saddle: 'black',
    cages: 0,
    bottleMl: 500,
    finish: 'chrome',
    tape: 'black',
  };
}

/** Saddle height range offered on a size, in millimetres. It always holds the size's own start. */
export function saddleRange(size: FrameSize): { min: number; max: number } {
  return {
    min: Math.min(round5(size.geometry.seatTubeMm + 110), size.saddleHeightMm - 60),
    max: Math.max(round5(size.geometry.seatTubeMm + 330), size.saddleHeightMm + 60),
  };
}

/*
 * Wheel numbers. ISO 5775 puts a 700c bead seat at 311 mm radius; the rim's visible edge sits
 * about 6 mm outside it (the same starting assumption the photo ruler uses). A tyre stands about
 * as tall as it is wide.
 */
export const BEAD_SEAT_RADIUS_MM = 311;
export const RIM_EDGE_RADIUS_MM = 317;
export const tyreRadiusMm = (widthMm: number) => BEAD_SEAT_RADIUS_MM + widthMm * 0.97;

/** The gap a frame is drawn with between itself and the largest tyre on offer for it. */
export const TYRE_GAP_MM = 6;
/** The radius about each axle that a frame is drawn clear of. */
export const clearRadiusMm = (frame: Frame) => tyreRadiusMm(Math.max(...frame.tyreWidths)) + TYRE_GAP_MM;

/** Spokes in a wheel with no name. */
export const PLAIN_SPOKES = 24;
/** How many spokes a wheel has: the named wheelset's count, or a plain wheel's. */
export function spokesOf(spec: BikeSpec, wheel: WheelName): number {
  return wheelsetOf(spec)?.[wheel].spokes.value ?? PLAIN_SPOKES;
}

const clampDepth = (mm: number) => Math.min(DEPTH_MAX, Math.max(DEPTH_MIN, Math.round(mm)));

/**
 * Sets one rim's depth. With `both`, the other rim moves by the same amount, so a staggered pair
 * stays staggered. A rim dialled by hand is no longer the named wheelset's.
 */
export function withRimDepth(spec: BikeSpec, wheel: WheelName, mm: number, both: boolean): BikeSpec {
  const next = clampDepth(mm);
  const change = next - spec.rimDepthMm[wheel];
  if (!change) return spec;
  const other: WheelName = wheel === 'rear' ? 'front' : 'rear';
  return {
    ...spec,
    wheelset: null,
    rimDepthMm: {
      ...spec.rimDepthMm,
      [wheel]: next,
      [other]: both ? clampDepth(spec.rimDepthMm[other] + change) : spec.rimDepthMm[other],
    } as Record<WheelName, number>,
  };
}

/** Moves a bike onto another frame size: the parts stay, what depends on the frame starts afresh. */
export function withSize(spec: BikeSpec, sizeId: string): BikeSpec {
  const fresh = startingSpec(sizeId, spec.bike);
  return {
    ...spec,
    size: fresh.size,
    stemLengthMm: fresh.stemLengthMm,
    saddleHeightMm: fresh.saddleHeightMm,
    barWidthMm: fresh.barWidthMm,
  };
}

/**
 * Moves the parts onto another frame, in the size that puts the bar nearest where it was. A tyre
 * the new frame does not offer gives way to the one it starts on.
 */
export function withBike(spec: BikeSpec, bikeId: string): BikeSpec {
  const frame = frameOf({ bike: bikeId });
  if (frame.id === spec.bike) return spec;
  const size = nearestSize(frame.sizes, sizeOf(spec).geometry);
  return {
    ...withSize({ ...spec, bike: frame.id }, size.id),
    tyreWidthMm: frame.tyreWidths.includes(spec.tyreWidthMm) ? spec.tyreWidthMm : frame.startTyreMm,
    // a bike its maker sells with a one-piece bar arrives with one; the rider can swap it
    cockpit: frame.onePiece ? 'one-piece' : spec.cockpit,
  };
}

/** Fits a named wheelset: its rims' depths come with it. With no name, the rims stay as they are. */
export function withWheelset(spec: BikeSpec, id: string | null): BikeSpec {
  const set = wheelsetOf({ wheelset: id });
  if (!set) return { ...spec, wheelset: null };
  return {
    ...spec,
    wheelset: set.id,
    rimDepthMm: { rear: set.rear.depthMm.value, front: set.front.depthMm.value },
  };
}

/** Fits a named groupset, on the chainrings and cassette it starts with; or the plain set. */
export function withGroupset(spec: BikeSpec, id: string | null): BikeSpec {
  const set = GROUPSETS.find((g) => g.id === id);
  if (!set) return { ...spec, groupset: null, chainrings: 0, cassette: 0 };
  return { ...spec, groupset: set.id, chainrings: set.startOn.chainrings, cassette: set.startOn.cassette };
}
