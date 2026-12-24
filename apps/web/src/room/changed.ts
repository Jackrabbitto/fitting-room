/*
 * A wheel is laid over the photo as a picture of its own, and only what it changes there is kept of that, so
 * that one wheel's picture never covers another's wheel.
 */

/**
 * How far round what has changed the rest stays, in pixels. The two are drawn smaller than they are, and a
 * pixel of the screen takes in a few of theirs: where the picture ended right beside an old spoke that it
 * covers, the spoke would shine through.
 */
const ROUND = 6;

/** Makes see-through whatever of a picture is as it was in the photo, but for a little round what is not. */
export function onlyChanged(px: Uint8ClampedArray, was: Uint8ClampedArray, w: number, h: number) {
  const near = new Uint8Array(w * h);
  for (let i = 0, o = 0; i < near.length; i++, o += 4)
    if (px[o] !== was[o] || px[o + 1] !== was[o + 1] || px[o + 2] !== was[o + 2]) near[i] = 1;
  /** Has every mark along a line reach so far to either side of it. */
  const grow = (from: number, step: number, many: number) => {
    let last = -Infinity;
    for (let n = 0, i = from; n < many; n++, i += step)
      if (near[i] === 1) last = n;
      else if (n - last <= ROUND) near[i] = 2;
    last = Infinity;
    for (let n = many - 1, i = from + n * step; n >= 0; n--, i -= step)
      if (near[i] === 1) last = n;
      else if (last - n <= ROUND) near[i] = 2;
  };
  for (let y = 0; y < h; y++) grow(y * w, 1, w);
  for (let i = 0; i < near.length; i++) if (near[i]) near[i] = 1;
  for (let x = 0; x < w; x++) grow(x, w, h);
  for (let i = 0; i < near.length; i++) if (!near[i]) px[i * 4 + 3] = 0;
}
