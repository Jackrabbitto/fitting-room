import { describe, expect, it } from 'vitest';
import { BIKES, WHEELSETS } from '@fitting-room/catalogue';
import { YOURS } from '../tryon/own.ts';
import { keep, onward, type Case, type Round } from './questions.ts';
import { beforeYouBuy, factsOf, messageOf, type OnBike } from './words.ts';

/*
 * What is said of a wheel once it has been chosen by eye: its maker's numbers and limits, what to check
 * before buying it, and the message a rider can send to a shop. Never that anything fits.
 */

const wheel = (id: string) => WHEELSETS.find((w) => w.id === id)!;
const bike = (id: string) => BIKES.find((b) => b.id === id)!;
const S5: OnBike = {
  bike: bike('cervelo-s5'),
  size: '48',
  tyre: { mm: 32, given: true },
  widestMm: 34,
};
const CASE: Case = {
  own: { use: 'road', id: 'enve-ses-4-5-pro', depth: { front: 49, rear: 55 }, weightG: 1295 },
  pool: WHEELSETS,
  before: [],
  today: '2026-12-23',
};

describe('a wheel’s card', () => {
  it('gives the depth front and rear, the pair’s weight and the tyres its maker lists', () => {
    expect(factsOf('zipp-404-firecrest', CASE, S5)).toEqual({
      maker: 'Zipp',
      name: '404 Firecrest',
      full: 'Zipp 404 Firecrest',
      depth: '58',
      weight: '1,559',
      tyres: '28 to 35 mm tyres',
      flag: null,
      source: wheel('zipp-404-firecrest').rear.depthMm.source,
    });
    expect(factsOf('enve-ses-6-7-pro', CASE, S5)).toMatchObject({
      depth: '59/65',
      tyres: '25 mm tyres and up',
      flag: null,
    });
    // what a maker only suggests is said as a suggestion
    expect(factsOf('reserve-42-49-sl', CASE, S5)).toMatchObject({ tyres: 'Best on 29 to 40 mm' });
    expect(factsOf('bontrager-aeolus-rsl-51', CASE, S5).weight).toBeNull();
  });

  it('flags a rim over the road-race limit, on a road bike only', () => {
    expect(factsOf('zipp-808-firecrest', CASE, S5).flag).toBe('Not for UCI road races');
    const gravel: Case = { ...CASE, own: { ...CASE.own, use: 'gravel' } };
    expect(factsOf('zipp-808-firecrest', gravel, { ...S5, widestMm: undefined }).flag).toBeNull();
  });

  it('flags a tyre wider than the frame’s maker lists', () => {
    expect(factsOf('enve-g-ses-6-7-pro', CASE, S5)).toMatchObject({
      tyres: '44 mm tyres and up',
      flag: 'Your frame: 34 mm at most',
    });
    // where nothing is known of the frame, its rim is still 67 mm deep
    expect(factsOf('enve-g-ses-6-7-pro', CASE, { ...S5, widestMm: undefined }).flag).toBe(
      'Not for UCI road races',
    );
  });

  it('gives the rider’s own by name where they are named, and as they were read where not', () => {
    expect(factsOf(YOURS, CASE, S5)).toMatchObject({
      maker: 'On it now: ENVE',
      name: 'SES 4.5 Pro',
      full: 'ENVE SES 4.5 Pro',
      depth: '49/55',
      weight: '1,295',
      tyres: '28 mm tyres and up',
    });
    const unnamed: Case = { ...CASE, own: { use: 'road', depth: { front: 46, rear: 47 } } };
    expect(factsOf(YOURS, unnamed, S5)).toEqual({
      maker: 'On it now',
      name: 'Your own',
      full: 'Your own',
      depth: 'About 46/47',
      weight: null,
      tyres: null,
      flag: null,
      source: null,
    });
    expect(factsOf(YOURS, { ...unnamed, own: { use: 'road', depth: null } }, S5).depth).toBeNull();
  });
});

describe('before you buy', () => {
  const said = (id: string, on: OnBike = S5) => beforeYouBuy(wheel(id), CASE, on);

  it('sets the maker’s tyre sizes beside the rider’s tyres', () => {
    expect(said('zipp-404-firecrest')[0]).toEqual({
      text: 'Zipp lists 28 to 35 mm tyres for it. Yours are 32 mm.',
      flag: false,
    });
    expect(said('reserve-42-49-sl')[0].text).toBe(
      'Reserve suggests 29 to 40 mm tyres for it. Yours are 32 mm.',
    );
    const read = { ...S5, tyre: { mm: 31.4, given: false } };
    expect(said('enve-ses-6-7-pro', read)[0].text).toBe(
      'ENVE lists 25 mm tyres and up for it. Yours look about 31 mm.',
    );
  });

  it('gives both makers’ numbers where they are at odds, and leaves the call to the rider', () => {
    const lines = said('enve-g-ses-6-7-pro').map(({ text }) => text);
    expect(lines[0]).toBe('Shown on 44 mm tyres, the narrowest ENVE lists for it.');
    expect(lines[1]).toBe(
      'Cervélo lists 34 mm as the S5’s widest: 10 mm less. The rim alone is 42.6 mm wide. Whether to run it is your call.',
    );
  });

  it('says what the numbers here do not cover', () => {
    for (const id of WHEELSETS.map((w) => w.id)) {
      const lines = said(id);
      expect(lines.at(-1)!.text).toBe('Not checked here: price, freehub and brake rotors. Ask the shop.');
      expect(lines.map(({ text }) => text).join(' ')).not.toMatch(/\bfits?\b|undefined|NaN|null/i);
    }
    expect(said('zipp-808-firecrest').map(({ text }) => text)).toContain(
      '80 mm is over the UCI’s 65 mm limit for road races.',
    );
  });
});

describe('the message to take away', () => {
  const play = (...picks: string[]): Round => {
    let round: Round = {
      q: 'deep',
      duels: [{ a: 'zipp-303-firecrest', b: 'zipp-808-firecrest' }],
      then: ['zipp-404-firecrest'],
    };
    for (const pick of picks) {
      round = keep(round, pick);
      round = onward(round, CASE) ?? round;
    }
    return round;
  };

  it('says which wheels, beside the ones on the bike, with where the numbers are from', () => {
    const message = messageOf(
      play('zipp-808-firecrest', 'zipp-404-firecrest', 'zipp-404-firecrest'),
      CASE,
      S5,
    );
    expect(message.split('\n')).toEqual([
      'For my Cervélo S5, size 48, I’d go for the Zipp 404 Firecrest over the ENVE SES 4.5 Pro on it now.',
      '',
      `Zipp 404 Firecrest: 58 mm deep, 1,559 g, 28 to 35 mm tyres. ${wheel('zipp-404-firecrest').rear.depthMm.source}`,
      `ENVE SES 4.5 Pro: 49/55 mm deep, 1,295 g, 28 mm tyres and up. ${wheel('enve-ses-4-5-pro').rear.depthMm.source}`,
      '',
      'I also tried the Zipp 303 Firecrest and the Zipp 808 Firecrest.',
      'Still to find out: price, freehub and brake rotors.',
    ]);
  });

  it('says so when the rider keeps what they have', () => {
    const message = messageOf(play('zipp-303-firecrest', 'zipp-303-firecrest', YOURS), CASE, S5);
    expect(message.split('\n')[0]).toBe(
      'I tried the Zipp 303 Firecrest, the Zipp 808 Firecrest and the Zipp 404 Firecrest on my Cervélo S5, size 48, and I’m keeping the ENVE SES 4.5 Pro on it now.',
    );
    expect(message).not.toContain('Still to find out');
    const unnamed: Case = { ...CASE, own: { use: 'road', depth: { front: 46, rear: 47 } } };
    const bare = messageOf(play('zipp-303-firecrest', 'zipp-303-firecrest', YOURS), unnamed, {
      ...S5,
      bike: null,
    });
    expect(bare.split('\n')[0]).toMatch(/ on my bike, and I’m keeping my own wheels\.$/);
    expect(bare).not.toMatch(/undefined|null/);
  });
});
