import { beforeAll, describe, expect, it } from 'vitest';
import {
  HUB_ZONE,
  buildWheelMap,
  innerRadiusForDepth,
  renderWheel,
  snapRadius,
  sourceRadius,
  toGray,
  type Wheel,
} from '../src/index.ts';
import { SIX_PHOTOS, makePhoto, type TestPhoto } from './support/photos.ts';

/*
 * The prototype's four morph checks, carried over:
 *   1. the mapping is continuous
 *   2. a morph to the current depth changes no pixel
 *   3. pixels outside the wheels are untouched
 *   4. the new inner edge lands within one pixel
 */

describe('the morph mapping', () => {
  const ro = 266.25; // a 700c rim edge at 0.84 pixels per millimetre
  const rf = ro * HUB_ZONE;
  const edge = (mm: number) => ro - (mm * ro) / 317;
  const depths = [20, 30, 45, 60, 75, 90]; // the range the depth control allows
  const pairs = depths.flatMap((from) => depths.map((to) => [edge(from), edge(to)] as const));

  it('leaves the tyre and the hub zone where they are', () => {
    for (const [ri0, ri1] of pairs) {
      for (const r of [0, rf * 0.5, rf, ro, ro + 0.01, ro * 1.07, ro * 3]) {
        expect(sourceRadius(r, ro, ri0, ri1, rf)).toBe(r);
      }
    }
  });

  it('is continuous at the rim edge, at the new inner edge and at the hub zone', () => {
    const eps = 1e-7;
    for (const [ri0, ri1] of pairs) {
      expect(sourceRadius(ro - eps, ro, ri0, ri1, rf)).toBeCloseTo(ro, 5);
      expect(sourceRadius(rf + eps, ro, ri0, ri1, rf)).toBeCloseTo(rf, 5);
      const below = sourceRadius(ri1 - eps, ro, ri0, ri1, rf);
      const above = sourceRadius(ri1 + eps, ro, ri0, ri1, rf);
      expect(below).toBeCloseTo(above, 5);
      // the new inner edge shows what the photographed inner edge showed
      expect(sourceRadius(ri1, ro, ri0, ri1, rf)).toBeCloseTo(ri0, 9);
    }
  });

  it('has no jump anywhere between the hub zone and the rim edge', () => {
    const step = 0.01;
    for (const [ri0, ri1] of pairs) {
      let last = sourceRadius(rf, ro, ri0, ri1, rf);
      let worst = 0;
      for (let r = rf + step; r <= ro; r += step) {
        const now = sourceRadius(r, ro, ri0, ri1, rf);
        worst = Math.max(worst, Math.abs(now - last));
        last = now;
      }
      // Stretching a 20 mm rim to 90 mm moves 4.5 source pixels per pixel at most.
      expect(worst).toBeLessThan(step * 5);
    }
  });

  it('never folds: a pixel further out always comes from further out', () => {
    const step = 0.05;
    for (const [ri0, ri1] of pairs) {
      let last = sourceRadius(rf, ro, ri0, ri1, rf);
      for (let r = rf + step; r < ro; r += step) {
        const now = sourceRadius(r, ro, ri0, ri1, rf);
        expect(now).toBeGreaterThan(last);
        last = now;
      }
    }
  });

  it('meets the hub zone without a kink', () => {
    const h = 1e-4;
    for (const [ri0, ri1] of pairs) {
      const slope = (sourceRadius(rf + h, ro, ri0, ri1, rf) - rf) / h;
      expect(slope).toBeCloseTo(1, 3);
    }
  });

  it('moves nothing when the depth is unchanged', () => {
    for (const mm of depths) {
      const ri = edge(mm);
      for (let r = 0; r <= ro * 1.1; r += 0.37) {
        expect(sourceRadius(r, ro, ri, ri, rf)).toBeCloseTo(r, 9);
      }
    }
  });
});

describe('the wheel map', () => {
  it('lists every pixel between the hub zone and the rim edge exactly once', () => {
    const W = 220;
    const H = 200;
    const wheel = { cx: 111.3, cy: 98.6, sx: 0.95, ro: 80, rf: 32 };
    const map = buildWheelMap(W, H, wheel);
    const seen = new Set<number>();
    for (let i = 0; i < map.n; i++) seen.add(map.idx[i]);
    expect(seen.size).toBe(map.n);

    let expected = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5 - wheel.cx) / wheel.sx;
        const v = y + 0.5 - wheel.cy;
        const r = Math.sqrt(u * u + v * v);
        const inside = r > wheel.rf && r < wheel.ro;
        if (inside) expected++;
        expect(seen.has(y * W + x)).toBe(inside);
      }
    }
    expect(map.n).toBe(expected);
    expect(map.idx.length).toBe(map.n);
    expect(map.rad.length).toBe(map.n);
  });

  it('reports the box that holds the wheel', () => {
    const wheel = { cx: 111.3, cy: 98.6, sx: 0.95, ro: 80, rf: 32 };
    const map = buildWheelMap(220, 200, wheel);
    for (let i = 0; i < map.n; i++) {
      const x = map.idx[i] % 220;
      const y = (map.idx[i] - x) / 220;
      expect(x).toBeGreaterThanOrEqual(map.x0);
      expect(x).toBeLessThan(map.x0 + map.w);
      expect(y).toBeGreaterThanOrEqual(map.y0);
      expect(y).toBeLessThan(map.y0 + map.h);
    }
  });

  it('clips a wheel that runs off the photo', () => {
    const W = 120;
    const H = 90;
    const map = buildWheelMap(W, H, { cx: 20, cy: 80, sx: 1, ro: 60, rf: 24 });
    expect(map.n).toBeGreaterThan(0);
    expect(map.x0).toBe(0);
    expect(map.y0).toBeGreaterThanOrEqual(0);
    expect(map.x0 + map.w).toBeLessThanOrEqual(W);
    expect(map.y0 + map.h).toBeLessThanOrEqual(H);
    for (let i = 0; i < map.n; i++) {
      expect(map.idx[i]).toBeGreaterThanOrEqual(0);
      expect(map.idx[i]).toBeLessThan(W * H);
    }
  });

  it('is empty for a wheel that is wholly outside the photo', () => {
    const map = buildWheelMap(100, 100, { cx: -500, cy: -500, sx: 1, ro: 60, rf: 24 });
    expect(map.n).toBe(0);
  });
});

describe('the morph on a photo', () => {
  let square: TestPhoto;
  let narrow: TestPhoto;

  beforeAll(async () => {
    square = await makePhoto(SIX_PHOTOS[0]);
    narrow = await makePhoto(SIX_PHOTOS[4]); // garage door, 6% narrow, noisy, compressed
  });

  function wheelsOf(photo: TestPhoto): Wheel[] {
    return [photo.truth.rear, photo.truth.front].map((t) => ({
      cx: t.cx,
      cy: t.cy,
      sx: photo.truth.sx,
      ro: t.ro,
      ri0: t.ri0,
      rf: t.ro * HUB_ZONE,
    }));
  }

  /** Redraws both wheels at the given depths, in millimetres. `null` leaves a wheel alone. */
  function morph(photo: TestPhoto, depths: readonly (number | null)[], into?: Uint8ClampedArray) {
    const out = into ?? new Uint8ClampedArray(photo.rgba);
    wheelsOf(photo).forEach((w, i) => {
      const mm = depths[i];
      if (mm === null) return;
      const map = buildWheelMap(photo.W, photo.H, w);
      renderWheel(photo.rgba, out, photo.W, photo.H, map, w, innerRadiusForDepth(w, mm));
    });
    return out;
  }

  function differingPixels(a: Uint8ClampedArray, b: Uint8ClampedArray, where: (p: number) => boolean) {
    let n = 0;
    for (let p = 0, i = 0; i < a.length; p++, i += 4) {
      if (!where(p)) continue;
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n++;
    }
    return n;
  }

  /** 1 for every pixel that belongs to a wheel's morphable area. */
  function wheelMask(photo: TestPhoto) {
    const mask = new Uint8Array(photo.W * photo.H);
    for (const w of wheelsOf(photo)) {
      const map = buildWheelMap(photo.W, photo.H, w);
      for (let i = 0; i < map.n; i++) mask[map.idx[i]] = 1;
    }
    return mask;
  }

  for (const [name, get] of [
    ['a square-on photo', () => square],
    ['a photo squeezed 6% narrow', () => narrow],
  ] as const) {
    describe(`on ${name}`, () => {
      it('changes no pixel when morphing to the current depth', () => {
        const photo = get();
        const w = wheelsOf(photo);
        const out = new Uint8ClampedArray(photo.rgba);
        for (const wheel of w) {
          const map = buildWheelMap(photo.W, photo.H, wheel);
          renderWheel(photo.rgba, out, photo.W, photo.H, map, wheel, wheel.ri0);
        }
        expect(differingPixels(photo.rgba, out, () => true)).toBe(0);
      });

      it('leaves every pixel outside the wheels untouched', () => {
        const photo = get();
        const mask = wheelMask(photo);
        for (const mm of [20, 62, 90]) {
          const out = morph(photo, [mm, mm]);
          expect(differingPixels(photo.rgba, out, (p) => mask[p] === 0)).toBe(0);
          // and it did redraw the wheels
          expect(differingPixels(photo.rgba, out, (p) => mask[p] === 1)).toBeGreaterThan(10_000);
        }
      });

      it('lands the new inner edge within one pixel', () => {
        const photo = get();
        for (const mm of [20, 25, 35, 60, 75, 90]) {
          const out = morph(photo, [mm, mm]);
          const gray = toGray(out, photo.W, photo.H);
          for (const wheel of wheelsOf(photo)) {
            const want = innerRadiusForDepth(wheel, mm);
            const found = snapRadius(gray, photo.W, photo.H, wheel, want, 6);
            expect(Math.abs(found - want), `${mm} mm`).toBeLessThanOrEqual(1);
          }
        }
      });
    });
  }

  it('moves front and rear separately', () => {
    const out = morph(square, [70, null]);
    const [rear, front] = wheelsOf(square).map((w) => buildWheelMap(square.W, square.H, w));
    const inBox = (m: typeof rear) => (p: number) => {
      const x = p % square.W;
      const y = (p - x) / square.W;
      return x >= m.x0 && x < m.x0 + m.w && y >= m.y0 && y < m.y0 + m.h;
    };
    expect(differingPixels(square.rgba, out, inBox(front))).toBe(0);
    expect(differingPixels(square.rgba, out, inBox(rear))).toBeGreaterThan(10_000);
  });

  it('always starts from the photo, so one preview after another does not wear the picture', () => {
    const direct = morph(square, [62, 30]);
    const stepped = new Uint8ClampedArray(square.rgba);
    morph(square, [90, 20], stepped);
    morph(square, [25, 75], stepped);
    morph(square, [62, 30], stepped);
    expect(differingPixels(direct, stepped, () => true)).toBe(0);
  });
});
