import {
  CanvasTexture,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
} from 'three';
import { RIM_EDGE_RADIUS_MM } from '../spec.ts';

/*
 * What is printed on the rim: its own depth, in millimetres, three times round, over a ring of
 * ruler ticks. No maker's name. It gives a deep black rim something to be read by, and it changes
 * with the depth, so the number on the wheel is always the number on the ruler.
 */

const FONT = '"Departure Mono", ui-monospace, monospace';
const TEXT_W = 2048;
const TEXT_H = 128;

const cache = new Map<number, CanvasTexture>();

function printed(depth: number, bandHeight: number): CanvasTexture {
  const key = Math.round(depth);
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = TEXT_W;
  canvas.height = TEXT_H;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#e6e8ea';
  c.strokeStyle = '#e6e8ea';

  // Ticks along the edge nearer the hub: every 5 degrees, longer every 30.
  for (let deg = 0; deg < 360; deg += 5) {
    const x = (deg / 360) * TEXT_W;
    const long = deg % 30 === 0;
    c.fillRect(x - (long ? 1.5 : 1), TEXT_H - (long ? 30 : 16), long ? 3 : 2, long ? 30 : 16);
  }

  // The depth, three times round. The band is far longer than this picture is wide, so the
  // letters are drawn narrow here and come out square on the rim.
  const around = 2 * Math.PI * (RIM_EDGE_RADIUS_MM - depth / 2);
  const squeeze = TEXT_W / TEXT_H / (around / bandHeight);
  c.font = `400 ${Math.round(TEXT_H * 0.62)}px ${FONT}`;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(((i + 0.5) / 3) * TEXT_W, TEXT_H * 0.4);
    c.scale(squeeze, 1);
    c.fillText(`${key} MM`, 0, 0);
    c.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 4;
  cache.set(key, texture);
  if (cache.size > 80) {
    const oldest = cache.keys().next().value as number;
    cache.get(oldest)?.dispose();
    cache.delete(oldest);
  }
  return texture;
}

const material = new MeshStandardMaterial({
  color: '#ffffff',
  roughness: 0.5,
  metalness: 0,
  transparent: true,
  opacity: 0.62,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
});
const materials = new Map<CanvasTexture, MeshStandardMaterial>();

/**
 * The printed band for one side of a rim. `side` is +1 for the drive side, -1 for the other.
 * `wall` gives the rim wall's half width at a radius, so the print lies on the rim's own surface.
 */
export function rimPrint(depth: number, side: 1 | -1, wall: (radius: number) => number): Mesh | null {
  if (depth < 28) return null; // too shallow a rim to print on
  const outer = RIM_EDGE_RADIUS_MM - Math.min(9, depth * 0.3) - 2;
  const inner = RIM_EDGE_RADIUS_MM - depth * 0.82;
  const points: Vector2[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const r = inner + ((outer - inner) * i) / steps;
    points.push(new Vector2(r, side * (wall(r) + 0.12)));
  }
  if (side > 0) points.reverse(); // keep the band's face outward
  const geometry = new LatheGeometry(points, 128);
  geometry.rotateX(Math.PI / 2);
  if (side > 0) {
    // seen from the drive side the lathe runs anticlockwise and hub-first: turn the print round
    // so it reads left to right with its tops toward the tyre, as on the other side
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), 1 - uv.getY(i));
  }
  const texture = printed(depth, outer - inner);
  let m = materials.get(texture);
  if (!m) {
    m = material.clone();
    m.map = texture;
    materials.set(texture, m);
  }
  const mesh = new Mesh(geometry, m);
  mesh.name = 'rim print';
  mesh.renderOrder = 1;
  return mesh;
}
