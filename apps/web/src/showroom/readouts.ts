import { barMove, frameSkeleton } from '@fitting-room/core';
import { bottleFit } from './parts/extras.ts';
import { UCI_LIMIT, cockpitOf, sizeOf, startingSpec, type BikeSpec } from './spec.ts';

/*
 * The numbers shown beside the bike. Each is worked out from the spec, never read off the
 * picture, and each says what it is: a measurement, or a preview of one.
 */

const signed = (mm: number) => {
  const r = Math.round(mm);
  return r === 0 ? '0' : (r > 0 ? '+' : '\u2212') + Math.abs(r);
};

/** Wheelbase of the frame shown, in millimetres. */
export function wheelbase(spec: BikeSpec): number {
  return Math.round(frameSkeleton(sizeOf(spec).geometry).wheelbaseMm);
}

/**
 * How far the bar has moved from where this size starts: forward and up, in millimetres, signed
 * for display. A preview of where the hands go, not a bike fit.
 */
export function barChange(spec: BikeSpec): { reach: string; stack: string; moved: boolean } {
  const move = barMove(sizeOf(spec).geometry, cockpitOf(startingSpec(spec.size)), cockpitOf(spec));
  return {
    reach: signed(move.x),
    stack: signed(move.y),
    moved: Math.round(move.x) !== 0 || Math.round(move.y) !== 0,
  };
}

/** How much seatpost shows above the frame, in millimetres. */
export function postShowing(spec: BikeSpec): number {
  return Math.round(spec.saddleHeightMm - 50 - sizeOf(spec).geometry.seatTubeMm);
}

/** Whether either rim is deeper than the UCI allows in road races. */
export function overUciLimit(spec: BikeSpec): boolean {
  return Math.max(spec.rimDepthMm.rear, spec.rimDepthMm.front) > UCI_LIMIT;
}

export interface Report {
  text: string;
  /** True when the numbers show a conflict. */
  flag: boolean;
}

/**
 * What the side view shows about the bottles. It can show an overlap, or none; it cannot show
 * that a bottle fits, because clearance across the bike is not in a side view.
 */
export function bottleReport(spec: BikeSpec): Report | null {
  if (spec.cages === 0) return null;
  const fit = bottleFit(frameSkeleton(sizeOf(spec).geometry), spec);
  const between = fit.betweenBottlesMm;
  const under = fit.underTopTubeMm ?? 0;
  if (between !== undefined && between < 0) {
    return { text: `In the side view the two bottles overlap by ${Math.round(-between)} mm.`, flag: true };
  }
  if (under < 0) {
    return {
      text: `In the side view a bottle overlaps the top tube by ${Math.round(-under)} mm.`,
      flag: true,
    };
  }
  const parts = [`${Math.round(under)} mm under the top tube`];
  if (between !== undefined) parts.unshift(`${Math.round(between)} mm between bottles`);
  return { text: `Side view: ${parts.join(', ')}.`, flag: false };
}
