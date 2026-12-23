import type { WheelReading } from './read.ts';
import { maskOf, polar, type P2, type View } from './segment.ts';

/*
 * The frame beside a tyre.
 *
 * A wider tyre stands further out than the one in the photo, and has to pass behind whatever of the
 * bike is there: the seat tube and the crank behind which a rear wheel sits, the down tube, crown
 * and bars about a front one. The tracing in front.ts stops at the old tyre's edge, because until
 * now nothing was drawn past it.
 *
 * Pointed at a tyre and at a tube close by it, the model answers with the whole bike as one thing,
 * and what of that lies past the tyre is the frame. The answer is easy to hold to account: it must
 * cover the tyre all the way round, and must not run past it where no part of a bike can be.
 */

/** Directions from a hub, in degrees: forward is 0 and up is 90. */
type Span = readonly [number, number];

/** Where nothing of a bike lies past the tyre. */
const CLEAR: Record<'rear' | 'front', Span> = { rear: [110, 260], front: [-95, 75] };

export interface Beside {
  /** The bike's outline. */
  m: Float32Array;
  /** The directions in which what lies past the tyre is taken for the frame. */
  span: Span;
}

export const inSpan = ([from, to]: Span, deg: number) => (deg - from + 1080) % 360 <= to - from;

/** A bar or a saddle stands at most this far past a tyre and still matters to one, in millimetres. */
const FAR = 34;
/** Half a down tube, seen from the side. */
const TUBE = 36;

/**
 * @param tube the down tube's line, for a front wheel: from the crown to the bottom bracket, in
 *             millimetres from this hub
 */
export async function findBeside<E>(
  view: View<E>,
  W: number,
  H: number,
  wheel: WheelReading,
  which: 'rear' | 'front',
  tube: readonly [P2, P2] | null,
): Promise<Beside | null> {
  const outer = (wheel.tyre?.r ?? wheel.inner.r * 1.3) / view.plane.pxPerMm;
  const on = (deg: number) => polar(outer - 10, deg);
  const off = (deg: number) => polar(outer + 50, deg);
  const past = (deg: number) => polar(outer + 14, deg);
  const along = (t: number): P2 =>
    tube
      ? [tube[0][0] + (tube[1][0] - tube[0][0]) * t, tube[0][1] + (tube[1][1] - tube[0][1]) * t]
      : polar(outer + 40, 120 + 40 * t);
  const asks: { yes: P2[]; no: P2[] }[] =
    which === 'rear'
      ? [
          { yes: [past(30), on(100), on(240)], no: [off(120), off(180), off(235)] },
          { yes: [past(18), on(130)], no: [off(130), off(200)] },
          { yes: [past(40), polar(200, 45), on(180)], no: [off(150)] },
          { yes: [past(30)], no: [] },
        ]
      : [
          { yes: [along(0.3), on(100), on(0)], no: [off(60), off(0), off(-60)] },
          { yes: [polar(250, 115), along(0.35), on(-30)], no: [off(30), off(-40)] },
          { yes: [along(0.25), on(40)], no: [] },
          { yes: [along(0.15), along(0.4), on(60)], no: [off(20)] },
        ];
  const inPhoto = (p: P2) => {
    const [x, y] = view.plane.toPhoto(p[0], p[1]);
    return x > 2 && y > 2 && x < W - 2 && y < H - 2;
  };
  let best: { m: Float32Array; score: number; covers: number; spills: number } | null = null;
  for (const { yes, no } of asks) {
    const seen = yes.filter(inPhoto);
    if (!seen.length) continue;
    const answer = await view.ask(seen, no.filter(inPhoto));
    for (let j = 0; j < 4; j++) {
      const m = maskOf(answer, j);
      // the wheel on its own is a likely answer too, and says nothing of the frame
      if (seen.some((p) => view.value(m, p) <= 0)) continue;
      let covers = 0;
      let spills = 0;
      let nOn = 0;
      let nOff = 0;
      for (let deg = 0; deg < 360; deg += 4) {
        if (inPhoto(on(deg))) {
          nOn++;
          if (view.value(m, on(deg)) > 0) covers++;
        }
        const beyond = polar(outer + 22, deg);
        if (inSpan(CLEAR[which], deg) && inPhoto(beyond)) {
          nOff++;
          if (view.value(m, beyond) > 0) spills++;
        }
      }
      covers /= Math.max(1, nOn);
      spills /= Math.max(1, nOff);
      const score = covers - spills;
      if (!best || score > best.score) best = { m: m.slice(), score, covers, spills };
    }
    if (best && best.score > 0.85) break;
  }
  if (!best || best.spills > 0.12) return null;
  // An answer that is only the tube is as good, as far as the tube goes.
  const { m } = best;
  const tubed = [0.2, 0.35, 0.5].filter((t) => view.value(m, along(t)) > 0).length;
  if (best.covers < 0.5 && !(which === 'front' && tubed >= 2)) return null;
  if (which === 'rear') return { m, span: [-40, 100] };
  // Going down it, the tube draws away from the wheel. Once it is out of any tyre's way, whatever
  // the outline takes in is not it: leaves, the wall, the rider's foot.
  let last = 170;
  if (tube) {
    for (let t = 0.2; t <= 1; t += 0.02) {
      const [x, y] = along(t);
      last = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
      if (Math.hypot(x, y) > outer + FAR + TUBE) break;
    }
  }
  return { m, span: [75, Math.min(215, Math.max(140, last))] };
}
