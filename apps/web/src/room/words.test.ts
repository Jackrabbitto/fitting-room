import { describe, expect, it } from 'vitest';
import { BIKES, BUILDS, WHEELSETS } from '@fitting-room/catalogue';
import {
  besideNow,
  checksFor,
  figuresOf,
  messageOf,
  noteOf,
  numbersOf,
  sourcesOf,
  type OnBike,
} from './words.ts';

/*
 * What is said of a wheel: its maker's numbers under it, one line on what it means for this bike, what to
 * check before buying it, and the message a rider can send to a shop. Never that anything fits.
 */

const wheel = (id: string) => WHEELSETS.find((w) => w.id === id)!;
const bike = (id: string) => BIKES.find((b) => b.id === id)!;
const S5: OnBike = {
  use: 'road',
  bike: bike('cervelo-s5'),
  size: '48',
  tyre: { mm: 32, given: true },
  widestMm: 34,
  own: wheel('enve-ses-4-5-pro'),
  depth: { front: 49, rear: 55 },
};
/** A bike nobody has said anything of: its rims as they were read. */
const UNNAMED: OnBike = {
  use: 'road',
  bike: null,
  tyre: { mm: 31.4, given: false },
  depth: { front: 46, rear: 47 },
};

/** A gravel bike in a photo, on the tyres that were read there, and a bike as its maker sells it. */
const GRAIL: OnBike = {
  use: 'gravel',
  bike: bike('canyon-grail-cfr'),
  size: '2XS',
  tyre: { mm: 55.4, given: false },
  widestMm: 57,
  own: wheel('enve-g-ses-6-7-pro'),
  depth: { front: 60, rear: 67 },
};
const AEROAD: OnBike = {
  use: 'road',
  bike: bike('canyon-aeroad-cfr'),
  tyre: { mm: 28, given: true },
  tyres: [26, 28],
  widestMm: 32,
  own: wheel('dt-swiss-arc-1100-dicut-55'),
  depth: { front: 55, rear: 55 },
  build: BUILDS.find((one) => one.bike === 'canyon-aeroad-cfr'),
};

describe('the three numbers under the wheel in the middle', () => {
  const read = (id: string | null, on: OnBike) =>
    figuresOf(id === null ? null : wheel(id), on).map(({ value, what }) => `${value} ${what}`);

  it('are how deep it is, how heavy, and the tyres it is seen on', () => {
    expect(read('zipp-404-firecrest', S5)).toEqual([
      '58 mm rim depth',
      '1,559 g the pair',
      '32 mm road tyres',
    ]);
    // a road wheel on a gravel bike brings road tyres, and the other way round
    expect(read('scope-artech-6', GRAIL)[2]).toBe('28 mm road tyres');
    expect(read('roval-terra-aero-clx', S5)[2]).toBe('45 mm gravel tyres');
    expect(read('bontrager-aeolus-rsl-51', S5)[1]).toBe('null weight not given');
  });

  it('are the bike’s own again with its own wheels in the middle', () => {
    expect(read('enve-ses-4-5-pro', S5)).toEqual([
      '49/55 mm rim depth',
      '1,295 g the pair',
      '32 mm road tyres',
    ]);
    expect(read('enve-g-ses-6-7-pro', GRAIL)[2]).toBe('about 55 mm gravel tyres');
    expect(read('dt-swiss-arc-1100-dicut-55', AEROAD)).toEqual([
      '55 mm rim depth',
      '1,480 g the pair',
      '26/28 mm road tyres',
    ]);
  });

  it('are as far as a photo tells, for wheels that nobody has named', () => {
    expect(read(null, UNNAMED)).toEqual([
      'about 47 mm rim depth',
      'null weight not known',
      'about 31 mm road tyres',
    ]);
  });

  it('give the maker’s tyre sizes while those on the bike are not known yet', () => {
    const on = { ...UNNAMED, tyre: null, depth: null };
    expect(read('zipp-404-firecrest', on)[2]).toBe('28–35 mm tyres');
    expect(read('reserve-42-49-sl', on)[2]).toBe('29–40 mm tyres it suggests');
    expect(read('bontrager-aeolus-rsl-51', on)[2]).toBe('null tyres not given');
    expect(read(null, on)).toEqual(['null rim depth', 'null weight not known', 'null tyres']);
  });
});

describe('the numbers a maker gives', () => {
  it('are how deep, how heavy, and the tyres', () => {
    expect(numbersOf(wheel('zipp-404-firecrest'))).toEqual({
      depth: '58 mm',
      weight: '1,559 g',
      tyres: '28–35 mm',
      suggested: false,
    });
    expect(numbersOf(wheel('enve-ses-6-7-pro'))).toMatchObject({ depth: '59/65 mm', tyres: '25 mm up' });
  });

  it('say what a maker only suggests, and what it does not give', () => {
    expect(numbersOf(wheel('reserve-42-49-sl'))).toMatchObject({ tyres: '29–40 mm', suggested: true });
    expect(numbersOf(wheel('bontrager-aeolus-rsl-51'))).toMatchObject({ weight: null, tyres: null });
  });
});

describe('the line under them', () => {
  const said = (id: string, on: OnBike = S5) => noteOf(wheel(id), on);

  it('sets a wheel beside the ones on the bike before', () => {
    expect(said('zipp-404-firecrest')).toEqual({
      text: '264 g heavier, 6 mm deeper than the ENVE.',
      news: '264 g heavier, 6 mm deeper',
      flag: false,
    });
    expect(said('scope-artech-4')).toEqual({
      text: '175 g lighter, 7 mm shallower than the ENVE.',
      news: '175 g lighter, 7 mm shallower',
      flag: false,
    });
    expect(said('cadex-max-50')?.text).toBe('5 g lighter, 2 mm shallower than the ENVE.');
    expect(said('campagnolo-bora-ultra-wto-60')?.text).toBe('100 g heavier, 8 mm deeper than the ENVE.');
    // a maker that gives no weight
    expect(said('bontrager-aeolus-rsl-51')?.text).toBe('1 mm shallower than the ENVE.');
    // one of the same maker's: its name would not say which
    expect(said('enve-ses-6-7-pro')?.text).toMatch(/ deeper than before\.$/);
  });

  it('goes by the depth that was read where nobody has named the wheels', () => {
    expect(said('zipp-404-firecrest', UNNAMED)?.text).toBe('About 12 mm deeper than before.');
    expect(said('campagnolo-bora-ultra-wto-45', UNNAMED)?.text).toBe('About as deep as before.');
    expect(said('zipp-404-firecrest', { ...UNNAMED, depth: null })).toBeNull();
  });

  it('begins with what is news in it, which is said in bold', () => {
    for (const set of WHEELSETS)
      for (const on of [S5, UNNAMED]) {
        const { text, news = '' } = noteOf(set, on) ?? { text: '' };
        expect(text.startsWith(news), text).toBe(true);
        expect(news, text).not.toMatch(/ than /);
      }
  });

  it('knows the ones it came on, and asks which they are where nobody has said', () => {
    expect(said('enve-ses-4-5-pro')).toEqual({ text: 'These are the wheels on it now.', flag: false });
    expect(said('dt-swiss-arc-1100-dicut-55', AEROAD)).toEqual({
      text: 'The wheels it is sold with.',
      flag: false,
    });
    expect(noteOf(null, UNNAMED)).toEqual({
      text: 'Say which these are, to compare weight too.',
      flag: false,
    });
  });

  it('gives a published conflict first, and leaves the call to the rider', () => {
    expect(said('enve-g-ses-6-7-pro')).toEqual({
      text: 'On 44 mm tyres. Cervélo lists 34 mm at most.',
      flag: true,
    });
    expect(said('enve-g-ses-6-7-pro', { ...S5, bike: null, widestMm: 36 })?.text).toBe(
      'On 44 mm tyres. Your frame’s widest is 36 mm.',
    );
    // it is the tyre in the picture that is meant, and not the narrowest its maker lists
    expect(said('roval-terra-aero-clx')?.text).toBe('On 45 mm tyres. Cervélo lists 34 mm at most.');
    expect(said('zipp-808-firecrest')).toEqual({
      text: 'Over the UCI’s 65 mm limit for road races.',
      flag: true,
    });
    const gravel: OnBike = { ...S5, use: 'gravel', bike: null, widestMm: undefined };
    expect(said('zipp-808-firecrest', gravel)?.flag).toBe(false);
  });

  it('compares a road wheel with the gravel ones it goes on instead of: its tyres are among the numbers', () => {
    expect(said('scope-artech-6', GRAIL)).toEqual({
      text: '336 g lighter, 2 mm deeper than the ENVE.',
      news: '336 g lighter, 2 mm deeper',
      flag: false,
    });
  });

  it('says so when a tyre of the same kind had to give way', () => {
    const on: OnBike = { ...GRAIL, tyre: { mm: 40, given: true }, own: undefined };
    expect(said('enve-g-ses-4-5-pro', on)?.text).not.toMatch(/^On/);
    expect(said('enve-g-ses-6-7-pro', on)).toEqual({
      text: 'On 44 mm tyres, the narrowest ENVE lists.',
      flag: false,
    });
  });

  it('is short enough for one line of a phone', () => {
    for (const set of WHEELSETS)
      for (const on of [S5, UNNAMED, GRAIL, AEROAD, { ...S5, use: 'gravel' as const, own: undefined }])
        expect((noteOf(set, on)?.text ?? '').length, noteOf(set, on)?.text).toBeLessThanOrEqual(50);
  });
});

describe('before buying one', () => {
  const said = (id: string, on: OnBike = S5) => checksFor(wheel(id), on);

  it('its numbers stand beside those of the wheels on the bike now', () => {
    expect(besideNow(wheel('zipp-404-firecrest'), S5).slice(0, 4)).toEqual([
      { what: 'Rim depth', now: '49/55 mm', new: '58 mm' },
      { what: 'Weight', now: '1,295 g', new: '1,559 g' },
      { what: 'Tyres shown', now: '32 mm', new: '32 mm' },
      { what: 'Tyres it takes', now: '28 mm up', new: '28–35 mm' },
    ]);
    expect(besideNow(wheel('scope-artech-6'), GRAIL)[2]).toEqual({
      what: 'Tyres shown',
      now: 'about 55 mm',
      new: '28 mm',
    });
    // a rim read off a photo is only about so deep, and nothing else is known of it
    const [depth, pair] = besideNow(wheel('bontrager-aeolus-rsl-51'), UNNAMED);
    expect(depth).toEqual({ what: 'Rim depth', now: 'about 47 mm', new: '51 mm' });
    expect(pair.what).not.toBe('Weight');
    expect(besideNow(wheel('bontrager-aeolus-rsl-51'), S5)[1]).toEqual({
      what: 'Weight',
      now: '1,295 g',
      new: 'not given',
    });
  });

  it('its maker’s tyre sizes stand beside the rider’s tyres', () => {
    expect(said('zipp-404-firecrest')[0]).toEqual({
      text: 'Zipp lists 28 to 35 mm tyres for it. Yours are 32 mm.',
      flag: false,
    });
    expect(said('reserve-42-49-sl')[0].text).toBe(
      'Reserve suggests 29 to 40 mm tyres for it. Yours are 32 mm.',
    );
    expect(said('enve-ses-6-7-pro', UNNAMED)[0].text).toBe(
      'ENVE lists 25 mm tyres and up for it. Yours look about 31 mm.',
    );
  });

  it('both makers’ numbers are given where they are at odds, and the call is the rider’s', () => {
    const lines = said('enve-g-ses-6-7-pro').map(({ text }) => text);
    expect(lines[0]).toBe('Shown on 44 mm tyres, the narrowest ENVE lists for it.');
    expect(lines[1]).toBe(
      'Cervélo lists 34 mm as the S5’s widest: 10 mm less. The rim alone is 42.6 mm wide. Whether to run it is your call.',
    );
  });

  it('the tyre a wheel of the other kind brings is said, and whose width it is', () => {
    expect(said('scope-artech-6', GRAIL)[0]).toEqual({
      text: 'Shown on 28 mm road tyres, as Scope suggests for it.',
      flag: false,
    });
  });

  it('what the numbers here do not cover is said too', () => {
    for (const { id } of WHEELSETS) {
      const lines = said(id);
      expect(lines.at(-1)!.text).toBe('Not checked here: price, freehub and brake rotors. Ask the shop.');
      expect(lines.map(({ text }) => text).join(' ')).not.toMatch(/\bfits?\b|undefined|NaN|null/i);
    }
    expect(said('zipp-808-firecrest').map(({ text }) => text)).toContain(
      '80 mm is over the UCI’s 65 mm limit for road races.',
    );
  });

  it('every page a number was read on is named once, and marked where only an extract of it was read', () => {
    for (const set of WHEELSETS) {
      const pages = sourcesOf(set);
      expect(pages.length, set.id).toBeGreaterThan(0);
      expect(new Set(pages.map(({ href }) => href)).size).toBe(pages.length);
      for (const { href, site } of pages) expect(href).toContain(site);
    }
    // the ones a bike is sold on: the page that says so comes first
    const [first, ...others] = sourcesOf(wheel('roval-rapide-clx-iii'), BUILDS[3]);
    expect(first.href).toContain('s-works-tarmac-sl9');
    expect(others.length).toBeGreaterThan(0);
    const every = WHEELSETS.flatMap((set) => sourcesOf(set));
    expect(every.some(({ provisional }) => provisional)).toBe(true);
    expect(every.some(({ provisional }) => !provisional)).toBe(true);
  });
});

describe('the message to take away', () => {
  it('says which wheels, instead of which, on what, and where the numbers are from', () => {
    expect(messageOf(wheel('zipp-404-firecrest'), S5).split('\n')).toEqual([
      'I’m looking at the Zipp 404 Firecrest for my Cervélo S5, size 48, instead of the ENVE SES 4.5 Pro on it now.',
      '',
      `Zipp 404 Firecrest: 58 mm deep, 1,559 g, 28–35 mm tyres. ${wheel('zipp-404-firecrest').rear.depthMm.source}`,
      `ENVE SES 4.5 Pro: 49/55 mm deep, 1,295 g, tyres from 28 mm up. ${wheel('enve-ses-4-5-pro').rear.depthMm.source}`,
      '',
      'Still to find out: price, freehub and brake rotors.',
    ]);
  });

  it('does without what nobody has said', () => {
    const bare = messageOf(wheel('bontrager-aeolus-rsl-51'), UNNAMED);
    expect(bare.split('\n')[0]).toBe('I’m looking at the Bontrager Aeolus RSL 51 for my bike.');
    expect(bare).not.toMatch(/undefined|null|, ,|\bfits?\b/i);
  });
});
