import {
  CanvasTexture,
  Color,
  DataTexture,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import type { FinishId, SaddleId, TapeId } from './spec.ts';

/*
 * What the bike is made of. Colours come from Bonk's palette: the paper and ink of the site, the
 * blue, pink and green of the logo's light, and its chrome.
 */

export const FINISHES: Record<FinishId, { label: string; swatch: string }> = {
  paper: { label: 'Paper', swatch: '#f1ede4' },
  graphite: { label: 'Graphite', swatch: '#2a2d31' },
  chrome: { label: 'Chrome', swatch: '#c3c8d2' },
  blue: { label: 'Bonk blue', swatch: '#1a22f0' },
  pink: { label: 'Pink', swatch: '#c80cfb' },
  green: { label: 'Green', swatch: '#46e463' },
};

export const TAPES: Record<TapeId, { label: string; swatch: string }> = {
  black: { label: 'Black', swatch: '#1c1c1e' },
  paper: { label: 'Paper', swatch: '#f1ede4' },
  blue: { label: 'Bonk blue', swatch: '#1a22f0' },
  pink: { label: 'Pink', swatch: '#c80cfb' },
  green: { label: 'Green', swatch: '#46e463' },
  tan: { label: 'Tan', swatch: '#b48a5c' },
};

export const SADDLES: Record<SaddleId, { label: string; swatch: string }> = {
  black: { label: 'Black', swatch: '#1c1c1e' },
  paper: { label: 'Paper', swatch: '#f1ede4' },
  tan: { label: 'Tan', swatch: '#b48a5c' },
};

const PAINT: Record<
  FinishId,
  { color: string; metalness: number; roughness: number; clearcoat: number; env: number }
> = {
  paper: { color: '#efebe1', metalness: 0, roughness: 0.42, clearcoat: 1, env: 1 },
  graphite: { color: '#1c1e21', metalness: 0.55, roughness: 0.42, clearcoat: 1, env: 1.1 },
  chrome: { color: '#ffffff', metalness: 1, roughness: 0.04, clearcoat: 0, env: 1.15 },
  blue: { color: '#0810d8', metalness: 0.3, roughness: 0.4, clearcoat: 1, env: 1.1 },
  pink: { color: '#b408e6', metalness: 0.3, roughness: 0.4, clearcoat: 1, env: 1.1 },
  green: { color: '#2fd24f', metalness: 0.25, roughness: 0.42, clearcoat: 1, env: 1 },
};

/** A carbon weave, faint: light and dark tows crossing, as a roughness and bump pattern. */
function weave(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#808080';
  c.fillRect(0, 0, size, size);
  const tow = size / 8;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const over = (x + y * 2) % 4 < 2; // a 2 by 2 twill
      c.fillStyle = over ? '#9a9a9a' : '#666666';
      c.fillRect(x * tow + 0.5, y * tow + 0.5, tow - 1, tow - 1);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/**
 * A strip of colour across a tyre's section: black tread in the middle, sidewalls either side.
 * Wrapped along the tyre's profile, so one tiny texture colours the whole tyre.
 */
function tyreBand(sidewall: string): DataTexture {
  const n = 64;
  const data = new Uint8Array(n * 4);
  const wall = new Color(sidewall);
  const tread = new Color('#1e1e20');
  for (let i = 0; i < n; i++) {
    const t = Math.abs(i / (n - 1) - 0.5) * 2; // 0 at the crown, 1 at the beads
    const mix = Math.min(1, Math.max(0, (t - 0.52) / 0.06));
    const c = tread.clone().lerp(wall, mix);
    data.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], i * 4);
  }
  // Colours above are linear; store them as such.
  const texture = new DataTexture(data, 1, n, RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

export interface Materials {
  paint: MeshPhysicalMaterial;
  carbon: MeshPhysicalMaterial;
  rubber: MeshStandardMaterial;
  tyre: MeshStandardMaterial;
  alloy: MeshStandardMaterial;
  steel: MeshStandardMaterial;
  tape: MeshStandardMaterial;
  saddle: MeshStandardMaterial;
  bottle: MeshPhysicalMaterial;
  setFinish(id: FinishId): void;
  setTape(id: TapeId): void;
  setSaddle(id: SaddleId): void;
  setSidewall(kind: 'black' | 'tan'): void;
  dispose(): void;
}

export function makeMaterials(): Materials {
  const twill = weave();
  twill.repeat.set(14, 14);
  const bands = { black: tyreBand('#242426'), tan: tyreBand('#b08350') };

  const paint = new MeshPhysicalMaterial({ clearcoatRoughness: 0.05 });
  const carbon = new MeshPhysicalMaterial({
    color: '#191b1e',
    metalness: 0.2,
    roughness: 0.42,
    roughnessMap: twill,
    bumpMap: twill,
    bumpScale: 0.35,
    clearcoat: 0.8,
    clearcoatRoughness: 0.2,
  });
  const rubber = new MeshStandardMaterial({ color: '#1b1c1e', roughness: 0.72, metalness: 0 });
  const tyre = new MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0,
    map: bands.black,
  });
  const alloy = new MeshStandardMaterial({ color: '#2a2c30', roughness: 0.38, metalness: 0.9 });
  const steel = new MeshStandardMaterial({ color: '#c6cace', roughness: 0.26, metalness: 1 });
  const tape = new MeshStandardMaterial({ roughness: 0.82, metalness: 0 });
  const saddle = new MeshStandardMaterial({ roughness: 0.58, metalness: 0 });
  const bottle = new MeshPhysicalMaterial({
    color: '#e9e6dd',
    roughness: 0.42,
    metalness: 0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.4,
  });

  const materials: Materials = {
    paint,
    carbon,
    rubber,
    tyre,
    alloy,
    steel,
    tape,
    saddle,
    bottle,
    setFinish(id) {
      const p = PAINT[id];
      paint.color.set(p.color);
      paint.metalness = p.metalness;
      paint.roughness = p.roughness;
      paint.clearcoat = p.clearcoat;
      paint.envMapIntensity = p.env;
    },
    setTape(id) {
      tape.color.set(TAPES[id].swatch);
    },
    setSaddle(id) {
      saddle.color.set(SADDLES[id].swatch);
    },
    setSidewall(kind) {
      tyre.map = bands[kind];
      tyre.needsUpdate = true;
    },
    dispose() {
      twill.dispose();
      bands.black.dispose();
      bands.tan.dispose();
      for (const m of [paint, carbon, rubber, tyre, alloy, steel, tape, saddle, bottle]) m.dispose();
    },
  };
  materials.setFinish('paper');
  materials.setTape('black');
  materials.setSaddle('black');
  return materials;
}

/** Marks a colour texture as sRGB. Kept here so the colour handling lives in one file. */
export function asColour<T extends CanvasTexture>(texture: T): T {
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
