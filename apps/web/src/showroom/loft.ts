import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

/*
 * Lofting: a skin stretched over a row of cross-sections. Every tube of the frame, the fork
 * blades, the stem, the bar and the saddle are made this way, so a section can change size and
 * shape along its length, the way a carbon tube does.
 */

/** One cross-section along a loft. */
export interface Station {
  /** Centre of the section. */
  p: Vector3;
  /** Half the section's size along the loft's normal (for a frame tube: its depth, in the bike's plane). */
  a: number;
  /** Half the section's size along the loft's binormal (for a frame tube: its width, across the bike). */
  b: number;
  /** Moves the section along the normal, for a section that is not centred on its path. */
  shift?: number;
}

export interface LoftOptions {
  /**
   * The direction the sections' width runs in, before it is squared to the path. Across the bike
   * (z) by default, which keeps every in-plane tube upright.
   */
  ref?: Vector3;
  /** Points round each section. */
  around?: number;
  /** Roundness: 2 is an ellipse, 4 a soft-cornered box. */
  exponent?: number;
  /** Fatter toward the normal's positive side (above 0) or its negative side: an egg, not an ellipse. */
  egg?: number;
  /**
   * Cuts the section flat at this share of its depth, a Kamm tail: on the normal's negative side
   * for a positive value, on its positive side for a negative one.
   */
  kamm?: number;
  /**
   * Carry the sections' orientation along the path instead of squaring each to `ref`. For a path
   * that turns through every direction, like a handlebar, where no one reference stays usable.
   */
  transport?: boolean;
  capStart?: boolean;
  capEnd?: boolean;
}

const sgnPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);

export function loft(given: readonly Station[], opts: LoftOptions = {}): BufferGeometry {
  // Two sections in the same place have no direction between them: keep the first of each run.
  const stations = given.filter((s, i) => i === 0 || s.p.distanceToSquared(given[i - 1].p) > 1e-9);
  const around = opts.around ?? 28;
  const e = 2 / (opts.exponent ?? 2);
  const egg = opts.egg ?? 0;
  const kamm = opts.kamm ?? 0;
  const ref = opts.ref ?? new Vector3(0, 0, 1);
  const count = stations.length;
  const ring = around + 1; // the seam is doubled, so a texture can wrap

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const T = new Vector3();
  const B = new Vector3();
  const N = new Vector3();
  const frames: { T: Vector3; N: Vector3; B: Vector3 }[] = [];

  let run = 0;
  for (let i = 0; i < count; i++) {
    const prev = stations[Math.max(0, i - 1)].p;
    const next = stations[Math.min(count - 1, i + 1)].p;
    T.subVectors(next, prev).normalize();
    if (opts.transport && i > 0) {
      const before = frames[i - 1].N;
      N.copy(before).addScaledVector(T, -before.dot(T)).normalize();
      B.crossVectors(T, N);
    } else {
      B.copy(ref).addScaledVector(T, -ref.dot(T)).normalize(); // the reference, squared to the path
      N.crossVectors(B, T);
    }
    frames.push({ T: T.clone(), N: N.clone(), B: B.clone() });
    if (i > 0) run += stations[i].p.distanceTo(stations[i - 1].p);

    const s = stations[i];
    for (let j = 0; j < ring; j++) {
      const th = (j / around) * Math.PI * 2;
      let u = sgnPow(Math.cos(th), e);
      const v = sgnPow(Math.sin(th), e) * (1 + egg * u);
      if (kamm > 0 && u < -kamm) u = -kamm;
      else if (kamm < 0 && u > -kamm) u = -kamm;
      const du = s.a * u + (s.shift ?? 0);
      const dv = s.b * v;
      positions.push(s.p.x + N.x * du + B.x * dv, s.p.y + N.y * du + B.y * dv, s.p.z + N.z * du + B.z * dv);
      uvs.push(j / around, run);
    }
  }

  for (let i = 0; i < count - 1; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * ring + j;
      const b = a + ring;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  // Flat ends, with their own vertices so their edge stays crisp.
  const cap = (at: number, flip: boolean) => {
    const s = stations[at];
    const f = frames[at];
    const centre = positions.length / 3;
    const shift = s.shift ?? 0;
    positions.push(s.p.x + f.N.x * shift, s.p.y + f.N.y * shift, s.p.z + f.N.z * shift);
    uvs.push(0.5, 0.5);
    const first = positions.length / 3;
    for (let j = 0; j < ring; j++) {
      const k = (at * ring + j) * 3;
      positions.push(positions[k], positions[k + 1], positions[k + 2]);
      uvs.push(0.5, 0.5);
    }
    for (let j = 0; j < around; j++) {
      if (flip) indices.push(centre, first + j, first + j + 1);
      else indices.push(centre, first + j + 1, first + j);
    }
  };
  if (opts.capStart) cap(0, false);
  if (opts.capEnd) cap(count - 1, true);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Close the seam: the doubled vertices share one normal.
  const normal = geometry.getAttribute('normal');
  const sum = new Vector3();
  for (let i = 0; i < count; i++) {
    const first = i * ring;
    const last = first + around;
    sum
      .set(normal.getX(first), normal.getY(first), normal.getZ(first))
      .add(new Vector3(normal.getX(last), normal.getY(last), normal.getZ(last)))
      .normalize();
    normal.setXYZ(first, sum.x, sum.y, sum.z);
    normal.setXYZ(last, sum.x, sum.y, sum.z);
  }
  return geometry;
}

/** Stations along a straight run, with size changing evenly from one end to the other. */
export function straight(
  from: Vector3,
  to: Vector3,
  start: { a: number; b: number; shift?: number },
  end: { a: number; b: number; shift?: number },
  steps = 6,
): Station[] {
  const out: Station[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push({
      p: from.clone().lerp(to, t),
      a: start.a + (end.a - start.a) * t,
      b: start.b + (end.b - start.b) * t,
      shift: (start.shift ?? 0) + ((end.shift ?? 0) - (start.shift ?? 0)) * t,
    });
  }
  return out;
}
