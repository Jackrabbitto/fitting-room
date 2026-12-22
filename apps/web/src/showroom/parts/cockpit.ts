import {
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import type { CockpitPosition, FrameSkeleton } from '@fitting-room/core';
import { loft, straight, type Station } from '../loft.ts';
import type { Materials } from '../materials.ts';
import { SPACER_STEP, STEM_CLAMP_MM, TOP_COVER_MM, type BikeSpec } from '../spec.ts';

/*
 * The cockpit: headset cover, spacers one by one, stem, handlebar, hoods and levers. Millimetres
 * about the bottom bracket.
 *
 * The spacers are drawn singly, each 5 mm, because slammed against raised is what a rider wants
 * to see: one spacer at a time.
 */

const BAR_REACH = 78;
const BAR_DROP = 125;

const along = (p: { x: number; y: number }, d: { x: number; y: number }, k: number) =>
  new Vector3(p.x + d.x * k, p.y + d.y * k, 0);

export function buildCockpit(
  s: FrameSkeleton,
  c: CockpitPosition,
  spec: BikeSpec,
  barWidthMm: number,
  m: Materials,
): Group {
  const cockpit = new Group();
  cockpit.name = 'cockpit';
  const up = s.steererUp;
  const add = (
    geometry: ConstructorParameters<typeof Mesh>[0],
    material: Mesh['material'],
    name?: string,
  ) => {
    const mesh = new Mesh(geometry, material);
    if (name) mesh.name = name;
    cockpit.add(mesh);
    return mesh;
  };

  // Headset cover: steps the head tube's section down to the spacers'.
  add(
    loft(
      [
        { p: along(s.headTop, up, 2), a: 30, b: 21, shift: -6 },
        { p: along(s.headTop, up, TOP_COVER_MM * 0.6), a: 28, b: 20.5, shift: -4.5 },
        { p: along(s.headTop, up, TOP_COVER_MM), a: 25, b: 19.5, shift: -3 },
      ],
      { egg: 0.12, exponent: 2.3, capEnd: true },
    ),
    m.carbon,
    'headset cover',
  );

  // Spacers.
  const spacers = Math.round(spec.spacersMm / SPACER_STEP);
  for (let i = 0; i < spacers; i++) {
    const from = TOP_COVER_MM + i * SPACER_STEP + 0.35;
    add(
      loft(
        straight(
          along(s.headTop, up, from),
          along(s.headTop, up, from + SPACER_STEP - 0.7),
          { a: 24.5, b: 19.5, shift: -3 },
          { a: 24.5, b: 19.5, shift: -3 },
          1,
        ),
        {
          egg: 0.1,
          exponent: 2.3,
          capStart: true,
          capEnd: true,
        },
      ),
      m.alloy,
      'spacer',
    );
  }

  // Stem: a clamp round the steerer, a body out to the bar, a cap on top.
  const rise = TOP_COVER_MM + spec.spacersMm;
  add(
    loft(
      straight(
        along(s.headTop, up, rise + 0.4),
        along(s.headTop, up, rise + STEM_CLAMP_MM),
        { a: 25, b: 20.5, shift: -2 },
        { a: 24, b: 20, shift: -2 },
        2,
      ),
      {
        exponent: 3,
        capStart: true,
        capEnd: true,
      },
    ),
    m.alloy,
    'stem clamp',
  );
  const bodyFrom = along(c.stemBase, c.stemAlong, 12);
  const bodyTo = along(c.barClamp, c.stemAlong, -4);
  add(
    loft(straight(bodyFrom, bodyTo, { a: 17, b: 19.5 }, { a: 15.5, b: 18 }, 4), {
      exponent: 3.4,
      capEnd: true,
    }),
    m.alloy,
    'stem',
  );
  const face = add(new CylinderGeometry(21.5, 21.5, 44, 32), m.alloy, 'bar clamp');
  face.rotation.x = Math.PI / 2;
  face.position.set(c.barClamp.x, c.barClamp.y, 0);
  const cap = add(new CylinderGeometry(19, 20, 3.5, 28), m.alloy, 'top cap');
  cap.position.copy(along(c.stackTop, up, 1.6));
  cap.rotation.z = Math.atan2(-up.x, up.y);

  // Handlebar, one half at a time. Tops are flattened; the hooks are round and taped.
  const hw = barWidthMm / 2;
  const half = (side: 1 | -1) => {
    const side3 = new Group();
    side3.position.set(c.barClamp.x, c.barClamp.y, 0);
    side3.scale.z = side;
    const path = new CatmullRomCurve3(
      [
        new Vector3(0, 0, 0),
        new Vector3(0, 0, 24),
        new Vector3(0, 0, hw - 52),
        new Vector3(10, -1.5, hw - 18),
        new Vector3(40, -4, hw - 1),
        new Vector3(BAR_REACH - 6, -9, hw + 1),
        new Vector3(BAR_REACH + 8, -40, hw + 3),
        new Vector3(BAR_REACH - 12, -BAR_DROP + 22, hw + 6),
        new Vector3(BAR_REACH - 48, -BAR_DROP, hw + 8),
        new Vector3(BAR_REACH - 104, -BAR_DROP - 3, hw + 9),
      ],
      false,
      'catmullrom',
      0.5,
    );
    const samples = 72;
    const bare: Station[] = [];
    const taped: Station[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = path.getPointAt(t);
      const reached = p.z; // how far out along the tops
      const flat =
        Math.min(1, Math.max(0, (reached - 22) / 14)) * Math.min(1, Math.max(0, (hw - 30 - reached) / 22));
      const inBend = p.x > 6 || p.y < -6;
      if (!inBend) bare.push({ p, a: 15.9 + (17.5 - 15.9) * flat, b: 15.9 - (15.9 - 8.5) * flat });
      if (inBend || reached > hw - 34) {
        if (!taped.length && bare.length) taped.push({ ...bare[bare.length - 1], a: 13.2, b: 13.2 });
        taped.push({ p, a: 13.6, b: 13.6 });
      }
    }
    side3.add(new Mesh(loft(bare, { ref: new Vector3(0, 1, 0), transport: true, around: 20 }), m.carbon));
    side3.add(
      new Mesh(loft(taped, { ref: new Vector3(0, 1, 0), transport: true, around: 16, capEnd: true }), m.tape),
    );

    // Hood and lever, as side profiles given thickness.
    const outline = (points: [number, number][]) => {
      const shape = new Shape();
      shape.moveTo(points[0][0], points[0][1]);
      shape.splineThru(points.slice(1).map(([x, y]) => new Vector2(x, y)));
      shape.closePath();
      return shape;
    };
    const R = BAR_REACH;
    const hood = new Mesh(
      new ExtrudeGeometry(
        outline([
          [R - 24, 3],
          [R, 7],
          [R + 24, 10],
          [R + 40, 17],
          [R + 49, 25],
          [R + 56, 23],
          [R + 59, 12],
          [R + 54, -4],
          [R + 44, -17],
          [R + 28, -23],
          [R + 10, -22],
          [R - 6, -14],
          [R - 20, -5],
        ]),
        {
          depth: 20,
          bevelEnabled: true,
          bevelThickness: 6,
          bevelSize: 4.5,
          bevelSegments: 5,
          curveSegments: 24,
        },
      ),
      m.rubber,
    );
    hood.position.z = hw + 2 - 10;
    side3.add(hood);
    const lever = new Mesh(
      new ExtrudeGeometry(
        outline([
          [R + 46, -2],
          [R + 55, -34],
          [R + 53, -84],
          [R + 43, -122],
          [R + 36, -121],
          [R + 43, -84],
          [R + 45, -40],
          [R + 40, -10],
        ]),
        {
          depth: 6,
          bevelEnabled: true,
          bevelThickness: 2.4,
          bevelSize: 2,
          bevelSegments: 3,
          curveSegments: 20,
        },
      ),
      m.alloy,
    );
    lever.position.z = hw + 2 - 3;
    side3.add(lever);
    return side3;
  };
  cockpit.add(half(1), half(-1));

  return cockpit;
}
