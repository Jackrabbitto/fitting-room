import type { BikeMeasure, BikeReading, BikeStudy, KnownSizes } from '@fitting-room/core';
import type { Answer, Ask, ReadyWheel } from './bike.worker.ts';
import type { WorkingPhoto } from './photo.ts';

/* The page's side of the worker: questions out, answers back as promises. */

interface Waiting {
  done: (answer: Answer) => void;
  fail: (why: Error) => void;
  step?: (share: number) => void;
}

/** Thrown at whoever was waiting when another photo took this one's place. */
export class Overtaken extends Error {}

export interface ReadyWheels {
  rear: ReadyWheel;
  front: ReadyWheel;
}

const model = (name: string) => new URL(`models/${name}`, document.baseURI).href;
const models = () => ({ look: model('mobile-sam-look.wasm'), ask: model('mobile-sam-ask.wasm') });

export class BikeWork {
  private worker: Worker | null = null;
  private waiting = new Map<number, Waiting>();
  private count = 0;

  private start(): Worker {
    const worker = new Worker(new URL('./bike.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Answer & { id: number }>) => {
      const one = this.waiting.get(e.data.id);
      if (!one) return;
      if ('step' in e.data) {
        one.step?.(e.data.step);
        return;
      }
      this.waiting.delete(e.data.id);
      if ('failed' in e.data) one.fail(new Error(e.data.failed));
      else one.done(e.data);
    };
    worker.onerror = (e) => this.stop(new Error(e.message || 'The worker stopped.'));
    return worker;
  }

  private stop(why: Error) {
    this.worker?.terminate();
    this.worker = null;
    const all = [...this.waiting.values()];
    this.waiting.clear();
    for (const one of all) one.fail(why);
  }

  private ask(ask: Ask, step?: (share: number) => void, give: Transferable[] = []): Promise<Answer> {
    this.worker ??= this.start();
    const id = ++this.count;
    const worker = this.worker;
    return new Promise((done, fail) => {
      this.waiting.set(id, { done, fail, step });
      worker.postMessage({ id, ...ask }, give);
    });
  }

  /** Fetches the model for a photo the rider is about to choose. Nobody waits for it. */
  warm() {
    this.worker ??= this.start();
    this.worker.postMessage({ id: 0, do: 'warm', models: models() } satisfies Ask & { id: number });
  }

  /** Hands a photo over and reads its wheels, or only hands it over when it has been read before. */
  async open(photo: WorkingPhoto, read = true): Promise<BikeReading | null> {
    // whatever was still being worked out was about another photo
    if (this.waiting.size) this.stop(new Overtaken('Another photo was opened.'));
    const copy = (p: { W: number; H: number; pixels: ImageData }) => ({
      W: p.W,
      H: p.H,
      px: new Uint8ClampedArray(p.pixels.data),
    });
    const mine = copy(photo);
    const finer = photo.finer && copy(photo.finer);
    const answer = await this.ask({ do: 'open', photo: mine, finer, read }, undefined, [
      mine.px.buffer,
      ...(finer ? [finer.px.buffer] : []),
    ]);
    return 'reading' in answer ? answer.reading : null;
  }

  /**
   * Looks for the wheels again, more slowly, in a photo the first reading could not make out: one
   * taken from an angle, say. Where the rider has tapped the wheels, it looks there. The first time,
   * this fetches the model.
   */
  async closer(
    step: (share: number) => void,
    near?: { x: number; y: number }[],
  ): Promise<BikeReading | null> {
    const answer = await this.ask({ do: 'closer', near, models: models() }, step);
    return 'reading' in answer ? answer.reading : null;
  }

  /** Works out what stands in front of the wheels. The first time, this fetches the model. */
  async study(first: BikeReading, known: KnownSizes, step: (share: number) => void): Promise<BikeStudy> {
    const answer = await this.ask({ do: 'study', first, known, models: models() }, step);
    if (!('study' in answer)) throw new Error('The photo could not be looked at.');
    return answer.study;
  }

  /** Takes the old rims and spokes out, so that another wheel can go in, and unrolls the tyres. */
  async ready(study: BikeStudy, measure: BikeMeasure): Promise<ReadyWheels> {
    const answer = await this.ask({ do: 'ready', study, measure });
    if (!('layers' in answer)) throw new Error('The wheels could not be taken out.');
    return answer.layers;
  }

  close() {
    this.stop(new Overtaken('Closed.'));
  }
}
