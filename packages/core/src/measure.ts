import { BEAD_SEAT_RADIUS_MM, RIM_EDGE_RADIUS_MM } from './constants.ts';
import type { BikeReading, RingReading, WheelReading } from './read.ts';
import { shortening, tiltDeg } from './shape.ts';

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

/** Where a wheel's scale came from. */
export type Ruler = 'rim edge' | 'wheelbase' | 'tyre size' | 'typical tyre';

export interface WheelMeasure {
  /** Photo pixels per millimetre at this wheel, along its long axis. */
  pxPerMm: number;
  ruler: Ruler;
  rimDepthMm: number;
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
}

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
 * @param wantMm how high the tyre should stand, when its size is known
 */
function agreedEdge(a: WheelReading, b: WheelReading, wantMm?: number): Agreed | null {
  let best: Agreed | null = null;
  let bestCost = Infinity;
  for (const ra of a.between) {
    for (const rb of b.between) {
      const ha = standsOver(a, ra);
      const hb = standsOver(b, rb);
      const gap = Math.abs(ha - hb);
      if (!(gap <= 4)) continue;
      const height = (ha * ra.support + hb * rb.support) / (ra.support + rb.support);
      // a tyre stands between about 17 mm (a 23 mm tyre) and 60 mm above the rim
      if (height < 15 || height > 62) continue;
      if (wantMm !== undefined && Math.abs(height - wantMm) > 6) continue;
      // nearer agreement, and rings followed further round, are both worth having
      const cost = gap - 3 * (ra.support + rb.support);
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
      if (!(heightMm >= 15 && heightMm <= 62) || ring.support < 0.42) continue;
      if (wantMm !== undefined && Math.abs(heightMm - wantMm) > 6) continue;
      if (!best || ring.support > best.ring.support) best = { ring, left, heightMm };
    }
  }
  if (!best) return null;
  const { heightMm } = best;
  // the other wheel's line is placed from its tyre, at the same height
  const placed = (w: WheelReading): RingReading => ({
    cx: w.inner.cx,
    cy: w.inner.cy,
    r: ((w.tyre?.r ?? 0) * RIM_EDGE_RADIUS_MM) / (RIM_EDGE_RADIUS_MM + heightMm),
    support: 0,
    strength: 0,
  });
  return { heightMm, left: best.left ? best.ring : placed(a), right: best.left ? placed(b) : best.ring };
}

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
      tyreStandsMm: null,
      tiltDeg: tilt,
      edge: { ...w.inner, r: RIM_EDGE_RADIUS_MM * pxPerMm, support: 0, strength: 0 },
      edgeRead: false,
    };
  }
  // the line as read, or placed a tyre's height in from the tyre's edge, about the rim's centre
  const edge: RingReading = read ?? {
    cx: w.inner.cx,
    cy: w.inner.cy,
    r: (w.tyre.r * RIM_EDGE_RADIUS_MM) / (RIM_EDGE_RADIUS_MM + tyreHeight),
    support: 0,
    strength: 0,
  };
  const pxPerMm = edge.r / RIM_EDGE_RADIUS_MM;
  return {
    pxPerMm,
    ruler,
    rimDepthMm: RIM_EDGE_RADIUS_MM - w.inner.r / pxPerMm,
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
  return {
    left,
    right,
    wheelbaseMm: Math.hypot(dx, dy) / perMm,
    tiltDeg: Math.max(left.tiltDeg, right.tiltDeg),
    nearer: Math.abs(left.pxPerMm - right.pxPerMm) / Math.min(left.pxPerMm, right.pxPerMm),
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
  if (!chart) return tries[0];
  const off = (m: BikeMeasure) => Math.abs(m.wheelbaseMm / chart - 1);
  const best = tries.reduce((p, q) => (off(q) < off(p) ? q : p));
  if (off(best) <= 0.015) return best;
  // No ruler in the photo agrees with the chart: let the chart set the scale. The wheelbase read
  // off the photo grows in step with the tyre's assumed radius, so one step lands on it.
  const height = best.left.tyreStandsMm ?? tyreStandsMm(TYPICAL_TYRE_MM);
  const fitted = ((RIM_EDGE_RADIUS_MM + height) * chart) / best.wheelbaseMm - RIM_EDGE_RADIUS_MM;
  return withHeight(bike, fitted, 'wheelbase');
}
