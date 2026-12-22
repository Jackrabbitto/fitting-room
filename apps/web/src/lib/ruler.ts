import { mmPerPx, type Wheel } from '@fitting-room/core';

/* The ruler under the photo: real millimetres, zero at the rear axle. */

export interface RulerTick {
  /** Position along the ruler, in CSS pixels. */
  x: number;
  /** Tick length, in CSS pixels. */
  length: number;
  /** The millimetre label, on major ticks that have room for one. */
  label?: number;
}

type Hub = Pick<Wheel, 'cx' | 'ro' | 'sx'>;

/**
 * Ticks every 50 mm across a photo shown `widthCss` wide.
 *
 * @param photoWidth the photo's own width, in photo pixels
 */
export function rulerTicks(rear: Hub, front: Hub, photoWidth: number, widthCss: number): RulerTick[] {
  if (!(widthCss > 0) || !(photoWidth > 0)) return [];
  const k = widthCss / photoWidth; // CSS pixels per photo pixel
  const mmPerCss = (mmPerPx(rear) + mmPerPx(front)) / 2 / ((rear.sx + front.sx) / 2) / k;
  const x0 = rear.cx * k;
  const dir = front.cx >= rear.cx ? 1 : -1; // millimetres count up toward the front wheel
  const ticks: RulerTick[] = [];
  const from = Math.ceil((-x0 * mmPerCss) / 50) * 50;
  const to = (widthCss - x0) * mmPerCss;
  for (let mm = from; mm <= to; mm += 50) {
    const x = Math.round((x0 + mm / mmPerCss) * 10) / 10;
    const major = mm % 200 === 0;
    const tick: RulerTick = { x, length: major ? 10 : mm % 100 === 0 ? 7 : 4 };
    if (major && x > 14 && x < widthCss - 44) tick.label = mm * dir || 0;
    ticks.push(tick);
  }
  return ticks;
}
