import { CylinderGeometry, Group, Mesh, SphereGeometry, Vector3 } from 'three';
import type { FrameSkeleton } from '@fitting-room/core';
import { loft, straight, type Station } from '../loft.ts';
import type { Materials } from '../materials.ts';

/*
 * The frame and fork: an original aero road frame, built on the skeleton's points. Millimetres;
 * the bottom bracket is the origin, x runs forward, y up, and z across toward the drive side.
 *
 * It is a generic design. It carries no maker's shapes, names or marks.
 */

const at = (p: { x: number; y: number }, z = 0) => new Vector3(p.x, p.y, z);
const along = (p: { x: number; y: number }, d: { x: number; y: number }, k: number, z = 0) =>
  new Vector3(p.x + d.x * k, p.y + d.y * k, z);

/** How far across the bike the rear and front dropouts sit, centre to centre of each side. */
export const REAR_DROPOUT_Z = 66;
export const FORK_TIP_Z = 55;

export function buildFrame(s: FrameSkeleton, m: Materials): Group {
  const frame = new Group();
  frame.name = 'frame';
  const paint = (geometry: ReturnType<typeof loft>, name: string) => {
    const mesh = new Mesh(geometry, m.paint);
    mesh.name = name;
    frame.add(mesh);
    return mesh;
  };
  const up = s.steererUp;
  const fwd = s.steererForward;
  const seatLength = Math.hypot(s.seatTop.x, s.seatTop.y);

  // Head tube: deep, rounded at the front, fuller toward the fork.
  paint(
    loft(
      [
        { p: along(s.headTop, up, 3), a: 30, b: 21, shift: -6 },
        { p: at(s.headTop), a: 33, b: 23, shift: -6 },
        { p: along(s.headTop, up, -s.headTubeMm * 0.5), a: 32, b: 22.5, shift: -6 },
        { p: at(s.headBottom), a: 34, b: 26, shift: -5 },
        { p: along(s.headBottom, up, -4), a: 33, b: 26, shift: -5 },
      ],
      { egg: 0.16, exponent: 2.3, capStart: true, capEnd: true },
    ),
    'head tube',
  );

  // Down tube: the frame's biggest section, its tail cut flat.
  const downStart = new Vector3(18, 16, 0);
  const downEnd = along(along(s.headBottom, up, Math.min(34, s.headTubeMm * 0.34)), fwd, -16);
  paint(
    loft(straight(downStart, downEnd, { a: 30, b: 21 }, { a: 35, b: 24.5 }, 8), {
      egg: -0.14,
      kamm: -0.74,
      exponent: 2.3,
    }),
    'down tube',
  );

  // Seat tube.
  paint(
    loft(
      straight(
        along(s.bb, s.seatUp, 10),
        along(s.bb, s.seatUp, seatLength + 6),
        { a: 25, b: 16 },
        { a: 20, b: 13.5 },
        8,
      ),
      { egg: -0.14, kamm: -0.76, exponent: 2.3, capEnd: true },
    ),
    'seat tube',
  );

  // Top tube: flat and wide, flaring into the head tube.
  const topStart = along(s.bb, s.seatUp, seatLength - 26);
  const topEnd = along(along(s.headTop, up, -25), fwd, -12);
  paint(
    loft(
      [
        { p: topStart.clone(), a: 16, b: 17 },
        { p: topStart.clone().lerp(topEnd, 0.35), a: 16, b: 18.5 },
        { p: topStart.clone().lerp(topEnd, 0.7), a: 17.5, b: 21 },
        { p: topEnd.clone(), a: 21, b: 24 },
      ],
      { exponent: 3 },
    ),
    'top tube',
  );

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
    along(along(s.bb, s.seatUp, seatLength * 0.76), { x: -s.seatUp.y, y: s.seatUp.x }, 12),
    new Vector3(rear.x + 5, rear.y + 12, 0),
    13,
    REAR_DROPOUT_Z,
    0.62,
    { a: 9.5, b: 6.5 },
    { a: 7, b: 5 },
    'seat stay',
  );
  stay(
    new Vector3(-20, -5, 0),
    new Vector3(rear.x + 10, rear.y - 7, 0),
    27,
    REAR_DROPOUT_Z,
    0.5,
    { a: 15, b: 9.5 },
    { a: 9.5, b: 6.5 },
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

  // Fork: a crown that widens out of the head tube, and two blades down to the axle.
  const fork = new Group();
  fork.name = 'fork';
  const crownTop = along(s.headBottom, up, 2);
  const crownBottom = along(s.headBottom, up, -34);
  const crown = new Mesh(
    loft(
      [
        { p: crownTop, a: 34, b: 26, shift: -5 },
        { p: crownTop.clone().lerp(crownBottom, 0.45), a: 33, b: 36, shift: -5 },
        { p: crownTop.clone().lerp(crownBottom, 0.8), a: 30, b: 49, shift: -4 },
        { p: crownBottom, a: 24, b: 53, shift: -3 },
      ],
      { egg: 0.16, exponent: 2.5, capEnd: true },
    ),
    m.paint,
  );
  fork.add(crown);
  const front = s.frontAxle;
  const axisLength = Math.hypot(front.x - s.headBottom.x, front.y - s.headBottom.y);
  for (const side of [1, -1]) {
    const p0 = along(s.headBottom, up, -20, side * 43);
    const p1 = along(s.headBottom, up, -axisLength * 0.72, side * 52);
    const p2 = new Vector3(front.x, front.y, side * FORK_TIP_Z);
    const stations: Station[] = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = new Vector3()
        .addScaledVector(p0, (1 - t) * (1 - t))
        .addScaledVector(p1, 2 * (1 - t) * t)
        .addScaledVector(p2, t * t);
      stations.push({ p, a: 25 - 13.5 * t, b: 9 - 3 * t });
    }
    fork.add(
      new Mesh(loft(stations, { egg: 0.18, kamm: 0.78, exponent: 2.3, around: 20, capEnd: true }), m.paint),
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
