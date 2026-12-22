import { describe, expect, it } from 'vitest';
import {
  DEPTH_MAX,
  DEPTH_MIN,
  TAPE_PAD,
  changeLabel,
  depthAtPercent,
  snapDepth,
  tapePercent,
  withDepth,
} from './tape.ts';

describe('the tape measure', () => {
  it('runs from 20 to 90 mm with a clear margin at each end', () => {
    expect(tapePercent(DEPTH_MIN)).toBe(TAPE_PAD);
    expect(tapePercent(DEPTH_MAX)).toBe(100 - TAPE_PAD);
    expect(tapePercent(55)).toBe(50);
    expect(tapePercent(5)).toBe(TAPE_PAD);
    expect(tapePercent(500)).toBe(100 - TAPE_PAD);
  });

  it('reads back the depth under any point', () => {
    for (let mm = DEPTH_MIN; mm <= DEPTH_MAX; mm++) {
      expect(depthAtPercent(tapePercent(mm))).toBeCloseTo(mm, 9);
    }
  });

  it('holds whole millimetres within the tape', () => {
    expect(snapDepth(44.6)).toBe(45);
    expect(snapDepth(3)).toBe(DEPTH_MIN);
    expect(snapDepth(140)).toBe(DEPTH_MAX);
    expect(snapDepth(depthAtPercent(0))).toBe(DEPTH_MIN);
    expect(snapDepth(depthAtPercent(100))).toBe(DEPTH_MAX);
  });

  it('moves both rims together when linked, keeping a staggered pair staggered', () => {
    expect(withDepth({ rear: 55, front: 49 }, 'rear', 65, true)).toEqual({ rear: 65, front: 59 });
    expect(withDepth({ rear: 55, front: 49 }, 'front', 40, true)).toEqual({ rear: 46, front: 40 });
  });

  it('moves one rim alone when not linked', () => {
    expect(withDepth({ rear: 45, front: 45 }, 'rear', 62, false)).toEqual({ rear: 62, front: 45 });
    expect(withDepth({ rear: 45, front: 45 }, 'front', 30, false)).toEqual({ rear: 45, front: 30 });
  });

  it('stops each rim at the ends of the tape', () => {
    expect(withDepth({ rear: 80, front: 60 }, 'front', 85, true)).toEqual({ rear: 90, front: 85 });
    expect(withDepth({ rear: 45, front: 45 }, 'rear', 300, true)).toEqual({ rear: 90, front: 90 });
  });

  it('hands back the same depths when nothing changes', () => {
    const depths = { rear: 45, front: 45 };
    expect(withDepth(depths, 'rear', 45.2, true)).toBe(depths);
  });

  it('labels the change from the measured depth', () => {
    expect(changeLabel(62, 45)).toBe('+17');
    expect(changeLabel(40, 45)).toBe('\u22125');
    expect(changeLabel(45, 45.3)).toBe('');
  });
});
