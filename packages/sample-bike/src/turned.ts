/*
 * A flat drawing of a bike, seen from round to one side: what a camera would show if the drawing
 * stood up in front of it. The end nearer the camera is drawn bigger, and circles become ellipses.
 */

export interface Flat {
  px: ArrayLike<number>;
  W: number;
  H: number;
}

export interface Turn {
  /** How far round the camera stands, in degrees: 0 is square-on. Turned this way the right end is nearer. */
  yawDeg: number;
  /** How far off it stands, as a share of the drawing's width. */
  distance: number;
  /** The size of the picture it makes, and how much bigger or smaller than the drawing it shows things. */
  W: number;
  H: number;
  zoom: number;
  /** Where the drawing's middle comes in the picture. The picture's middle, unless told otherwise. */
  at?: readonly [number, number];
}

export interface Turned {
  px: Uint8ClampedArray;
  W: number;
  H: number;
  /** Where a point of the drawing comes in the picture. */
  toPhoto: (x: number, y: number) => [number, number];
}

export function turned(flat: Flat, turn: Turn): Turned {
  const { W, H, zoom } = turn;
  const [ox, oy] = turn.at ?? [W / 2, H / 2];
  const yaw = (turn.yawDeg * Math.PI) / 180;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const D = turn.distance * flat.W;
  const f = zoom * D;
  const toPhoto = (x: number, y: number): [number, number] => {
    const X = x - flat.W / 2;
    const Y = y - flat.H / 2;
    const z = D - X * s;
    return [ox + (f * X * c) / z, oy + (f * Y) / z];
  };
  const px = new Uint8ClampedArray(W * H * 4);
  const finer = 3;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const sum = [0, 0, 0];
      for (let b = 0; b < finer; b++) {
        for (let a = 0; a < finer; a++) {
          const u = i + (a + 0.5) / finer - ox;
          const v = j + (b + 0.5) / finer - oy;
          const X = (u * D) / (f * c + u * s);
          const z = D - X * s;
          const x = Math.min(flat.W - 1, Math.max(0, Math.floor(X + flat.W / 2)));
          const y = Math.min(flat.H - 1, Math.max(0, Math.floor((v * z) / f + flat.H / 2)));
          for (let k = 0; k < 3; k++) sum[k] += flat.px[(y * flat.W + x) * 4 + k];
        }
      }
      const o = (j * W + i) * 4;
      for (let k = 0; k < 3; k++) px[o + k] = sum[k] / finer ** 2;
      px[o + 3] = 255;
    }
  }
  return { px, W, H, toPhoto };
}
