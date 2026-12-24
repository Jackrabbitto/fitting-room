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

/**
 * The row with the wheels the bike came on in it, which are always there to go back to: where one so deep
 * belongs, if they do not stand in it already.
 */
export function standingIn<T extends { id: string; depth: number }>(row: readonly T[], own: T | null): T[] {
  if (!own || row.some(({ id }) => id === own.id)) return [...row];
  const at = row.findIndex(({ depth }) => depth > own.depth);
  return at < 0 ? [...row, own] : [...row.slice(0, at), own, ...row.slice(at)];
}

/** The one in the middle before a rider has picked any: rims that look like no other maker's. */
const FIRST: Record<Riding, string> = { road: 'zipp-454-nsw', gravel: 'scope-artech-4g' };

/** The wheel to put on a bike that none has been tried on, or none where there is only its own. */
export function startOn(row: readonly Wheelset[], use: Riding, own?: string): string | undefined {
  const others = row.filter(({ id }) => id !== own);
  return (others.find(({ id }) => id === FIRST[use]) ?? others[others.length >> 1])?.id;
}

/** How large the other wheels of the row are, to the one in the middle. */
export const ASIDE = 0.8;

/** The least floor between two wheels, to how large the one in the middle is. */
const GAP = 0.1;
/** From this width on the row has an arrow at either end, and what those take up of it. */
const ARROWS_FROM = 560;
export const ARROW = 44;

/** How many wheels stand between an arrow and the one in the middle: as many as fit there whole. */
export const besideFor = (size: number, W: number): number =>
  W < ARROWS_FROM ? Infinity : Math.floor((W / 2 - ARROW - size / 2) / ((ASIDE + GAP) * size) + 1e-6);

/** The largest that the one in the middle may be, for two to fit there. */
export const mostFor = (W: number): number =>
  W < ARROWS_FROM ? Infinity : (W / 2 - ARROW) / (2 * (ASIDE + GAP) + 0.5);

/** How far from the middle the wheel stands that is so many places from it, the one there being larger. */
export const outFor = (places: number, step: number, size: number): number =>
  places * step + Math.max(-1, Math.min(1, places)) * ((1 - ASIDE) / 2) * size;

/**
 * How far apart the wheels stand, from the middle of one to the middle of the next. Between arrows, so that
 * they take up all the room there is. On a phone, the least that has the edge of the screen go through one
 * of them: a wheel that is plainly cut off says that there are more, and one that just touches the edge
 * looks like a mistake.
 *
 * @param size how large the one in the middle is
 */
export function stepFor(size: number, W: number): number {
  const beside = besideFor(size, W);
  if (beside < Infinity) return Math.floor((W / 2 - ARROW - size / 2) / beside);
  const aside = ASIDE * size;
  const least = Math.ceil(aside + GAP * size);
  let best = { step: least, off: Infinity };
  for (let step = least; step <= aside + 0.72 * size; step++) {
    // the one whose middle is nearest that edge, and how much of it is on the screen
    const places = Math.max(1, Math.round(W / 2 / step));
    const off = Math.min(
      ...[places - 1, places].map((n) => (n ? Math.abs((W / 2 - outFor(n, step, size)) / aside) : Infinity)),
    );
    if (off <= 0.25) return step;
    if (off < best.off) best = { step, off };
  }
  return best.step;
}

/** How far round a wheel has gone, in radians, once it has rolled so far. */
export const turnOf = (rolled: number, across: number): number => rolled / (across / 2);
