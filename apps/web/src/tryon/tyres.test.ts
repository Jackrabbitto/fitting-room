import { describe, expect, it } from 'vitest';
import { BIKES, WHEELSETS, type Wheelset } from '@fitting-room/catalogue';
import {
  AS_IT_IS,
  brought,
  carriedOver,
  drawnWidth,
  needed,
  reportOf,
  shownOn,
  tagOf,
  treadFor,
  tyresFor,
  tyreWords,
  wallsFor,
  widthsFor,
  type OwnTyre,
} from './tyres.ts';

/*
 * Which tyre a wheel is shown on, and what is said about it. A road wheel is not run on a gravel tyre, nor
 * a gravel wheel on a road one, so neither is ever shown that way unasked: it brings a tyre of its own kind.
 * On a bike of its own kind it goes on the rider's tyres, and what a maker only suggests does not take
 * those off. Whether a tyre has room in a frame is for the numbers, and then the rider, to say.
 */

const wheel = (id: string): Wheelset => {
  const set = WHEELSETS.find((w) => w.id === id);
  if (!set) throw new Error(`no wheel ${id}`);
  return set;
};
const bike = (id: string) => BIKES.find((b) => b.id === id)!;
const given = (mm: number): OwnTyre => ({ mm, given: true });
const seen = (mm: number): OwnTyre => ({ mm, given: false });
/** Tyres in a photo taken from an angle, where only wider ones can be drawn over them. */
const turned = (mm: number): OwnTyre => ({ mm, given: true, onlyWider: true });

const GRAVEL = wheel('enve-g-ses-6-7-pro');
const ROAD = wheel('zipp-404-firecrest');
/** A road wheel whose maker suggests a widest tyre, and lists none. */
const SUGGESTS = wheel('reserve-42-49-sl');
const S5 = bike('cervelo-s5');
const GRAIL = bike('canyon-grail-cfr');

describe('the tyre a wheel brings', () => {
  const GRAVEL_TYRE = 38;

  it('is a road tyre for every road wheel on a bike with gravel tyres, whatever its maker lists', () => {
    for (const set of WHEELSETS.filter(({ use }) => use === 'road'))
      for (const own of [given(40), given(45), seen(55.4)]) {
        const { mm, tread } = shownOn(set, own, AS_IT_IS);
        expect(mm, set.id).not.toBeNull();
        expect(mm, set.id).toBeLessThan(GRAVEL_TYRE);
        expect(tread, set.id).toBe('slick');
      }
  });

  it('is a gravel tyre for every gravel wheel on a bike with road tyres', () => {
    for (const set of WHEELSETS.filter(({ use }) => use === 'gravel'))
      for (const own of [given(25), given(32), seen(31.4)]) {
        const { mm, tread } = shownOn(set, own, AS_IT_IS);
        expect(mm, set.id).not.toBeNull();
        expect(mm, set.id).toBeGreaterThanOrEqual(GRAVEL_TYRE);
        expect(tread, set.id).toBe('knobs');
      }
  });

  it('is as wide as its maker suggests, or as such tyres mostly are where it suggests none', () => {
    const wide = (id: string, own: number) => brought(wheel(id), given(own));
    expect(wide('scope-artech-6', 55)).toBe(28);
    expect(wide('enve-ses-4-5-pro', 55)).toBe(28);
    expect(wide('zipp-454-nsw', 55)).toBe(28);
    expect(wide('zipp-404-firecrest', 55)).toBe(30);
    expect(wide('reserve-42-49-sl', 55)).toBe(30);
    expect(wide('bontrager-aeolus-rsl-51', 55)).toBe(30);
    expect(wide('roval-terra-aero-clx', 32)).toBe(45);
    expect(wide('scope-artech-4g', 32)).toBe(40);
    expect(wide('enve-g23', 32)).toBe(40);
    // the narrowest there is for it
    expect(wide('enve-g-ses-6-7-pro', 32)).toBe(44);
  });

  it('is none where the bike’s are of its own kind, or the wheel is for both', () => {
    expect(brought(wheel('zipp-454-nsw'), given(32))).toBeNull();
    expect(brought(wheel('enve-g-ses-6-7-pro'), given(45))).toBeNull();
    for (const set of WHEELSETS.filter(({ use }) => use === 'both'))
      for (const mm of [28, 55]) expect(brought(set, given(mm)), set.id).toBeNull();
  });

  it('stays within its maker’s own sizes, for every wheel and any tyre', () => {
    for (const set of WHEELSETS)
      for (let mm = 23; mm <= 60; mm++) {
        const now = shownOn(set, given(mm), AS_IT_IS).mm ?? mm;
        const { tyreMinMm: least, tyreMaxMm: most } = set;
        if (least) expect(now, `${set.id} on ${mm}`).toBeGreaterThanOrEqual(least.value);
        if (most) expect(now, `${set.id} on ${mm}`).toBeLessThanOrEqual(most.value);
      }
  });
});

describe('the tyre a wheel is shown on', () => {
  it('is the narrowest its maker lists, for a gravel wheel on a bike with road tyres', () => {
    expect(needed(GRAVEL, given(32))).toEqual({ mm: 44, end: 'narrowest', says: 'lists' });
    expect(needed(wheel('zipp-303-xplr-sw'), given(28))).toEqual({
      mm: 40,
      end: 'narrowest',
      says: 'lists',
    });
  });

  it('is the widest its maker lists, for a road wheel on a bike with gravel tyres', () => {
    expect(needed(ROAD, given(50))).toEqual({ mm: 35, end: 'widest', says: 'lists' });
  });

  it('is what the maker suggests, where it lists no limit', () => {
    expect(needed(wheel('cadex-max-gxr'), given(30))).toEqual({
      mm: 40,
      end: 'narrowest',
      says: 'suggests',
    });
  });

  it('is the rider’s own where the maker’s sizes take it in, or say nothing', () => {
    expect(needed(ROAD, given(32))).toBeNull();
    expect(needed(wheel('enve-ar40'), given(32))).toBeNull();
    expect(needed(wheel('bontrager-aeolus-rsl-51'), given(50))).toBeNull();
    // one suggested width is no limit
    expect(needed(wheel('enve-ses-6-7-pro'), given(30))).toBeNull();
  });

  it('allows for a width read off a photo being a little out, and not for one the rider gave', () => {
    const least29 = wheel('zipp-303-firecrest');
    expect(needed(least29, seen(27.4))).toBeNull();
    expect(needed(least29, given(28))?.mm).toBe(29);
    expect(needed(least29, seen(25))?.mm).toBe(29);
  });

  it('keeps within every maker’s own sizes, for every wheel and any tyre', () => {
    for (const set of WHEELSETS) {
      const { from, to } = tyresFor(set);
      for (let mm = 23; mm <= 60; mm++) {
        const need = needed(set, given(mm));
        const shown = need?.mm ?? mm;
        if (from) expect(shown, `${set.id} on ${mm}`).toBeGreaterThanOrEqual(from.mm);
        if (to) expect(shown, `${set.id} on ${mm}`).toBeLessThanOrEqual(to.mm);
        if (need) expect(need.mm).not.toBe(mm);
      }
    }
  });

  it('is the one the rider picks by hand, whatever the maker lists', () => {
    expect(drawnWidth(GRAVEL, given(32), 'auto')).toBe(44);
    expect(drawnWidth(GRAVEL, given(32), 'own')).toBeNull();
    expect(drawnWidth(GRAVEL, given(32), 50)).toBe(50);
    expect(drawnWidth(null, given(32), 'auto')).toBeNull();
    expect(drawnWidth(null, given(32), 28)).toBe(28);
    // the width already on the bike is the photo as it is
    expect(drawnWidth(null, given(32), 32)).toBeNull();
  });

  it('stays the rider’s own where a wider one than theirs is only not suggested', () => {
    expect(needed(SUGGESTS, seen(49.4))).toEqual({ mm: 40, end: 'widest', says: 'suggests' });
    expect(drawnWidth(SUGGESTS, seen(49.4), 'own')).toBeNull();
    // a road wheel is not shown on gravel tyres unasked, whether or not its maker lists a widest
    expect(drawnWidth(SUGGESTS, seen(49.4), 'auto')).toBe(30);
    expect(drawnWidth(ROAD, seen(49.4), 'auto')).toBe(30);
    // one that is for both stays on the rider's, as far as its maker's sizes go
    expect(drawnWidth(wheel('enve-ar40'), seen(49.4), 'auto')).toBeNull();
    expect(drawnWidth(wheel('zipp-303-firecrest'), given(50), 'auto')).toBe(30);
    // a gravel wheel is not shown on road tyres unasked, even where its maker only suggests wider
    expect(drawnWidth(wheel('cadex-max-gxr'), given(30), 'auto')).toBe(40);
  });

  it('is never a narrower one on a photo that only wider ones can be drawn on', () => {
    expect(drawnWidth(ROAD, turned(50), 'auto')).toBeNull();
    expect(drawnWidth(GRAVEL, turned(32), 'auto')).toBe(44);
    expect(widthsFor(turned(32), null)).toEqual(['own', 35, 38, 40, 45, 50, 55]);
    expect(widthsFor(turned(32), 44)).toEqual(['own', 35, 38, 40, 44, 45, 50, 55]);
    expect(widthsFor({ ...seen(29.9), onlyWider: true }, null)[1]).toBe(32);
    const r = reportOf({ set: ROAD, bike: GRAIL, own: turned(50), pick: 'auto' });
    // it says so, and what would show the tyre it brings
    expect(r.shown).toEqual({
      text: 'On your own 50 mm tyres: a road tyre cannot be drawn on a photo from this angle. One taken from the side shows it. Zipp lists 35 mm as the widest for it.',
      brief: 'On your tyres. A side-on photo shows road ones.',
      flag: false,
    });
  });

  it('can always be seen among the widths there are to pick', () => {
    expect(widthsFor(given(32), 44)).toEqual(['own', 25, 28, 30, 35, 38, 40, 44, 45, 50, 55]);
    expect(widthsFor(seen(31), null)).toEqual(['own', 25, 28, 30, 32, 35, 38, 40, 45, 50, 55]);
  });

  it('has knobs where a road tyre gives way to a gravel one, and none the other way', () => {
    expect(treadFor(32, 44)).toBe('knobs');
    expect(treadFor(50, 32)).toBe('slick');
    expect(treadFor(28, 32)).toBe('own');
    expect(treadFor(45, 40)).toBe('own');
    expect(treadFor(32, null)).toBe('own');
  });
});

describe('the tyres shown, in a few words', () => {
  it('says what was changed, and nothing of the tyres in the photo as they are', () => {
    expect(tyreWords(null, AS_IT_IS)).toBeNull();
    expect(tyreWords(44, AS_IT_IS)).toBe('44 mm tyres');
    expect(tyreWords(null, { ...AS_IT_IS, wall: 'tan' })).toBe('tan-wall tyres');
    expect(tyreWords(40, { width: 40, wall: 'tan', tread: 'slick' })).toBe('40 mm tan-wall slick tyres');
  });
});

describe('a tyre picked by hand', () => {
  const picked = (width: number | 'own') => ({ width, wall: 'tan', tread: 'slick' }) as const;

  it('is drawn as picked, with the tread that goes with it unless one is picked too', () => {
    expect(shownOn(null, given(32), { ...AS_IT_IS, width: 45 })).toEqual({ mm: 45, tread: 'knobs' });
    expect(shownOn(null, given(32), picked(45))).toEqual({ mm: 45, tread: 'slick' });
    expect(shownOn(GRAVEL, given(32), AS_IT_IS)).toEqual({ mm: 44, tread: 'knobs' });
    expect(shownOn(GRAVEL, given(50), AS_IT_IS)).toEqual({ mm: null, tread: 'own' });
  });

  it('stays on when another wheel takes it, and gives way when the wheel will not', () => {
    expect(carriedOver(picked(45), GRAVEL, given(32))).toEqual(picked(45));
    // its side walls stay the rider's choice
    expect(carriedOver(picked(28), GRAVEL, given(32))).toEqual({ width: 'auto', wall: 'tan', tread: null });
    expect(carriedOver(picked('own'), GRAVEL, given(32)).width).toBe('auto');
    expect(carriedOver(picked('own'), ROAD, given(32)).width).toBe('own');
    // a suggestion does not undo a choice
    expect(carriedOver(picked(45), SUGGESTS, given(32))).toEqual(picked(45));
    expect(carriedOver(picked(45), ROAD, given(32)).width).toBe('auto');
    // and the rider's own wheels take whatever is picked
    expect(carriedOver(picked(28), null, given(32))).toEqual(picked(28));
  });
});

describe('a wheel’s card', () => {
  it('is tagged with the tyre it brings when that is not the rider’s', () => {
    expect(tagOf(GRAVEL, given(32), undefined)).toEqual({ text: '44+ tyre', flag: false });
    expect(tagOf(ROAD, given(50), undefined)).toEqual({ text: 'to 35 tyre', flag: false });
    expect(tagOf(ROAD, given(30), 34)).toBeNull();
    expect(tagOf(SUGGESTS, given(50), undefined)).toEqual({ text: '30 tyre', flag: false });
    expect(tagOf(SUGGESTS, given(32), undefined)).toBeNull();
  });

  it('is flagged when even the narrowest is wider than the frame’s widest', () => {
    expect(tagOf(GRAVEL, given(32), 34)).toEqual({ text: '44+ tyre', flag: true });
    expect(tagOf(GRAVEL, given(50), 34)).toEqual({ text: '44+ tyre', flag: true });
    expect(tagOf(GRAVEL, given(50), 57)).toBeNull();
  });
});

describe('what is said of the tyres', () => {
  const both = (r: ReturnType<typeof reportOf>, as: 'text' | 'brief') =>
    [r.shown?.[as], r.frame?.[as]].filter(Boolean).join(' ');
  const text = (r: ReturnType<typeof reportOf>) => both(r, 'text');

  it('gives both makers’ numbers when a gravel wheel goes on a road frame', () => {
    const r = reportOf({ set: GRAVEL, bike: S5, own: given(32), pick: 'auto' });
    expect(r.shown?.text).toBe('Shown on 44 mm tyres, the narrowest ENVE lists for it.');
    expect(both(r, 'brief')).toBe('On 44 mm tyres, the narrowest ENVE lists. Cervélo lists 34 mm at most.');
    expect(r.frame?.flag).toBe(true);
    expect(r.frame?.text).toContain('Cervélo lists 34 mm as the S5’s widest');
    expect(r.frame?.text).toContain('10 mm less');
    // the rim is wider than that by itself
    expect(r.frame?.text).toContain('42.6 mm');
    expect(r.ask).toBe(false);
  });

  it('says nothing of the rim where it is narrower than the frame’s widest tyre', () => {
    const r = reportOf({ set: wheel('enve-g23'), bike: S5, own: given(32), pick: 45 });
    expect(r.frame?.flag).toBe(true);
    expect(r.frame?.text).not.toContain('rim');
  });

  it('raises no flag where the frame’s maker lists wider', () => {
    const r = reportOf({ set: GRAVEL, bike: GRAIL, own: given(40), pick: 'auto' });
    expect(r.shown?.text).toContain('44 mm');
    expect(r.frame).toEqual({
      text: 'Canyon lists 57 mm as the Grail CFR’s widest.',
      brief: 'Canyon lists 57 mm at most.',
      flag: false,
    });
  });

  it('asks which bike it is when a wider tyre goes on one with no name', () => {
    expect(reportOf({ set: GRAVEL, bike: null, own: seen(31), pick: 'auto' }).ask).toBe(true);
    // a narrower one raises no question about room
    expect(reportOf({ set: ROAD, bike: null, own: seen(50), pick: 'auto' }).ask).toBe(false);
    expect(reportOf({ set: ROAD, bike: null, own: seen(31), pick: 'auto' }).ask).toBe(false);
  });

  it('takes the rider’s word for the widest tyre of a frame that is not listed', () => {
    const r = reportOf({ set: GRAVEL, bike: null, own: given(32), pick: 'auto', widestMm: 38 });
    expect(r.ask).toBe(false);
    expect(r.frame).toMatchObject({ flag: true });
    expect(r.frame?.text).toContain('You gave 38 mm as your frame’s widest');
  });

  it('says so when the rider picks a tyre outside the wheel’s own sizes', () => {
    const narrow = reportOf({ set: GRAVEL, bike: S5, own: given(32), pick: 'own' });
    expect(narrow.shown).toEqual({
      text: 'On your own 32 mm tyres. ENVE lists 44 mm as the narrowest for it.',
      brief: 'On 32 mm tyres. ENVE lists 44 mm at least.',
      flag: true,
    });
    const wide = reportOf({ set: ROAD, bike: GRAIL, own: given(32), pick: 45 });
    expect(wide.shown?.text).toBe('Shown on 45 mm tyres. Zipp lists 35 mm as the widest for it.');
    expect(wide.shown?.flag).toBe(true);
  });

  it('says which tyre a wheel of the other kind brings, and what its maker suggests', () => {
    const on = (id: string) => reportOf({ set: wheel(id), bike: GRAIL, own: seen(55.4), pick: 'auto' }).shown;
    expect(on('scope-artech-6')).toEqual({
      text: 'Shown on 28 mm road tyres, as Scope suggests for it.',
      brief: 'On 28 mm road tyres, as Scope suggests.',
      flag: false,
    });
    expect(on('bontrager-aeolus-rsl-51')).toEqual({
      text: 'Shown on 30 mm road tyres.',
      brief: 'On 30 mm road tyres.',
      flag: false,
    });
  });

  it('says what a maker suggests without calling it a conflict', () => {
    const r = reportOf({ set: SUGGESTS, bike: GRAIL, own: seen(49.4), pick: 'own' });
    expect(r.shown).toEqual({
      text: 'On your own tyres, about 49 mm. Reserve suggests 40 mm as the widest for it.',
      brief: 'On 49 mm tyres. Reserve suggests 40 mm at most.',
      flag: false,
    });
  });

  it('has nothing to say of a wheel on the rider’s own tyres, within what is listed', () => {
    expect(text(reportOf({ set: ROAD, bike: S5, own: given(32), pick: 'auto' }))).toBe('');
    expect(text(reportOf({ set: null, bike: S5, own: given(32), pick: 'auto' }))).toBe('');
  });

  it('never says a tyre or a wheel fits, for any wheel, bike and tyre', () => {
    for (const set of [null, ...WHEELSETS]) {
      for (const b of [null, ...BIKES]) {
        for (const pick of ['auto', 'own', 25, 32, 38, 45, 55] as const) {
          for (const own of [given(32), seen(47.6), turned(45)]) {
            const report = reportOf({ set, bike: b, own, pick });
            for (const said of [both(report, 'text'), both(report, 'brief')]) {
              expect(said).not.toMatch(/\bfits?\b|will fit|compatible|safe|clears?\b/i);
              expect(said).not.toMatch(/undefined|NaN|\d\.\d{2}/);
            }
            expect(both(report, 'text').length).toBeLessThan(195);
            // two lines on the smallest phone
            expect(both(report, 'brief').length).toBeLessThan(92);
          }
        }
      }
    }
  });
});

describe('the side walls to pick from', () => {
  const [black, tan] = [{ tanWalls: false }, { tanWalls: true }];

  it('are never ones the tyres already have', () => {
    expect(wallsFor([black, black], 'own')).toEqual(['own', 'tan']);
    expect(wallsFor([tan, tan], 'own')).toEqual(['own', 'black']);
  });

  it('are both where the two tyres differ, as either changes one of them', () => {
    expect(wallsFor([tan, black], 'own')).toEqual(['own', 'black', 'tan']);
  });

  it('go by the tyre that could be read, and are tan while neither has been', () => {
    expect(wallsFor([null, tan], 'own')).toEqual(['own', 'black']);
    expect(wallsFor([undefined, null], 'own')).toEqual(['own', 'tan']);
  });

  it('keep the ones picked on show, when the tyres turn out to have them already', () => {
    expect(wallsFor([undefined, undefined], 'tan')).toEqual(['own', 'tan']);
    expect(wallsFor([tan, tan], 'tan')).toEqual(['own', 'black', 'tan']);
  });
});
