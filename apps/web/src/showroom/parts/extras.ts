import { CylinderGeometry, Group, LatheGeometry, Mesh, TorusGeometry, Vector2, Vector3 } from 'three';
import type { FrameSkeleton } from '@fitting-room/core';
import type { Materials } from '../materials.ts';
import type { BikeSpec } from '../spec.ts';

/*
 * Bottle cages and bottles, to scale inside the frame. On a small frame this is where a large
 * bottle does or does not fit, so where each bottle sits is worked out in one place and used
 * both to draw it and to check it.
 */

const BOTTLE_RADIUS = 36.5;
/**
 * How far up each tube a bottle's base sits, from the bottom bracket end. High enough that the
 * two bottles clear each other where the tubes converge, as bottle bosses are placed.
 */
const DOWN_TUBE_BASE = 200;
const SEAT_TUBE_BASE = 165;
/** Bottle heights, cap included, in millimetres. */
const BOTTLE_HEIGHT = { 500: 190, 750: 255 } as const;

export interface BottlePlace {
  /** Which tube carries it. */
  on: 'down tube' | 'seat tube';
  /** Centre of the bottle's base, and the direction it stands in. Side view, millimetres. */
  base: { x: number; y: number };
  axis: { x: number; y: number };
  height: number;
  radius: number;
}

/** Where the bottles sit for a spec: none, one on the down tube, or one on each tube. */
export function bottlePlaces(s: FrameSkeleton, spec: Pick<BikeSpec, 'cages' | 'bottleMl'>): BottlePlace[] {
  const places: BottlePlace[] = [];
  if (spec.cages === 0) return places;
  const height = BOTTLE_HEIGHT[spec.bottleMl];

  // Down tube: from just above the bottom bracket toward the head tube's foot.
  const from = { x: 18, y: 16 };
  const up = s.steererUp;
  const fwd = s.steererForward;
  const k = Math.min(34, s.headTubeMm * 0.34);
  const to = {
    x: s.headBottom.x + up.x * k - fwd.x * 16,
    y: s.headBottom.y + up.y * k - fwd.y * 16,
  };
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const d = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  const inside = { x: -d.y, y: d.x }; // toward the middle of the frame
  const stand = 32 + BOTTLE_RADIUS + 7; // tube, cage, bottle
  places.push({
    on: 'down tube',
    base: {
      x: from.x + d.x * DOWN_TUBE_BASE + inside.x * stand,
      y: from.y + d.y * DOWN_TUBE_BASE + inside.y * stand,
    },
    axis: d,
    height,
    radius: BOTTLE_RADIUS,
  });

  if (spec.cages === 2) {
    const seat = s.seatUp;
    const front = { x: seat.y, y: -seat.x }; // the seat tube's forward side
    const standSeat = 24 + BOTTLE_RADIUS + 7;
    places.push({
      on: 'seat tube',
      base: {
        x: seat.x * SEAT_TUBE_BASE + front.x * standSeat,
        y: seat.y * SEAT_TUBE_BASE + front.y * standSeat,
      },
      axis: seat,
      height,
      radius: BOTTLE_RADIUS,
    });
  }
  return places;
}

/** The four corners of a bottle's outline in the side view. */
function corners(b: BottlePlace) {
  const n = { x: -b.axis.y, y: b.axis.x };
  const at = (h: number, r: number) => ({
    x: b.base.x + b.axis.x * h + n.x * r,
    y: b.base.y + b.axis.y * h + n.y * r,
  });
  return [at(0, -b.radius), at(0, b.radius), at(b.height, b.radius), at(b.height, -b.radius)];
}

/** Whether two convex outlines overlap, and by how little they miss if not (separating axes). */
function gap(a: { x: number; y: number }[], b: { x: number; y: number }[]): number {
  let widest = -Infinity;
  for (const shape of [a, b]) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i];
      const q = shape[(i + 1) % shape.length];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const n = { x: (q.y - p.y) / len, y: -(q.x - p.x) / len };
      const span = (pts: { x: number; y: number }[]) => {
        const d = pts.map((v) => v.x * n.x + v.y * n.y);
        return [Math.min(...d), Math.max(...d)];
      };
      const [a0, a1] = span(a);
      const [b0, b1] = span(b);
      widest = Math.max(widest, Math.max(b0 - a1, a0 - b1));
    }
  }
  return widest;
}

export interface BottleFit {
  /** Room between the two bottles, in millimetres. Negative: they overlap. Absent with fewer than two. */
  betweenBottlesMm?: number;
  /** Room between the tallest bottle and the top tube's underside. Negative: they overlap. */
  underTopTubeMm?: number;
}

/** How the bottles sit against the frame and each other, in the side view. */
export function bottleFit(s: FrameSkeleton, spec: Pick<BikeSpec, 'cages' | 'bottleMl'>): BottleFit {
  const places = bottlePlaces(s, spec);
  if (!places.length) return {};
  const fit: BottleFit = {};
  if (places.length === 2) fit.betweenBottlesMm = gap(corners(places[0]), corners(places[1]));

  // The top tube, as the band it takes up in the side view.
  const seatLength = Math.hypot(s.seatTop.x, s.seatTop.y);
  const a = { x: s.seatUp.x * (seatLength - 26), y: s.seatUp.y * (seatLength - 26) };
  const b = {
    x: s.headTop.x - s.steererUp.x * 25 - s.steererForward.x * 12,
    y: s.headTop.y - s.steererUp.y * 25 - s.steererForward.y * 12,
  };
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  const band = [
    { x: a.x - n.x * 17, y: a.y - n.y * 17 },
    { x: b.x - n.x * 21, y: b.y - n.y * 21 },
    { x: b.x + n.x * 21, y: b.y + n.y * 21 },
    { x: a.x + n.x * 17, y: a.y + n.y * 17 },
  ];
  fit.underTopTubeMm = Math.min(...places.map((p) => gap(corners(p), band)));
  return fit;
}

function bottleProfile(height: number): Vector2[] {
  const r = BOTTLE_RADIUS;
  const body = height - 48;
  return [
    new Vector2(0.01, 0),
    new Vector2(r - 5, 0),
    new Vector2(r, 5),
    new Vector2(r, body * 0.55),
    new Vector2(r - 2.5, body * 0.6), // the grip waist
    new Vector2(r - 2.5, body * 0.68),
    new Vector2(r, body * 0.73),
    new Vector2(r, body),
    new Vector2(r - 9, body + 16),
    new Vector2(20, body + 22),
    new Vector2(20, body + 34),
    new Vector2(11, body + 37),
    new Vector2(11, height),
    new Vector2(0.01, height),
  ];
}

export function buildExtras(s: FrameSkeleton, spec: BikeSpec, m: Materials): Group {
  const extras = new Group();
  extras.name = 'extras';
  for (const place of bottlePlaces(s, spec)) {
    const holder = new Group();
    holder.position.set(place.base.x, place.base.y, 0);
    holder.rotation.z = Math.atan2(-place.axis.x, place.axis.y); // stand its y along the tube
    const bottle = new Mesh(new LatheGeometry(bottleProfile(place.height), 40), m.bottle);
    bottle.name = 'bottle';
    holder.add(bottle);
    const cap = new Mesh(new CylinderGeometry(11.5, 20.5, 16, 24), m.alloy);
    cap.position.y = place.height - 8;
    holder.add(cap);

    // Cage: two hoops, a spine against the tube, a foot under the bottle.
    for (const h of [42, 118]) {
      const hoop = new Mesh(new TorusGeometry(place.radius + 2.2, 2.6, 8, 40), m.carbon);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = h;
      holder.add(hoop);
    }
    const toward = place.on === 'down tube' ? 1 : -1; // which way the tube lies from the bottle
    const spine = new Mesh(new CylinderGeometry(3, 3, 150, 8), m.carbon);
    spine.position.set(toward * (place.radius + 3.5), 70, 0);
    holder.add(spine);
    const foot = new Mesh(new CylinderGeometry(place.radius * 0.7, place.radius * 0.7, 4, 24), m.carbon);
    foot.position.y = -3;
    holder.add(foot);
    extras.add(holder);
  }
  return extras;
}

/** Kept for callers that want a bottle's top in 3D, such as a camera looking at it. */
export function bottleTop(place: BottlePlace): Vector3 {
  return new Vector3(
    place.base.x + place.axis.x * place.height,
    place.base.y + place.axis.y * place.height,
    0,
  );
}
