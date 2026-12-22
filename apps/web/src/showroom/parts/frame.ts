import { CylinderGeometry, Group, Mesh, SphereGeometry, Vector3 } from 'three';
import type { FrameSkeleton, Point } from '@fitting-room/core';
import { loft, straight, type Station } from '../loft.ts';
import type { Materials } from '../materials.ts';
import type { FrameFamily } from '../spec.ts';

/*
 * The frame and fork, built on the skeleton's points. Millimetres; the bottom bracket is the
 * origin, x runs forward, y up, and z across toward the drive side.
 *
 * Three generic frames, this app's own: an aero road frame, an all-round road frame and a gravel
 * frame. A real bike is drawn as one of them on its maker's geometry. None carries a maker's
 * shapes, names or marks.
 */

const at = (p: { x: number; y: number }, z = 0) => new Vector3(p.x, p.y, z);
const along = (p: { x: number; y: number }, d: { x: number; y: number }, k: number, z = 0) =>
  new Vector3(p.x + d.x * k, p.y + d.y * k, z);

/** A tube's section: half its depth in the bike's plane, half its width across the bike. */
interface Section {
  a: number;
  b: number;
}

/** What makes one family of frame look unlike another: its tubes' sections and where they meet. */
export interface FrameLook {
  head: { top: Section; bottom: Section };
  down: { from: Section; to: Section; kamm: number; egg: number };
  seat: { from: Section; to: Section; kamm: number; egg: number };
  top: { from: Section; to: Section };
  /** How far up the seat tube the seat stays meet it, as a share of its length. */
  stayJoin: number;
  seatStay: { from: Section; to: Section };
  chainStay: { from: Section; to: Section };
  /** Room added across the bike at the stays and the fork, for wide tyres. */
  room: number;
  blade: { from: Section; to: Section; kamm: number };
  /** The seatpost, where it leaves the frame and at its head. */
  post: { from: Section; to: Section; kamm: number; egg: number };
}

export const FRAME_LOOKS: Record<FrameFamily, FrameLook> = {
  // Deep sections with their tails cut flat, dropped seat stays, a bladed fork and post.
  aero: {
    head: { top: { a: 33, b: 23 }, bottom: { a: 34, b: 26 } },
    down: { from: { a: 30, b: 21 }, to: { a: 35, b: 24.5 }, kamm: -0.74, egg: -0.14 },
    seat: { from: { a: 25, b: 16 }, to: { a: 20, b: 13.5 }, kamm: -0.76, egg: -0.14 },
    top: { from: { a: 16, b: 17 }, to: { a: 21, b: 24 } },
    stayJoin: 0.76,
    seatStay: { from: { a: 9.5, b: 6.5 }, to: { a: 7, b: 5 } },
    chainStay: { from: { a: 15, b: 9.5 }, to: { a: 9.5, b: 6.5 } },
    room: 0,
    blade: { from: { a: 25, b: 9 }, to: { a: 11.5, b: 6 }, kamm: 0.78 },
    post: { from: { a: 18.5, b: 11.5 }, to: { a: 18, b: 11 }, kamm: -0.76, egg: -0.14 },
  },
  // Slimmer, rounder tubes: a frame drawn for weight before drag.
  'all-round': {
    head: { top: { a: 27, b: 22 }, bottom: { a: 29, b: 25 } },
    down: { from: { a: 24, b: 21 }, to: { a: 27.5, b: 24 }, kamm: -0.9, egg: -0.08 },
    seat: { from: { a: 17.5, b: 15 }, to: { a: 15.5, b: 14 }, kamm: -0.88, egg: -0.06 },
    top: { from: { a: 13, b: 16 }, to: { a: 17, b: 21.5 } },
    stayJoin: 0.8,
    seatStay: { from: { a: 8, b: 6 }, to: { a: 6, b: 4.5 } },
    chainStay: { from: { a: 14.5, b: 9.5 }, to: { a: 9, b: 6.5 } },
    room: 0,
    blade: { from: { a: 19.5, b: 9.5 }, to: { a: 10.5, b: 6 }, kamm: 0.9 },
    post: { from: { a: 13.5, b: 12 }, to: { a: 13.5, b: 12 }, kamm: -0.82, egg: 0 },
  },
  // The all-round frame with room for wide tyres: stays and fork set wider, a round post.
  gravel: {
    head: { top: { a: 28, b: 23.5 }, bottom: { a: 30.5, b: 27 } },
    down: { from: { a: 26, b: 23 }, to: { a: 29.5, b: 26 }, kamm: -0.92, egg: -0.06 },
    seat: { from: { a: 17, b: 15.5 }, to: { a: 15.5, b: 15 }, kamm: 0, egg: 0 },
    top: { from: { a: 13.5, b: 17 }, to: { a: 17, b: 22 } },
    stayJoin: 0.86,
    seatStay: { from: { a: 8, b: 6.5 }, to: { a: 6.5, b: 5 } },
    chainStay: { from: { a: 15, b: 10 }, to: { a: 10, b: 7 } },
    room: 12,
    blade: { from: { a: 21, b: 10 }, to: { a: 12, b: 7 }, kamm: 0.92 },
    post: { from: { a: 13.6, b: 13.6 }, to: { a: 13.6, b: 13.6 }, kamm: 0, egg: 0 },
  },
};

export interface FrameOptions {
  family: FrameFamily;
  /**
   * The radius about each axle the frame keeps clear: the largest tyre on offer, and a gap. The
   * seat tube is cut away to it and the fork crown stops short of it, as on a real frame, so no
   * tyre on offer is drawn through the frame.
   */
  clearRadiusMm: number;
}

/** The thinnest a cut-away seat tube is left, front to back. */
const LEAST_SEAT_TUBE = 16;

/**
 * How far it is from a point, along a direction, to a circle about an axle: the room a tube has
 * on that side before it meets a wheel. Nothing in the way gives infinity; a point already
 * inside the circle gives a negative distance.
 */
export function roomTo(p: Point, toward: Point, axle: Point, radius: number): number {
  const dx = p.x - axle.x;
  const dy = p.y - axle.y;
  const b = dx * toward.x + dy * toward.y;
  const c = dx * dx + dy * dy - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const near = -b - Math.sqrt(disc);
  if (near >= 0) return near;
  return c < 0 ? near : Infinity; // inside the circle, or the circle is behind
}

/**
 * How deep the fork's crown runs below the head tube: down to the clear radius about the front
 * axle, on the steering axis. A short fork over a big tyre leaves a shallow crown, a long fork a
 * deep one.
 */
export function crownDepth(s: FrameSkeleton, clearRadiusMm: number): number {
  const offset = s.forkOffsetMm;
  const alongAxis = Math.sqrt(Math.max(0, s.forkLengthMm ** 2 - offset ** 2));
  const clear = Math.sqrt(Math.max(0, clearRadiusMm ** 2 - offset ** 2));
  return Math.min(70, Math.max(12, alongAxis - clear));
}

/** The seat tube's sections, cut away where the rear wheel comes close. */
export function seatTubeStations(s: FrameSkeleton, look: FrameLook, clearRadiusMm: number): Station[] {
  const seatLength = Math.hypot(s.seatTop.x, s.seatTop.y);
  const rearward = { x: -s.seatUp.y, y: s.seatUp.x }; // the loft's normal on this tube
  const tail = look.seat.kamm ? Math.abs(look.seat.kamm) : 1; // where the rear face sits, as a share of the depth
  const stations: Station[] = [];
  const steps = 30;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = along(s.bb, s.seatUp, 10 + (seatLength - 4) * t);
    const a = look.seat.from.a + (look.seat.to.a - look.seat.from.a) * t;
    const b = look.seat.from.b + (look.seat.to.b - look.seat.from.b) * t;
    const room = roomTo(p, rearward, s.rearAxle, clearRadiusMm);
    if (room >= tail * a) {
      stations.push({ p, a, b });
      continue;
    }
    // Keep the front face where it was and bring the rear face in to the room there is.
    const face = Math.max(room, LEAST_SEAT_TUBE - a);
    const cut = (face + a) / (1 + tail);
    stations.push({ p, a: cut, b, shift: face - tail * cut });
  }
  return stations;
}

/** How far across the bike the rear and front dropouts sit, centre to centre of each side. */
export const REAR_DROPOUT_Z = 66;
export const FORK_TIP_Z = 55;

export function buildFrame(s: FrameSkeleton, o: FrameOptions, m: Materials): Group {
  const frame = new Group();
  frame.name = 'frame';
  const look = FRAME_LOOKS[o.family];
  const paint = (geometry: ReturnType<typeof loft>, name: string) => {
    const mesh = new Mesh(geometry, m.paint);
    mesh.name = name;
    frame.add(mesh);
    return mesh;
  };
  const up = s.steererUp;
  const fwd = s.steererForward;
  const seatLength = Math.hypot(s.seatTop.x, s.seatTop.y);

  // Head tube: rounded at the front, fuller toward the fork.
  const { top: headTop, bottom: headBottom } = look.head;
  paint(
    loft(
      [
        { p: along(s.headTop, up, 3), a: headTop.a - 3, b: headTop.b - 2, shift: -6 },
        { p: at(s.headTop), a: headTop.a, b: headTop.b, shift: -6 },
        {
          p: along(s.headTop, up, -s.headTubeMm * 0.5),
          a: (headTop.a + headBottom.a) / 2 - 1.5,
          b: (headTop.b + headBottom.b) / 2 - 2,
          shift: -6,
        },
        { p: at(s.headBottom), a: headBottom.a, b: headBottom.b, shift: -5 },
        { p: along(s.headBottom, up, -4), a: headBottom.a - 1, b: headBottom.b, shift: -5 },
      ],
      { egg: 0.16, exponent: 2.3, capStart: true, capEnd: true },
    ),
    'head tube',
  );

  // Down tube: the frame's biggest section. On an aero frame its tail is cut flat.
  const downStart = new Vector3(18, 16, 0);
  const downEnd = along(along(s.headBottom, up, Math.min(34, s.headTubeMm * 0.34)), fwd, -16);
  paint(
    loft(straight(downStart, downEnd, look.down.from, look.down.to, 8), {
      egg: look.down.egg,
      kamm: look.down.kamm,
      exponent: 2.3,
    }),
    'down tube',
  );

  // Seat tube, cut away where the rear wheel comes close.
  paint(
    loft(seatTubeStations(s, look, o.clearRadiusMm), {
      egg: look.seat.egg,
      kamm: look.seat.kamm,
      exponent: 2.3,
      capEnd: true,
    }),
    'seat tube',
  );

  // Top tube: flat and wide, flaring into the head tube.
  const topStart = along(s.bb, s.seatUp, seatLength - 26);
  const topEnd = along(along(s.headTop, up, -Math.min(25, s.headTubeMm * 0.36)), fwd, -12);
  const topAt = (t: number, lift = 0): Station => ({
    p: topStart.clone().lerp(topEnd, t),
    a: look.top.from.a + (look.top.to.a - look.top.from.a) * Math.pow(t, 1.6) + lift,
    b: look.top.from.b + (look.top.to.b - look.top.from.b) * Math.pow(t, 1.3),
  });
  paint(loft([topAt(0), topAt(0.35), topAt(0.7), topAt(1)], { exponent: 3 }), 'top tube');

  // Bottom bracket: a shell, and the swell where four tubes meet.
  const shell = new Mesh(new CylinderGeometry(27, 27, 86, 40), m.paint);
  shell.rotation.x = Math.PI / 2;
  frame.add(shell);
  const swell = new Mesh(new SphereGeometry(1, 32, 20), m.paint);
  swell.scale.set(44, 38, 33);
  swell.position.set(6, 9, 0);
  frame.add(swell);

  // Stays, one pair each: dropped seat stays and chain stays, bowing out round the tyre.
  const stay = (
    from: Vector3,
    to: Vector3,
    zFrom: number,
    zTo: number,
    bow: number,
    start: { a: number; b: number },
    end: { a: number; b: number },
    name: string,
  ) => {
    for (const side of [1, -1]) {
      const stations: Station[] = [];
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = from.clone().lerp(to, t);
        p.z = side * (zFrom + (zTo - zFrom) * Math.pow(t, bow));
        stations.push({
          p,
          a: start.a + (end.a - start.a) * t,
          b: start.b + (end.b - start.b) * t,
        });
      }
      paint(loft(stations, { exponent: 2.4, around: 16, capEnd: true }), name);
    }
  };
  const rear = s.rearAxle;
  stay(
    along(along(s.bb, s.seatUp, seatLength * look.stayJoin), { x: -s.seatUp.y, y: s.seatUp.x }, 12),
    new Vector3(rear.x + 5, rear.y + 12, 0),
    13 + look.room * 0.6,
    REAR_DROPOUT_Z,
    0.62,
    look.seatStay.from,
    look.seatStay.to,
    'seat stay',
  );
  stay(
    new Vector3(-20, -5, 0),
    new Vector3(rear.x + 10, rear.y - 7, 0),
    27 + look.room * 0.5,
    REAR_DROPOUT_Z,
    0.5,
    look.chainStay.from,
    look.chainStay.to,
    'chain stay',
  );

  // Dropouts and the axle ends.
  const tip = (x: number, y: number, z: number, radius: number, length: number, painted: boolean) => {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, length, 24), painted ? m.paint : m.alloy);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, y, z);
    frame.add(mesh);
  };
  for (const side of [1, -1]) {
    tip(rear.x, rear.y, side * (REAR_DROPOUT_Z + 3), 15, 7, true);
    tip(rear.x, rear.y, side * (REAR_DROPOUT_Z + 8), 7.5, 4, false);
  }

  // Fork: a crown that widens out of the head tube, as deep as the tyre below leaves room for,
  // and two blades down to the axle.
  const fork = new Group();
  fork.name = 'fork';
  const depth = crownDepth(s, o.clearRadiusMm);
  const crownTop = along(s.headBottom, up, 2);
  const crownBottom = along(s.headBottom, up, -depth);
  const wide = 53 + look.room;
  const crown = new Mesh(
    loft(
      [
        { p: crownTop, a: headBottom.a, b: headBottom.b, shift: -5 },
        {
          p: crownTop.clone().lerp(crownBottom, 0.45),
          a: headBottom.a - 1,
          b: 36 + look.room * 0.5,
          shift: -5,
        },
        { p: crownTop.clone().lerp(crownBottom, 0.8), a: headBottom.a - 4, b: wide - 4, shift: -4 },
        { p: crownBottom, a: look.blade.from.a - 1, b: wide, shift: -3 },
      ],
      { egg: 0.16, exponent: 2.5, capEnd: true },
    ),
    m.paint,
  );
  fork.add(crown);
  const front = s.frontAxle;
  const axisLength = Math.hypot(front.x - s.headBottom.x, front.y - s.headBottom.y);
  for (const side of [1, -1]) {
    const p0 = along(s.headBottom, up, -Math.max(6, depth - 14), side * (43 + look.room));
    const p1 = along(s.headBottom, up, -Math.max(axisLength * 0.72, depth + 40), side * (52 + look.room));
    const p2 = new Vector3(front.x, front.y, side * FORK_TIP_Z);
    const stations: Station[] = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = new Vector3()
        .addScaledVector(p0, (1 - t) * (1 - t))
        .addScaledVector(p1, 2 * (1 - t) * t)
        .addScaledVector(p2, t * t);
      stations.push({
        p,
        a: look.blade.from.a + (look.blade.to.a - look.blade.from.a) * t,
        b: look.blade.from.b + (look.blade.to.b - look.blade.from.b) * t,
      });
    }
    fork.add(
      new Mesh(
        loft(stations, { egg: 0.18, kamm: look.blade.kamm, exponent: 2.3, around: 20, capEnd: true }),
        m.paint,
      ),
    );
    const end = new Mesh(new CylinderGeometry(12.5, 12.5, 7, 24), m.paint);
    end.rotation.x = Math.PI / 2;
    end.position.set(front.x, front.y, side * (FORK_TIP_Z + 1));
    fork.add(end);
    const cap = new Mesh(new CylinderGeometry(7, 7, 4, 20), m.alloy);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(front.x, front.y, side * (FORK_TIP_Z + 6));
    fork.add(cap);
  }
  frame.add(fork);

  // Brake calipers, on the far side, by the rotors.
  const caliper = (x: number, y: number, z: number, turn: number) => {
    const body = new Mesh(new SphereGeometry(1, 20, 14), m.alloy);
    body.scale.set(24, 14, 12);
    body.position.set(x, y, z);
    body.rotation.z = turn;
    frame.add(body);
  };
  caliper(rear.x + 34, rear.y + 44, -52, 0.9);
  caliper(front.x - 22, front.y + 62, -44, 1.25);

  return frame;
}
