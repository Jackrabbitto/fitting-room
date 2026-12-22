/*
 * One rule for every number in the catalogue: it carries where it came from.
 *
 * The app shows the kind wherever a number appears. A maker's claim and an independent
 * measurement are never added together without saying so.
 */

/** What a number counts in. A plain count, of spokes say, is a unit too. */
export type Unit = 'mm' | 'g' | 'deg' | 'count';

/**
 * Whose number it is: the maker's claim, an independent measurement, one a rider typed in, or
 * one worked out from the maker's other numbers because the maker prints none.
 */
export type Kind = 'claimed' | 'measured' | 'rider' | 'derived';

export interface Sourced<T> {
  value: T;
  unit?: Unit;
  /** Address of the page the value was read from. */
  source: string;
  /** The day that page was read, as an ISO date. */
  readOn: string;
  kind: Kind;
  /**
   * How it was read: from the page itself, or from a search engine's extract of the page. An
   * extract is provisional: it has to be read again from the page before anyone relies on it.
   */
  how: How;
}

export type How = 'page' | 'extract';

/** A page a record's numbers were read from, the day it was read, and how. */
export interface Reading {
  source: string;
  readOn: string;
  how: How;
}

/** A maker's claim, read from a page on a day. */
export function claimed<T>(value: T, unit: Unit | undefined, from: Reading): Sourced<T> {
  return { value, unit, source: from.source, readOn: from.readOn, kind: 'claimed', how: from.how };
}

/** A number worked out from a maker's other numbers, which were read from a page on a day. */
export function derived<T>(value: T, unit: Unit | undefined, from: Reading): Sourced<T> {
  return { value, unit, source: from.source, readOn: from.readOn, kind: 'derived', how: from.how };
}

/** How long a reading is trusted before it must be read again. */
export const FRESH_FOR_MONTHS = 12;

/** What is wrong with a sourced value, in words, or nothing. */
export function faults(what: string, s: Sourced<unknown>, today: Date): string[] {
  const out: string[] = [];
  if (
    s.value === null ||
    s.value === undefined ||
    (typeof s.value === 'number' && !Number.isFinite(s.value))
  ) {
    out.push(`${what}: has no value`);
  }
  if (!/^https:\/\/[^\s/]+\.[^\s/]+/.test(s.source)) out.push(`${what}: has no source address`);
  if (typeof s.value === 'number' && !s.unit) out.push(`${what}: is a number with no unit`);
  const read = new Date(s.readOn + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.readOn) || Number.isNaN(read.getTime())) {
    out.push(`${what}: has no read date`);
  } else {
    const limit = new Date(today);
    limit.setUTCMonth(limit.getUTCMonth() - FRESH_FOR_MONTHS);
    if (read < limit) out.push(`${what}: was read on ${s.readOn}, more than ${FRESH_FOR_MONTHS} months ago`);
    if (read.getTime() > today.getTime() + 86_400_000)
      out.push(`${what}: was read on ${s.readOn}, in the future`);
  }
  return out;
}

/** Every sourced value inside a record, with a path to it for reporting. */
export function sourcedIn(record: unknown, path = ''): [string, Sourced<unknown>][] {
  if (record === null || typeof record !== 'object') return [];
  const r = record as Record<string, unknown>;
  if ('source' in r && 'readOn' in r && 'kind' in r && 'value' in r)
    return [[path, r as unknown as Sourced<unknown>]];
  return Object.entries(r).flatMap(([key, value]) => sourcedIn(value, path ? `${path}.${key}` : key));
}
