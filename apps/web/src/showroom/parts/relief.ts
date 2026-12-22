import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Texture,
} from 'three';
import type { FrameSkeleton } from '@fitting-room/core';

/*
 * A 3D bike made from one photo. A maker's side-on photo gives the bike's outline and its paint
 * exactly; this gives that outline thickness, so it can be turned.
 *
 * Seen from the side it is the photo. Its thickness is not measured, it is reasoned: a tube is
 * about as wide across the bike as it is tall in the picture, up to a limit; and where the bike
 * reaches into a wheel it parts into two, one each side of the tyre, as a fork and stays do.
 * Millimetres about the bottom bracket, like every other part.
 */

export interface SkinPlace {
  /** Pixels per millimetre across the photo, and how much flatter than round its wheels are. */
  pxPerMm: number;
  squash: number;
  /** The photo's wheel centres, in its pixels. */
  rear: { cx: number; cy: number };
  front: { cx: number; cy: number };
}

/** The widest half-thickness given to anything, in millimetres. */
const HALF_MOST = 21;
/** How far each side of a wheel's centre plane a fork blade or stay sits: at the tyre, and at each hub. */
const SIDE_AT_TYRE = 24;
const SIDE_AT_HUB = { rear: 64, front: 49 };
/** A blade or stay is thinner than a main tube. */
const BLADE_HALF = 8;
/** How far beyond the tyre the bike starts to part. */
const PART_OVER = 55;

const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** How far every cell of a mask is from the mask's edge, in cells: a two-pass chamfer. */
export function depthIn(mask: Uint8Array, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h);
  const far = 1e6;
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? far : 0;
  const pass = (x0: number, x1: number, dx: number, y0: number, y1: number, dy: number) => {
    for (let y = y0; y !== y1; y += dy) {
      for (let x = x0; x !== x1; x += dx) {
        const i = y * w + x;
        if (!d[i]) continue;
        let best = d[i];
        const px = x - dx;
        const py = y - dy;
        if (px >= 0 && px < w) best = Math.min(best, d[i - dx] + 1);
        else best = Math.min(best, 1);
        if (py >= 0 && py < h) {
          best = Math.min(best, d[i - dy * w] + 1);
          if (px >= 0 && px < w) best = Math.min(best, d[i - dy * w - dx] + 1.4142);
          const qx = x + dx;
          if (qx >= 0 && qx < w) best = Math.min(best, d[i - dy * w + dx] + 1.4142);
        } else best = Math.min(best, 1);
        d[i] = best;
      }
    }
  };
  pass(0, w, 1, 0, h, 1);
  pass(w - 1, -1, -1, h - 1, -1, -1);
  return d;
}

/**
 * The bike's skin as a solid. `pixels` is the skin photo's alpha on a grid `step` photo pixels
 * apart; the returned shape is in millimetres about the bottom bracket.
 */
export function reliefGeometry(
  alpha: Uint8Array,
  cols: number,
  rows: number,
  step: number,
  size: { width: number; height: number },
  place: SkinPlace,
  s: FrameSkeleton,
  tyreRadiusMm: number,
): BufferGeometry {
  const mask = new Uint8Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) mask[i] = alpha[i] > 100 ? 1 : 0;
  const mmPerCell = step / place.pxPerMm;
  // Thickness from how far inside the outline a cell is, then smoothed: a surface that swells
  // evenly takes the light evenly.
  const raw = depthIn(mask, cols, rows);
  const swell = new Float32Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) swell[i] = Math.min(HALF_MOST, 3.4 * Math.sqrt(raw[i] * mmPerCell));
  const depth = new Float32Array(cols * rows);
  for (let pass = 0; pass < 2; pass++) {
    const from = pass === 0 ? swell : depth.slice();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let sum = 0;
        let count = 0;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
            sum += from[rr * cols + cc];
            count++;
          }
        }
        // never thicker than the unsmoothed answer at the outline itself, which is nothing
        depth[r * cols + c] = mask[r * cols + c] ? sum / count : 0;
      }
    }
  }

  // where a grid point is, in millimetres about the bottom bracket
  const xOf = (c: number) => s.rearAxle.x + (c * step - place.rear.cx) / place.pxPerMm;
  const yOf = (r: number) => s.rearAxle.y - (r * step - place.rear.cy) / (place.pxPerMm * place.squash);
  const frontX = s.rearAxle.x + (place.front.cx - place.rear.cx) / place.pxPerMm;
  const frontY = s.rearAxle.y - (place.front.cy - place.rear.cy) / (place.pxPerMm * place.squash);
  const wheels = [
    { x: s.rearAxle.x, y: s.rearAxle.y, hub: SIDE_AT_HUB.rear },
    { x: frontX, y: frontY, hub: SIDE_AT_HUB.front },
  ];

  // a cell is drawn if it or a neighbour is in the mask: the photo's own edge then trims it
  const drawn = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let any = 0;
      for (let dr = -1; dr <= 1 && !any; dr++) {
        for (let dc = -1; dc <= 1 && !any; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && mask[rr * cols + cc]) any = 1;
        }
      }
      drawn[r * cols + c] = any;
    }
  }

  const index = new Int32Array(cols * rows).fill(-1);
  const half: number[] = []; // per vertex: half-thickness, and how far to each side it sits
  const side: number[] = [];
  const xy: number[] = [];
  const uv: number[] = [];
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (!drawn[i]) continue;
      const x = xOf(c);
      const y = yOf(r);
      let w = depth[i];
      let apart = 0;
      for (const wheel of wheels) {
        const from = Math.hypot(x - wheel.x, y - wheel.y);
        const parting = smooth((tyreRadiusMm + PART_OVER - from) / PART_OVER);
        if (parting <= 0) continue;
        const along = Math.min(1, from / tyreRadiusMm);
        apart = Math.max(apart, parting * (wheel.hub + (SIDE_AT_TYRE - wheel.hub) * along));
        w = w + (Math.min(w, BLADE_HALF) - w) * parting;
      }
      index[i] = n++;
      half.push(w);
      side.push(apart);
      xy.push(x, y);
      uv.push((c * step) / size.width, 1 - (r * step) / size.height);
    }
  }

  // Four sheets: the two outer faces, and the two inner faces where the bike has parted.
  const positions = new Float32Array(n * 4 * 3);
  const uvs = new Float32Array(n * 4 * 2);
  for (let v = 0; v < n; v++) {
    const outer = side[v] + half[v];
    const inner = Math.max(0, side[v] - half[v]);
    const zs = [outer, -outer, inner, -inner];
    for (let k = 0; k < 4; k++) {
      const o = (k * n + v) * 3;
      positions[o] = xy[v * 2];
      positions[o + 1] = xy[v * 2 + 1];
      positions[o + 2] = zs[k];
      uvs[(k * n + v) * 2] = uv[v * 2];
      uvs[(k * n + v) * 2 + 1] = uv[v * 2 + 1];
    }
  }
  const tris: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = index[r * cols + c];
      const b = index[r * cols + c + 1];
      const d = index[(r + 1) * cols + c];
      const e = index[(r + 1) * cols + c + 1];
      if (a < 0 || b < 0 || d < 0 || e < 0) continue;
      tris.push(a, d, b, b, d, e); // outer, toward the drive side
      tris.push(n + a, n + b, n + d, n + b, n + e, n + d); // outer, the other side
      const open = Math.max(side[a] - half[a], side[b] - half[b], side[d] - half[d], side[e] - half[e]) > 0.5;
      if (open) {
        tris.push(2 * n + a, 2 * n + b, 2 * n + d, 2 * n + b, 2 * n + e, 2 * n + d);
        tris.push(3 * n + a, 3 * n + d, 3 * n + b, 3 * n + b, 3 * n + d, 3 * n + e);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(tris);
  geometry.computeVertexNormals();
  return geometry;
}

/** The skin photo as a mesh: its outline made solid, wearing the photo. */
export function buildRelief(
  image: HTMLImageElement,
  place: SkinPlace,
  s: FrameSkeleton,
  tyreRadiusMm: number,
  step = 4,
): Mesh {
  const cols = Math.floor(image.naturalWidth / step) + 1;
  const rows = Math.floor(image.naturalHeight / step) + 1;
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(image, 0, 0, cols, rows);
  const data = c.getImageData(0, 0, cols, rows).data;
  const alpha = new Uint8Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) alpha[i] = data[i * 4 + 3];
  const geometry = reliefGeometry(
    alpha,
    cols,
    rows,
    step,
    { width: image.naturalWidth, height: image.naturalHeight },
    place,
    s,
    tyreRadiusMm,
  );
  const map = new Texture(image);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;
  // The photo already carries the studio's light. It is shown mostly as it was shot, with a
  // little of the showroom's own light on top so that its thickness reads when it is turned.
  const material = new MeshStandardMaterial({
    map,
    color: '#5c5c5c',
    emissive: '#ffffff',
    emissiveMap: map,
    emissiveIntensity: 0.62,
    alphaTest: 0.5,
    side: DoubleSide,
    roughness: 0.42,
    metalness: 0,
    envMapIntensity: 0.6,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'photo skin';
  return mesh;
}
