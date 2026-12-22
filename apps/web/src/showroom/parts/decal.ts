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
 * What is printed on the rim. With no wheelset named: the rim's own depth, in millimetres, three
 * times round, over a ring of ruler ticks, so the number on the wheel is always the number on the
 * ruler. With one named: its maker and model, set in this app's own lettering. A maker's logo is
 * never drawn: that artwork is theirs.
 */

const FONT = '"Departure Mono", ui-monospace, monospace';
const TEXT_W = 2048;
const TEXT_H = 128;

/** What a rim carries on its side. */
export interface RimPrint {
  /** The words, in our own lettering: the rim's depth, or a wheelset's name. Never a maker's artwork. */
  text: string;
  /** How many times round the rim the words appear. */
  repeats: number;
  /** A ring of ruler ticks along the edge nearer the hub. */
  ticks: boolean;
  /** Pale lettering on the rim, or dark. */
  ink: 'light' | 'dark';
}

/** The print of a rim with no name: its own depth, three times round, over ruler ticks. */
export const depthPrint = (depth: number): RimPrint => ({
  text: `${Math.round(depth)} MM`,
  repeats: 3,
  ticks: true,
  ink: 'light',
});

const cache = new Map<string, CanvasTexture>();

function printed(print: RimPrint, depth: number, bandHeight: number): CanvasTexture {
  const key = `${print.text}|${print.repeats}|${print.ticks}|${print.ink}|${Math.round(depth)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = TEXT_W;
  canvas.height = TEXT_H;
  const c = canvas.getContext('2d')!;
  c.fillStyle = print.ink === 'dark' ? '#0b0c0d' : '#e6e8ea';

  if (print.ticks) {
    // every 5 degrees, longer every 30
    for (let deg = 0; deg < 360; deg += 5) {
      const x = (deg / 360) * TEXT_W;
      const long = deg % 30 === 0;
      c.fillRect(x - (long ? 1.5 : 1), TEXT_H - (long ? 30 : 16), long ? 3 : 2, long ? 30 : 16);
    }
  }

  // The band is far longer than this picture is wide, so the letters are drawn narrow here and
  // come out square on the rim.
  const around = 2 * Math.PI * (RIM_EDGE_RADIUS_MM - depth / 2);
  const squeeze = TEXT_W / TEXT_H / (around / bandHeight);
  const size = Math.round(TEXT_H * (print.ticks ? 0.62 : 0.78));
  c.font = `400 ${size}px ${FONT}`;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  // long words are narrowed further rather than run into the next repeat
  const room = (TEXT_W / print.repeats) * 0.86;
  const natural = c.measureText(print.text).width * squeeze;
  const fit = Math.min(1, room / natural);
  for (let i = 0; i < print.repeats; i++) {
    c.save();
    c.translate(((i + 0.5) / print.repeats) * TEXT_W, TEXT_H * (print.ticks ? 0.4 : 0.5));
    c.scale(squeeze * fit, fit);
    c.fillText(print.text, 0, 0);
    c.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 4;
  cache.set(key, texture);
  if (cache.size > 80) {
    const oldest = cache.keys().next().value as string;
    cache.get(oldest)?.dispose();
    cache.delete(oldest);
    materials.delete(oldest);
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
const materials = new Map<string, MeshStandardMaterial>();

/**
 * The printed band for one side of a rim. `side` is +1 for the drive side, -1 for the other.
 * `wall` gives the rim wall's half width at a radius, so the print lies on the rim's own surface.
 */
export function rimPrint(
  depth: number,
  side: 1 | -1,
  wall: (radius: number) => number,
  print: RimPrint,
): Mesh | null {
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
  const texture = printed(print, depth, outer - inner);
  const key = `${print.text}|${print.repeats}|${print.ticks}|${print.ink}|${Math.round(depth)}`;
  let m = materials.get(key);
  if (!m) {
    m = material.clone();
    m.map = texture;
    m.opacity = print.ink === 'dark' ? 0.8 : 0.62;
    materials.set(key, m);
  }
  const mesh = new Mesh(geometry, m);
  mesh.name = 'rim print';
  mesh.renderOrder = 1;
  return mesh;
}
