import { useEffect, useMemo, useReducer } from 'react';
import { renderSwap, renderTyre } from '@fitting-room/core';
import { fittedOn, retyredFor, sideOf, type Bare } from '../tryon/fit.ts';
import { wheelPicture, type WheelChoice } from '../tryon/pictures.ts';
import { AS_IT_IS, type OwnTyre } from '../tryon/tyres.ts';
import { onlyChanged } from './changed.ts';

/*
 * Wheels put on the bike before they are asked for: the one in the middle of the row first, then its
 * neighbours, so that moving along the row is only a matter of which is laid over the photo.
 *
 * Only the parts of the photo that a wheel changes are kept, a megabyte or two a pair. They are drawn on
 * the page's own thread, in steps of some twenty milliseconds, and never while the row is moving: a step
 * then would hold a rolling wheel up.
 */

/** A pair of wheels as it goes on this photo: what to lay over it, and where, in the photo's pixels. */
export interface Fitting {
  parts: readonly { image: HTMLCanvasElement; x: number; y: number }[];
  /** How much higher the left tyre ends now, and the right one, being lower than the ones in the photo. */
  lifts: readonly [number, number];
}

/** The bike as it was photographed. */
export const AS_PHOTOGRAPHED: Fitting = { parts: [], lifts: [0, 0] };

/** How many pairs are kept. */
const KEPT = 12;

function canvasOf(box: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = box.width;
  canvas.height = box.height;
  canvas.getContext('2d')?.putImageData(box, 0, 0);
  return canvas;
}

interface Bike {
  bare: Bare;
  ownTyre: OwnTyre | null;
  choices: readonly WheelChoice[];
}

export class Workshop {
  private readonly made = new Map<string, Fitting>();
  private readonly missing = new Set<string>();
  private wanted: readonly string[] = [];
  private busy = false;
  private closed = false;
  private readonly bike: Bike;
  private readonly moving: () => boolean;
  private readonly tell: () => void;

  /**
   * @param moving whether something on the screen is moving that must not be held up
   * @param tell   told whenever a pair is ready, or could not be fetched
   */
  constructor(bike: Bike, moving: () => boolean, tell: () => void) {
    this.bike = bike;
    this.moving = moving;
    this.tell = tell;
  }

  /** Says which pairs are wanted, the most wanted first. */
  want(ids: readonly string[]) {
    this.wanted = ids;
    void this.work();
  }

  get(id: string): Fitting | null {
    return this.made.get(id) ?? null;
  }

  /** Whether a wheel's picture did not come. */
  lacks(id: string): boolean {
    return this.missing.has(id);
  }

  again() {
    this.missing.clear();
    this.tell();
    void this.work();
  }

  open() {
    this.closed = false;
  }

  close() {
    this.closed = true;
  }

  private async work() {
    if (this.busy) return;
    this.busy = true;
    for (;;) {
      const id = this.wanted.find((one) => !this.made.has(one) && !this.missing.has(one));
      if (this.closed || !id) break;
      try {
        const fitting = await this.make(id);
        if (this.closed) break;
        if (fitting) this.made.set(id, fitting);
      } catch {
        this.missing.add(id);
      }
      for (const old of this.made.keys()) {
        if (this.made.size <= KEPT) break;
        if (!this.wanted.includes(old)) this.made.delete(old);
      }
      this.tell();
    }
    this.busy = false;
  }

  /** Between two steps: lets the page draw, and waits for whatever moves to come to rest. */
  private async rest() {
    do await new Promise((done) => setTimeout(done, this.moving() ? 60 : 0));
    while (this.moving() && !this.closed);
  }

  private async make(id: string): Promise<Fitting | null> {
    const { bare, ownTyre, choices } = this.bike;
    const choice = choices.find(({ set }) => set.id === id);
    if (!choice) throw new Error(`There is no picture of ${id}.`);
    await this.rest();
    const rear = await wheelPicture(choice.photos.rear);
    await this.rest();
    const front = await wheelPicture(choice.photos.front);
    const parts: Fitting['parts'][number][] = [];
    for (const { layer, picture, inner } of fittedOn(choice.set, { rear, front }, bare)) {
      await this.rest();
      if (this.closed) return null;
      const box = new ImageData(layer.w, layer.h);
      renderSwap(layer, picture, inner, box.data);
      onlyChanged(box.data, layer.orig, layer.w, layer.h);
      parts.push({ image: canvasOf(box), x: layer.x0, y: layer.y0 });
    }
    // a wheel that will not take the tyres on the bike is shown on the nearest size its maker gives
    const tyres = ownTyre && retyredFor(choice.set, ownTyre, AS_IT_IS, bare);
    const lifts: [number, number] = [0, 0];
    for (const { layer, look } of tyres ?? []) {
      await this.rest();
      if (this.closed) return null;
      const box = new ImageData(layer.w, layer.h);
      if (!renderTyre(layer, look, box.data)) continue;
      parts.push({ image: canvasOf(box), x: layer.x0, y: layer.y0 });
      const side = sideOf(layer === bare.layers.rear.tyre ? 'rear' : 'front', bare.facesLeft);
      lifts[side === 'left' ? 0 : 1] = layer.tall - look.tall;
    }
    return { parts, lifts };
  }
}

/**
 * The workshop for the bike that is open: a new one whenever its photo, its scale or its tyres change.
 *
 * @param soon whether there will be one shortly, once the old wheels are out of the photo
 */
export function useWorkshop(
  { bare, ownTyre, choices }: { bare: Bare | null } & Omit<Bike, 'bare'>,
  wanted: readonly string[],
  moving: () => boolean,
  soon: boolean,
): Workshop | null {
  const [, hear] = useReducer((n: number) => n + 1, 0);
  const shop = useMemo(
    () => bare && new Workshop({ bare, ownTyre, choices }, moving, hear),
    [bare, ownTyre, choices, moving],
  );
  useEffect(() => {
    shop?.open();
    return () => shop?.close();
  }, [shop]);
  // until then the first wheels' picture can come, so that nothing is waited for twice
  const first = soon && !shop ? choices.find(({ set }) => set.id === wanted[0])?.photos : undefined;
  useEffect(() => {
    if (first) void Promise.all([wheelPicture(first.rear), wheelPicture(first.front)]).catch(() => undefined);
  }, [first]);
  const list = wanted.join(' ');
  useEffect(() => shop?.want(list.split(' ').filter(Boolean)), [shop, list]);
  return shop;
}
