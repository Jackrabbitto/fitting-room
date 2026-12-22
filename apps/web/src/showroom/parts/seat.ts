import { CatmullRomCurve3, Group, Mesh, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import type { FrameSkeleton, Point } from '@fitting-room/core';
import { loft, straight, type Station } from '../loft.ts';
import type { Materials } from '../materials.ts';
import type { FrameFamily } from '../spec.ts';
import { FRAME_LOOKS } from './frame.ts';

/*
 * Seatpost and saddle. The saddle's top sits where the spec's saddle height puts it, on the seat
 * tube's line; the post is as long as it takes to reach.
 */

/** A short-nosed saddle, rear to nose: station along its length, top height, half width, half thickness. */
const SADDLE: readonly [x: number, top: number, halfWidth: number, halfThickness: number][] = [
  [-121, 7, 22, 4],
  [-116, 7.5, 46, 8],
  [-100, 7, 66, 11],
  [-74, 4, 72.5, 12],
  [-44, 1, 67, 12],
  [-12, -0.5, 50, 11.5],
  [20, -1, 33, 11],
  [52, -1.5, 24, 10.5],
  [86, -3, 21, 10],
  [112, -5.5, 18, 8.5],
  [123, -8, 11, 5.5],
  [126.5, -9.5, 3.5, 2.5],
];

export function buildSeat(s: FrameSkeleton, top: Point, family: FrameFamily, m: Materials): Group {
  const seat = new Group();
  seat.name = 'seat';
  const seatLength = Math.hypot(s.seatTop.x, s.seatTop.y);
  const height = Math.hypot(top.x, top.y);
  const on = (k: number) => new Vector3(s.seatUp.x * k, s.seatUp.y * k, 0);

  // Post: the seat tube's section, a size down. Bladed on an aero frame, round on a gravel one.
  const look = FRAME_LOOKS[family].post;
  const post = new Mesh(
    loft(straight(on(seatLength - 40), on(height - 50), look.from, look.to, 3), {
      egg: look.egg,
      kamm: look.kamm,
      exponent: 2.3,
      capEnd: true,
    }),
    m.carbon,
  );
  post.name = 'seatpost';
  seat.add(post);

  // Clamp head.
  const head = new Mesh(new SphereGeometry(1, 20, 14), m.alloy);
  head.scale.set(24, 10, 17);
  head.position.copy(on(height - 46));
  seat.add(head);

  // Rails.
  for (const side of [1, -1]) {
    const rail = new CatmullRomCurve3([
      new Vector3(top.x + 74, top.y - 26, side * 9),
      new Vector3(top.x + 42, top.y - 42, side * 17),
      new Vector3(top.x - 30, top.y - 43, side * 22),
      new Vector3(top.x - 82, top.y - 26, side * 31),
    ]);
    seat.add(new Mesh(new TubeGeometry(rail, 24, 3.5, 8, false), m.alloy));
  }

  // Shell: sections lofted from tail to nose, the table smoothed between its rows.
  const smooth = (column: 0 | 1 | 2 | 3, u: number) => {
    const at = u * (SADDLE.length - 1);
    const i = Math.min(SADDLE.length - 2, Math.floor(at));
    const f = at - i;
    const v = (k: number) => SADDLE[Math.min(SADDLE.length - 1, Math.max(0, k))][column];
    const [p0, p1, p2, p3] = [v(i - 1), v(i), v(i + 1), v(i + 2)];
    return (
      0.5 *
      (2 * p1 +
        (p2 - p0) * f +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f +
        (3 * p1 - p0 - 3 * p2 + p3) * f * f * f)
    );
  };
  const stations: Station[] = [];
  const steps = 44;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = Math.max(2, smooth(3, u));
    stations.push({
      p: new Vector3(top.x + smooth(0, u), top.y + smooth(1, u) - t, 0),
      a: t,
      b: Math.max(3, smooth(2, u)),
    });
  }
  const shell = new Mesh(
    loft(stations, { exponent: 2.7, around: 28, capStart: true, capEnd: true }),
    m.saddle,
  );
  shell.name = 'saddle';
  seat.add(shell);

  return seat;
}
