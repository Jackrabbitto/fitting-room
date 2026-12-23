import type { Wheelset } from '@fitting-room/catalogue';

/*
 * The row of wheels to choose from: those for the riding the bike is for, shallow to deep, so that the
 * way to a deeper one is always the same. Makers alternate where their rims are about as deep, because
 * two of one maker side by side look like one wheel twice.
 */

export type Riding = 'road' | 'gravel';

export const suits = (set: Wheelset, use: Riding): boolean => set.use === use || set.use === 'both';

/** How deep a pair is: the middle of its front and its rear. */
export const depthOf = (set: Wheelset): number => (set.front.depthMm.value + set.rear.depthMm.value) / 2;

/** How much deeper a wheel may be and still stand before another. */
const ABOUT_AS_DEEP_MM = 5;

/** @param also wheels to take in whatever they are for: the rider's own, and one they have picked */
export function rowOf(
  all: readonly Wheelset[],
  use: Riding,
  also: readonly (string | undefined)[] = [],
): Wheelset[] {
  const row = all
    .filter((set) => suits(set, use) || also.includes(set.id))
    .sort((p, q) => depthOf(p) - depthOf(q));
  for (let i = 1; i < row.length; i++) {
    const { maker } = row[i - 1];
    if (row[i].maker !== maker) continue;
    const reach = depthOf(row[i]) + ABOUT_AS_DEEP_MM;
    const other = row.findIndex((set, n) => n > i && set.maker !== maker && depthOf(set) <= reach);
    if (other > 0) row.splice(i, 0, ...row.splice(other, 1));
  }
  return row;
}

/** The one in the middle before a rider has picked any: rims that look like no other maker's. */
const FIRST: Record<Riding, string> = { road: 'zipp-454-nsw', gravel: 'scope-artech-4g' };

/** The wheel to put on a bike that none has been tried on, or none where there is only its own. */
export function startOn(row: readonly Wheelset[], use: Riding, own?: string): string | undefined {
  const others = row.filter(({ id }) => id !== own);
  return (others.find(({ id }) => id === FIRST[use]) ?? others[others.length >> 1])?.id;
}

/**
 * How far apart the wheels stand. The least that has the edge of the screen go through one of them: a wheel
 * that is plainly cut off says that there are more, and one that just touches the edge looks like a mistake.
 */
export function gapFor(size: number, W: number): number {
  const out = (W - size) / 2;
  let best = { gap: Math.round(size * 0.2), off: Infinity };
  for (let gap = Math.ceil(size * 0.15); gap <= size * 0.6; gap++) {
    const seen = ((out - gap) % (size + gap)) / size;
    if (seen >= 0.3 && seen <= 0.75) return gap;
    const off = Math.abs(seen - 0.5);
    if (off < best.off) best = { gap, off };
  }
  return best.gap;
}

/** How far round a wheel has gone, in radians, once it has rolled so far. */
export const turnOf = (rolled: number, across: number): number => rolled / (across / 2);
