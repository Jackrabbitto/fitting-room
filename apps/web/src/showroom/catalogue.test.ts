import { describe, expect, it } from 'vitest';
import { BIKES, GROUPSETS } from '@fitting-room/catalogue';
import { frameSkeleton } from '@fitting-room/core';
import { FRAME_LOOKS, crownDepth, roomTo, seatTubeStations } from './parts/frame.ts';
import {
  gears,
  overUci,
  overUciLimit,
  postShowing,
  sourcesOf,
  tyreReport,
  uciApplies,
  wheelbase,
} from './readouts.ts';
import {
  BAR_WIDTH_MAX,
  BAR_WIDTH_MIN,
  DEPTH_MAX,
  DEPTH_MIN,
  FRAMES,
  GRAVEL_TYRES,
  PLAIN_GEARING,
  PLAIN_RIM,
  PLAIN_SPOKES,
  ROAD_TYRES,
  SAMPLE,
  STEM_MAX,
  SHOWROOM_WHEELS,
  STEM_MIN,
  TYRE_GAP_MM,
  clearRadiusMm,
  frameOf,
  gearingOf,
  ordinaryFit,
  rimWidthOf,
  saddleRange,
  sizeOf,
  spokesOf,
  startingSpec,
  tyreRadiusMm,
  withBike,
  withGroupset,
  withRimDepth,
  withSize,
  withWheelset,
} from './spec.ts';

/*
 * Real bikes and named parts in the showroom: the catalogue's numbers reach the bike unchanged,
 * what is said about them is only what published numbers show, and the generic frame drawn on
 * them clears its tyres.
 */

describe('the frames on offer', () => {
  it('are the sample, then every bike in the catalogue', () => {
    expect(FRAMES.map((f) => f.id)).toEqual(['sample', ...BIKES.map((b) => b.id)]);
    expect(SAMPLE.maker).toBeUndefined();
    expect(FRAMES.slice(1).every((f) => f.maker)).toBe(true);
  });

  it('carry each chart’s numbers straight through to the drawing', () => {
    for (const bike of BIKES) {
      const frame = frameOf({ bike: bike.id });
      expect(frame.sizes.map((s) => s.id)).toEqual(bike.sizes.map((s) => s.id));
      for (const row of bike.sizes) {
        const size = sizeOf({ bike: bike.id, size: row.id });
        expect(size.geometry.stackMm).toBe(row.stackMm.value);
        expect(size.geometry.reachMm).toBe(row.reachMm.value);
        expect(size.geometry.headAngleDeg).toBe(row.headAngleDeg.value);
        expect(size.geometry.seatAngleDeg).toBe(row.seatAngleDeg.value);
        expect(size.geometry.chainstayMm).toBe(row.chainstayMm.value);
        expect(size.geometry.bbDropMm).toBe(row.bbDropMm.value);
        expect(size.geometry.forkOffsetMm).toBe(row.forkOffsetMm.value);
        expect(size.geometry.headTubeMm).toBe(row.headTubeMm.value);
        expect(size.geometry.seatTubeMm).toBe(row.seatTubeMm.value);
        expect(size.claimedWheelbaseMm).toBe(row.wheelbaseMm.value);
        // the wheelbase read back beside the bike is the drawing's, within 3 mm of the chart's
        expect(
          Math.abs(wheelbase(startingSpec(row.id, bike.id)) - row.wheelbaseMm.value),
        ).toBeLessThanOrEqual(3);
      }
    }
  });

  it('offer road tyres on road frames and wide ones on gravel frames', () => {
    for (const frame of FRAMES) {
      expect(frame.tyreWidths).toEqual(frame.family === 'gravel' ? GRAVEL_TYRES : ROAD_TYRES);
      expect(frame.tyreWidths).toContain(frame.startTyreMm);
      expect(frame.sizes.some((s) => s.id === frame.startSize)).toBe(true);
    }
  });

  it('start every size with parts the tray can show', () => {
    for (const frame of FRAMES) {
      for (const size of frame.sizes) {
        const spec = startingSpec(size.id, frame.id);
        const range = saddleRange(size);
        expect(spec.saddleHeightMm).toBeGreaterThan(range.min);
        expect(spec.saddleHeightMm).toBeLessThan(range.max);
        expect(postShowing(spec)).toBeGreaterThan(100);
        expect(postShowing(spec)).toBeLessThan(300);
        expect(spec.stemLengthMm).toBeGreaterThanOrEqual(STEM_MIN);
        expect(spec.stemLengthMm).toBeLessThanOrEqual(STEM_MAX);
        expect(spec.barWidthMm).toBeGreaterThanOrEqual(BAR_WIDTH_MIN);
        expect(spec.barWidthMm).toBeLessThanOrEqual(BAR_WIDTH_MAX);
        expect([165, 170, 172.5, 175]).toContain(size.crankMm);
      }
    }
  });

  it('give a taller frame a higher saddle, a longer crank, a wider bar and a longer stem, never less', () => {
    let last = ordinaryFit(480);
    for (let stack = 485; stack <= 650; stack += 5) {
      const fit = ordinaryFit(stack);
      expect(fit.saddleHeightMm).toBeGreaterThanOrEqual(last.saddleHeightMm);
      expect(fit.crankMm).toBeGreaterThanOrEqual(last.crankMm);
      expect(fit.barWidthMm).toBeGreaterThanOrEqual(last.barWidthMm);
      expect(fit.stemLengthMm).toBeGreaterThanOrEqual(last.stemLengthMm);
      last = fit;
    }
  });
});

describe('moving the parts onto another bike', () => {
  const built = {
    ...withWheelset(startingSpec(), 'enve-ses-4-5-pro'),
    finish: 'blue' as const,
    stemLengthMm: 130,
    saddleHeightMm: 700,
    barWidthMm: 440,
  };

  it('picks the size that puts the bar nearest where it was', () => {
    expect(withBike(built, 'cervelo-s5').size).toBe('54');
    expect(withBike(built, 'specialized-crux-5').size).toBe('52');
    expect(withBike({ ...startingSpec('44') }, 'cervelo-s5').size).toBe('48');
    expect(withBike({ ...startingSpec('58') }, 'canyon-aeroad-cfr').size).toBe('L');
    for (const frame of FRAMES) {
      const moved = withBike(built, frame.id);
      const from = sizeOf(built).geometry;
      const away = (g: { stackMm: number; reachMm: number }) =>
        Math.hypot(g.stackMm - from.stackMm, g.reachMm - from.reachMm);
      for (const other of frame.sizes)
        expect(away(sizeOf(moved).geometry)).toBeLessThanOrEqual(away(other.geometry));
    }
  });

  it('keeps the parts, and starts what depends on the frame afresh', () => {
    const moved = withBike(built, 'cervelo-s5');
    expect(moved.bike).toBe('cervelo-s5');
    expect(moved.wheelset).toBe('enve-ses-4-5-pro');
    expect(moved.rimDepthMm).toEqual({ rear: 55, front: 49 });
    expect(moved.finish).toBe('blue');
    const fresh = startingSpec('54', 'cervelo-s5');
    expect(moved.stemLengthMm).toBe(fresh.stemLengthMm);
    expect(moved.saddleHeightMm).toBe(fresh.saddleHeightMm);
    expect(moved.barWidthMm).toBe(fresh.barWidthMm);
  });

  it('arrives with a one-piece bar where the maker sells the bike with one, and not otherwise', () => {
    expect(withBike(built, 'cervelo-s5').cockpit).toBe('one-piece');
    expect(withBike(built, 'canyon-aeroad-cfr').cockpit).toBe('two-piece');
    expect(withBike({ ...built, cockpit: 'one-piece' as const }, 'canyon-aeroad-cfr').cockpit).toBe(
      'one-piece',
    );
  });

  it('swaps a tyre the new frame does not offer for the one it starts on', () => {
    const onGravel = withBike(built, 'canyon-grail-cfr');
    expect(onGravel.tyreWidthMm).toBe(45);
    expect(withBike(onGravel, 'specialized-tarmac-sl9').tyreWidthMm).toBe(28);
    expect(withBike({ ...built, tyreWidthMm: 35 }, 'canyon-grail-cfr').tyreWidthMm).toBe(35);
  });

  it('changes nothing when the bike is the one already shown', () => {
    expect(withBike(built, 'sample')).toBe(built);
  });

  it('keeps the bike when only its size changes', () => {
    const s5 = withBike(built, 'cervelo-s5');
    const bigger = withSize(s5, '58');
    expect(bigger.bike).toBe('cervelo-s5');
    expect(bigger.size).toBe('58');
    expect(wheelbase(bigger)).toBe(999);
  });
});

describe('a named wheelset', () => {
  const plain = startingSpec();

  it('brings its rims’ depths, widths and spokes', () => {
    const enve = withWheelset(plain, 'enve-ses-4-5-pro');
    expect(enve.wheelset).toBe('enve-ses-4-5-pro');
    expect(enve.rimDepthMm).toEqual({ rear: 55, front: 49 });
    expect(rimWidthOf(enve, 'front')).toEqual({ externalMm: 30.8, internalMm: 23.5 });
    expect(spokesOf(enve, 'front')).toBe(24);
    const scope = withWheelset(plain, 'scope-artech-4');
    expect(spokesOf(scope, 'front')).toBe(18);
    expect(spokesOf(scope, 'rear')).toBe(24);
    const gravel = withWheelset(plain, 'enve-g-ses-6-7-pro');
    expect(rimWidthOf(gravel, 'rear').externalMm).toBeGreaterThan(40);
  });

  it('leaves a plain rim as it was when none is named', () => {
    expect(rimWidthOf(plain, 'rear')).toEqual(PLAIN_RIM);
    expect(spokesOf(plain, 'rear')).toBe(PLAIN_SPOKES);
    const enve = withWheelset(plain, 'enve-ses-4-5-pro');
    const back = withWheelset(enve, null);
    expect(back.wheelset).toBeNull();
    expect(back.rimDepthMm).toEqual({ rear: 55, front: 49 });
    expect(withWheelset(plain, 'no-such-wheel').wheelset).toBeNull();
  });

  it('is let go of when a rim is dialled by hand', () => {
    const enve = withWheelset(plain, 'enve-ses-4-5-pro');
    const dialled = withRimDepth(enve, 'rear', 60, true);
    expect(dialled.wheelset).toBeNull();
    expect(dialled.rimDepthMm).toEqual({ rear: 60, front: 54 });
    expect(rimWidthOf(dialled, 'rear')).toEqual(PLAIN_RIM);
    // the same depth again is no change at all
    expect(withRimDepth(enve, 'rear', 55, true)).toBe(enve);
  });

  it('has depths the ruler can show, for every wheelset in the catalogue', () => {
    expect(SHOWROOM_WHEELS.length).toBeGreaterThan(20);
    for (const w of SHOWROOM_WHEELS) {
      const fitted = withWheelset(plain, w.id);
      for (const wheel of ['rear', 'front'] as const) {
        expect(fitted.rimDepthMm[wheel]).toBe(w[wheel].depthMm.value);
        expect(fitted.rimDepthMm[wheel]).toBeGreaterThanOrEqual(DEPTH_MIN);
        expect(fitted.rimDepthMm[wheel]).toBeLessThanOrEqual(DEPTH_MAX);
      }
    }
  });
});

describe('a named groupset', () => {
  const plain = startingSpec();

  it('starts as a plain two-ring set', () => {
    expect(gearingOf(plain)).toEqual(PLAIN_GEARING);
    expect(gears(plain)).toEqual({ rings: '52/36', cassette: '11\u201330', count: '2\u00d712' });
  });

  it('brings its chainrings and cassette, on the ones it starts with', () => {
    const xplr = withGroupset(plain, 'sram-red-xplr-axs-e1');
    expect(gearingOf(xplr).chainrings).toEqual([42]);
    expect(gearingOf(xplr).cassette).toEqual([10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46]);
    expect(gears(xplr)).toEqual({ rings: '42', cassette: '10\u201346', count: '1\u00d713' });
    const campag = withGroupset(plain, 'campagnolo-super-record-13');
    expect(gears(campag).count).toBe('2\u00d713');
    expect(gears({ ...campag, chainrings: 0 }).rings).toBe('55/39');
  });

  it('goes back to the plain set, and falls back when a choice is not one it has', () => {
    const xplr = withGroupset(plain, 'sram-red-xplr-axs-e1');
    expect(gearingOf(withGroupset(xplr, null))).toEqual(PLAIN_GEARING);
    expect(gearingOf({ ...xplr, chainrings: 99, cassette: 99 }).chainrings).toEqual([42]);
    expect(withGroupset(plain, 'no-such-set').groupset).toBeNull();
  });

  it('draws every chainring and cassette each groupset lists', () => {
    for (const set of GROUPSETS) {
      set.chainrings.forEach((rings, i) => {
        set.cassettes.forEach((cogs, j) => {
          const g = gearingOf({ ...withGroupset(plain, set.id), chainrings: i, cassette: j });
          expect(g.chainrings).toEqual(rings.value);
          expect(g.cassette).toEqual(cogs.value);
        });
      });
    }
  });
});

describe('what published tyre sizes show', () => {
  const plain = startingSpec();

  it('says nothing when nothing named gives a tyre size to hold it against', () => {
    expect(tyreReport(plain)).toBeNull();
    expect(tyreReport({ ...plain, tyreWidthMm: 35 })).toBeNull();
  });

  it('shows no conflict, or names the conflict and whose number it is', () => {
    const enve = withWheelset(plain, 'enve-ses-4-5-pro');
    expect(tyreReport(enve)).toEqual({
      text: 'Published tyre sizes show no conflict with a 28 mm tyre.',
      flag: false,
    });
    expect(tyreReport({ ...enve, tyreWidthMm: 25 })).toEqual({
      text: 'ENVE\u2019s narrowest tyre for this rim is 28 mm. A 25 is fitted.',
      flag: true,
    });
    const tarmac = withBike(plain, 'specialized-tarmac-sl9');
    expect(tyreReport(tarmac)?.flag).toBe(false);
    expect(tyreReport({ ...tarmac, tyreWidthMm: 35 })?.text).toBe(
      'Specialized\u2019s widest tyre for this frame is 32 mm. A 35 is fitted.',
    );
    const both = { ...withWheelset(tarmac, 'zipp-303-xplr-sw'), tyreWidthMm: 35 };
    expect(tyreReport(both)?.text).toBe(
      'Zipp\u2019s narrowest tyre for this rim is 40 mm, and Specialized\u2019s widest tyre for this frame is 32 mm. A 35 is fitted.',
    );
    const wide = {
      ...withWheelset(withBike(plain, 'canyon-grail-cfr'), 'zipp-303-s'),
      tyreWidthMm: 55,
    };
    expect(tyreReport(wide)?.text).toContain('Zipp\u2019s widest tyre for this rim is 44 mm');
  });

  it('never says a tyre fits, on any frame, wheelset and tyre', () => {
    for (const frame of FRAMES) {
      for (const wheels of [null, ...SHOWROOM_WHEELS.map((w) => w.id)]) {
        for (const tyre of frame.tyreWidths) {
          const spec = { ...withWheelset(startingSpec(undefined, frame.id), wheels), tyreWidthMm: tyre };
          const report = tyreReport(spec);
          if (report) expect(report.text).not.toMatch(/\bfits?\b|will fit|compatible|safe/i);
          if (report?.flag) expect(report.text).toMatch(/is fitted\.$/);
        }
      }
    }
  });
});

describe('the UCI road-race rim limit', () => {
  const deep = { ...startingSpec(), rimDepthMm: { rear: 80, front: 60 } };

  it('is held against road frames and road wheels', () => {
    expect(uciApplies(deep)).toBe(true);
    expect(overUci(deep, 'rear')).toBe(true);
    expect(overUci(deep, 'front')).toBe(false);
    expect(overUciLimit(deep)).toBe(true);
  });

  it('is not held against a gravel frame or a gravel wheelset', () => {
    const onGravel = { ...withBike(deep, 'specialized-crux-5'), rimDepthMm: deep.rimDepthMm };
    expect(uciApplies(onGravel)).toBe(false);
    expect(overUciLimit(onGravel)).toBe(false);
    const gravelWheels = withWheelset(startingSpec(), 'enve-g-ses-6-7-pro');
    expect(gravelWheels.rimDepthMm.rear).toBe(67);
    expect(overUciLimit(gravelWheels)).toBe(false);
  });
});

describe('where the numbers came from', () => {
  it('lists nothing for a made-up bike with plain parts', () => {
    expect(sourcesOf(startingSpec())).toEqual([]);
  });

  it('lists every named part, each number with its page and the day it was read', () => {
    const spec = withGroupset(
      withWheelset(withBike(startingSpec(), 'canyon-aeroad-cfr'), 'zipp-303-s'),
      'shimano-dura-ace-r9200',
    );
    const parts = sourcesOf(spec);
    expect(parts.map((p) => p.part)).toEqual([
      'Canyon Aeroad CFR, size S',
      'Zipp 303 S',
      'Shimano Dura-Ace R9200',
    ]);
    for (const part of parts) {
      expect(part.pages.length).toBeGreaterThan(0);
      for (const page of part.pages) {
        expect(page.url).toMatch(/^https:\/\//);
        expect(page.host).not.toMatch(/^www\.|\//);
        expect(page.readOn).toMatch(/^2[23] Dec 2026$/);
        expect(page.items.length).toBeGreaterThan(0);
      }
    }
    const frame = parts[0].pages.flatMap((p) => p.items);
    expect(frame).toContain('Stack 539 mm');
    expect(frame).toContain('Wheelbase 982 mm');
    // Canyon prints no fork offset: the one drawn is worked out, and says so
    expect(frame.find((item) => item.startsWith('Fork offset'))).toMatch(/\(worked out\)$/);
    expect(parts[0].note).toMatch(/worked out/);
    const gearsRead = parts[2].pages.flatMap((p) => p.items);
    expect(gearsRead).toEqual(['Chainrings 52/36', 'Cassette 11-12-13-14-15-16-17-19-21-24-27-30']);
  });

  it('marks a maker’s own fork offset as read, not worked out', () => {
    const items = sourcesOf(withBike(startingSpec(), 'cervelo-s5'))[0].pages.flatMap((p) => p.items);
    expect(items).toContain('Fork offset 46.5 mm');
  });
});

describe('the frame’s room for its wheels', () => {
  it('measures the room from a point to a wheel along a direction', () => {
    const axle = { x: 10, y: 0 };
    expect(roomTo({ x: 0, y: 0 }, { x: 1, y: 0 }, axle, 4)).toBeCloseTo(6, 9);
    expect(roomTo({ x: 0, y: 0 }, { x: -1, y: 0 }, axle, 4)).toBe(Infinity); // the wheel is behind
    expect(roomTo({ x: 0, y: 5 }, { x: 1, y: 0 }, axle, 4)).toBe(Infinity); // the line passes it by
    expect(roomTo({ x: 7, y: 0 }, { x: 1, y: 0 }, axle, 4)).toBeCloseTo(-1, 9); // already inside
  });

  // Every frame, every size, with the largest tyre on offer for it.
  for (const frame of FRAMES) {
    const look = FRAME_LOOKS[frame.family];
    const tyre = tyreRadiusMm(Math.max(...frame.tyreWidths));
    const clear = clearRadiusMm(frame);

    it(`${frame.maker ?? 'Sample'} ${frame.name}: is drawn clear of its largest tyre by the gap`, () => {
      expect(clear).toBeCloseTo(tyre + TYRE_GAP_MM, 9);
      for (const size of frame.sizes) {
        const s = frameSkeleton(size.geometry);

        // Seat tube: its rear face never comes nearer the tyre than the gap, and it is never
        // cut away to nothing.
        const rearward = { x: -s.seatUp.y, y: s.seatUp.x };
        const tail = look.seat.kamm ? Math.abs(look.seat.kamm) : 1;
        for (const station of seatTubeStations(s, look, clear)) {
          const face = (station.shift ?? 0) + tail * station.a;
          const room = roomTo(station.p, rearward, s.rearAxle, tyre);
          expect(room - face, `${size.id} seat tube`).toBeGreaterThanOrEqual(TYRE_GAP_MM - 0.01);
          expect(station.a, `${size.id} seat tube depth`).toBeGreaterThanOrEqual(8);
        }

        // Fork crown: its underside sits the gap above the tyre, on the steering axis.
        const depth = crownDepth(s, clear);
        expect(depth, `${size.id} crown`).toBeGreaterThan(12);
        expect(depth, `${size.id} crown`).toBeLessThan(70);
        const under = {
          x: s.headBottom.x - s.steererUp.x * depth,
          y: s.headBottom.y - s.steererUp.y * depth,
        };
        const toAxle = Math.hypot(under.x - s.frontAxle.x, under.y - s.frontAxle.y);
        expect(toAxle - tyre, `${size.id} crown to tyre`).toBeCloseTo(TYRE_GAP_MM, 1);
      }
    });
  }
});
