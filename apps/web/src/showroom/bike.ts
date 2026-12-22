import { Group, type BufferGeometry, type Mesh, Vector3 } from 'three';
import { cockpitPosition, frameSkeleton, saddleTop, type FrameSkeleton } from '@fitting-room/core';
import type { Materials } from './materials.ts';
import { buildCockpit } from './parts/cockpit.ts';
import { buildDrivetrain } from './parts/drivetrain.ts';
import { buildExtras } from './parts/extras.ts';
import { buildFrame } from './parts/frame.ts';
import { buildSeat } from './parts/seat.ts';
import { depthPrint, type RimPrint } from './parts/decal.ts';
import { buildWheel } from './parts/wheel.ts';
import {
  clearRadiusMm,
  cockpitOf,
  frameOf,
  gearingOf,
  rimWidthOf,
  sizeOf,
  spokesOf,
  tyreRadiusMm,
  wheelsetOf,
  type BikeSpec,
  type WheelName,
} from './spec.ts';

/*
 * The whole bike, kept in step with its spec. Parts are built in millimetres about the bottom
 * bracket, then the bike is stood on the floor in metres, its wheels' midpoint over the origin.
 *
 * Only the parts a change touches are rebuilt, so dragging a rim deeper costs two rims, not a
 * bicycle.
 */

type Part = 'frame' | 'wheels' | 'cockpit' | 'seat' | 'drivetrain' | 'extras';

/** Which parts of the bike each number of the spec shapes. */
const SHAPES: Record<keyof BikeSpec, readonly Part[] | 'all' | 'material'> = {
  bike: 'all',
  size: 'all',
  tyreWidthMm: 'all', // a taller tyre lifts the whole bike
  wheelset: ['wheels'],
  rimDepthMm: ['wheels'],
  groupset: ['drivetrain', 'wheels'], // the cassette rides on the rear wheel
  chainrings: ['drivetrain'],
  cassette: ['drivetrain', 'wheels'],
  spacersMm: ['cockpit'],
  stemLengthMm: ['cockpit'],
  stemAngleDeg: ['cockpit'],
  barWidthMm: ['cockpit'],
  cockpit: ['cockpit'],
  saddleHeightMm: ['seat'],
  cages: ['extras'],
  bottleMl: ['extras'],
  sidewall: 'material',
  saddle: 'material',
  finish: 'material',
  tape: 'material',
};

const ALL: readonly Part[] = ['frame', 'wheels', 'cockpit', 'seat', 'drivetrain', 'extras'];

/** Places worth looking at, in the showroom's metres. */
export interface Landmarks {
  /** Middle of the bike, at about hub height and a half. */
  centre: Vector3;
  bar: Vector3;
  saddle: Vector3;
  triangle: Vector3;
  /** Between the cranks and the cassette. */
  drive: Vector3;
  /** The bike's length and height, tyre to tyre and floor to its highest point. */
  length: number;
  height: number;
}

function disposeGroup(group: Group) {
  group.traverse((o) => {
    const geometry = (o as Mesh).geometry as BufferGeometry | undefined;
    geometry?.dispose();
  });
  group.clear();
}

export class Bike {
  /** The bike, standing on the floor, in metres. */
  readonly group = new Group();
  landmarks!: Landmarks;
  skeleton!: FrameSkeleton;

  private readonly parts: Record<Part, Group> = {
    frame: new Group(),
    wheels: new Group(),
    cockpit: new Group(),
    seat: new Group(),
    drivetrain: new Group(),
    extras: new Group(),
  };
  private spec: BikeSpec | null = null;
  /** The bike's own look from its maker's photo, worn in place of the drawn frame and fittings. */
  private readonly skin = new Group();
  private readonly materials: Materials;

  constructor(materials: Materials) {
    this.materials = materials;
    this.group.scale.setScalar(0.001);
    for (const part of ALL) {
      this.parts[part].name = part;
      this.group.add(this.parts[part]);
    }
    this.skin.name = 'skin';
    this.group.add(this.skin);
  }

  /**
   * Dresses the bike in a skin made from its maker's photo, or takes it off. With a skin on, the
   * drawn frame, cockpit, seat and drivetrain stand down: the photo shows the real ones.
   */
  setSkin(mesh: Mesh | null) {
    for (const child of [...this.skin.children]) {
      const old = child as Mesh;
      old.geometry.dispose();
      this.skin.remove(old);
    }
    if (mesh) this.skin.add(mesh);
    for (const part of ['frame', 'cockpit', 'seat', 'drivetrain', 'extras'] as const) {
      this.parts[part].visible = !mesh;
    }
  }

  get skinned(): boolean {
    return this.skin.children.length > 0;
  }

  /** Brings the bike in line with a spec. Returns whether any shape changed. */
  update(next: BikeSpec): boolean {
    const dirty = new Set<Part>();
    const before = this.spec;
    for (const key of Object.keys(SHAPES) as (keyof BikeSpec)[]) {
      const same = before && JSON.stringify(before[key]) === JSON.stringify(next[key]);
      if (same) continue;
      const shapes = SHAPES[key];
      if (shapes === 'all') ALL.forEach((p) => dirty.add(p));
      else if (shapes !== 'material') shapes.forEach((p) => dirty.add(p));
    }
    this.spec = structuredClone(next);
    this.materials.setFinish(next.finish);
    this.materials.setTape(next.tape);
    this.materials.setSaddle(next.saddle);
    this.materials.setSidewall(next.sidewall);
    if (!dirty.size) return false;

    const frame = frameOf(next);
    const size = sizeOf(next);
    const gearing = gearingOf(next);
    const named = wheelsetOf(next);
    const print = (wheel: WheelName): RimPrint =>
      named ? { ...named.lettering, ticks: false } : depthPrint(next.rimDepthMm[wheel]);
    const s = frameSkeleton(size.geometry);
    this.skeleton = s;
    const cockpit = cockpitPosition(size.geometry, cockpitOf(next));
    const saddle = saddleTop(size.geometry, next.saddleHeightMm);
    const m = this.materials;

    const rebuild = (part: Part, build: () => Group | Group[]) => {
      if (!dirty.has(part)) return;
      disposeGroup(this.parts[part]);
      const built = build();
      for (const g of Array.isArray(built) ? built : [built]) this.parts[part].add(g);
    };

    rebuild('frame', () => buildFrame(s, { family: frame.family, clearRadiusMm: clearRadiusMm(frame) }, m));
    rebuild('wheels', () => {
      const wheel = (name: WheelName) =>
        buildWheel(
          {
            rear: name === 'rear',
            rimDepthMm: next.rimDepthMm[name],
            rimWidth: rimWidthOf(next, name),
            tyreWidthMm: next.tyreWidthMm,
            print: print(name),
            spokes: spokesOf(next, name),
            cassette: gearing.cassette,
          },
          m,
        );
      const rear = wheel('rear');
      rear.position.set(s.rearAxle.x, s.rearAxle.y, 0);
      const front = wheel('front');
      front.position.set(s.frontAxle.x, s.frontAxle.y, 0);
      return [rear, front];
    });
    rebuild('cockpit', () => buildCockpit(s, cockpit, next, m));
    rebuild('seat', () => buildSeat(s, saddle, frame.family, m));
    rebuild('drivetrain', () => buildDrivetrain(s, size.crankMm, gearing, m));
    rebuild('extras', () => buildExtras(s, next, m));

    // Stand it on the floor, wheels' midpoint over the origin.
    const axleHeight = tyreRadiusMm(next.tyreWidthMm);
    const midX = (s.rearAxle.x + s.frontAxle.x) / 2;
    const lift = axleHeight - s.rearAxle.y;
    this.group.position.set(-midX / 1000, lift / 1000, 0);

    const world = (x: number, y: number) => new Vector3((x - midX) / 1000, (y + lift) / 1000, 0);
    const top = Math.max(saddle.y + 10, cockpit.barClamp.y + 70) + lift;
    this.landmarks = {
      centre: new Vector3(0, top / 2000, 0),
      bar: world(cockpit.barClamp.x + 30, cockpit.barClamp.y - 70),
      saddle: world(saddle.x, saddle.y - 60),
      triangle: world(s.headTop.x * 0.42, s.headTop.y * 0.5),
      drive: world(s.rearAxle.x * 0.5, s.rearAxle.y * 0.5 + 30),
      length: (s.wheelbaseMm + 2 * axleHeight) / 1000,
      height: top / 1000,
    };
    return true;
  }

  dispose() {
    for (const part of ALL) disposeGroup(this.parts[part]);
  }
}
