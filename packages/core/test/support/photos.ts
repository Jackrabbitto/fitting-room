/*
 * Generated test photos: the sample bike in front of four backdrops, squeezed the way an
 * off-square camera squeezes a wheel, then roughed up with a vignette, sensor noise and JPEG
 * compression. Each comes with the truth it was drawn from.
 *
 * These stand in for real photos until the founder's twelve arrive (milestone M1). They are
 * easier than real photos: no glare, no cast shadows, no clutter in front of the wheels.
 */
import { createCanvas, loadImage, type SKRSContext2D } from '@napi-rs/canvas';
import { drawSampleBike, type SampleContext } from '@fitting-room/sample-bike';
import { gaussian, prng } from './prng.ts';

export type Backdrop = 'studio' | 'garage' | 'brick' | 'dark';

export interface PhotoSpec {
  name: string;
  backdrop: Backdrop;
  /** Sideways squeeze: 0.975 draws the bike 2.5% narrower, as from a camera off to one side. */
  squeezeX?: number;
  /** Squeeze in height: 0.955 draws the bike 4.5% shorter, as from a tilted camera. */
  squeezeY?: number;
  /**
   * A squeeze at a slant, as real photos have: the bike is drawn `q` times as long along a
   * direction `phiDeg` from across, and life size across that. Used in place of the two above.
   */
  slant?: { q: number; phiDeg: number };
  /** For the dark backdrop: how bright the wall is, 0 to 255. Default 75; the black tyre is 23. */
  wallLevel?: number;
  /** Rim depths drawn, in millimetres. Default 45 and 45. */
  rimDepthMm?: { rear: number; front: number };
  /** Darkening toward the corners, 0 to 1. */
  vignette?: number;
  /** Standard deviation of the sensor noise, in brightness levels out of 255. */
  noise?: number;
  /** JPEG quality, 1 to 100. Left out: no compression. */
  jpeg?: number;
  seed?: number;
}

export interface TruthWheel {
  cx: number;
  cy: number;
  ro: number;
  ri0: number;
  rt: number;
}

export interface TestPhoto {
  spec: PhotoSpec;
  W: number;
  H: number;
  rgba: Uint8ClampedArray;
  truth: {
    rear: TruthWheel;
    front: TruthWheel;
    /** Width over height of the drawn wheels. */
    sx: number;
    /** The drawn wheels' shape: short axis over long, and which way the short axis points, in radians. */
    shape: { q: number; phi: number };
    /** What the radii above must be multiplied by to give pixels along the wheels' long axis. */
    longOverTall: number;
    wheelbaseMm: number;
    rearDepthMm: number;
    frontDepthMm: number;
    /** Distance between the hubs in the photo, in pixels. */
    hubGapPx: number;
  };
}

export const PHOTO_W = 1600;
export const PHOTO_H = 1000;

/** The six photos every finder check runs on. */
export const SIX_PHOTOS: readonly PhotoSpec[] = [
  { name: 'studio wall, square-on', backdrop: 'studio' },
  { name: 'garage door', backdrop: 'garage', vignette: 0.25, noise: 3, jpeg: 80, seed: 11 },
  {
    name: 'brick wall, 2.5% narrow',
    backdrop: 'brick',
    squeezeX: 0.975,
    noise: 4,
    jpeg: 75,
    seed: 23,
  },
  {
    name: 'dark wall',
    backdrop: 'dark',
    wallLevel: 75,
    vignette: 0.3,
    noise: 4,
    jpeg: 80,
    seed: 37,
  },
  {
    name: 'garage door, 6% narrow',
    backdrop: 'garage',
    squeezeX: 0.94,
    vignette: 0.2,
    noise: 3,
    jpeg: 80,
    seed: 41,
  },
  {
    name: 'brick wall, 4.5% short',
    backdrop: 'brick',
    squeezeY: 0.955,
    noise: 3,
    jpeg: 85,
    seed: 53,
  },
];

function paintBackdrop(
  ctx: SKRSContext2D,
  W: number,
  H: number,
  kind: Backdrop,
  ground: number,
  rand: () => number,
  wallLevel = 75,
) {
  const floorTo = (top: string, bottom: string) => {
    const floor = ctx.createLinearGradient(0, ground, 0, H);
    floor.addColorStop(0, top);
    floor.addColorStop(1, bottom);
    ctx.fillStyle = floor;
    ctx.fillRect(0, ground, W, H - ground);
  };
  if (kind === 'studio') {
    const wall = ctx.createLinearGradient(0, 0, 0, ground);
    wall.addColorStop(0, '#e2e4de');
    wall.addColorStop(1, '#ced2cb');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, ground);
    floorTo('#b3b8b0', '#a3a8a0');
  } else if (kind === 'garage') {
    // A sectional door: pale panels, a dark seam between each, shallow ribs across every panel.
    ctx.fillStyle = '#d7d4cb';
    ctx.fillRect(0, 0, W, ground);
    const panel = ground / 5;
    for (let p = 0; p < 5; p++) {
      const y = p * panel;
      const shade = ctx.createLinearGradient(0, y, 0, y + panel);
      shade.addColorStop(0, 'rgba(255,255,255,.10)');
      shade.addColorStop(1, 'rgba(0,0,0,.07)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, y, W, panel);
      ctx.fillStyle = 'rgba(40,40,36,.20)';
      for (let r = 1; r < 4; r++) ctx.fillRect(0, y + (r * panel) / 4, W, 1.5);
      ctx.fillStyle = 'rgba(30,30,28,.62)';
      ctx.fillRect(0, y + panel - 3, W, 3);
    }
    floorTo('#8f8f8a', '#7d7d78');
  } else if (kind === 'brick') {
    // Running bond: every other course is shifted by half a brick, and no two bricks match.
    ctx.fillStyle = '#b9b2a6'; // mortar
    ctx.fillRect(0, 0, W, ground);
    const bw = 181;
    const bh = 55;
    const gap = 8;
    for (let row = 0, y = ground - bh; y > -bh; row++, y -= bh + gap) {
      for (let x = row % 2 ? -bw / 2 : 0; x < W; x += bw + gap) {
        const v = rand();
        const r = Math.round(150 + v * 34);
        const g = Math.round(74 + v * 22);
        const b = Math.round(58 + v * 16);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, bw, bh);
      }
    }
    floorTo('#9a968e', '#86827a');
  } else {
    // A dark wall, where a black tyre barely stands out.
    const grey = (level: number) => {
      const v = Math.round(level);
      return `rgb(${v - 3},${v + 1},${v + 6})`; // a cool grey
    };
    const wall = ctx.createLinearGradient(0, 0, 0, ground);
    wall.addColorStop(0, grey(wallLevel));
    wall.addColorStop(1, grey(wallLevel - 8));
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, ground);
    floorTo(grey(wallLevel + 14), grey(wallLevel + 4));
  }
}

/** Draws one photo and returns its pixels with the truth they were drawn from. */
export async function makePhoto(spec: PhotoSpec, W = PHOTO_W, H = PHOTO_H): Promise<TestPhoto> {
  const kx = spec.squeezeX ?? 1;
  const ky = spec.squeezeY ?? 1;
  const rand = prng(spec.seed ?? 1);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');

  // The bike is squeezed about the middle of the picture; the backdrop is not.
  // As a matrix: [x', y'] = [a x + b y, c x + d y] about the middle.
  let m = { a: kx, b: 0, c: 0, d: ky };
  let shape = kx <= ky ? { q: kx / ky, phi: 0 } : { q: ky / kx, phi: Math.PI / 2 };
  if (spec.slant) {
    const phi = (spec.slant.phiDeg * Math.PI) / 180;
    const c = Math.cos(phi);
    const n = Math.sin(phi);
    const k = spec.slant.q - 1;
    m = { a: 1 + k * c * c, b: k * c * n, c: k * c * n, d: 1 + k * n * n };
    shape = { q: spec.slant.q, phi };
  }
  const mapX = (x: number, y: number) => W / 2 + m.a * (x - W / 2) + m.b * (y - H / 2);
  const mapY = (x: number, y: number) => H / 2 + m.c * (x - W / 2) + m.d * (y - H / 2);
  paintBackdrop(ctx, W, H, spec.backdrop, mapY(W / 2, H * 0.865), rand, spec.wallLevel);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.transform(m.a, m.c, m.b, m.d, 0, 0);
  ctx.translate(-W / 2, -H / 2);
  const drawn = drawSampleBike(ctx as unknown as SampleContext, W, H, {
    backdrop: false,
    rimDepthMm: spec.rimDepthMm,
  });
  ctx.restore();

  const image = ctx.getImageData(0, 0, W, H);
  const px = image.data;
  if (spec.vignette || spec.noise) {
    const v = spec.vignette ?? 0;
    const sd = spec.noise ?? 0;
    const far = (W / 2) * (W / 2) + (H / 2) * (H / 2);
    for (let y = 0, i = 0; y < H; y++) {
      for (let x = 0; x < W; x++, i += 4) {
        const dx = x - W / 2;
        const dy = y - H / 2;
        const dim = 1 - (v * (dx * dx + dy * dy)) / far;
        for (let c = 0; c < 3; c++) px[i + c] = px[i + c] * dim + (sd ? gaussian(rand) * sd : 0);
      }
    }
  }

  let rgba = new Uint8ClampedArray(px);
  if (spec.jpeg) {
    ctx.putImageData(image, 0, 0);
    const decoded = await loadImage(canvas.toBuffer('image/jpeg', spec.jpeg));
    const again = createCanvas(W, H);
    const actx = again.getContext('2d');
    actx.drawImage(decoded, 0, 0);
    rgba = new Uint8ClampedArray(actx.getImageData(0, 0, W, H).data);
  }

  // Radii are measured vertically, as the first finder reads them. A slanted wheel has no
  // upright radius to speak of: its radii are given along its long axis, which is life size.
  const tall = spec.slant ? 1 : ky;
  const wheel = (w: { cx: number; cy: number; ro: number; ri0: number; rt: number }) => ({
    cx: mapX(w.cx, w.cy),
    cy: mapY(w.cx, w.cy),
    ro: w.ro * tall,
    ri0: w.ri0 * tall,
    rt: w.rt * tall,
  });
  const rear = wheel(drawn.rear);
  const front = wheel(drawn.front);
  return {
    spec,
    W,
    H,
    rgba,
    truth: {
      rear,
      front,
      sx: kx / ky,
      shape,
      longOverTall: spec.slant ? 1 : Math.max(kx, ky) / ky,
      wheelbaseMm: drawn.truth.wheelbaseMm,
      rearDepthMm: drawn.truth.rearDepthMm,
      frontDepthMm: drawn.truth.frontDepthMm,
      hubGapPx: Math.hypot(front.cx - rear.cx, front.cy - rear.cy),
    },
  };
}
