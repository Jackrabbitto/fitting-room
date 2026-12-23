import { BEAD_SEAT_RADIUS_MM, RIM_EDGE_RADIUS_MM } from './constants.ts';
import type { BikeReading, RingReading, WheelReading } from './read.ts';
import { shortening, tiltDeg, toRound, type Shape } from './shape.ts';

/*
 * From rings to millimetres.
 *
 * A wheel's rings give proportions. One length has to be known to turn them into millimetres, and
 * a bike photo offers three, each with its own weakness:
 *
 *   the rim's edge   Where tyre meets rim is 317 mm from the hub on any 700c wheel. It is the best
 *                    ruler when it shows, and on a black tyre and a black rim it may not.
 *   the tyre         A tyre's outer edge shows in almost every photo. How tall a tyre stands is
 *                    known only roughly from its size, and not at all if its size is not known.
 *   the wheelbase    Exact from the maker's chart once the bike is named. It is used here as the
 *                    check, not the ruler: read off the photo, it should come out near the chart.
 *
 * A rim's depth is a small difference between two large radii, so one percent of error in the
 * ruler moves it by nearly 3 mm. Each measure therefore says which ruler it used.
 */

/**
 * How far a tyre stands above the rim's edge, for a tyre of a nominal width. A tyre is about as
 * tall as it is wide, measured from the bead seat; on today's wide rims it sits a little wider
 * than its label says. This is an assumption, held to one real photo so far: a 32 mm tyre read
 * 27.8 mm above the rim's edge, which this gives as 27.3.
 */
export function tyreStandsMm(widthMm: number): number {
  return BEAD_SEAT_RADIUS_MM + 1.04 * widthMm - RIM_EDGE_RADIUS_MM;
}

/** And back: about how wide a tyre is that stands this far above the rim's edge. */
export function tyreWidthMm(standsMm: number): number {
  return (standsMm + RIM_EDGE_RADIUS_MM - BEAD_SEAT_RADIUS_MM) / 1.04;
}

/**
 * How much deeper a rim looks from an angle than it is, in millimetres. A rim's inner edge is not
 * sharp: it is rounded, to a radius of about 12 mm on today's wide rims. Seen square-on that changes
 * nothing. Seen from one side, the round shows past the edge along the wheel's short axis, and the
 * hole in the rim looks that much smaller. This is an assumption, held to three real photos so far:
 * rims 55 mm deep, seen from 50 to 58 degrees round, read 60 to 62 without it and 55 to 58 with it.
 */
const NOSE_MM = 12;
const noseOf = (shape: Shape) => (NOSE_MM / 2) * (1 / shape.q - 1);

/** Where a wheel's scale came from. */
export type Ruler = 'rim edge' | 'wheelbase' | 'tyre size' | 'typical tyre';

export interface WheelMeasure {
  /** Photo pixels per millimetre at this wheel, along its long axis. */
  pxPerMm: number;
  ruler: Ruler;
  rimDepthMm: number;
  /** How much deeper than it is a rim looks from here. */
  noseMm: number;
  /** How far the tyre stands above the rim's edge. */
  tyreStandsMm: number | null;
  /** How far from square-on the camera stood to this wheel, in degrees. */
  tiltDeg: number;
  /**
   * The line where tyre meets rim: as read, when the ruler is the rim's edge and this wheel showed
   * it; otherwise placed from the tyre's edge.
   */
  edge: RingReading;
  /** Whether that line was read off the photo, or placed. */
  edgeRead: boolean;
}

export interface BikeMeasure {
  left: WheelMeasure;
  right: WheelMeasure;
  /** The distance between the hubs, in millimetres. */
  wheelbaseMm: number;
  /** The larger of the two wheels' tilts. */
  tiltDeg: number;
  /** How much bigger the nearer wheel is drawn than the farther one, as a share: 0.04 is 4%. */
  nearer: number;
  /**
   * Whether the photo was taken from too far round, or too close, for the distance between the hubs
   * to mean anything. Each wheel is still to its own scale, which is all a new wheel needs.
   */
  angled: boolean;
}

/** Past this many degrees off square, or with one wheel drawn this much bigger, a photo is angled. */
const ANGLED_DEG = 37;
const ANGLED_NEARER = 0.28;

export interface KnownSizes {
  /** The tyre's nominal width, when the rider gives it. */
  tyreMm?: number;
  /** The maker's wheelbase, once the bike and its size are named. */
  wheelbaseMm?: number;
}

/** A typical road tyre today, for when nothing is known: wide of the mark for a gravel bike. */
const TYPICAL_TYRE_MM = 30;

/** How far the tyre stands above a ring, were that ring the rim's edge. */
const standsOver = (w: WheelReading, ring: RingReading) =>
  w.tyre ? RIM_EDGE_RADIUS_MM * (w.tyre.r / ring.r - 1) : NaN;

/**
 * How far the rim's edge may be from the tyre's middle, as a share of the tyre's height over it. At
 * 1 the two rings touch, and past that they cross.
 */
const NESTS = 0.85;

/** How far a place is from the middle of a wheel's tyre, in pixels along the wheel's long axis. */
function offCentre(w: WheelReading, at: { cx: number; cy: number }): number {
  if (!w.tyre) return 0;
  const m = toRound(w.shape);
  const x = at.cx - w.tyre.cx;
  const y = at.cy - w.tyre.cy;
  return Math.hypot(m.a * x + m.b * y, m.c * x + m.d * y);
}

/**
 * Whether a tyre could start at a ring: if it did, some of it would show all the way round. From an
 * angle the rim's near edge sits to one side of the tyre's middle, and a line that is something else
 * can come out crossing the tyre's edge, however plain it is. Nothing on a wheel does that.
 */
const nests = (w: WheelReading, ring: RingReading) =>
  w.tyre !== null && offCentre(w, ring) < NESTS * (w.tyre.r - ring.r);

/**
 * The line where tyre meets rim, placed rather than read: a tyre's height in from the tyre's edge,
 * about the rim's middle, or as near to that as leaves some tyre all the way round.
 */
function placedEdge(w: WheelReading, tyre: RingReading, heightMm: number): RingReading {
  const r = (tyre.r * RIM_EDGE_RADIUS_MM) / (RIM_EDGE_RADIUS_MM + heightMm);
  const share = Math.min(1, (NESTS * (tyre.r - r)) / Math.max(1e-6, offCentre(w, w.inner)));
  return {
    cx: tyre.cx + (w.inner.cx - tyre.cx) * share,
    cy: tyre.cy + (w.inner.cy - tyre.cy) * share,
    r,
    support: 0,
    strength: 0,
  };
}

interface Agreed {
  heightMm: number;
  left: RingReading;
  right: RingReading;
}

/**
 * Where tyre meets rim, if the two wheels agree about it.
 *
 * Both wheels carry the same tyre, so the tyre must stand the same height above the rim's edge
 * on each. Each wheel may show several faint rings between rim and tyre: a sheen on the tyre's
 * wall, the edge of its label, and the line itself. The pair, one from each wheel, that puts the
 * tyre at the same height on both is taken to be the line; a ring the other wheel does not bear
 * out is something else.
 *
 * From an angle a tyre's round shoulder shows past its middle, by more on the wheel turned further
 * away, so the two heights read a few millimetres apart: agreement counts for less there, and how
 * plainly each line shows counts for more.
 *
 * @param wantMm how high the tyre should stand, when its size is known
 */
function agreedEdge(a: WheelReading, b: WheelReading, wantMm?: number): Agreed | null {
  let best: Agreed | null = null;
  let bestCost = Infinity;
  const tilt = Math.max(tiltDeg(a.shape), tiltDeg(b.shape));
  const slanted = tilt > ANGLED_DEG;
  const lowest = slanted ? 16.5 : 15;
  const ofB = b.between.filter((ring) => nests(b, ring));
  for (const ra of a.between.filter((ring) => nests(a, ring))) {
    for (const rb of ofB) {
      const ha = standsOver(a, ra);
      const hb = standsOver(b, rb);
      const gap = Math.abs(ha - hb);
      if (!(gap <= (slanted ? 6 : 4))) continue;
      const height = (ha * ra.support + hb * rb.support) / (ra.support + rb.support);
      // a tyre stands between about 18 mm (a 23 mm tyre) and 60 mm above the rim
      if (height < lowest || height > 62) continue;
      if (wantMm !== undefined && Math.abs(height - wantMm) > 6) continue;
      // nearer agreement, and rings followed further round, are both worth having
      const cost = gap * (slanted ? 0.1 : 1) - 3 * (ra.support + rb.support);
      if (cost < bestCost) {
        bestCost = cost;
        best = { heightMm: height, left: ra, right: rb };
      }
    }
  }
  return best;
}

/**
 * Where tyre meets rim on one wheel, when the other wheel shows no ring that agrees with it: the
 * clearest ring between rim and tyre on either wheel, if it is followed well round. Less sure
 * than a pair, and still better than guessing the tyre: a gravel tyre stands twice as tall as a
 * road one.
 */
function loneEdge(a: WheelReading, b: WheelReading, wantMm?: number): Agreed | null {
  let best: { ring: RingReading; left: boolean; heightMm: number } | null = null;
  for (const [wheel, left] of [
    [a, true],
    [b, false],
  ] as const) {
    for (const ring of wheel.between) {
      const heightMm = standsOver(wheel, ring);
      if (!(heightMm >= 15 && heightMm <= 62) || ring.support < 0.42 || !nests(wheel, ring)) continue;
      if (wantMm !== undefined && Math.abs(heightMm - wantMm) > 6) continue;
      if (!best || ring.support > best.ring.support) best = { ring, left, heightMm };
    }
  }
  if (!best) return null;
  const { heightMm } = best;
  // the other wheel's line is placed from its tyre, at the same height
  const placed = (w: WheelReading) => placedEdge(w, w.tyre ?? w.inner, heightMm);
  return { heightMm, left: best.left ? best.ring : placed(a), right: best.left ? placed(b) : best.ring };
}

/** How far from the hub a rim of a given depth has its inner edge in this photo, in photo pixels. */
export const innerRadius = (wheel: WheelMeasure, depthMm: number): number =>
  (RIM_EDGE_RADIUS_MM - depthMm - wheel.noseMm) * wheel.pxPerMm;

/** One wheel's measures, with the tyre taken to stand a given height above the rim's edge. */
function measureWheel(
  w: WheelReading,
  tyreHeight: number,
  ruler: Ruler,
  read: RingReading | null,
): WheelMeasure {
  const tilt = tiltDeg(w.shape);
  if (!w.tyre) {
    // only the rim's inner edge: a typical proportion stands in, and the depth is not a reading
    const pxPerMm = w.inner.r / (RIM_EDGE_RADIUS_MM - 45);
    return {
      pxPerMm,
      ruler: 'typical tyre',
      rimDepthMm: 45,
      noseMm: 0,
      tyreStandsMm: null,
      tiltDeg: tilt,
      edge: { ...w.inner, r: RIM_EDGE_RADIUS_MM * pxPerMm, support: 0, strength: 0 },
      edgeRead: false,
    };
  }
  const edge = read ?? placedEdge(w, w.tyre, tyreHeight);
  const pxPerMm = edge.r / RIM_EDGE_RADIUS_MM;
  const noseMm = noseOf(w.shape);
  return {
    pxPerMm,
    ruler,
    rimDepthMm: RIM_EDGE_RADIUS_MM - w.inner.r / pxPerMm - noseMm,
    noseMm,
    tyreStandsMm: tyreHeight,
    tiltDeg: tilt,
    edge,
    edgeRead: read !== null && read.support > 0,
  };
}

function withHeight(bike: BikeReading, tyreHeight: number, ruler: Ruler, agreed?: Agreed): BikeMeasure {
  const left = measureWheel(bike.left, tyreHeight, ruler, agreed?.left ?? null);
  const right = measureWheel(bike.right, tyreHeight, ruler, agreed?.right ?? null);
  const dx = bike.right.inner.cx - bike.left.inner.cx;
  const dy = bike.right.inner.cy - bike.left.inner.cy;
  const perMm =
    (left.pxPerMm * shortening(bike.left.shape, dx, dy) +
      right.pxPerMm * shortening(bike.right.shape, dx, dy)) /
    2;
  const tilt = Math.max(left.tiltDeg, right.tiltDeg);
  const nearer = Math.abs(left.pxPerMm - right.pxPerMm) / Math.min(left.pxPerMm, right.pxPerMm);
  return {
    left,
    right,
    wheelbaseMm: Math.hypot(dx, dy) / perMm,
    tiltDeg: tilt,
    nearer,
    angled: tilt > ANGLED_DEG || nearer > ANGLED_NEARER,
  };
}

/**
 * The bike's measures, from its two wheels.
 *
 * The wheelbase is the distance between the hubs in the photo, put back to life size. A camera
 * off to one side draws that line short, by an amount each wheel's own shape gives; and it draws
 * the nearer wheel bigger. Both change steadily from one hub to the other, so the average of the
 * two wheels' figures is taken, which holds for a camera at any ordinary distance.
 *
 * Which ruler: where tyre meets rim, if both wheels show it and agree; else the tyre's size, if
 * given; else a typical tyre. Once the bike is named, its chart wheelbase checks that choice: if
 * another ruler brings the photo's wheelbase closer to the chart, that one is used, and if none
 * comes within 1.5%, the chart's wheelbase becomes the ruler itself.
 */
export function measureBike(bike: BikeReading, known?: KnownSizes): BikeMeasure {
  const want = known?.tyreMm ? tyreStandsMm(known.tyreMm) : undefined;
  const tries: BikeMeasure[] = [];
  const agreed =
    agreedEdge(bike.left, bike.right, want) ??
    (want !== undefined ? agreedEdge(bike.left, bike.right) : null) ??
    (bike.left.tyre && bike.right.tyre ? loneEdge(bike.left, bike.right, want) : null);
  if (agreed) tries.push(withHeight(bike, agreed.heightMm, 'rim edge', agreed));
  if (want !== undefined) tries.push(withHeight(bike, want, 'tyre size'));
  if (!tries.length) tries.push(withHeight(bike, tyreStandsMm(TYPICAL_TYRE_MM), 'typical tyre'));
  const chart = known?.wheelbaseMm;
  if (!chart || tries[0].angled) return tries[0]; // from an angle the hubs' distance is no check
  const off = (m: BikeMeasure) => Math.abs(m.wheelbaseMm / chart - 1);
  const best = tries.reduce((p, q) => (off(q) < off(p) ? q : p));
  if (off(best) <= 0.015) return best;
  // No ruler in the photo agrees with the chart: let the chart set the scale. The wheelbase read
  // off the photo grows in step with the tyre's assumed radius, so one step lands on it.
  const height = best.left.tyreStandsMm ?? tyreStandsMm(TYPICAL_TYRE_MM);
  const fitted = ((RIM_EDGE_RADIUS_MM + height) * chart) / best.wheelbaseMm - RIM_EDGE_RADIUS_MM;
  return withHeight(bike, fitted, 'wheelbase');
}
