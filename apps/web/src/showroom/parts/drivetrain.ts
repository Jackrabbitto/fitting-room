import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three';
import type { FrameSkeleton } from '@fitting-room/core';
import type { Materials } from '../materials.ts';
import type { Gearing } from '../spec.ts';
import { chainSprocket, pitchRadius, sprocketShape, sprocketZ } from './wheel.ts';

/*
 * Drivetrain: chainrings, cranks, pedals, the chain link by link, and a rear derailleur.
 * Millimetres about the bottom bracket; the drive side is +z.
 */

/** Where the chainrings sit across the bike: the outer ring's chain line, and the step to the inner. */
const OUTER_RING_Z = 46;
const RING_STEP = 7;
/** A single ring sits between where two would. */
const SINGLE_RING_Z = 44;

const PITCH = 12.7;

interface Wheel2 {
  x: number;
  y: number;
  r: number;
  /** +1 for a wrap that turns anticlockwise seen from the drive side, -1 for clockwise. */
  turn: 1 | -1;
  z: number;
}

/** The chain's path: round each wheel in turn, straight between them. Points every millimetre or so. */
function chainPath(wheels: Wheel2[]): Vector3[] {
  const n = wheels.length;
  const leave: { x: number; y: number }[] = [];
  const arrive: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = wheels[i];
    const b = wheels[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const k = b.r * b.turn - a.r * a.turn;
    const th = Math.atan2(dy, dx) + Math.asin(-k / Math.hypot(dx, dy));
    const d = { x: Math.cos(th), y: Math.sin(th) };
    const side = { x: d.y, y: -d.x };
    leave[i] = { x: a.x + a.r * a.turn * side.x, y: a.y + a.r * a.turn * side.y };
    arrive[(i + 1) % n] = { x: b.x + b.r * b.turn * side.x, y: b.y + b.r * b.turn * side.y };
  }
  const points: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const w = wheels[i];
    const next = wheels[(i + 1) % n];
    // round the wheel, from where the chain arrives to where it leaves
    const from = Math.atan2(arrive[i].y - w.y, arrive[i].x - w.x);
    let sweep = Math.atan2(leave[i].y - w.y, leave[i].x - w.x) - from;
    if (w.turn > 0) while (sweep < 0) sweep += Math.PI * 2;
    else while (sweep > 0) sweep -= Math.PI * 2;
    const steps = Math.max(2, Math.ceil((Math.abs(sweep) * w.r) / 1.5));
    for (let k = 0; k < steps; k++) {
      const a = from + (sweep * k) / steps;
      points.push(new Vector3(w.x + Math.cos(a) * w.r, w.y + Math.sin(a) * w.r, w.z));
    }
    // then straight to the next, sliding across to its chain line
    const span = Math.hypot(arrive[(i + 1) % n].x - leave[i].x, arrive[(i + 1) % n].y - leave[i].y);
    const spanSteps = Math.max(2, Math.ceil(span / 1.5));
    for (let k = 0; k < spanSteps; k++) {
      const t = k / spanSteps;
      points.push(
        new Vector3(
          leave[i].x + (arrive[(i + 1) % n].x - leave[i].x) * t,
          leave[i].y + (arrive[(i + 1) % n].y - leave[i].y) * t,
          w.z + (next.z - w.z) * t,
        ),
      );
    }
  }
  return points;
}

/** A plate with round ends: a chain link's side, a derailleur cage, a crank arm. */
function stadium(length: number, r0: number, r1: number): Shape {
  const a = Math.asin(Math.min(1, Math.abs(r0 - r1) / length)) * Math.sign(r0 - r1);
  const shape = new Shape();
  shape.absarc(0, 0, r0, Math.PI / 2 - a, (Math.PI * 3) / 2 + a, false);
  shape.absarc(length, 0, r1, -Math.PI / 2 + a, Math.PI / 2 - a, false);
  shape.closePath();
  return shape;
}

export function buildDrivetrain(s: FrameSkeleton, crankMm: number, gearing: Gearing, m: Materials): Group {
  const drive = new Group();
  drive.name = 'drivetrain';
  const rear = s.rearAxle;
  const rings = gearing.chainrings;
  const big = rings[0];
  const bigZ = rings.length > 1 ? OUTER_RING_Z : SINGLE_RING_Z;

  // Chainrings and their spider.
  rings.forEach((teeth, i) => {
    const ring = new Mesh(
      new ExtrudeGeometry(sprocketShape(teeth, pitchRadius(teeth) - 15), {
        depth: 3.4,
        bevelEnabled: false,
        curveSegments: 48,
      }),
      m.alloy,
    );
    ring.position.z = bigZ - i * RING_STEP - 1.7;
    drive.add(ring);
  });
  for (let i = 0; i < 4; i++) {
    const arm = new Mesh(new BoxGeometry(pitchRadius(big) - 30, 17, 6), m.alloy);
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    arm.position.set(Math.cos(a) * (pitchRadius(big) / 2), Math.sin(a) * (pitchRadius(big) / 2), bigZ + 3);
    arm.rotation.z = a;
    drive.add(arm);
  }

  // Front derailleur, where there are two rings to move between: a cage over the top of the
  // outer ring, held off the seat tube.
  if (rings.length > 1) {
    const reach = pitchRadius(big) + 9;
    const at = { x: s.seatUp.x * reach + 14, y: s.seatUp.y * reach };
    const turn = Math.atan2(s.seatUp.y, s.seatUp.x) - Math.PI / 2 + 0.22; // along the ring's top
    for (const dz of [-5.5, 5.5]) {
      const plate = new Mesh(new BoxGeometry(62, 17, 1.6), m.alloy);
      plate.position.set(at.x, at.y, bigZ + dz - RING_STEP / 2);
      plate.rotation.z = turn;
      drive.add(plate);
    }
    const body = new Mesh(new BoxGeometry(26, 34, 20), m.alloy);
    body.position.set(at.x - 20, at.y + 18, bigZ - 16);
    body.rotation.z = turn;
    drive.add(body);
  }
  const axle = new Mesh(new CylinderGeometry(13, 13, 132, 24), m.alloy);
  axle.rotation.x = Math.PI / 2;
  drive.add(axle);

  // Cranks and pedals: drive side forward, the other back.
  const armGeometry = () =>
    new ExtrudeGeometry(stadium(crankMm, 21, 14.5), {
      depth: 8,
      bevelEnabled: true,
      bevelThickness: 2.5,
      bevelSize: 2.5,
      bevelSegments: 3,
      curveSegments: 20,
    });
  for (const side of [1, -1] as const) {
    const arm = new Mesh(armGeometry(), m.alloy);
    arm.position.z = side > 0 ? 59 : -70;
    arm.rotation.z = side > 0 ? 0 : Math.PI;
    drive.add(arm);
    const px = side * crankMm;
    const spindle = new Mesh(new CylinderGeometry(5.5, 5.5, 26, 14), m.steel);
    spindle.rotation.x = Math.PI / 2;
    spindle.position.set(px, 0, side * 84);
    drive.add(spindle);
    const body = new Mesh(new SphereGeometry(1, 20, 14), m.alloy);
    body.scale.set(44, 9, 30);
    body.position.set(px, 0, side * 118);
    body.rotation.z = -0.35 * side;
    drive.add(body);
  }

  // Rear derailleur: two pulleys in a cage, hung under the cassette.
  const gear = chainSprocket(gearing.cassette);
  const cogR = pitchRadius(gearing.cassette[gear]);
  const chainZ = sprocketZ(gear, gearing.cassette.length) - 0.9;
  // the cage hangs low enough to clear the largest sprocket
  const largest = pitchRadius(gearing.cassette[gearing.cassette.length - 1]);
  const guide = { x: rear.x + 10, y: rear.y - Math.max(cogR + 32, largest * 0.72 + 18) };
  const tension = { x: guide.x + 30, y: guide.y - 74 };
  for (const [p, teeth] of [
    [guide, 11],
    [tension, 12],
  ] as const) {
    const pulley = new Mesh(
      new ExtrudeGeometry(sprocketShape(teeth, 4), { depth: 2.4, bevelEnabled: false, curveSegments: 10 }),
      m.alloy,
    );
    pulley.position.set(p.x, p.y, chainZ - 1.2);
    drive.add(pulley);
  }
  const cageLength = Math.hypot(tension.x - guide.x, tension.y - guide.y);
  const cageTurn = Math.atan2(tension.y - guide.y, tension.x - guide.x);
  for (const dz of [-6, 4.4]) {
    const plate = new Mesh(
      new ExtrudeGeometry(stadium(cageLength, 13, 14), {
        depth: 1.6,
        bevelEnabled: false,
        curveSegments: 12,
      }),
      m.alloy,
    );
    plate.position.set(guide.x, guide.y, chainZ + dz);
    plate.rotation.z = cageTurn;
    drive.add(plate);
  }
  const knuckle = (x: number, y: number, z: number, size: number) => {
    const k = new Mesh(new SphereGeometry(size, 16, 12), m.alloy);
    k.position.set(x, y, z);
    drive.add(k);
  };
  const bodyFrom = new Vector3(rear.x + 2, rear.y - 24, chainZ + 20);
  const bodyTo = new Vector3(guide.x + 12, guide.y + 12, chainZ + 14);
  const link = new Mesh(new CylinderGeometry(8, 9, bodyFrom.distanceTo(bodyTo), 12), m.alloy);
  link.position.copy(bodyFrom).lerp(bodyTo, 0.5);
  link.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), bodyTo.clone().sub(bodyFrom).normalize());
  drive.add(link);
  knuckle(bodyFrom.x, bodyFrom.y, bodyFrom.z, 11);
  knuckle(bodyTo.x, bodyTo.y, bodyTo.z, 12);

  // Chain: big ring, tension pulley, guide pulley, sprocket, and back.
  const path = chainPath([
    { x: 0, y: 0, r: pitchRadius(big), turn: -1, z: bigZ },
    { x: tension.x, y: tension.y, r: pitchRadius(12), turn: -1, z: chainZ },
    { x: guide.x, y: guide.y, r: pitchRadius(11), turn: 1, z: chainZ },
    { x: rear.x, y: rear.y, r: cogR, turn: -1, z: chainZ },
  ]);
  const lengths = [0];
  for (let i = 1; i <= path.length; i++) {
    lengths.push(lengths[i - 1] + path[i % path.length].distanceTo(path[i - 1]));
  }
  const total = lengths[path.length];
  const links = Math.round(total / PITCH / 2) * 2;
  const step = total / links;
  let cursor = 0;
  const pointAt = (distance: number) => {
    while (cursor < path.length - 1 && lengths[cursor + 1] < distance) cursor++;
    const a = path[cursor];
    const b = path[(cursor + 1) % path.length];
    const span = lengths[cursor + 1] - lengths[cursor] || 1;
    return a.clone().lerp(b, (distance - lengths[cursor]) / span);
  };
  const pins: Vector3[] = [];
  for (let i = 0; i < links; i++) pins.push(pointAt(i * step));

  const plateGeometry = new ExtrudeGeometry(stadium(step, 4.1, 4.1), {
    depth: 0.9,
    bevelEnabled: false,
    curveSegments: 6,
  });
  const plates = new InstancedMesh(plateGeometry, m.steel, links * 2);
  const rollerGeometry = new CylinderGeometry(3.85, 3.85, 2.3, 10);
  rollerGeometry.rotateX(Math.PI / 2);
  const rollers = new InstancedMesh(rollerGeometry, m.steel, links);
  const matrix = new Matrix4();
  const quat = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const zAxis = new Vector3(0, 0, 1);
  for (let i = 0; i < links; i++) {
    const a = pins[i];
    const b = pins[(i + 1) % links];
    quat.setFromAxisAngle(zAxis, Math.atan2(b.y - a.y, b.x - a.x));
    const gap = i % 2 === 0 ? 2.9 : 1.9; // outer plates, then inner
    for (const [k, dz] of [
      [0, gap],
      [1, -gap - 0.9],
    ] as const) {
      matrix.compose(new Vector3(a.x, a.y, a.z + dz), quat, one);
      plates.setMatrixAt(i * 2 + k, matrix);
    }
    matrix.compose(a, new Quaternion(), one);
    rollers.setMatrixAt(i, matrix);
  }
  plates.instanceMatrix.needsUpdate = true;
  rollers.instanceMatrix.needsUpdate = true;
  plates.name = 'chain';
  drive.add(plates, rollers);

  return drive;
}
