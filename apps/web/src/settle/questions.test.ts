import { describe, expect, it } from 'vitest';
import { WHEELSETS, type Wheelset } from '@fitting-room/catalogue';
import {
  answerTo,
  begin,
  champion,
  keep,
  LOUD,
  meetTwo,
  nextQuestion,
  onward,
  QUIET,
  settle,
  titleOf,
  wentFrom,
  type Asked,
  type Case,
  type Round,
  type Settled,
  type Side,
} from './questions.ts';
import { YOURS } from '../tryon/own.ts';

/*
 * Which wheels meet, and what is said when one is kept. Every question ends against the rider's own
 * wheels, "keep what you have" is an answer like any other, and the next question starts from the
 * last one's answer.
 */

const TODAY = '2026-12-23';
const wheel = (id: string): Wheelset => WHEELSETS.find((w) => w.id === id)!;

/** The founder's two bikes, and one whose wheels have not been named. */
const S5: Case = {
  own: { use: 'road', id: 'enve-ses-4-5-pro', depth: { front: 49, rear: 55 }, weightG: 1295 },
  pool: WHEELSETS,
  before: [],
  today: TODAY,
};
const GRAIL: Case = {
  ...S5,
  own: { use: 'gravel', id: 'enve-g-ses-6-7-pro', depth: { front: 60, rear: 67 }, weightG: 1580 },
};
const UNNAMED: Case = { ...S5, own: { use: 'road', depth: { front: 46, rear: 47 } } };
const BIKES = { S5, GRAIL, UNNAMED };
const EVERY: Asked[] = ['deep', 'light', 'loud', 'shallow', 'other', 'beat'];

/** Plays a question through, keeping whichever side `pick` says. */
function play(q: Asked, c: Case, pick: (a: Side, b: Side, n: number) => Side): Round {
  let round = begin(q, c)!;
  for (let n = 0; n < 9; n++) {
    const { a, b } = round.duels.at(-1)!;
    round = keep(round, pick(a, b, n));
    const next = onward(round, c);
    if (!next) return round;
    round = next;
  }
  throw new Error('it never ends');
}
const preferring = (...order: Side[]) => {
  const place = (side: Side) => (order.includes(side) ? order.indexOf(side) : order.length);
  return (a: Side, b: Side) => (place(a) <= place(b) ? a : b);
};
const met = (round: Round) => round.duels.map(({ a, b }) => [a, b]);
const done = (round: Round, c: Case, on = TODAY): Settled => settle(round, c, on);

describe('every question', () => {
  for (const [name, c] of Object.entries(BIKES))
    for (const q of EVERY)
      it(`${q}, on the ${name}, ends against the rider’s own wheels whichever way it goes`, () => {
        const ways = [
          (a: Side) => a,
          (_a: Side, b: Side) => b,
          (a: Side, b: Side) => (b === YOURS ? b : a),
          (a: Side, b: Side) => (b === YOURS ? a : b),
        ];
        if (!begin(q, c)) {
          // only a question about weight can go unasked, and only where nobody has said what theirs weigh
          expect([q, c.own.weightG]).toEqual(['light', undefined]);
          return;
        }
        for (const way of ways) {
          const round = play(q, c, way);
          const last = round.duels.at(-1)!;
          expect(last.b).toBe(YOURS);
          expect(round.duels.length).toBeLessThanOrEqual(3);
          // two different wheels each time, never the rider's own under a maker's name
          for (const { a, b } of round.duels) {
            expect(a).not.toBe(b);
            expect([a, b]).not.toContain(c.own.id);
          }
          // the one kept stays on for the next
          round.duels.slice(1).forEach(({ a }, i) => expect(a).toBe(round.duels[i].kept));
          const answer = answerTo(round, c);
          expect(answer.title).toMatch(/^[A-Z0-9].*[.]$/);
          expect(answer.title.length).toBeLessThanOrEqual(44);
          expect(`${answer.title} ${answer.text}`).not.toMatch(/\bfits?\b|undefined|NaN|null/i);
        }
      });
});

describe('whatever wheels there are pictures of', () => {
  /** The same numbers between 0 and 1 every time, so that what fails once fails again. */
  const dice = (seed: number) => () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  it('never sets a wheel against itself, or the rider’s own against the same under its maker’s name', () => {
    const roll = dice(20261223);
    let asked = 0;
    for (const [name, bike] of Object.entries(BIKES))
      for (let n = 0; n < 500; n++) {
        const few = [...WHEELSETS].sort(() => roll() - 0.5).slice(0, 2 + Math.floor(roll() * 7));
        let c: Case = { ...bike, pool: few };
        // one question after another, as they come up, each from what the last one left
        for (let k = 0; k < 4; k++) {
          for (const q of EVERY) {
            const first = begin(q, c);
            if (!first) continue;
            asked++;
            const sides = [first.duels[0].a, first.duels[0].b, ...first.then];
            expect(new Set(sides).size, `${q} on the ${name}: ${sides.join(', ')}`).toBe(sides.length);
            expect(sides).not.toContain(c.own.id);
          }
          const q = nextQuestion(c);
          if (!begin(q, c)) break;
          const round = play(q, c, (a, b) => (roll() < 0.5 ? a : b));
          c = { ...c, before: [...c.before, done(round, c)] };
        }
      }
    expect(asked).toBeGreaterThan(5000);
  });
});

describe('how deep is too deep', () => {
  it('opens on the shallow and the deep one of three alike, then brings the one in between', () => {
    const first = begin('deep', S5)!;
    expect(titleOf(first, S5)).toBe('How deep is too deep?');
    expect(met(first)).toEqual([['zipp-303-firecrest', 'zipp-808-firecrest']]);
    const round = play('deep', S5, preferring('zipp-404-firecrest', 'zipp-808-firecrest'));
    expect(met(round)).toEqual([
      ['zipp-303-firecrest', 'zipp-808-firecrest'],
      ['zipp-808-firecrest', 'zipp-404-firecrest'],
      ['zipp-404-firecrest', YOURS],
    ]);
    expect(answerTo(round, S5)).toMatchObject({
      title: '58 mm is your depth.',
      text: 'The 404 Firecrest is 6 mm deeper than yours, and 264 g heavier.',
    });
  });

  it('says to keep what is on the bike when nothing deeper beat it', () => {
    const round = play('deep', S5, preferring(YOURS, 'zipp-404-firecrest'));
    expect(answerTo(round, S5)).toMatchObject({
      title: 'Yours are deep enough.',
      text: 'You passed on 40, 58 and 80 mm. Yours are 49/55.',
    });
  });

  it('says when nothing was too deep', () => {
    const round = play('deep', S5, preferring('zipp-808-firecrest'));
    expect(answerTo(round, S5).title).toBe('80 mm, and not too deep.');
  });

  it('asks a bike with the deepest of its kind on it whether that was too far', () => {
    const round = play('deep', GRAIL, preferring(YOURS));
    expect(met(round)).toEqual([
      ['enve-g23', 'enve-g-ses-4-5-pro'],
      ['enve-g23', YOURS],
    ]);
    expect(answerTo(round, GRAIL).title).toBe('Yours are not too deep.');
    // turning down the ones on the bike for something shallower is an answer about depth as well
    const shallower = play('deep', GRAIL, preferring('enve-g-ses-4-5-pro'));
    expect(answerTo(shallower, GRAIL)).toMatchObject({
      title: '49/55 mm is your depth.',
      text: 'The G SES 4.5 Pro is 12 mm shallower than yours, and 100 g lighter.',
    });
  });

  it('brings other wheels when it is asked again', () => {
    const before = [done(play('deep', S5, preferring(YOURS)), S5)];
    expect(met(begin('deep', { ...S5, before })!)[0][0]).not.toMatch(/^zipp/);
  });

  it('makes do with what pictures there are', () => {
    const few = ['cadex-max-50', 'scope-artech-2', 'zipp-808-firecrest'].map(wheel);
    expect(met(begin('deep', { ...S5, pool: few })!)).toEqual([['scope-artech-2', 'zipp-808-firecrest']]);
    expect(begin('deep', { ...S5, pool: [wheel('cadex-max-50')] })).toBeNull();
  });
});

describe('the next question', () => {
  it('starts from the wheel that was kept', () => {
    const before = [done(play('deep', S5, preferring('zipp-404-firecrest')), S5)];
    const c = { ...S5, before };
    expect(champion(c)).toBe('zipp-404-firecrest');
    expect(nextQuestion(c)).toBe('light');
    const round = begin('light', c)!;
    expect(titleOf(round, c)).toBe('Can I get 58 mm lighter?');
    expect(met(round)).toEqual([['zipp-404-firecrest', 'zipp-454-nsw']]);
    // the one kept beat the rider's own minutes ago, so that is not asked twice in a day...
    const stayed = keep(round, 'zipp-404-firecrest');
    expect(onward(stayed, c)).toBeNull();
    expect(answerTo(stayed, c)).toMatchObject({
      title: 'Lighter, but not better.',
      text: 'The 454 NSW is 159 g lighter. You still kept the 404 Firecrest.',
    });
    // ...and is on another
    expect(onward(stayed, { ...c, today: '2026-12-30' })?.duels.at(-1)).toEqual({
      a: 'zipp-404-firecrest',
      b: YOURS,
    });
    const moved = play('light', c, preferring('zipp-454-nsw'));
    expect(answerTo(moved, c)).toMatchObject({
      title: 'Yes: 58 mm at 1,400 g.',
      text: 'The 454 NSW is 159 g lighter than the 404 Firecrest, and 105 g heavier than yours.',
    });
  });

  it('starts from the rider’s own wheels when those were kept', () => {
    const c = { ...S5, before: [done(play('deep', S5, preferring(YOURS)), S5)] };
    expect(champion(c)).toBe(YOURS);
    const round = begin('light', c)!;
    expect(titleOf(round, c)).toBe('Can I get this look lighter?');
    expect(met(round)).toEqual([['scope-artech-4', 'scope-artech-6']]);
    expect(answerTo(play('light', c, preferring('scope-artech-4')), c)).toMatchObject({
      title: 'Yes: 175 g lighter.',
      text: 'The Artech 4 is 7 mm shallower than yours.',
    });
    expect(answerTo(play('light', c, preferring(YOURS)), c).text).toBe(
      'The Artech 4 would save 175 g. You still kept yours.',
    );
  });

  it('goes through them all, then looks for something that beats the last one kept', () => {
    let c = S5;
    const asked: Asked[] = [];
    for (let n = 0; n < 8; n++) {
      const q = nextQuestion(c);
      asked.push(q);
      c = { ...c, before: [...c.before, done(play(q, c, preferring(YOURS)), c)] };
    }
    expect(asked).toEqual(['deep', 'light', 'loud', 'shallow', 'other', 'beat', 'beat', 'beat']);
    // and never brings a wheel back that has been passed on
    const beats = c.before.slice(5).flatMap(({ duels }) => duels.slice(0, 1).flatMap(({ a, b }) => [a, b]));
    expect(new Set(beats).size).toBe(6);
  });

  it('takes what was kept for another kind of riding as a second pair, not the first', () => {
    const deep = done(play('deep', S5, preferring('zipp-404-firecrest')), S5);
    const c = { ...S5, before: [deep] };
    const gravel = done(play('other', c, preferring('enve-ar40')), c);
    expect(gravel.said).toBe('On looks, gravel wheels suit it.');
    expect(champion({ ...S5, before: [deep, gravel] })).toBe('zipp-404-firecrest');
  });

  it('leaves weight for later where nobody has said what is on the bike', () => {
    const c = { ...UNNAMED, before: [done(play('deep', UNNAMED, preferring(YOURS)), UNNAMED)] };
    expect(nextQuestion(c)).toBe('loud');
  });
});

describe('the other questions', () => {
  it('sets a loud wheel against a quiet one of the same depth', () => {
    expect(met(begin('loud', S5)!)).toEqual([['roval-rapide-clx-iii', 'cadex-max-50']]);
    expect(met(begin('loud', GRAIL)!)).toEqual([['enve-g-ses-4-5', 'cadex-max-gxr']]);
    expect(answerTo(play('loud', S5, preferring('cadex-max-50')), S5).title).toBe('Quiet it is.');
    expect(answerTo(play('loud', S5, preferring(YOURS)), S5)).toMatchObject({
      title: 'Loud enough already.',
      text: 'You passed on the Rapide CLX III and the Max 50.',
    });
    for (const id of [...LOUD, ...QUIET]) expect(wheel(id), id).toBeDefined();
    expect(LOUD.filter((id) => QUIET.includes(id))).toEqual([]);
  });

  it('sets the lightest shallow wheels against each other', () => {
    expect(met(begin('shallow', S5)!)).toEqual([['scope-artech-2', 'zipp-202-nsw']]);
    const shallow = { ...S5, own: { ...S5.own, id: undefined, depth: { front: 30, rear: 30 } } };
    expect(begin('shallow', shallow)).toBeNull();
  });

  it('puts a gravel wheel on a road bike beside one that takes narrower tyres', () => {
    const round = begin('other', S5)!;
    expect(titleOf(round, S5)).toBe('Would gravel wheels suit it?');
    expect(met(round)).toEqual([['enve-g-ses-4-5-pro', 'enve-ar40']]);
    expect(titleOf(begin('other', GRAIL)!, GRAIL)).toBe('Would road wheels suit it?');
    expect(wheel(met(begin('other', GRAIL)!)[0][0]).use).toBe('road');
  });

  it('lets a rider set any two against each other, without saying which is which', () => {
    const mine: [Side, Side] = ['zipp-404-firecrest', 'enve-ses-6-7-pro'];
    const round = meetTwo(mine, 0.9);
    expect(titleOf(round, S5)).toBe('Zipp 404 Firecrest or ENVE SES 6.7 Pro?');
    expect(met(round)).toEqual([['enve-ses-6-7-pro', 'zipp-404-firecrest']]);
    expect(met(meetTwo(mine, 0.1))).toEqual([mine]);
    const kept = onward(keep(round, 'enve-ses-6-7-pro'), S5)!;
    expect(kept.duels.at(-1)).toEqual({ a: 'enve-ses-6-7-pro', b: YOURS });
    expect(answerTo(keep(kept, 'enve-ses-6-7-pro'), S5).title).toBe('The SES 6.7 Pro.');
    expect(answerTo(keep(kept, YOURS), S5).title).toBe('Neither. Yours.');
  });
});

describe('what a choice says', () => {
  it('gives the difference between the two in millimetres and grams', () => {
    const went = (kept: Side, other: Side, c = S5) => wentFrom(kept, other, c);
    expect(went('zipp-303-firecrest', 'zipp-808-firecrest')).toBe(
      'You went 40 mm shallower, and 227 g lighter.',
    );
    expect(went('zipp-808-firecrest', 'zipp-404-firecrest')).toBe('You went 22 mm deeper, and 76 g heavier.');
    expect(went('zipp-454-nsw', 'zipp-404-firecrest')).toBe('The same depth, and 159 g lighter.');
    // a maker that gives no weight is not guessed at
    expect(went('bontrager-aeolus-rsl-75', 'bontrager-aeolus-rsl-51')).toBe('You went 24 mm deeper.');
    expect(went('bontrager-aeolus-rsl-51', 'cadex-max-50')).toBe('About the same depth.');
  });

  it('says front and rear apart where one is deeper and the other shallower', () => {
    expect(wentFrom('roval-rapide-clx-iii', YOURS, S5)).toBe(
      'You went 2 mm deeper in front and 7 mm shallower behind, and 10 g heavier.',
    );
    // a millimetre or two each way is no difference to the eye
    expect(wentFrom('roval-rapide-clx-iii', 'cadex-max-50', S5)).toBe(
      'About the same depth, and 15 g heavier.',
    );
    const round = play('loud', S5, preferring('roval-rapide-clx-iii'));
    expect(answerTo(round, S5).text).toBe(
      'The Rapide CLX III is 2 mm deeper in front and 7 mm shallower behind than yours, and 10 g heavier.',
    );
    // a depth read off a photo is not that sure: it is one number
    const read: Case = { ...UNNAMED, own: { use: 'road', depth: { front: 49, rear: 55 } } };
    expect(wentFrom('roval-rapide-clx-iii', YOURS, read)).toBe('You went about 3 mm shallower.');
  });

  it('does not weigh wheels nobody has named', () => {
    const round = play('deep', UNNAMED, preferring('zipp-404-firecrest'));
    expect(answerTo(round, UNNAMED).text).toBe('The 404 Firecrest is about 12 mm deeper than yours.');
  });
});
