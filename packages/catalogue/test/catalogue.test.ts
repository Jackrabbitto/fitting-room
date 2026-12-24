import { describe, expect, it } from 'vitest';
import { frameSkeleton } from '@fitting-room/core';
import {
  BIKES,
  BUILDS,
  GROUPSETS,
  WHEELSETS,
  faults,
  forkOffsetFromWheelbase,
  sourcedIn,
} from '../src/index.ts';

/*
 * The data check: a number with no source, no unit or a read date more than twelve months old
 * fails the build.
 */

const today = new Date();

describe('every number in the catalogue', () => {
  it('says where it was read, when, and in what unit', () => {
    const builds = BUILDS.map((one) => ({ ...one, id: `${one.bike} as sold` }));
    const wrong = [...GROUPSETS, ...WHEELSETS, ...BIKES, ...builds].flatMap((record) =>
      sourcedIn(record).flatMap(([path, value]) => faults(`${record.id} ${path}`, value, today)),
    );
    expect(wrong).toEqual([]);
  });
});

describe('the groupsets', () => {
  it('have unique ids', () => {
    expect(new Set(GROUPSETS.map((g) => g.id)).size).toBe(GROUPSETS.length);
  });

  for (const g of GROUPSETS) {
    describe(`${g.maker} ${g.name}`, () => {
      it('lists cassettes with as many sprockets as it has speeds, smallest first', () => {
        expect(g.cassettes.length).toBeGreaterThan(0);
        for (const cassette of g.cassettes) {
          expect(cassette.value).toHaveLength(g.speeds);
          for (let i = 1; i < cassette.value.length; i++) {
            expect(cassette.value[i]).toBeGreaterThan(cassette.value[i - 1]);
          }
          expect(cassette.value[0]).toBeGreaterThanOrEqual(9);
          expect(cassette.value[cassette.value.length - 1]).toBeLessThanOrEqual(52);
        }
      });

      it('lists chainrings as singles or pairs, largest first', () => {
        expect(g.chainrings.length).toBeGreaterThan(0);
        const counts = new Set(g.chainrings.map((c) => c.value.length));
        expect(counts.size).toBe(1); // a groupset is one-ring or two-ring, not both
        for (const rings of g.chainrings) {
          expect([1, 2]).toContain(rings.value.length);
          if (rings.value.length === 2) expect(rings.value[0]).toBeGreaterThan(rings.value[1]);
          for (const t of rings.value) {
            expect(t).toBeGreaterThanOrEqual(28);
            expect(t).toBeLessThanOrEqual(60);
          }
        }
      });

      it('starts on options it has', () => {
        expect(g.chainrings[g.startOn.chainrings]).toBeDefined();
        expect(g.cassettes[g.startOn.cassette]).toBeDefined();
      });
    });
  }
});

describe('the bikes', () => {
  it('have unique ids', () => {
    expect(new Set(BIKES.map((b) => b.id)).size).toBe(BIKES.length);
  });

  for (const bike of BIKES) {
    describe(`${bike.maker} ${bike.name}`, () => {
      it('grows taller and longer with each size', () => {
        expect(bike.sizes.length).toBeGreaterThan(2);
        for (let i = 1; i < bike.sizes.length; i++) {
          expect(bike.sizes[i].stackMm.value).toBeGreaterThan(bike.sizes[i - 1].stackMm.value);
          expect(bike.sizes[i].reachMm.value).toBeGreaterThan(bike.sizes[i - 1].reachMm.value);
          expect(bike.sizes[i].wheelbaseMm.value).toBeGreaterThanOrEqual(bike.sizes[i - 1].wheelbaseMm.value);
        }
      });

      // The chart checks itself: stack, reach, head angle, fork offset, chainstay and drop fix
      // the wheelbase, and the chart prints the wheelbase too.
      for (const size of bike.sizes) {
        it(`draws size ${size.id} with the chart’s own wheelbase, to 3 mm`, () => {
          const drawn = frameSkeleton({
            stackMm: size.stackMm.value,
            reachMm: size.reachMm.value,
            headAngleDeg: size.headAngleDeg.value,
            seatAngleDeg: size.seatAngleDeg.value,
            chainstayMm: size.chainstayMm.value,
            bbDropMm: size.bbDropMm.value,
            forkOffsetMm: size.forkOffsetMm.value,
            headTubeMm: size.headTubeMm.value,
            seatTubeMm: size.seatTubeMm.value,
          });
          expect(Math.abs(drawn.wheelbaseMm - size.wheelbaseMm.value)).toBeLessThanOrEqual(3);
          // and leaves a fork of a believable length under the chart's head tube
          expect(drawn.forkLengthMm).toBeGreaterThan(355);
          expect(drawn.forkLengthMm).toBeLessThan(425);
        });
      }

      it('labels a worked-out fork offset as worked out, and only where the maker prints none', () => {
        const kinds = new Set(bike.sizes.map((s) => s.forkOffsetMm.kind));
        expect(kinds.size).toBe(1);
        if (kinds.has('derived')) expect(bike.note).toMatch(/worked out/);
        for (const size of bike.sizes) {
          for (const [key, value] of Object.entries(size)) {
            if (key !== 'id' && key !== 'forkOffsetMm')
              expect((value as { kind: string }).kind).toBe('claimed');
          }
        }
      });
    });
  }

  it('works a fork offset out of a wheelbase to within 2 mm of the printed one, where both exist', () => {
    let compared = 0;
    for (const bike of BIKES) {
      for (const size of bike.sizes) {
        if (size.forkOffsetMm.kind !== 'claimed') continue;
        const worked = forkOffsetFromWheelbase({
          stackMm: size.stackMm.value,
          reachMm: size.reachMm.value,
          headAngleDeg: size.headAngleDeg.value,
          chainstayMm: size.chainstayMm.value,
          bbDropMm: size.bbDropMm.value,
          wheelbaseMm: size.wheelbaseMm.value,
        });
        expect(Math.abs(worked - size.forkOffsetMm.value)).toBeLessThanOrEqual(2);
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(20);
  });
});

describe('the bikes as they are sold', () => {
  it('are one of each bike, on wheels and tyres that go with its riding', () => {
    expect(BUILDS.map(({ bike }) => bike).sort()).toEqual(BIKES.map(({ id }) => id).sort());
    for (const { bike: id, wheels, tyreMm } of BUILDS) {
      const bike = BIKES.find((one) => one.id === id)!;
      const set = WHEELSETS.find((one) => one.id === wheels);
      expect(set, id).toBeDefined();
      const riding = bike.family === 'gravel' ? 'gravel' : 'road';
      expect([riding, 'both'], id).toContain(set!.use);
      for (const { value } of [tyreMm.front, tyreMm.rear]) {
        expect(value, id).toBeLessThanOrEqual(bike.tyreMaxMm.value);
        expect(value, id).toBeGreaterThanOrEqual(set!.tyreMinMm?.value ?? 23);
        expect(value, id).toBeLessThanOrEqual(set!.tyreMaxMm?.value ?? 60);
        if (riding === 'gravel') expect(value, id).toBeGreaterThanOrEqual(38);
        else expect(value, id).toBeLessThan(38);
      }
    }
  });
});

describe('the wheelsets', () => {
  it('have unique ids', () => {
    expect(new Set(WHEELSETS.map((w) => w.id)).size).toBe(WHEELSETS.length);
  });

  it('offer a choice of makers and of gravel wheels', () => {
    expect(new Set(WHEELSETS.map((w) => w.maker)).size).toBeGreaterThanOrEqual(8);
    expect(WHEELSETS.filter((w) => w.use !== 'road').length).toBeGreaterThanOrEqual(12);
  });

  for (const w of WHEELSETS) {
    describe(`${w.maker} ${w.name}`, () => {
      it('has rims of a believable shape', () => {
        for (const rim of [w.front, w.rear]) {
          // the showroom's ruler runs from 20 to 90 mm
          expect(rim.depthMm.value).toBeGreaterThanOrEqual(20);
          expect(rim.depthMm.value).toBeLessThanOrEqual(90);
          if (rim.internalMm) expect(rim.internalMm.value).toBeGreaterThanOrEqual(17);
          if (rim.externalMm) expect(rim.externalMm.value).toBeLessThanOrEqual(46);
          if (rim.internalMm && rim.externalMm)
            expect(rim.externalMm.value - rim.internalMm.value).toBeGreaterThanOrEqual(4);
          expect(rim.spokes.value).toBeGreaterThanOrEqual(12);
          expect(rim.spokes.value).toBeLessThanOrEqual(32);
        }
        // a front rim deeper than the rear is rare enough to look like a slip: the note must say so
        if (w.front.depthMm.value > w.rear.depthMm.value)
          expect(w.note).toContain('The front rim is the deeper one');
        if (w.weightG) {
          expect(w.weightG.value).toBeGreaterThan(800);
          expect(w.weightG.value).toBeLessThan(2200);
        }
      });

      it('lists a narrowest tyre no wider than its widest', () => {
        const [least, most, best] = [w.tyreMinMm?.value, w.tyreMaxMm?.value, w.tyreBestMm];
        if (least && most) expect(least).toBeLessThan(most);
        // a tyre has to be wider than the rim is inside
        const inside = w.front.internalMm?.value ?? 0;
        if (least) expect(least).toBeGreaterThan(inside);
        if (!best) return;
        // and what is suggested lies within what is listed
        expect(best.from.value).toBeGreaterThan(inside);
        expect(best.from.value).toBeLessThanOrEqual(best.to.value);
        if (least) expect(best.from.value).toBeGreaterThanOrEqual(least);
        if (most) expect(best.to.value).toBeLessThanOrEqual(most);
      });

      it('says in its note what was not read, or was counted in pictures', () => {
        if (!w.front.internalMm || !w.front.externalMm) expect(w.note).toMatch(/width/);
        if (w.front.spokes.kind === 'measured') expect(w.note).toMatch(/spokes were counted/);
      });

      it('is lettered with its own name, in capitals, a few times round', () => {
        expect(w.lettering.text).toBe(w.lettering.text.toUpperCase());
        expect(w.lettering.text).toContain(w.maker.toUpperCase());
        expect(w.lettering.text.length).toBeLessThanOrEqual(22);
        expect(w.lettering.repeats).toBeGreaterThanOrEqual(1);
        expect(w.lettering.repeats).toBeLessThanOrEqual(4);
      });
    });
  }
});
