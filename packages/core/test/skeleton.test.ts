import { describe, expect, it } from 'vitest';
import {
  barMove,
  cockpitPosition,
  frameSkeleton,
  saddleTop,
  type CockpitSetup,
  type FrameGeometry,
} from '../src/index.ts';

// A made-up small road frame. Not any maker's chart.
const frame: FrameGeometry = {
  stackMm: 500,
  reachMm: 370,
  headAngleDeg: 71.5,
  seatAngleDeg: 73.5,
  chainstayMm: 408,
  bbDropMm: 72,
  forkOffsetMm: 55,
  forkLengthMm: 370,
  seatTubeMm: 450,
};

const cockpit: CockpitSetup = {
  topCoverMm: 15,
  spacersMm: 20,
  stemClampMm: 40,
  stemLengthMm: 100,
  stemAngleDeg: -6,
};

const rad = (deg: number) => (deg * Math.PI) / 180;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('the frame skeleton', () => {
  const s = frameSkeleton(frame);

  it('puts both axles one bottom-bracket drop above the bottom bracket', () => {
    expect(s.bb).toEqual({ x: 0, y: 0 });
    expect(s.rearAxle.y).toBe(72);
    expect(s.frontAxle.y).toBe(72);
  });

  it('puts the rear axle one chainstay from the bottom bracket', () => {
    expect(dist(s.rearAxle, s.bb)).toBeCloseTo(408, 9);
    expect(s.rearAxle.x).toBeLessThan(0);
  });

  it('puts the head tube’s top at stack and reach', () => {
    expect(s.headTop).toEqual({ x: 370, y: 500 });
  });

  it('runs the head tube down the steering axis at the head angle', () => {
    const angle = Math.atan2(s.headTop.y - s.headBottom.y, s.headBottom.x - s.headTop.x);
    expect(angle).toBeCloseTo(rad(71.5), 9);
    expect(dist(s.headTop, s.headBottom)).toBeCloseTo(s.headTubeMm, 9);
    expect(s.headTubeMm).toBeGreaterThan(60);
    expect(s.headTubeMm).toBeLessThan(200);
  });

  it('puts the front axle one fork length from the crown, one offset ahead of the axis', () => {
    expect(dist(s.frontAxle, s.headBottom)).toBeCloseTo(370, 9);
    // distance from a point to the steering axis
    const dx = s.frontAxle.x - s.headTop.x;
    const dy = s.frontAxle.y - s.headTop.y;
    const offAxis = dx * s.steererForward.x + dy * s.steererForward.y;
    expect(offAxis).toBeCloseTo(55, 9);
  });

  it('adds up to a wheelbase and a front centre', () => {
    expect(s.wheelbaseMm).toBeCloseTo(s.frontAxle.x - s.rearAxle.x, 9);
    expect(s.frontCentreMm).toBeCloseTo(dist(s.frontAxle, s.bb), 9);
    expect(s.wheelbaseMm).toBeGreaterThan(960);
    expect(s.wheelbaseMm).toBeLessThan(1000);
  });

  it('grows the wheelbase by exactly what a longer chainstay adds', () => {
    const longer = frameSkeleton({ ...frame, chainstayMm: 420 });
    const added = Math.sqrt(420 ** 2 - 72 ** 2) - Math.sqrt(408 ** 2 - 72 ** 2);
    expect(longer.wheelbaseMm - s.wheelbaseMm).toBeCloseTo(added, 9);
  });

  it('pushes the front axle out by reach, one for one', () => {
    const longer = frameSkeleton({ ...frame, reachMm: 385 });
    expect(longer.wheelbaseMm - s.wheelbaseMm).toBeCloseTo(15, 9);
    expect(longer.headTubeMm).toBeCloseTo(s.headTubeMm, 9);
  });

  it('lengthens the head tube by what more stack needs along the axis', () => {
    const taller = frameSkeleton({ ...frame, stackMm: 530 });
    expect(taller.headTubeMm - s.headTubeMm).toBeCloseTo(30 / Math.sin(rad(71.5)), 9);
  });

  it('takes a head tube length in place of a fork length, and works the fork out', () => {
    const fromHeadTube = frameSkeleton({ ...frame, forkLengthMm: undefined, headTubeMm: s.headTubeMm });
    expect(fromHeadTube.forkLengthMm).toBeCloseTo(370, 9);
    expect(fromHeadTube.headBottom.x).toBeCloseTo(s.headBottom.x, 9);
    expect(fromHeadTube.wheelbaseMm).toBeCloseTo(s.wheelbaseMm, 9);
    // a longer head tube on the same stack leaves a shorter fork, and the wheelbase alone
    const taller = frameSkeleton({ ...frame, forkLengthMm: undefined, headTubeMm: s.headTubeMm + 20 });
    expect(taller.forkLengthMm).toBeLessThan(370);
    expect(taller.wheelbaseMm).toBeCloseTo(s.wheelbaseMm, 9);
  });

  it('refuses a frame with neither', () => {
    expect(() => frameSkeleton({ ...frame, forkLengthMm: undefined })).toThrow(
      /fork length or its head tube/,
    );
  });

  it('runs the seat tube up at the seat angle', () => {
    expect(dist(s.seatTop, s.bb)).toBeCloseTo(450, 9);
    expect(Math.atan2(s.seatTop.y, -s.seatTop.x)).toBeCloseTo(rad(73.5), 9);
  });
});

describe('the cockpit', () => {
  it('stacks cover, spacers and stem up the steering axis', () => {
    const s = frameSkeleton(frame);
    const c = cockpitPosition(frame, cockpit);
    expect(dist(c.stemBase, s.headTop)).toBeCloseTo(15 + 20 + 20, 9);
    expect(dist(c.stackTop, s.headTop)).toBeCloseTo(15 + 20 + 40, 9);
    expect(dist(c.barClamp, c.stemBase)).toBeCloseTo(100, 9);
  });

  it('holds a -17 degree stem about level on a 73 degree head angle', () => {
    const c = cockpitPosition({ ...frame, headAngleDeg: 73 }, { ...cockpit, stemAngleDeg: -17 });
    expect(c.stemAlong.y).toBeCloseTo(0, 9);
    expect(c.stemAlong.x).toBeCloseTo(1, 9);
  });

  it('moves the bar back and up along the steering axis with each spacer', () => {
    const move = barMove(frame, cockpit, { ...cockpit, spacersMm: 30 });
    expect(move.x).toBeCloseTo(-10 * Math.cos(rad(71.5)), 9);
    expect(move.y).toBeCloseTo(10 * Math.sin(rad(71.5)), 9);
    expect(Math.hypot(move.x, move.y)).toBeCloseTo(10, 9);
  });

  it('moves the bar along the stem with each centimetre of stem', () => {
    const c = cockpitPosition(frame, cockpit);
    const move = barMove(frame, cockpit, { ...cockpit, stemLengthMm: 110 });
    expect(move.x).toBeCloseTo(10 * c.stemAlong.x, 9);
    expect(move.y).toBeCloseTo(10 * c.stemAlong.y, 9);
  });

  it('raises the bar when the stem is flipped up', () => {
    const move = barMove(frame, cockpit, { ...cockpit, stemAngleDeg: 6 });
    expect(move.y).toBeGreaterThan(15);
    expect(move.x).toBeLessThan(0);
  });

  it('reports no move for no change', () => {
    expect(barMove(frame, cockpit, { ...cockpit })).toEqual({ x: 0, y: 0 });
  });
});

describe('the saddle', () => {
  it('sits its height from the bottom bracket, along the seat tube', () => {
    const top = saddleTop(frame, 700);
    expect(Math.hypot(top.x, top.y)).toBeCloseTo(700, 9);
    expect(Math.atan2(top.y, -top.x)).toBeCloseTo(rad(73.5), 9);
  });
});
