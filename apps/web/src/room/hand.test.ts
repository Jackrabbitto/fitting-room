import { afterEach, describe, expect, it, vi } from 'vitest';
import { wayToHand } from './hand.ts';

const FILE = new File(['a picture'], 'fitting-room.jpg', { type: 'image/jpeg' });

/** A browser as far as handing a file over goes. */
function browser({ share, framed = false, own }: { share?: boolean; framed?: boolean; own?: boolean }) {
  const asked: string[] = [];
  const link = {
    href: '',
    download: '',
    click: () => asked.push(`saved ${link.download} from ${link.href}`),
  };
  const window: Record<string, unknown> = {};
  window.self = window;
  window.top = framed ? {} : window;
  if (own) window.handOver = async (file: File) => void asked.push(`handed ${file.name} to the host`);
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', { createElement: () => link });
  vi.stubGlobal('navigator', {
    ...(share !== undefined && { canShare: () => share }),
    share: async ({ files }: { files: File[] }) => void asked.push(`shared ${files[0].name}`),
  });
  return asked;
}

describe('handing the picture over', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens the phone’s own share sheet where there is one', async () => {
    const asked = browser({ share: true });
    const way = wayToHand(FILE, 'blob:one');
    expect(way?.sends).toBe(true);
    await way?.hand();
    expect(asked).toEqual(['shared fitting-room.jpg']);
  });

  it('saves it as a file where there is not', async () => {
    const asked = browser({});
    const way = wayToHand(FILE, 'blob:one');
    expect(way?.sends).toBe(false);
    await way?.hand();
    expect(asked).toEqual(['saved fitting-room.jpg from blob:one']);
  });

  it('goes by the site around the page where that gives a way, and offers none where it does not', async () => {
    const asked = browser({ share: false, framed: true, own: true });
    await wayToHand(FILE, 'blob:one')?.hand();
    expect(asked).toEqual(['handed fitting-room.jpg to the host']);
    // a page in another site’s frame may not start a download: a button for it would do nothing
    browser({ share: false, framed: true });
    expect(wayToHand(FILE, 'blob:one')).toBeNull();
  });
});
