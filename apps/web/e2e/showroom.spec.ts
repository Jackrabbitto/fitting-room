import { expect, test, type Page } from '@playwright/test';

/*
 * The showroom, driven in Chrome: it opens at phone size with every control in reach, each
 * control changes the bike and its numbers, and the page talks to no other site.
 *
 * Sizes: 390 by 760 is what the prototype was driven at. 390 by 664 is what Safari leaves an
 * iPhone once its bars are showing. 360 by 640 is a small Android phone.
 */

const PHONE = { width: 390, height: 760 };
const PHONES = [PHONE, { width: 390, height: 664 }, { width: 360, height: 640 }];
const DESKTOP = { width: 1280, height: 800 };
const LYING_DOWN = { width: 844, height: 390 };

const depth = (page: Page, wheel: 'rear' | 'front') => page.getByTestId(`depth-${wheel}`);
const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Part families' }).getByRole('button', { name, exact: true });
const choice = (page: Page, group: string, name: string) =>
  page.getByRole('group', { name: group }).getByRole('button', { name, exact: true });
const bike = (page: Page) => page.getByTestId('showroom');

async function open(page: Page, size = PHONE, path = '/') {
  await page.setViewportSize(size);
  await page.goto(path);
  await expect(depth(page, 'rear')).toHaveText('45');
  await expect(bike(page)).toBeVisible();
  await page.waitForTimeout(500); // the first frames
}

/** Drags a ruler to a value, given the ruler's range. */
async function dragRuler(page: Page, testId: string, to: number, min: number, max: number) {
  const box = (await page.getByTestId(testId).boundingBox())!;
  const x = (v: number) => box.x + (box.width * (5 + ((v - min) / (max - min)) * 90)) / 100;
  const y = box.y + box.height / 2;
  const from = Number(await page.getByTestId(testId).getByRole('slider').inputValue());
  await page.mouse.move(x(from), y);
  await page.mouse.down();
  for (let step = 1; step <= 6; step++) await page.mouse.move(x(from + ((to - from) * step) / 6), y);
  await page.mouse.up();
}

/** A picture of the bike as drawn, for telling one state from another. */
const picture = async (page: Page) => {
  await page.waitForTimeout(350);
  return bike(page).screenshot();
};

test.describe('the showroom', () => {
  // Without the opening camera move, every check starts from the same picture.
  test.use({ reducedMotion: 'reduce' });

  test('opens on a bike, with the wheels tab ready', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Fitting Room');
    await expect(page.getByRole('heading', { name: 'Fitting Room' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use my bike' })).toBeVisible();
    await expect(depth(page, 'rear')).toHaveText('45');
    await expect(depth(page, 'front')).toHaveText('45');
    await expect(page.getByTestId('wheelbase')).toHaveText('981');
    await expect(tab(page, 'Wheels')).toHaveAttribute('aria-current', 'true');
    await expect(bike(page)).toHaveAccessibleName(/frame size 54.*Rear rim 45 millimetres/);
    await expect(page.getByRole('alert')).toHaveCount(0);

    // Something is drawn: a flat, empty canvas would compress to almost nothing.
    expect((await picture(page)).byteLength).toBeGreaterThan(30_000);
  });

  for (const size of PHONES) {
    test(`fits a ${size.width} by ${size.height} phone with every control on screen`, async ({ page }) => {
      await open(page, size);
      const doc = await page.evaluate(() => ({
        w: document.documentElement.scrollWidth,
        h: document.documentElement.scrollHeight,
      }));
      expect(doc.w).toBeLessThanOrEqual(size.width);
      expect(doc.h).toBeLessThanOrEqual(size.height);

      for (const name of ['Bike', 'Wheels', 'Cockpit', 'Saddle', 'Extras', 'Colour']) {
        await tab(page, name).click();
        const panel = page.locator('.panel');
        const box = (await panel.boundingBox())!;
        // nothing in a panel spills out of it, or off the screen
        const spill = await panel.evaluate((el) => {
          const edge = el.getBoundingClientRect();
          return [...el.querySelectorAll('button, input, .ruler, p, .readout')]
            .map((child) => child.getBoundingClientRect())
            .filter(
              (r) =>
                r.width > 0 &&
                (r.top < edge.top - 1 ||
                  r.bottom > edge.bottom + 1 ||
                  r.left < -0.5 ||
                  r.right > innerWidth + 0.5),
            ).length;
        });
        expect(spill, `${name} panel`).toBe(0);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      }
      for (const control of [
        page.getByRole('button', { name: 'Use my bike' }),
        tab(page, 'Bike'),
        tab(page, 'Colour'),
      ]) {
        const box = (await control.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height + 0.5);
      }

      // The bike is the hero: it keeps at least a third of the screen's height, clear of the controls.
      const tray = (await page.getByRole('region', { name: 'Parts' }).boundingBox())!;
      const header = (await page.getByRole('banner').boundingBox())!;
      expect(tray.y - (header.y + header.height)).toBeGreaterThan(size.height * 0.33);
    });
  }

  test('stands the tray beside the bike on a wide screen and on a phone lying down', async ({ page }) => {
    for (const size of [DESKTOP, LYING_DOWN]) {
      await open(page, size);
      const tray = (await page.getByRole('region', { name: 'Parts' }).boundingBox())!;
      expect(tray.x).toBeGreaterThan(size.width * 0.5);
      expect(tray.y + tray.height).toBeLessThanOrEqual(size.height + 0.5);
      await expect(tab(page, 'Colour')).toBeInViewport();
    }
  });

  test('one drag of the ruler deepens both rims, and the bike changes with it', async ({ page }) => {
    await open(page);
    const before = await picture(page);
    await dragRuler(page, 'ruler-rear-rim-depth', 62, 20, 90);
    await expect(depth(page, 'rear')).toHaveText('62');
    await expect(depth(page, 'front')).toHaveText('62');
    await expect(page.getByRole('button', { name: /Rear rim/ })).toContainText('+17 from 45');
    await expect(bike(page)).toHaveAccessibleName(/Rear rim 62 millimetres deep, front rim 62/);
    expect(Buffer.compare(before, await picture(page))).not.toBe(0);
  });

  test('sets front and rear separately once “Both” is off', async ({ page }) => {
    await open(page);
    await page.getByText('Both').click();
    await page.getByRole('button', { name: /Front rim/ }).click();
    await expect(page.getByRole('button', { name: /Front rim/ })).toHaveAttribute('aria-pressed', 'true');
    await dragRuler(page, 'ruler-front-rim-depth', 60, 20, 90);
    await expect(depth(page, 'front')).toHaveText('60');
    await expect(depth(page, 'rear')).toHaveText('45');

    // Linked again, a staggered pair stays staggered.
    await page.getByText('Both').click();
    await page.getByRole('button', { name: /Rear rim/ }).click();
    await dragRuler(page, 'ruler-rear-rim-depth', 50, 20, 90);
    await expect(depth(page, 'rear')).toHaveText('50');
    await expect(depth(page, 'front')).toHaveText('65');
  });

  test('works from the keyboard', async ({ page }) => {
    await open(page, DESKTOP);
    const slider = page.getByRole('slider', { name: 'Rear rim depth' });
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(depth(page, 'rear')).toHaveText('47');
    await page.keyboard.press('End');
    await expect(depth(page, 'rear')).toHaveText('90');
    await page.keyboard.press('Home');
    await expect(depth(page, 'rear')).toHaveText('20');
    await expect(depth(page, 'front')).toHaveText('20');
  });

  test('flags a rim over the UCI road-race limit', async ({ page }) => {
    await open(page);
    await dragRuler(page, 'ruler-rear-rim-depth', 65, 20, 90);
    await expect(page.getByText('Over UCI road limit')).toHaveCount(0);
    await dragRuler(page, 'ruler-rear-rim-depth', 66, 20, 90);
    await expect(page.getByText('Over UCI road limit')).toHaveCount(2);
  });

  test('changes tyre width and sidewall', async ({ page }) => {
    await open(page);
    const before = await picture(page);
    await choice(page, 'Tyre width', '32').click();
    await expect(choice(page, 'Tyre width', '32')).toHaveAttribute('aria-pressed', 'true');
    const wider = await picture(page);
    expect(Buffer.compare(before, wider)).not.toBe(0);
    await choice(page, 'Sidewall', 'tan').click();
    expect(Buffer.compare(wider, await picture(page))).not.toBe(0);
  });

  test('shows where the bar goes as spacers and stem change', async ({ page }) => {
    await open(page);
    await tab(page, 'Cockpit').click();
    await expect(page.getByTestId('bar-move')).toHaveText('Bar 0 fwd 0 up');
    await expect(page.getByText('Preview, not a bike fit')).toBeVisible();
    const before = await picture(page);

    await dragRuler(page, 'ruler-spacers', 0, 0, 40);
    await expect(page.getByTestId('spacers')).toHaveText('0');
    await expect(page.getByTestId('bar-move')).toHaveText('Bar +6 fwd \u221219 up');
    expect(Buffer.compare(before, await picture(page))).not.toBe(0);

    await page.getByRole('button', { name: /^Stem \d/ }).click();
    await dragRuler(page, 'ruler-stem-length', 120, 80, 130);
    await expect(page.getByTestId('stem')).toHaveText('120');
    await choice(page, 'Stem angle', '\u221217°').click();
    await expect(choice(page, 'Stem angle', '\u221217°')).toHaveAttribute('aria-pressed', 'true');
  });

  test('widens the bar, seen from the front', async ({ page }) => {
    await open(page);
    await tab(page, 'Cockpit').click();
    const side = await picture(page);
    await page.getByRole('button', { name: /^Bar width/ }).click();
    await expect(page.getByTestId('bar-width')).toHaveText('400');
    const front = await picture(page);
    expect(Buffer.compare(side, front)).not.toBe(0); // the camera has gone round to the front
    await dragRuler(page, 'ruler-bar-width', 440, 360, 440);
    await expect(page.getByTestId('bar-width')).toHaveText('440');
    expect(Buffer.compare(front, await picture(page))).not.toBe(0);
    // width moves the hands apart, not forward or up
    await expect(page.getByTestId('bar-move')).toHaveText('Bar 0 fwd 0 up');
  });

  test('swaps stem and bar for a one-piece cockpit, which sets its own angle', async ({ page }) => {
    await open(page);
    await tab(page, 'Cockpit').click();
    await choice(page, 'Stem angle', '+6°').click();
    await expect(page.getByTestId('bar-move')).not.toHaveText('Bar 0 fwd 0 up');
    const twoPiece = await picture(page);
    await choice(page, 'Cockpit type', 'One piece').click();
    await expect(page.getByTestId('one-piece-angle')).toContainText('\u22126°');
    await expect(page.getByRole('group', { name: 'Stem angle' })).toHaveCount(0);
    await expect(page.getByTestId('bar-move')).toHaveText('Bar 0 fwd 0 up');
    expect(Buffer.compare(twoPiece, await picture(page))).not.toBe(0);
  });

  test('raises the saddle and shows more post', async ({ page }) => {
    await open(page);
    await tab(page, 'Saddle').click();
    await expect(page.getByTestId('saddle-height')).toHaveText('730');
    await expect(page.getByTestId('post')).toHaveText('180');
    await page.getByRole('slider', { name: 'Saddle height' }).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('saddle-height')).toHaveText('740');
    await expect(page.getByTestId('post')).toHaveText('190');
  });

  test('finds a large bottle that will not sit in a small frame', async ({ page }) => {
    await open(page);
    await tab(page, 'Extras').click();
    await expect(page.getByTestId('bottles')).toHaveText(
      'Fit a cage to see how a bottle sits in this frame.',
    );
    await choice(page, 'Bottle cages', 'Two').click();
    await choice(page, 'Bottle size', '750 ml').click();
    await expect(page.getByTestId('bottles')).toHaveText(
      /^Side view: \d+ mm between bottles, \d+ mm under the top tube\.$/,
    );
    await tab(page, 'Bike').click();
    await choice(page, 'Frame size', '49').click();
    await tab(page, 'Extras').click();
    await expect(page.getByTestId('bottles')).toHaveText(
      /^In the side view a bottle overlaps the top tube by \d+ mm\.$/,
    );
    await choice(page, 'Bottle size', '500 ml').click();
    await expect(page.getByTestId('bottles')).toHaveText(/^Side view:/);
  });

  test('repaints the frame and the tape', async ({ page }) => {
    await open(page);
    await tab(page, 'Colour').click();
    await expect(page.getByTestId('finish')).toHaveText('Chrome · Black tape');
    const chrome = await picture(page);
    await choice(page, 'Frame finish', 'Bonk blue').click();
    await expect(page.getByTestId('finish')).toHaveText('Bonk blue · Black tape');
    const blue = await picture(page);
    expect(Buffer.compare(chrome, blue)).not.toBe(0);
    await choice(page, 'Bar tape', 'Pink').click();
    await expect(page.getByTestId('finish')).toHaveText('Bonk blue · Pink tape');
    expect(Buffer.compare(blue, await picture(page))).not.toBe(0);
  });

  test('stands the bike in a white studio when asked', async ({ page }) => {
    await open(page);
    await tab(page, 'Colour').click();
    await expect(page.locator('.app')).toHaveAttribute('data-backdrop', 'showroom');
    const dark = await picture(page);
    const inkBefore = await page.locator('.mark h1').evaluate((el) => getComputedStyle(el).color);
    await choice(page, 'Backdrop', 'White studio').click();
    await expect(page.locator('.app')).toHaveAttribute('data-backdrop', 'white');
    expect(Buffer.compare(dark, await picture(page))).not.toBe(0);
    // the page's ink turns dark with it
    const inkAfter = await page.locator('.mark h1').evaluate((el) => getComputedStyle(el).color);
    expect(inkAfter).not.toBe(inkBefore);
    await choice(page, 'Backdrop', 'Showroom').click();
    await expect(page.locator('.app')).toHaveAttribute('data-backdrop', 'showroom');
  });

  test('changes frame size, and the wheelbase with it', async ({ page }) => {
    await open(page);
    await tab(page, 'Bike').click();
    await expect(page.getByRole('group', { name: 'Frame size' }).getByRole('button')).toHaveText([
      '44',
      '49',
      '50',
      '52',
      '54',
      '56',
      '58',
    ]);
    await expect(page.getByTestId('stack')).toHaveText('545');
    await choice(page, 'Frame size', '44').click();
    await expect(page.getByTestId('size')).toHaveText('44');
    await expect(page.getByTestId('wheelbase')).toHaveText('970');
    await expect(page.getByTestId('stack')).toHaveText('485');
    await choice(page, 'Frame size', '58').click();
    await expect(page.getByTestId('wheelbase')).toHaveText('1000');
    await tab(page, 'Wheels').click();
    await expect(depth(page, 'rear')).toHaveText('45');
  });

  test('turns the bike when asked, and when dragged', async ({ page }) => {
    await open(page);
    const side = await picture(page);
    await choice(page, 'View', 'Rear').click();
    await expect(choice(page, 'View', 'Rear')).toHaveAttribute('aria-pressed', 'true');
    const rear = await picture(page);
    expect(Buffer.compare(side, rear)).not.toBe(0);

    const box = (await bike(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.45);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height * 0.45, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(900); // the drag glides to rest
    expect(Buffer.compare(rear, await picture(page))).not.toBe(0);
  });

  test('says when own-photo measuring is not built yet', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('status')).toBeHidden();
    await page.getByRole('button', { name: 'Use my bike' }).click();
    await expect(page.getByRole('status')).toContainText('sample frame');
  });

  test('shows how long a frame takes when asked to', async ({ page }) => {
    await open(page, PHONE, '/?perf');
    await dragRuler(page, 'ruler-rear-rim-depth', 80, 20, 90);
    await expect(page.getByTestId('timings')).toHaveText(/frame \d+\.\d ms/);
  });
});

test.describe('the opening', () => {
  test('shows the bike from the front quarter, then turns it side on', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/');
    // The turn comes 1.4 s after the page is up, which a slow machine may not catch in the act:
    // what can be relied on is where it ends. A machine that draws the scene in software can
    // take a long while to get there.
    await expect(choice(page, 'View', 'Side')).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 });
    await expect(choice(page, 'View', '3/4')).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('privacy', () => {
  test.use({ reducedMotion: 'reduce' });

  test('asks no other site for anything, and raises no errors', async ({ page, baseURL }) => {
    const requests: string[] = [];
    const problems: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    page.on('console', (m) => {
      // WebGL drawn in software chats about performance; that is not the page's doing
      if (m.type() === 'error' || /Content Security Policy|Refused to/i.test(m.text()))
        problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(String(e)));

    await open(page);
    await dragRuler(page, 'ruler-rear-rim-depth', 72, 20, 90);
    for (const name of ['Cockpit', 'Saddle', 'Extras', 'Colour']) await tab(page, name).click();
    await choice(page, 'Frame finish', 'Paper').click();
    await page.waitForTimeout(400);

    expect(requests.length).toBeGreaterThan(3);
    const elsewhere = requests.filter(
      (url) => !url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:'),
    );
    expect(elsewhere).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('is served with headers that give a photo nowhere else to go', async ({ request }) => {
    const response = await request.get('/');
    const csp = response.headers()['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('unsafe');
    expect(response.headers()['referrer-policy']).toBe('no-referrer');
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
  });
});

test.describe('installing', () => {
  test('carries a manifest and icons that load', async ({ page, request }) => {
    await page.goto('/');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    const manifest = await (await request.get(href!)).json();
    expect(manifest.name).toBe('Fitting Room');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
    for (const icon of manifest.icons) {
      const response = await request.get(icon.src);
      expect(response.ok(), icon.src).toBe(true);
      expect(response.headers()['content-type']).toContain('image/png');
    }
    const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
    expect((await request.get(touch!)).ok()).toBe(true);
  });
});

/*
 * `npm run shots` saves real screenshots to shots/ at the repository root, to look at before
 * calling a screen done. They are not compared with anything.
 */
test.describe('screenshots @shots', () => {
  test.use({ reducedMotion: 'reduce', deviceScaleFactor: 2 });
  for (const [name, size] of [
    ['phone-390x760', PHONE],
    ['phone-390x664', PHONES[1]],
    ['phone-lying-down-844x390', LYING_DOWN],
    ['desktop-1280x800', DESKTOP],
  ] as const) {
    test(name, async ({ page }) => {
      await open(page, size);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `../../shots/${name}.png` });
      await choice(page, 'View', '3/4').click();
      await dragRuler(page, 'ruler-rear-rim-depth', 62, 20, 90);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `../../shots/${name}-front-62mm.png` });
    });
  }
});
