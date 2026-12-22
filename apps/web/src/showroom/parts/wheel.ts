import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  RingGeometry,
  Shape,
  Vector2,
  Vector3,
  DoubleSide,
  MeshStandardMaterial,
} from 'three';
import type { Materials } from '../materials.ts';
import {
  BEAD_SEAT_RADIUS_MM,
  PLAIN_GEARING,
  PLAIN_SPOKES,
  RIM_EDGE_RADIUS_MM,
  tyreRadiusMm,
  type RimWidth,
} from '../spec.ts';
import { rimPrint, type RimPrint } from './decal.ts';

/*
 * A wheel, in millimetres, centred on its axle, which runs along z. The drive side is +z.
 *
 * The rim is the part riders come here to change, so its section is drawn with care: a blunt,
 * toroidal U whose depth is exactly the depth asked for, measured from the rim's edge.
 */

const AROUND = 128;
/** Half the rim's width at a radius, between its widest point and its nose. */
function rimWall(depth: number, radius: number, width: RimWidth): number {
  const nose = RIM_EDGE_RADIUS_MM - depth;
  const widest = RIM_EDGE_RADIUS_MM - Math.min(9, depth * 0.3);
  const t = Math.min(1, Math.max(0, (widest - radius) / (widest - nose))); // 0 at the widest point, 1 at the nose
  return (width.externalMm / 2) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.4)));
}

/** The rim's cross-section: radius against distance along the axle. */
function rimSection(depth: number, width: RimWidth): Vector2[] {
  const nose = RIM_EDGE_RADIUS_MM - depth;
  const widest = RIM_EDGE_RADIUS_MM - Math.min(9, depth * 0.3);
  const half = width.externalMm / 2;
  const bed = Math.min(half - 1.6, width.internalMm / 2);
  const side: Vector2[] = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const r = widest - (i / steps) * (widest - nose);
    side.push(new Vector2(r, rimWall(depth, r, width)));
  }
  const pts: Vector2[] = [];
  // from the nose out along the far side, over the rim bed, back along the near side
  for (let i = steps; i >= 0; i--) pts.push(new Vector2(side[i].x, -side[i].y));
  pts.push(new Vector2(RIM_EDGE_RADIUS_MM, -half + 0.6));
  pts.push(new Vector2(RIM_EDGE_RADIUS_MM, -bed));
  pts.push(new Vector2(BEAD_SEAT_RADIUS_MM + 1.5, -bed + 0.5));
  pts.push(new Vector2(BEAD_SEAT_RADIUS_MM + 1.5, bed - 0.5));
  pts.push(new Vector2(RIM_EDGE_RADIUS_MM, bed));
  pts.push(new Vector2(RIM_EDGE_RADIUS_MM, half - 0.6));
  for (let i = 0; i <= steps; i++) pts.push(new Vector2(side[i].x, side[i].y));
  return pts;
}

/** The tyre's cross-section: a round carcass standing on the rim. */
function tyreSection(width: number): Vector2[] {
  const outer = tyreRadiusMm(width);
  const r = width / 2;
  const centre = outer - r;
  const tuck = RIM_EDGE_RADIUS_MM - 1; // where the carcass disappears behind the rim's edge
  const reach = Math.acos(Math.max(-1, Math.min(1, (tuck - centre) / r)));
  const pts: Vector2[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const a = -reach + (2 * reach * i) / steps; // 0 at the crown
    pts.push(new Vector2(centre + Math.cos(a) * r, Math.sin(a) * r));
  }
  return pts;
}

/** A sprocket: a disc with a tooth for every link it holds. Half-inch pitch. */
export function sprocketShape(teeth: number, inner = 0): Shape {
  const pitch = 12.7 / (2 * Math.sin(Math.PI / teeth));
  const tip = pitch + 3.1;
  const root = pitch - 3.6;
  const shape = new Shape();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const at = (radius: number, part: number) => {
      const th = a + step * part;
      return [Math.cos(th) * radius, Math.sin(th) * radius] as const;
    };
    const pts = [at(root, 0), at(root, 0.18), at(tip, 0.4), at(tip, 0.6), at(root, 0.82)];
    for (let k = 0; k < pts.length; k++) {
      if (i === 0 && k === 0) shape.moveTo(pts[k][0], pts[k][1]);
      else shape.lineTo(pts[k][0], pts[k][1]);
    }
  }
  shape.closePath();
  if (inner > 0) {
    const hole = new Shape();
    hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
}

export const pitchRadius = (teeth: number) => 12.7 / (2 * Math.sin(Math.PI / teeth));

/**
 * Where a cassette sits along the rear axle. Its smallest sprocket is outermost, and however
 * many sprockets it has, they share about the same 39 mm of freehub.
 */
const CASSETTE_OUTER_Z = 58;
const CASSETTE_SPAN = 39;
export const sprocketZ = (index: number, count: number) =>
  CASSETTE_OUTER_Z - (index * CASSETTE_SPAN) / Math.max(1, count - 1);
/** The sprocket the chain is shown on: the middle of the cassette, for a straight chain line. */
export const chainSprocket = (cassette: readonly number[]) => Math.floor((cassette.length - 1) / 2);

export interface WheelOptions {
  rear: boolean;
  rimDepthMm: number;
  rimWidth: RimWidth;
  tyreWidthMm: number;
  /** What is printed on the rim. */
  print: RimPrint;
  /** How many spokes it has. */
  spokes?: number;
  /** The rear wheel's sprockets, smallest first. */
  cassette?: readonly number[];
}

const rotorMaterial = new MeshStandardMaterial({
  color: '#b9bdc2',
  roughness: 0.34,
  metalness: 1,
  side: DoubleSide,
});

export function buildWheel(o: WheelOptions, m: Materials): Group {
  const wheel = new Group();
  wheel.name = o.rear ? 'rear wheel' : 'front wheel';

  // Lathes turn about y; the axle is z.
  const turned = (points: Vector2[], around = AROUND) => {
    const g = new LatheGeometry(points, around);
    g.rotateX(Math.PI / 2);
    return g;
  };

  const rim = new Mesh(turned(rimSection(o.rimDepthMm, o.rimWidth)), m.carbon);
  rim.name = 'rim';
  wheel.add(rim);

  for (const side of [1, -1] as const) {
    const print = rimPrint(o.rimDepthMm, side, (r) => rimWall(o.rimDepthMm, r, o.rimWidth), o.print);
    if (print) wheel.add(print);
  }

  const tyre = new Mesh(turned(tyreSection(o.tyreWidthMm)), m.tyre);
  tyre.name = 'tyre';
  wheel.add(tyre);

  // Hub: a shell between two flanges, with end caps out to the dropouts.
  const half = o.rear ? 71 : 50;
  const left = o.rear ? -36 : -33; // flange positions along the axle
  const right = o.rear ? 19 : 33;
  const flangeR = o.rear ? 26 : 22;
  const shell: Vector2[] = [
    new Vector2(0.01, -half),
    new Vector2(9.5, -half),
    new Vector2(9.5, left - 14),
    new Vector2(17, left - 12),
    new Vector2(17, left - 4),
    new Vector2(flangeR, left - 2.2),
    new Vector2(flangeR, left + 1.2),
    new Vector2(15, left + 6),
    new Vector2(12.5, (left + right) / 2),
    new Vector2(15, right - 6),
    new Vector2(flangeR, right - 1.2),
    new Vector2(flangeR, right + 2.2),
    new Vector2(17.5, right + 4),
    new Vector2(17.5, o.rear ? 61 : right + 8),
    new Vector2(9.5, o.rear ? 62 : right + 12),
    new Vector2(9.5, half),
    new Vector2(0.01, half),
  ];
  const hub = new Mesh(turned(shell, 40), m.alloy);
  hub.name = 'hub';
  wheel.add(hub);

  // Spokes: laced about two-cross, alternating sides.
  const count = o.spokes ?? PLAIN_SPOKES;
  const spokeGeometry = new CylinderGeometry(0.95, 0.95, 1, 6, 1);
  const spokes = new InstancedMesh(spokeGeometry, m.alloy, count);
  spokes.name = 'spokes';
  const rimEnd = RIM_EDGE_RADIUS_MM - o.rimDepthMm + 2.5;
  const matrix = new Matrix4();
  const up = new Vector3(0, 1, 0);
  const from = new Vector3();
  const to = new Vector3();
  const dir = new Vector3();
  const quat = new Quaternion();
  const scale = new Vector3();
  for (let i = 0; i < count; i++) {
    const atRim = (i / count) * Math.PI * 2 + 0.07;
    const side = i % 2 === 0 ? left : right;
    const lead = (Math.floor(i / 2) % 2 === 0 ? 1 : -1) * 1.02; // about two crossings
    const atHub = atRim + lead;
    from.set(Math.cos(atHub) * (flangeR - 2.5), Math.sin(atHub) * (flangeR - 2.5), side);
    to.set(Math.cos(atRim) * rimEnd, Math.sin(atRim) * rimEnd, 0);
    dir.subVectors(to, from);
    const length = dir.length();
    quat.setFromUnitVectors(up, dir.normalize());
    scale.set(1, length, 1);
    matrix.compose(from.clone().add(to).multiplyScalar(0.5), quat, scale);
    spokes.setMatrixAt(i, matrix);
  }
  spokes.instanceMatrix.needsUpdate = true;
  wheel.add(spokes);

  // Valve, at the top of the wheel.
  const valve = new Mesh(new CylinderGeometry(3, 3, 44, 10), m.alloy);
  valve.position.set(0, RIM_EDGE_RADIUS_MM - o.rimDepthMm - 14, 0);
  wheel.add(valve);

  // Brake rotor, on the far side: a braking band on a six-armed carrier.
  const rotorZ = o.rear ? -55 : -40;
  const rotorR = o.rear ? 70 : 80;
  const band = new Mesh(new RingGeometry(rotorR - 15, rotorR, 72, 1), rotorMaterial);
  band.position.z = rotorZ;
  wheel.add(band);
  const carrier = new Shape();
  const arms = 6;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2;
    const step = (Math.PI * 2) / arms;
    const at = (radius: number, part: number) => {
      const th = a + step * part;
      return [Math.cos(th) * radius, Math.sin(th) * radius] as const;
    };
    const pts = [at(20, 0), at(rotorR - 14, 0.2), at(rotorR - 14, 0.36), at(20, 0.62)];
    for (let k = 0; k < pts.length; k++) {
      if (i === 0 && k === 0) carrier.moveTo(pts[k][0], pts[k][1]);
      else carrier.lineTo(pts[k][0], pts[k][1]);
    }
  }
  carrier.closePath();
  const spider = new Mesh(
    new ExtrudeGeometry(carrier, { depth: 2, bevelEnabled: false, curveSegments: 4 }),
    m.alloy,
  );
  spider.position.z = rotorZ - 1;
  wheel.add(spider);

  if (o.rear) {
    const cassette = new Group();
    cassette.name = 'cassette';
    const sprockets = o.cassette ?? PLAIN_GEARING.cassette;
    sprockets.forEach((teeth, i) => {
      const cog = new Mesh(
        new ExtrudeGeometry(sprocketShape(teeth, 17.5), {
          depth: 1.8,
          bevelEnabled: false,
          curveSegments: 16,
        }),
        m.steel,
      );
      cog.position.z = sprocketZ(i, sprockets.length) - 1.8;
      cog.rotation.z = i * 0.21; // no two sprockets' teeth line up
      cassette.add(cog);
    });
    wheel.add(cassette);
  }

  return wheel;
}
