import { createCanvas } from '@napi-rs/canvas';
import { expect, test, type Page } from '@playwright/test';
import { drawSampleBike, type SampleContext } from '@fitting-room/sample-bike';

/*
 * The first screen, driven in Chrome: a photo of a bike, measured by its wheels, with its rims
 * made deeper or shallower as a ruler is dragged.
 *
 * Riders' photos are not in the repository, so these run on the drawn sample bike (`?drawn`
 * asks for it even on a machine that holds real samples) and on drawings made here and handed
 * to the page the way a rider hands over a photo. Real photos are held to the ruler separately,
 * with `npm run ruler`.
 */

const PHONE = { width: 390, height: 760 };
const PHONES = [PHONE, { width: 390, height: 664 }, { width: 360, height: 640 }];
const DESKTOP = { width: 1280, height: 800 };

const depth = (page: Page, wheel: 'rear' | 'front') => page.getByTestId(`depth-${wheel}`);
const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Part families' }).getByRole('button', { name, exact: true });
const photo = (page: Page) => page.getByTestId('photo');

async function open(page: Page, size = PHONE) {
  await page.setViewportSize(size);
  await page.goto('/?drawn');
  // the photo is shown at once and measured a moment later
  await expect(page.getByTestId('wheelbase')).toBeVisible({ timeout: 30_000 });
}

/** Drags the rim ruler to a depth. */
async function dragTo(page: Page, to: number) {
  const ruler = page.getByTestId('ruler-rear-rim-depth');
  const box = (await ruler.boundingBox())!;
  const x = (v: number) => box.x + (box.width * (5 + ((v - 20) / 70) * 90)) / 100;
  const y = box.y + box.height / 2;
  const from = Number(await ruler.getByRole('slider').inputValue());
  await page.mouse.move(x(from), y);
  await page.mouse.down();
  for (let step = 1; step <= 6; step++) await page.mouse.move(x(from + ((to - from) * step) / 6), y);
  await page.mouse.up();
}

/** The photo as it is on screen, as numbers: one row of brightness sums per band of the picture. */
const bands = (page: Page) =>
  photo(page).evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const c = canvas.getContext('2d')!;
    const { data, width, height } = c.getImageData(0, 0, canvas.width, canvas.height);
    const rows = 10;
    const sums = new Array<number>(rows).fill(0);
    for (let y = 0; y < height; y++) {
      const band = Math.min(rows - 1, Math.floor((y / height) * rows));
      for (let x = 0; x < width; x++) sums[band] += data[(y * width + x) * 4];
    }
    return sums;
  });

/** A drawing of a bike as a file, squeezed at a slant the way a real photo is, or with no bike in it. */
function drawing(kind: 'slanted' | 'empty'): Buffer {
  const W = 1500;
  const H = 1000;
  const canvas = createCanvas(W, H);
  const c = canvas.getContext('2d');
  c.fillStyle = '#c9cdc6';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#9da29a';
  c.fillRect(0, H * 0.86, W, H * 0.14);
  if (kind === 'slanted') {
    // 20 degrees off square: 0.94 as long along a direction 25 degrees from across
    const phi = (25 * Math.PI) / 180;
    const k = 0.94 - 1;
    const a = 1 + k * Math.cos(phi) ** 2;
    const b = k * Math.cos(phi) * Math.sin(phi);
    const d = 1 + k * Math.sin(phi) ** 2;
    c.translate(W / 2, H / 2);
    c.transform(a, b, b, d, 0, 0);
    c.translate(-W / 2, -H / 2);
    drawSampleBike(c as unknown as SampleContext, W, H, {
      backdrop: false,
      rimDepthMm: { rear: 60, front: 40 },
    });
  }
  return canvas.toBuffer('image/png');
}

test.describe('the photo screen', () => {
  test.use({ reducedMotion: 'reduce' });

  test('opens on a bike already measured, with the rim ruler ready', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Fitting Room');
    await expect(page.getByRole('button', { name: 'Use my photo' })).toBeVisible();
    await expect(tab(page, 'Wheels')).toHaveAttribute('aria-current', 'true');
    // the sample bike is drawn with a 990 mm wheelbase and rims 45 mm deep, less its drawn lines
    const wheelbase = Number(await page.getByTestId('wheelbase').textContent());
    expect(Math.abs(wheelbase / 990 - 1)).toBeLessThan(0.01);
    for (const wheel of ['rear', 'front'] as const) {
      const mm = Number(await depth(page, wheel).textContent());
      expect(Math.abs(mm - 45)).toBeLessThanOrEqual(4);
    }
    await expect(page.getByTestId('tilt')).toHaveText(/^[0-3]°$/);
    await expect(page.getByTestId('wheels-note')).toContainText('Nothing outside the wheels changes');
  });

  for (const size of PHONES) {
    test(`keeps every control on a ${size.width} by ${size.height} screen`, async ({ page }) => {
      await open(page, size);
      for (const name of ['Photo', 'Wheels', 'Bike', 'Ruler']) {
        await tab(page, name).click();
        const spilled = await page.locator('.panel').evaluate((el) => {
          const edge = el.getBoundingClientRect();
          return [...el.querySelectorAll('button, a, input, .ruler, p, .readout, .strip, .segmented, .rules')]
            .filter((child) => {
              const r = child.getBoundingClientRect();
              if (r.width === 0) return false;
              const scrolls = child.parentElement?.closest('.strip, .segmented') != null;
              return (
                r.top < edge.top - 1 ||
                r.bottom > edge.bottom + 1 ||
                (!scrolls && (r.left < -0.5 || r.right > innerWidth + 0.5))
              );
            })
            .map(
              (child) =>
                `${child.tagName.toLowerCase()}.${child.className}: ${(child.textContent ?? '').slice(0, 40)}`,
            );
        });
        expect(spilled, `${name} tab`).toEqual([]);
      }
      // the photo keeps most of the screen above the tray
      const box = (await photo(page).boundingBox())!;
      expect(box.height).toBeGreaterThan(size.height * 0.3);
    });
  }

  test('makes the rims deeper as the ruler is dragged, and changes nothing above the wheels', async ({
    page,
  }) => {
    await open(page);
    const before = await bands(page);
    const rear = Number(await depth(page, 'rear').textContent());
    await dragTo(page, 75);
    await expect(depth(page, 'rear')).toHaveText('75');
    // both rims move by the same amount, so a staggered pair stays staggered
    const front = Number(await depth(page, 'front').textContent());
    expect(Math.abs(front - 75)).toBeLessThanOrEqual(Math.abs(rear - 45) + 4);
    await expect(page.getByText('Over UCI road limit').first()).toBeVisible();
    const after = await bands(page);
    // the top of the picture holds the saddle and bars, not the wheels: it is the same to the pixel
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    // the wheels are darker for having more rim
    expect(after[7]).toBeLessThan(before[7]);
  });

  test('shows the photo as taken while it is pressed', async ({ page }) => {
    await open(page);
    const before = await bands(page);
    await dragTo(page, 80);
    const changed = await bands(page);
    expect(changed).not.toEqual(before);
    const box = (await photo(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.getByText('As photographed')).toBeVisible();
    expect(await bands(page)).toEqual(before);
    await page.mouse.up();
    await expect(page.getByText('As photographed')).toBeHidden();
    expect(await bands(page)).toEqual(changed);
  });

  test('draws a named wheelset as deep as its maker publishes', async ({ page }) => {
    await open(page);
    await page
      .getByRole('group', { name: 'Wheelset' })
      .getByRole('button', { name: 'ENVE SES 4.5 Pro' })
      .click();
    await expect(depth(page, 'rear')).toHaveText('55');
    await expect(depth(page, 'front')).toHaveText('49');
    await expect(page.getByTestId('rim-facts')).toContainText('pair');
    await expect(page.getByTestId('wheels-note')).toContainText('The lettering is still your wheels’');
    // back to the ruler
    await page
      .getByRole('group', { name: 'Wheelset' })
      .getByRole('button', { name: 'Your rims By the ruler' })
      .click();
    await expect(page.getByTestId('ruler-rear-rim-depth')).toBeVisible();
  });

  test('says what published tyre sizes show, and never that a tyre fits', async ({ page }) => {
    await open(page);
    await tab(page, 'Bike').click();
    await page
      .getByRole('group', { name: 'Tyre width' })
      .getByRole('button', { name: '28', exact: true })
      .click();
    await tab(page, 'Wheels').click();
    await page
      .getByRole('group', { name: 'Wheelset' })
      .getByRole('button', { name: 'ENVE SES 4.5 Pro' })
      .click();
    await expect(page.getByTestId('tyres')).toContainText(/Published tyre sizes show no conflict|lists/);
    await expect(page.locator('.panel')).not.toContainText(/\bfits\b/i);
  });

  test('lets the bike be named, and holds the photo to its chart', async ({ page }) => {
    await open(page);
    await tab(page, 'Bike').click();
    await expect(page.getByTestId('bike-note')).toContainText('optional');
    await page.getByRole('group', { name: 'Bike' }).getByRole('button', { name: 'Cervélo S5' }).click();
    await expect(page.getByRole('group', { name: 'Frame size' })).toBeVisible();
    await expect(page.locator('.readout', { hasText: 'Wheelbase' })).toContainText('chart');
    await expect(page.getByTestId('bike-note')).toContainText('Cervélo’s wheelbase');
  });

  test('says how it measured, and shows the rings it found', async ({ page }) => {
    await open(page);
    const plain = await bands(page);
    await tab(page, 'Ruler').click();
    await expect(page.getByTestId('ruler-note')).toContainText('where tyre meets rim');
    await expect(page.getByTestId('read-rear')).toHaveText(/^\d\d\.\d$/);
    // the rings are drawn over the wheels
    expect(await bands(page)).not.toEqual(plain);
  });

  test('reads a rider’s own photo on the device, slant and all', async ({ page }) => {
    await open(page, DESKTOP);
    await page
      .getByTestId('picker')
      .setInputFiles({ name: 'bike.png', mimeType: 'image/png', buffer: drawing('slanted') });
    await expect(page.getByTestId('summary')).toContainText('Your photo', { timeout: 30_000 });
    await expect(page.getByTestId('tilt')).toHaveText(/^(19|20|21)°$/, { timeout: 30_000 });
    const wheelbase = Number(await page.getByTestId('wheelbase').textContent());
    expect(Math.abs(wheelbase / 990 - 1)).toBeLessThan(0.01);
    // drawn with a 60 mm rear rim and a 40 mm front one
    expect(Math.abs(Number(await depth(page, 'rear').textContent()) - 60)).toBeLessThanOrEqual(4);
    expect(Math.abs(Number(await depth(page, 'front').textContent()) - 40)).toBeLessThanOrEqual(4);
  });

  test('asks for a tap on each wheel when it cannot make out a bike', async ({ page }) => {
    await open(page);
    await page
      .getByTestId('picker')
      .setInputFiles({ name: 'wall.png', mimeType: 'image/png', buffer: drawing('empty') });
    await expect(page.getByTestId('ask-taps')).toContainText('Two wheels could not be made out', {
      timeout: 30_000,
    });
    await expect(page.getByTestId('wheelbase')).toHaveCount(0);
  });

  test('leads to the 3D showroom', async ({ page }) => {
    await open(page);
    await tab(page, 'Photo').click();
    await expect(page.getByTestId('photo-note')).toContainText('not sent anywhere');
    await page.getByRole('link', { name: '3D showroom' }).click();
    await expect(page).toHaveURL(/#showroom$/);
    await expect(page.getByTestId('showroom')).toBeVisible({ timeout: 30_000 });
  });
});

test.describe('the photo screen’s privacy', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sends a rider’s photo nowhere, and raises no errors', async ({ page, baseURL }) => {
    const requests: string[] = [];
    const problems: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    page.on('console', (m) => {
      if (m.type() === 'error' || /Content Security Policy|Refused to/i.test(m.text()))
        problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(String(e)));

    await open(page);
    const loaded = requests.length;
    await page
      .getByTestId('picker')
      .setInputFiles({ name: 'bike.png', mimeType: 'image/png', buffer: drawing('slanted') });
    await expect(page.getByTestId('tilt')).toHaveText(/^(19|20|21)°$/, { timeout: 30_000 });
    await dragTo(page, 70);
    for (const name of ['Bike', 'Ruler', 'Photo', 'Wheels']) await tab(page, name).click();
    await page.waitForTimeout(300);

    // after the page itself has loaded, the only thing fetched is the photo's own in-page address
    const since = requests
      .slice(loaded)
      .filter((url) => !url.startsWith('blob:') && !url.startsWith('data:'));
    expect(since).toEqual([]);
    const elsewhere = requests.filter(
      (url) => !url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:'),
    );
    expect(elsewhere).toEqual([]);
    expect(problems).toEqual([]);
  });
});
