import { expect, test, type Page } from '@playwright/test';

/*
 * M0's acceptance check for the app: the shell opens at phone size.
 *
 * Sizes: 390 by 760 is what the prototype was driven at. 390 by 664 is what Safari leaves an
 * iPhone 14 once its bars are showing. 360 by 640 is a small Android phone.
 */

const PHONE = { width: 390, height: 760 };
const PHONES = [PHONE, { width: 390, height: 664 }, { width: 360, height: 640 }];
const DESKTOP = { width: 1280, height: 800 };
const LYING_DOWN = { width: 844, height: 390 };

/** The sample bike's wheels in the 1600 by 1000 picture, from the drawing's own numbers. */
const S = 1600 / 1905;
const WHEELS = [800 - 495 * S, 800 + 495 * S].map((cx) => ({ cx, cy: 865 - 339 * S, ro: 317 * S }));

const depth = (page: Page, wheel: 'rear' | 'front') => page.getByTestId(`depth-${wheel}`);
const slider = (page: Page) => page.getByRole('slider');
const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Parts' }).getByRole('button', { name });

async function open(page: Page, size = PHONE, path = '/') {
  await page.setViewportSize(size);
  await page.goto(path);
  await expect(depth(page, 'rear')).toHaveText('45');
  await expect(page.getByTestId('ruler').locator('text').first()).toBeVisible();
}

/** The picture on the canvas, as it stands. */
const pixels = (page: Page) =>
  page.getByTestId('photo').evaluate((c: HTMLCanvasElement) => {
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    return { width: c.width, height: c.height, data: Array.from(data) };
  });

/** Drags the tape from where the cursor stands to a depth in millimetres. */
async function dragTapeTo(page: Page, mm: number) {
  const box = (await page.getByTestId('tape').boundingBox())!;
  const x = (v: number) => box.x + (box.width * (4.5 + ((v - 20) / 70) * 91)) / 100;
  const y = box.y + box.height / 2;
  const from = Number(await slider(page).inputValue());
  await page.mouse.move(x(from), y);
  await page.mouse.down();
  for (let step = 1; step <= 8; step++) await page.mouse.move(x(from + ((mm - from) * step) / 8), y);
  await page.mouse.up();
}

test.describe('the app shell', () => {
  // Without the opening animation, every check starts from the same picture.
  test.use({ reducedMotion: 'reduce' });

  test('opens on the sample bike, already in try-on', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Fitting Room');
    await expect(page.getByRole('heading', { name: 'Fitting Room' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use my bike' })).toBeVisible();
    await expect(depth(page, 'rear')).toHaveText('45');
    await expect(depth(page, 'front')).toHaveText('45');
    await expect(page.getByTestId('under-tape')).toHaveText('Wheelbase reads 990 mm');

    // The bike is on the canvas: a black tyre over a pale wall.
    const shot = await pixels(page);
    const at = (x: number, y: number) => shot.data[(Math.round(y) * shot.width + Math.round(x)) * 4];
    const tyre = at(WHEELS[0].cx, WHEELS[0].cy - 328 * S);
    const wall = at(40, 40);
    expect(tyre).toBeLessThan(60);
    expect(wall).toBeGreaterThan(190);

    // The ruler counts real millimetres from the rear axle.
    const labels = await page.getByTestId('ruler').locator('text').allTextContents();
    expect(labels).toEqual(expect.arrayContaining(['0', '1000', 'mm']));
  });

  for (const size of PHONES) {
    test(`fits a ${size.width} by ${size.height} phone with nothing to scroll`, async ({ page }) => {
      await open(page, size);
      const doc = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
      }));
      expect(doc.scrollWidth).toBeLessThanOrEqual(size.width);
      expect(doc.scrollHeight).toBeLessThanOrEqual(size.height);

      // Every control is on screen, whole, and big enough for a thumb.
      const controls = [
        page.getByRole('button', { name: 'Use my bike' }),
        page.getByRole('button', { name: /Rear rim/ }),
        page.getByRole('button', { name: /Front rim/ }),
        page.getByText('Move both'),
        page.getByTestId('tape'),
        ...['Wheels', 'Cockpit', 'Saddle', 'Extras', 'Colour'].map((name) => tab(page, name)),
      ];
      for (const control of controls) {
        const box = (await control.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width + 0.5);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height + 0.5);
      }
      for (const control of controls.filter((_, i) => i !== 3)) {
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }

      // The photo is the hero: it gets at least 85% of the width, whole.
      const photo = (await page.getByTestId('photo').boundingBox())!;
      expect(photo.width).toBeGreaterThanOrEqual(size.width * 0.85);
      expect(photo.width / photo.height).toBeCloseTo(1.6, 1);
    });
  }

  test('puts the photo beside the controls on a wide screen', async ({ page }) => {
    await open(page, DESKTOP);
    const photo = (await page.getByTestId('photo').boundingBox())!;
    const tape = (await page.getByTestId('tape').boundingBox())!;
    expect(photo.x + photo.width).toBeLessThan(tape.x);
    expect(photo.width).toBeGreaterThan(700);
    const doc = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(doc).toBeLessThanOrEqual(DESKTOP.height);
  });

  test('puts the photo beside the controls on a phone lying down', async ({ page }) => {
    await open(page, LYING_DOWN);
    const photo = (await page.getByTestId('photo').boundingBox())!;
    const tape = (await page.getByTestId('tape').boundingBox())!;
    expect(photo.x + photo.width).toBeLessThan(tape.x);
    expect(photo.height).toBeGreaterThan(200);
    const doc = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(doc).toBeLessThanOrEqual(LYING_DOWN.height);
  });

  test('one drag of the tape deepens both rims, and changes nothing else in the photo', async ({
    page,
  }) => {
    await open(page);
    const before = await pixels(page);
    await dragTapeTo(page, 70);
    await expect(depth(page, 'rear')).toHaveText('70');
    await expect(depth(page, 'front')).toHaveText('70');
    await expect(page.getByRole('button', { name: /Rear rim/ })).toContainText('Sample rim is 45, +25');
    const after = await pixels(page);

    let outside = 0;
    let hub = 0;
    let rim = 0;
    for (let y = 0; y < before.height; y++) {
      for (let x = 0; x < before.width; x++) {
        const i = (y * before.width + x) * 4;
        const same =
          before.data[i] === after.data[i] &&
          before.data[i + 1] === after.data[i + 1] &&
          before.data[i + 2] === after.data[i + 2] &&
          before.data[i + 3] === after.data[i + 3];
        if (same) continue;
        const r = Math.min(...WHEELS.map((w) => Math.hypot(x + 0.5 - w.cx, y + 0.5 - w.cy)));
        if (r >= WHEELS[0].ro) outside++;
        else if (r <= WHEELS[0].ro * 0.4) hub++;
        else rim++;
      }
    }
    expect(outside, 'pixels changed outside the wheels').toBe(0);
    expect(hub, 'pixels changed in the hub zones').toBe(0);
    expect(rim).toBeGreaterThan(20_000);
  });

  test('sets front and rear separately once “Move both” is off', async ({ page }) => {
    await open(page);
    await page.getByText('Move both').click();
    await page.getByRole('button', { name: /Front rim/ }).click();
    await expect(page.getByRole('button', { name: /Front rim/ })).toHaveAttribute('aria-pressed', 'true');
    await dragTapeTo(page, 60);
    await expect(depth(page, 'front')).toHaveText('60');
    await expect(depth(page, 'rear')).toHaveText('45');

    // Linked again, a staggered pair stays staggered.
    await page.getByText('Move both').click();
    await page.getByRole('button', { name: /Rear rim/ }).click();
    await dragTapeTo(page, 50);
    await expect(depth(page, 'rear')).toHaveText('50');
    await expect(depth(page, 'front')).toHaveText('65');
  });

  test('works from the keyboard', async ({ page }) => {
    await open(page, DESKTOP);
    await slider(page).focus();
    await expect(slider(page)).toHaveAccessibleName('Rear rim depth in millimetres');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(depth(page, 'rear')).toHaveText('47');
    await page.keyboard.press('End');
    await expect(depth(page, 'rear')).toHaveText('90');
    await page.keyboard.press('Home');
    await expect(depth(page, 'rear')).toHaveText('20');
    await expect(depth(page, 'front')).toHaveText('20');
  });

  test('flags a depth over the UCI road-race limit', async ({ page }) => {
    await open(page);
    await dragTapeTo(page, 65);
    await expect(page.getByTestId('under-tape')).toHaveText('Wheelbase reads 990 mm');
    await dragTapeTo(page, 66);
    await expect(page.getByTestId('under-tape')).toHaveText(
      'Deeper than 65 mm is over the UCI limit for road races.',
    );
  });

  test('says when a part of the app is not built yet', async ({ page }) => {
    await open(page);
    const notice = page.getByRole('status');
    await expect(notice).toBeHidden();
    await tab(page, 'Cockpit').click();
    await expect(notice).toHaveText('Cockpit is not built yet. It arrives with milestone M3.');
    await tab(page, 'Colour').click();
    await expect(notice).toHaveText('Colour is not built yet. It arrives with milestone M2.');
    await page.getByRole('button', { name: 'Use my bike' }).click();
    await expect(notice).toContainText('M1');
    await expect(tab(page, 'Wheels')).toHaveAttribute('aria-current', 'true');
    await expect(tab(page, 'Cockpit')).toHaveAccessibleName(/^Cockpit\s*, not built yet$/);
  });

  test('shows how long a redraw takes when asked to', async ({ page }) => {
    await open(page, PHONE, '/?perf');
    await dragTapeTo(page, 80);
    await expect(page.getByTestId('timings')).toHaveText(/redraw \d+\.\d ms · worst \d+\.\d ms/);
    await page.goto('/');
    await expect(page.getByTestId('timings')).toHaveCount(0);
  });
});

test.describe('the opening', () => {
  test('deepens the sample’s rims once, to show what the page does', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/');
    await expect(depth(page, 'rear')).toHaveText('62', { timeout: 6000 });
    await expect(depth(page, 'front')).toHaveText('62');
    await expect(page.getByRole('button', { name: /Rear rim/ })).toContainText('+17');
  });

  test('stops as soon as the rider takes over', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/');
    await expect(depth(page, 'rear')).toHaveText('45');
    await slider(page).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(depth(page, 'rear')).toHaveText('44');
    await page.waitForTimeout(2200);
    await expect(depth(page, 'rear')).toHaveText('44');
  });
});

test.describe('privacy', () => {
  test.use({ reducedMotion: 'reduce' });

  test('asks no other site for anything, and raises no errors', async ({ page, baseURL }) => {
    const requests: string[] = [];
    const problems: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(String(e)));

    await open(page);
    await dragTapeTo(page, 72);
    await tab(page, 'Saddle').click();
    await expect(page.getByRole('status')).toBeVisible();

    expect(requests.length).toBeGreaterThan(3);
    const elsewhere = requests.filter((url) => !url.startsWith(baseURL!) && !url.startsWith('data:'));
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
    ['phone-360x640', PHONES[2]],
    ['phone-lying-down-844x390', LYING_DOWN],
    ['desktop-1280x800', DESKTOP],
  ] as const) {
    test(name, async ({ page }) => {
      await open(page, size);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `../../shots/${name}.png` });
      await dragTapeTo(page, 70);
      await expect(depth(page, 'rear')).toHaveText('70');
      await page.screenshot({ path: `../../shots/${name}-70mm.png` });
    });
  }
});
