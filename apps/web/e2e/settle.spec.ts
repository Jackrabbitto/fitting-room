import { expect, test, type Page } from '@playwright/test';
import { drawing } from './drawings.ts';
import { COLOURS, photos, type Colour } from './photos.ts';

/*
 * The first screen, driven in Chrome: a bike, a question about it, and two wheels at a time to settle
 * it by eye; then the next visit, and a photo of the rider's own.
 *
 * The bike is a drawing and the wheels are drawn ones, each in a colour of its own, so that a check can
 * tell which is on the bike from the picture alone. The model that traces the frame is the real one.
 */

const PHONE = { width: 390, height: 664 };
const PHONES = [{ width: 390, height: 760 }, PHONE, { width: 360, height: 640 }, { width: 320, height: 568 }];

const question = (page: Page) => page.getByTestId('question');
const main = (page: Page) => page.getByTestId('main');
const side = (page: Page, letter: 'A' | 'B') => page.getByTestId(`side-${letter}`);
const tag = (page: Page) => page.getByTestId('tag');

/** Opens the page as a visit begins: on the sample bike, or on whatever was open the last time. */
async function visit(page: Page, size = PHONE) {
  await photos(page, 'many');
  await page.setViewportSize(size);
  await page.goto('/?photos');
}

/** Waits for the frame to be traced and both wheels drawn. */
const bothOn = (page: Page) =>
  expect(page.getByTestId('flip')).toBeVisible({ timeout: process.env.CI ? 150_000 : 60_000 });

/** How much of the picture in view is each stand-in wheel's colour, the front wheel's half and the rear's. */
const colours = (page: Page) =>
  page.locator('.layer[data-on="true"] canvas').evaluate((el, wheels) => {
    const canvas = el as HTMLCanvasElement;
    const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const hue = (r: number, g: number, b: number) => {
      const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
      if (most < 60 || most - least < 0.5 * most) return null;
      const h =
        most === r
          ? (g - b) / (most - least)
          : most === g
            ? 2 + (b - r) / (most - least)
            : 4 + (r - g) / (most - least);
      return (h * 60 + 360) % 360;
    };
    const known = Object.entries(wheels).map(([name, code]) => {
      const part = (at: number) => parseInt(code.slice(at, at + 2), 16);
      return { name, hue: hue(part(1), part(3), part(5))! };
    });
    const count: Record<string, [number, number]> = {};
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 4;
        const h = hue(data[o], data[o + 1], data[o + 2]);
        if (h === null) continue;
        const near = known.find((one) => Math.abs(((h - one.hue + 540) % 360) - 180) < 14);
        if (near) (count[near.name] ??= [0, 0])[x < width / 2 ? 0 : 1]++;
      }
    }
    return count;
  }, COLOURS);

/** Which stand-in wheel is on the bike in view, on both its wheels, and how much of it there is. */
async function onBike(page: Page): Promise<{ colour: Colour | 'none'; much: number }> {
  const found = Object.entries(await colours(page)).filter(([, halves]) => Math.min(...halves) > 400);
  if (!found.length) return { colour: 'none', much: 0 };
  expect(found, 'one kind of wheel at a time').toHaveLength(1);
  const [colour, [rear, front]] = found[0];
  return { colour: colour as Colour, much: rear + front };
}

/** The top of the picture in view, where no wheel is, as sums of its rows. */
const above = (page: Page) =>
  page.locator('.layer[data-on="true"] canvas').evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const rows = Math.floor(canvas.height * 0.22);
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, rows);
    const sums = new Array<number>(rows).fill(0);
    data.forEach((v, o) => (sums[Math.floor(o / 4 / canvas.width)] += v));
    return sums;
  });

/** Sees both, then keeps one of them. */
async function keep(page: Page, letter: 'A' | 'B') {
  await bothOn(page);
  if (/^See/.test((await main(page).textContent()) ?? '')) await main(page).click();
  if ((await tag(page).locator('b').textContent()) !== letter) await page.getByTestId('flip').click();
  await expect(tag(page).locator('b')).toHaveText(letter);
  await steady(page);
  await main(page).click();
}
/** A press in the first moment of a new question is taken for a stray one: wait it out. */
const steady = (page: Page) => page.waitForTimeout(400);
async function next(page: Page) {
  await steady(page);
  await main(page).click();
}

/** Whatever sticks out of the screen, and any words that stick out of what holds them. */
const spilled = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const seen = [...document.querySelectorAll('.app > :not(dialog, .notice) *')].filter(
      (el) => el.getBoundingClientRect().width > 0 && !el.closest('.visually-hidden, .layer'),
    );
    for (const el of seen) {
      const r = el.getBoundingClientRect();
      const scrolls = el.closest('.asks, .answer') !== null;
      const name = `${el.tagName.toLowerCase()}.${el.className}: ${(el.textContent ?? '').slice(0, 40)}`;
      if (r.left < -0.5 || r.right > innerWidth + 0.5 || (!scrolls && r.bottom > innerHeight + 0.5))
        out.push(name);
      const holder = el.closest('.side, .pill, .main, .line, .tag, .question')?.getBoundingClientRect();
      for (const node of holder ? el.childNodes : []) {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const t = range.getBoundingClientRect();
        if (t.left < holder!.left - 0.5 || t.right > holder!.right + 0.5) out.push(`words of ${name}`);
        if (t.top < holder!.top - 0.5 || t.bottom > holder!.bottom + 0.5)
          out.push(`words of ${name}, up or down`);
      }
    }
    return out;
  });

test.describe('the question', () => {
  test.use({ reducedMotion: 'reduce' });

  test('is settled by eye, two wheels at a time, and always against the rider’s own', async ({ page }) => {
    await visit(page);
    await expect(question(page)).toHaveText('How deep is too deep?');
    await expect(page.getByTestId('eyebrow')).toHaveText('On it now: ENVE SES 4.5 Pro, 49/55 mm');
    await bothOn(page);

    // the first is on the bike, and nothing says which it is
    await expect(tag(page).locator('b')).toHaveText('A');
    const shallow = await onBike(page);
    expect(shallow.colour).toBe('green');
    const tray = page.locator('.tray');
    await expect(tray).not.toContainText(/zipp|firecrest| mm| g\b/i);
    const still = await above(page);

    // the other takes its place, in the same spot: the picture differs in the wheels alone
    await page.getByTestId('flip').click();
    await expect(tag(page).locator('b')).toHaveText('B');
    const deep = await onBike(page);
    expect(deep.colour).toBe('magenta');
    expect(deep.much).toBeGreaterThan(shallow.much * 1.5);
    expect(await above(page)).toEqual(still);
    await expect(tray).not.toContainText(/zipp|firecrest| mm| g\b/i);

    // kept by eye, and only then the names, the depth, the weight and the limits
    await keep(page, 'B');
    await expect(side(page, 'A')).toContainText(/Zipp.*303 Firecrest.*29 to 44 mm tyres.*40 mm.*1,408 g/i);
    await expect(side(page, 'B')).toContainText(/Kept.*Zipp.*808 Firecrest.*80 mm.*1,635 g/i);
    await expect(page.getByTestId('line')).toContainText('You went 40 mm deeper, and 227 g heavier.');
    await expect(page.getByTestId('line').locator('em')).toHaveText('Not for UCI road races.');

    // a mind can be changed, and then the one kept meets one in between
    await page.getByRole('button', { name: 'Change to A' }).click();
    await expect(page.getByTestId('line')).toContainText('You went 40 mm shallower');
    await steady(page);
    await page.getByRole('button', { name: 'Change to B' }).click();
    await next(page);
    await expect(page.getByTestId('eyebrow')).toHaveText('Now against the Zipp 808 Firecrest');
    await expect(tag(page).locator('b')).toHaveText('B');
    await bothOn(page);
    expect((await onBike(page)).colour).toBe('cyan');
    await expect(side(page, 'A')).toContainText('808 Firecrest');
    await expect(side(page, 'B')).not.toContainText(/firecrest/i);
    await keep(page, 'B');
    await expect(page.getByTestId('line')).toContainText('You went 22 mm shallower, and 76 g lighter.');

    // the last to come is what is on the bike already, as it was photographed
    await next(page);
    await expect(page.getByTestId('eyebrow')).toHaveText('Now against what you own');
    await expect(side(page, 'B')).toContainText(/On it now: ENVE.*SES 4\.5 Pro.*49\/55 mm.*1,295 g/i);
    expect((await onBike(page)).colour).toBe('none');
    await expect(main(page)).toHaveText('Keep mine');
    await keep(page, 'B');

    // and keeping it is an answer like any other
    await expect(question(page)).toHaveText('Yours are deep enough.');
    await expect(page.getByTestId('answer')).toContainText(
      'Keep your wheels. You passed on 40, 58 and 80 mm.',
    );
    await expect(main(page)).toHaveText('Next Can I get this look lighter?');
    await expect(page.locator('.app')).not.toContainText(/\bfits?\b/i);
  });

  test('ends in a wheel worth a closer look, what to check first, and words for the shop', async ({
    page,
  }) => {
    await visit(page);
    await keep(page, 'B');
    await next(page);
    await keep(page, 'B');
    await next(page);
    await keep(page, 'A');
    await expect(question(page)).toHaveText('58 mm is your depth.');
    await expect(page.getByTestId('answer')).toContainText(
      'Worth a closer look. The 404 Firecrest is 6 mm deeper than yours, and 264 g heavier.',
    );
    const checks = page.getByTestId('checks');
    await expect(checks).toContainText('Zipp lists 28 to 35 mm tyres for it. Yours are 28 mm.');
    await expect(checks).toContainText('Not checked here: price, freehub and brake rotors. Ask the shop.');
    for (const letter of ['A', 'B'] as const)
      await expect(side(page, letter).getByRole('link', { name: 'Source' })).toHaveAttribute(
        'href',
        /^https:\/\//,
      );

    await page.getByRole('button', { name: 'Save or send' }).click();
    const sheet = page.getByRole('dialog', { name: 'Take it with you' });
    const picture = sheet.getByRole('img');
    await expect(picture).toBeVisible();
    const size = await picture.evaluate(async (el) => {
      const img = el as HTMLImageElement;
      await img.decode();
      return img.naturalWidth;
    });
    expect(size).toBe(1080);
    const saved = page.waitForEvent('download');
    await sheet.getByRole('button', { name: 'Save the picture' }).click();
    expect((await saved).suggestedFilename()).toBe('fitting-room.jpg');
    const message = sheet.getByTestId('message');
    await expect(message).toHaveValue(
      /^For my Cervélo S5, size 54, I’d go for the Zipp 404 Firecrest over the ENVE SES 4\.5 Pro on it now\./,
    );
    await expect(message).toHaveValue(/58 mm deep, 1,559 g, 28 to 35 mm tyres\. https:\/\//);
    await sheet.getByRole('button', { name: 'Close' }).click();

    // the next question starts from the wheel that was kept
    await expect(main(page)).toHaveText('Next Can I get 58 mm lighter?');
    await next(page);
    await expect(page.getByTestId('eyebrow')).toHaveText('You kept the Zipp 404 Firecrest');
    await expect(side(page, 'A')).toContainText('404 Firecrest');
    await bothOn(page);
    expect((await onBike(page)).colour).toBe('cyan');
  });

  test('can be the rider’s own: any two wheels', async ({ page }) => {
    await visit(page);
    await page.getByRole('button', { name: 'Ask another' }).click();
    await expect(question(page)).toHaveText('What do you want to know?');
    const asks = page.getByTestId('asks');
    await expect(asks.getByRole('button')).toHaveText([
      'How deep is too deep?',
      'Can I get this look lighter?',
      'Would gravel wheels suit it?',
      'Does anything beat mine?',
      'Any two wheels, side by side',
    ]);
    await asks.getByRole('button', { name: 'Any two wheels' }).click();
    const picker = page.getByRole('dialog', { name: 'Pick two to compare' });
    await expect(picker.getByRole('button', { name: 'Pick two' })).toBeDisabled();
    await picker.getByRole('button', { name: 'Scope Artech 6' }).click();
    await picker.getByRole('button', { name: 'Zipp 303 Firecrest' }).click();
    await picker.getByRole('button', { name: 'Compare these two' }).click();
    // it does not say which is which until one is kept
    await expect(question(page)).toHaveText('Zipp 303 Firecrest or Scope Artech 6?');
    await bothOn(page);
    const first = (await onBike(page)).colour;
    expect(['green', 'blue']).toContain(first);
    await expect(side(page, 'A')).not.toContainText(/303|artech/i);
    await keep(page, 'A');
    await expect(side(page, 'A')).toContainText(first === 'green' ? '303 Firecrest' : 'Artech 6');
    await expect(main(page)).toHaveText('Now against mine');
  });

  test('puts gravel wheels on a road bike, says what the makers publish, and leaves the call', async ({
    page,
  }) => {
    await visit(page);
    await page.getByRole('button', { name: 'Ask another' }).click();
    await page.getByRole('button', { name: 'Would gravel wheels suit it?' }).click();
    await keep(page, 'A');
    await expect(side(page, 'A')).toContainText('G SES 6.7 Pro');
    await expect(side(page, 'B')).toContainText('G23');
    await next(page);
    await keep(page, 'A');
    await expect(question(page)).toHaveText('On looks, gravel wheels suit it.');
    const flagged = page.getByTestId('checks').locator('.flagged').first();
    await expect(flagged).toContainText('Cervélo lists 34 mm');
    await expect(flagged).toContainText('Whether to run it is your call.');
    await expect(page.locator('.app')).not.toContainText(/\bfits?\b/i);
  });

  test('says when a wheel’s picture does not come, and fetches it when asked again', async ({ page }) => {
    await visit(page);
    let cut = true;
    await page.route('**/real/magenta.png', (route) => (cut ? route.abort() : route.fallback()));
    await page.reload();
    await expect(page.getByTestId('line')).toContainText('could not be fetched', { timeout: 60_000 });
    cut = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await bothOn(page);
    await page.getByTestId('flip').click();
    expect((await onBike(page)).colour).toBe('magenta');
  });

  for (const size of PHONES) {
    test(`keeps everything on a ${size.width} by ${size.height} screen`, async ({ page }) => {
      await visit(page, size);
      await bothOn(page);
      expect(await spilled(page), 'to choose from').toEqual([]);
      const before = (await page.locator('.photo-stage-wrap').boundingBox())!;
      expect(before.height).toBeGreaterThan(size.height * 0.34);
      await keep(page, 'B');
      expect(await spilled(page), 'kept').toEqual([]);
      // the bike stays where it was while the names come in under it
      expect(await page.locator('.photo-stage-wrap').boundingBox()).toEqual(before);
      await next(page);
      await keep(page, 'A');
      await next(page);
      await keep(page, 'A');
      await expect(page.getByTestId('answer')).toBeVisible();
      expect(await spilled(page), 'answered').toEqual([]);
      await page.getByRole('button', { name: 'My own question' }).click();
      expect(await spilled(page), 'asking').toEqual([]);
    });
  }
});

test.describe('the next visit', () => {
  test.use({ reducedMotion: 'reduce' });

  test('opens on the rider’s own photo and the question after the last', async ({
    page,
    context,
    baseURL,
  }) => {
    const away: string[] = [];
    const handed: string[] = [];
    const problems: string[] = [];
    const watch = (one: Page) => {
      one.on('request', (r) => {
        if (![baseURL!, 'data:', 'blob:'].some((start) => r.url().startsWith(start))) away.push(r.url());
        if (r.method() !== 'GET' || r.postDataBuffer()) handed.push(`${r.method()} ${r.url()}`);
      });
      one.on('console', (m) => {
        if (m.type() === 'error' || /Content Security Policy|Refused to/i.test(m.text()))
          problems.push(m.text());
      });
      one.on('pageerror', (e) => problems.push(String(e)));
    };
    watch(page);
    await visit(page);
    await page
      .getByTestId('picker')
      .setInputFiles({ name: 'mine.png', mimeType: 'image/png', buffer: drawing('slanted') });

    // it is the rider's bike, so the question is theirs too: they can ask while it is being measured
    await expect(question(page)).toHaveText('What do you want to know?');
    await page.getByRole('button', { name: 'How deep is too deep?' }).click();
    // and say what the answer can use while the frame is traced
    await expect(main(page)).toHaveText('Which wheels are on it now?');
    await main(page).click();
    await page
      .getByRole('dialog', { name: 'Which wheels are on it?' })
      .getByRole('button', { name: 'Scope Artech 6' })
      .click();
    await expect(page.getByTestId('eyebrow')).toHaveText('On it now: Scope Artech 6, 65 mm');
    // the two that are coming can be seen until they are on the bike, and are still not named
    for (const letter of ['A', 'B'] as const) {
      await expect(side(page, letter).locator('img')).toBeVisible();
      await expect(side(page, letter)).not.toContainText(/firecrest/i);
    }
    await bothOn(page);
    await expect(page.locator('.side img')).toHaveCount(0);
    expect((await onBike(page)).colour).toBe('green');
    await keep(page, 'A');
    await next(page);
    await keep(page, 'B');
    await next(page);
    await expect(side(page, 'B')).toContainText(/On it now: Scope.*Artech 6/i);
    await keep(page, 'A');
    await expect(question(page)).toHaveText('58 mm is your depth.');
    await page.close();

    const again = await context.newPage();
    watch(again);
    await visit(again);
    await expect(question(again)).toHaveText('Can I get 58 mm lighter?');
    await expect(again.getByTestId('eyebrow')).toHaveText('You kept the Zipp 404 Firecrest');
    // it was traced the last time: both wheels are on in a moment, with no word of help
    await expect(again.getByTestId('flip')).toBeVisible({ timeout: 20_000 });
    await expect(again.getByTestId('working')).toHaveCount(0);
    await expect(again.getByTestId('line')).toHaveText('');
    expect((await onBike(again)).colour).toBe('cyan');

    // nothing was handed to anyone, and all of it can be forgotten
    expect(away).toEqual([]);
    expect(handed).toEqual([]);
    expect(problems).toEqual([]);
    await again.getByTestId('bikes').click();
    const bikes = again.getByRole('dialog', { name: 'Bikes' });
    await expect(bikes.getByRole('button', { name: /^Your photo/ })).toBeVisible();
    await bikes.getByRole('button', { name: 'Forget them all' }).click();
    await again.reload();
    await expect(question(again)).toHaveText('How deep is too deep?');
    await expect(again.getByTestId('bikes')).toHaveText('Cervélo S5');
    await again.getByTestId('bikes').click();
    await expect(bikes.getByRole('button', { name: /^Your photo/ })).toHaveCount(0);
  });

  test('has what traces a photo on its way as soon as a rider reaches for one', async ({ page }) => {
    const fetched: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('mobile-sam-look')) fetched.push(r.url());
    });
    // the first bike cannot be traced here, so nothing that does it is there yet
    await page.route('**/models/**', (route) => route.abort());
    await visit(page);
    await expect(page.getByTestId('line')).toContainText('could not be traced', { timeout: 60_000 });
    await page.unroute('**/models/**');
    const before = fetched.length;

    await page.getByTestId('bikes').click();
    const reached = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Take or choose a photo' }).click();
    const chooser = await reached;
    await expect.poll(() => fetched.length).toBe(before + 1);

    // and it is fetched only the once: the photo that comes back is traced with it
    await chooser.setFiles({ name: 'mine.png', mimeType: 'image/png', buffer: drawing('slanted') });
    await expect(page.getByTestId('working')).toHaveText(/· (3[6-9]|[4-9]\d)%$/, { timeout: 60_000 });
    expect(fetched).toHaveLength(before + 1);
  });

  test('asks for a photo the device no longer has, and goes on from what was settled on it', async ({
    page,
  }) => {
    // what a browser that drops photos leaves behind, or a page that keeps the answers elsewhere
    const key = `own-${Date.UTC(2026, 11, 20).toString(36)}`;
    const deep = {
      q: 'deep',
      duels: [
        { a: 'zipp-303-firecrest', b: 'zipp-808-firecrest', kept: 'zipp-808-firecrest' },
        { a: 'zipp-404-firecrest', b: 'yours', kept: 'zipp-404-firecrest' },
      ],
      said: '58 mm is your depth.',
      on: '2026-12-20',
    };
    const left = {
      v: 1,
      last: key,
      bikes: { [key]: { known: { wheels: 'scope-artech-6' }, settled: [deep] } },
    };
    await page.addInitScript((notes) => {
      if (!localStorage.getItem('fitting-room')) localStorage.setItem('fitting-room', notes);
    }, JSON.stringify(left));
    await visit(page);

    // something real is there at once, and the way back to their own bike with it
    await expect(page.getByTestId('bikes')).toHaveText('Cervélo S5');
    const line = page.getByTestId('line');
    await expect(line).toContainText('Your photo of 20 Dec is no longer kept on this device.');
    // looking at the bikes there are loses nothing
    await page.getByTestId('bikes').click();
    const bikes = page.getByRole('dialog', { name: 'Bikes' });
    const theirs = bikes.getByRole('button', { name: /^Your photo of 20 Dec/ });
    await expect(theirs).toContainText('58 mm is your depth.');
    await expect(theirs).toContainText('Bring the photo again');
    await bikes.getByRole('button', { name: 'Close' }).click();
    // it is still offered on the visit after, until another bike is chosen
    await page.reload();
    await expect(line).toContainText('no longer kept on this device');

    const reached = page.waitForEvent('filechooser');
    await line.getByRole('button', { name: 'Bring it again' }).click();
    await (await reached).setFiles({ name: 'mine.png', mimeType: 'image/png', buffer: drawing('slanted') });
    await expect(page.getByTestId('eyebrow')).toHaveText('Last time you kept the Zipp 404 Firecrest');
    await expect(question(page)).toHaveText('Can I get 58 mm lighter?');
    await expect(line).not.toContainText('no longer kept');
    await bothOn(page);
    expect((await onBike(page)).colour).toBe('cyan');
    // it is the same bike as before, not another one
    await page.getByTestId('bikes').click();
    await expect(bikes.getByRole('button', { name: /^Your photo/ })).toHaveCount(1);
    await expect(theirs).not.toContainText('Bring the photo again');
    await expect(bikes.getByRole('button', { name: /^Wheels on it/ })).toContainText('Artech 6');
  });

  test('takes up a question that was left half way', async ({ page, context }) => {
    await visit(page);
    await keep(page, 'A');
    await next(page);
    await expect(page.getByTestId('eyebrow')).toHaveText('Now against the Zipp 303 Firecrest');
    await page.close();
    const again = await context.newPage();
    await visit(again);
    await expect(again.getByTestId('eyebrow')).toHaveText('Now against the Zipp 303 Firecrest');
    await expect(side(again, 'A')).toContainText('303 Firecrest');
    await bothOn(again);
    expect((await onBike(again)).colour).toBe('green');
  });

  test('works where nothing can be kept', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get: () => {
          throw new DOMException('denied', 'SecurityError');
        },
      });
      Object.defineProperty(window, 'indexedDB', { get: () => undefined });
    });
    await visit(page);
    await keep(page, 'B');
    await expect(side(page, 'B')).toContainText('808 Firecrest');
  });
});

test('a photo with no bike to be made out asks for a tap on each wheel', async ({ page }) => {
  await visit(page);
  await page
    .getByTestId('picker')
    .setInputFiles({ name: 'wall.png', mimeType: 'image/png', buffer: drawing('empty') });
  await expect(page.getByTestId('ask-taps')).toContainText('Two wheels could not be made out', {
    timeout: 60_000,
  });
  await page.getByRole('button', { name: 'How deep is too deep?' }).click();
  await expect(main(page)).toHaveText('Choose another photo');
});

test('a file that is not a photo leaves the bike that was there', async ({ page }) => {
  await visit(page);
  await expect(question(page)).toHaveText('How deep is too deep?');
  await page
    .getByTestId('picker')
    .setInputFiles({ name: 'notes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') });
  await expect(page.locator('.notice')).toHaveText('That file could not be opened as a photo.');
  await expect(question(page)).toHaveText('How deep is too deep?');
});
