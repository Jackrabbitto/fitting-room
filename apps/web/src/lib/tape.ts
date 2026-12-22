/* The tape measure's arithmetic: rim depths in millimetres, and where each sits along the tape. */

export const DEPTH_MIN = 20;
export const DEPTH_MAX = 90;

/** The UCI's rim-height limit for road races, in millimetres, from 1 January 2026. */
export const UCI_LIMIT = 65;

/** Percent of the tape left clear at each end, so the end numerals are not cut off. */
export const TAPE_PAD = 4.5;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A depth the control can hold: a whole number of millimetres within the tape. */
export function snapDepth(mm: number): number {
  return clamp(Math.round(mm), DEPTH_MIN, DEPTH_MAX);
}

/** Where a depth sits along the tape, as a percentage of its width. */
export function tapePercent(mm: number): number {
  const share = (clamp(mm, DEPTH_MIN, DEPTH_MAX) - DEPTH_MIN) / (DEPTH_MAX - DEPTH_MIN);
  return TAPE_PAD + share * (100 - 2 * TAPE_PAD);
}

/** The depth under a point along the tape. May fall outside the tape: snap it before use. */
export function depthAtPercent(percent: number): number {
  return DEPTH_MIN + ((percent - TAPE_PAD) / (100 - 2 * TAPE_PAD)) * (DEPTH_MAX - DEPTH_MIN);
}

export type WheelName = 'rear' | 'front';
export const WHEELS: readonly WheelName[] = ['rear', 'front'];
export type Depths = Record<WheelName, number>;

/**
 * Sets the active wheel's depth. With `linked`, the other wheel moves by the same amount, so a
 * staggered pair stays staggered.
 */
export function withDepth(depths: Depths, active: WheelName, mm: number, linked: boolean): Depths {
  const next = snapDepth(mm);
  const other: WheelName = active === 'rear' ? 'front' : 'rear';
  const change = next - depths[active];
  if (!change) return depths;
  return {
    ...depths,
    [active]: next,
    [other]: linked ? snapDepth(depths[other] + change) : depths[other],
  } as Depths;
}

/** The change from the measured depth, the way the readout shows it: "+17", "−5" or nothing. */
export function changeLabel(now: number, measured: number): string {
  const diff = Math.round(now) - Math.round(measured);
  if (!diff) return '';
  return (diff > 0 ? '+' : '\u2212') + Math.abs(diff);
}
