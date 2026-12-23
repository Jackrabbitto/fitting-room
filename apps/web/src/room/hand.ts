/*
 * Handing the rider a picture, when they press for it: by the phone's own share sheet where the
 * browser offers one, and as a saved file where it does not.
 */

declare global {
  interface Window {
    /** A site that shows this page in a frame, and saves files its own way, puts that way here. */
    handOver?: (file: File) => Promise<unknown>;
  }
}

export interface Way {
  /** Whether it can be sent on from there as well as saved. */
  sends: boolean;
  hand: () => Promise<unknown>;
}

/** The way to hand a file over here, or null where there is none. */
export function wayToHand(file: File, address: string): Way | null {
  const { handOver } = window;
  if (handOver) return { sends: true, hand: () => handOver(file) };
  if (navigator.canShare?.({ files: [file] }))
    return { sends: true, hand: () => navigator.share({ files: [file] }) };
  // in another site's frame a page may not start a download, and is not told that it may not
  if (window.self !== window.top) return null;
  return {
    sends: false,
    hand: async () => {
      const link = document.createElement('a');
      link.href = address;
      link.download = file.name;
      link.click();
    },
  };
}

/** Whether the rider only thought better of it, which is no failure. */
export const wasDeclined = (why: unknown): boolean => {
  const { name, code } = (why ?? {}) as { name?: string; code?: string };
  return name === 'AbortError' || code === 'declined';
};
