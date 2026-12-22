/*
 * The shape of a wheel in a photo.
 *
 * A wheel seen from anywhere but square-on is an ellipse. Its long axis is the wheel's true
 * diameter, whichever way the camera stood; its short axis says how far off square that was, and
 * its direction says which way. A camera off to one side squeezes the wheel sideways. A bike
 * leaning on a wall, or a camera held high, squeezes it in height. Most real photos have some of
 * each, so the short axis points at a slant.
 *
 * "Round space" is the photo with that squeeze taken out along the short axis: there the wheel's
 * rings are circles, measured in pixels of the long axis.
 */

export interface Shape {
  /** The ellipse's short axis over its long axis: 1 for a wheel seen square-on. */
  q: number;
  /** Which way the short axis points in the photo, in radians: 0 is across, a quarter turn is up and down. */
  phi: number;
}

export const ROUND: Shape = { q: 1, phi: 0 };

/** A 2 by 2 matrix: `[x', y'] = [a x + b y, c x + d y]`. */
export interface Matrix2 {
  a: number;
  b: number;
  c: number;
  d: number;
}

/** Takes an offset in the photo to round space. */
export function toRound(s: Shape): Matrix2 {
  const c = Math.cos(s.phi);
  const n = Math.sin(s.phi);
  const k = 1 / s.q - 1;
  return { a: 1 + k * c * c, b: k * c * n, c: k * c * n, d: 1 + k * n * n };
}

/** Takes an offset in round space back to the photo. */
export function toPhoto(s: Shape): Matrix2 {
  const c = Math.cos(s.phi);
  const n = Math.sin(s.phi);
  const k = s.q - 1;
  return { a: 1 + k * c * c, b: k * c * n, c: k * c * n, d: 1 + k * n * n };
}

/**
 * The shape behind any matrix that takes photo offsets to a space where the wheel is round. A
 * turn or an overall scale in that matrix changes nothing: only the squeeze is kept.
 */
export function shapeOf(m: Matrix2): Shape {
  // the squeeze lives in M-transpose times M, which is symmetric
  const n11 = m.a * m.a + m.c * m.c;
  const n12 = m.a * m.b + m.c * m.d;
  const n22 = m.b * m.b + m.d * m.d;
  const half = (n11 + n22) / 2;
  const root = Math.sqrt(Math.max(0, ((n11 - n22) / 2) ** 2 + n12 * n12));
  const big = half + root;
  const small = Math.max(1e-12, half - root);
  const q = Math.sqrt(small / big);
  if (root < 1e-12) return { q: 1, phi: 0 };
  // the direction stretched most is the ellipse's short axis
  let phi = Math.abs(n12) > 1e-12 ? Math.atan2(big - n11, n12) : n11 >= n22 ? 0 : Math.PI / 2;
  if (phi > Math.PI / 2) phi -= Math.PI;
  if (phi <= -Math.PI / 2) phi += Math.PI;
  return { q, phi };
}

/**
 * A shape put right. Measured in a shape's own round space, a ring that should be a circle still
 * shows as a slight ellipse: `eps` longer than round along the direction `psi`, and as much
 * shorter across it. This returns the shape that takes that out as well.
 */
export function corrected(s: Shape, eps: number, psi: number): Shape {
  const c = Math.cos(psi);
  const n = Math.sin(psi);
  const along = 1 / (1 + eps);
  const across = 1 / (1 - eps);
  // the fix, in round space: shrink along psi, stretch across it
  const f = {
    a: along * c * c + across * n * n,
    b: (along - across) * c * n,
    c: (along - across) * c * n,
    d: along * n * n + across * c * c,
  };
  const r = toRound(s);
  return shapeOf({
    a: f.a * r.a + f.b * r.c,
    b: f.a * r.b + f.b * r.d,
    c: f.c * r.a + f.d * r.c,
    d: f.c * r.b + f.d * r.d,
  });
}

/** How far from square-on the camera stood to this wheel, in degrees. */
export function tiltDeg(s: Shape): number {
  return (Math.acos(Math.min(1, Math.max(0, s.q))) * 180) / Math.PI;
}

/**
 * How much shorter than life a length along a given direction is drawn, for anything lying in
 * the wheel's own plane, such as the line from one hub to the other. 1 along the long axis, `q`
 * along the short one.
 */
export function shortening(s: Shape, dx: number, dy: number): number {
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return 1;
  const m = toRound(s);
  return len / Math.hypot(m.a * dx + m.b * dy, m.c * dx + m.d * dy);
}
