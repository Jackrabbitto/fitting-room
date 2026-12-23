/* What moves on the screen, so that work which would hold it up can wait until it has come to rest. */

let until = 0;

/** Says that something will be moving for so long from now. */
export const moves = (ms: number) => {
  until = Math.max(until, performance.now() + ms);
};

export const isMoving = (): boolean => performance.now() < until;

/** Whether whoever is looking has asked their device for less motion. */
export const isStill = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
