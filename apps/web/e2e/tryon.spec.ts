import { createCanvas } from '@napi-rs/canvas';
import { expect, test, type Page } from '@playwright/test';
import { drawSampleBike, type SampleContext } from '@fitting-room/sample-bike';
import { turned } from '@fitting-room/sample-bike/turned';
import { photos } from './photos.ts';

/*
 * The first screen, driven in Chrome: a photo of a bike, with other wheels put on it.
 *
 * Neither riders' photos nor makers' are in the repository, so these run on the drawn sample bike
 * (`?drawn` asks for it even on a machine that holds real samples), on drawings made here and
 * handed to the page the way a rider hands over a photo, and with a drawn wheel standing in for a
 * maker's (`?photos`). The segmentation model is the real one, running in the page.
 */

const PHONE = { width: 390, height: 760 };
const PHONES = [PHONE, { width: 390, height: 664 }, { width: 360, height: 640 }];
const DESKTOP = { width: 1280, height: 800 };

const depth = (page: Page, wheel: 'rear' | 'front') => page.getByTestId(`depth-${wheel}`);
const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Part families' }).getByRole('button', { name, exact: true });
const photo = (page: Page) => page.getByTestId('photo');

/** Opens on the drawn bike: with a maker's wheel to put on it, or in a build that carries none. */
async function open(page: Page, size = PHONE, wheels = false) {
  await photos(page, wheels);
  await page.setViewportSize(size);
  await page.goto(wheels ? '/?drawn&photos' : '/?drawn');
  // the photo is shown at once and measured a moment later
  await expect(page.getByTestId('depths')).toBeVisible({ timeout: 30_000 });
}

const wheelCard = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Wheels' }).getByRole('button', { name, exact: true });

/** Waits for the frame to be traced and the wheel picked to be on. */
const wheelOn = (page: Page) => expect(page.getByTestId('waiting')).toHaveCount(0, { timeout: 120_000 });

/** How many pixels of the photo on screen are the stand-in wheel's red, in each half of it. */
const red = (page: Page) =>
  photo(page).evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const half = [0, 0];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 4;
        if (data[o] > 70 && data[o] > 2.2 * data[o + 1] && data[o] > 2.2 * data[o + 2])
          half[x < width / 2 ? 0 : 1]++;
      }
    }
    return half;
  });

/** How many pixels of the photo on screen are the colour of a tan side wall, in each half of it. */
const tan = (page: Page) =>
  photo(page).evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const half = [0, 0];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [r, g, b] = data.subarray((y * width + x) * 4);
        if (r > 90 && r > 1.15 * g && g > 1.2 * b && r < 2.2 * g) half[x < width / 2 ? 0 : 1]++;
      }
    }
    return half;
  });

/** How many pixels of the photo on screen are black, as its tyres are. */
const black = (page: Page) =>
  photo(page).evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    // the canvas is empty above and below the photo
    for (let o = 0; o < data.length; o += 4)
      if (data[o + 3] && Math.max(data[o], data[o + 1], data[o + 2]) < 60) n++;
    return n;
  });

/** Says which bike it is, and which tyres are on it. */
async function nameBike(page: Page, { bike, tyre }: { bike?: string; tyre?: string }) {
  await tab(page, 'Measure').click();
  await page.getByRole('button', { name: 'Name my bike' }).click();
  const sheet = page.getByRole('dialog', { name: 'Name your bike' });
  if (bike) await sheet.getByRole('group', { name: 'Bike' }).getByRole('button', { name: bike }).click();
  if (tyre)
    await sheet
      .getByRole('group', { name: 'Tyre width' })
      .getByRole('button', { name: tyre, exact: true })
      .click();
  await sheet.getByRole('button', { name: 'Close' }).click();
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

/** The same bike from well round to one side, as if leaning on something: the front wheel nearer the camera. */
function fromAnAngle(yawDeg: number): Buffer {
  const flat = createCanvas(1905, 1190);
  drawSampleBike(flat.getContext('2d') as unknown as SampleContext, flat.width, flat.height);
  const { data } = flat.getContext('2d').getImageData(0, 0, flat.width, flat.height);
  const seen = turned(
    { px: data, W: flat.width, H: flat.height },
    { yawDeg, distance: 1.5, W: 1500, H: 1000, zoom: 0.85 },
  );
  const canvas = createCanvas(seen.W, seen.H);
  const c = canvas.getContext('2d');
  const image = c.createImageData(seen.W, seen.H);
  image.data.set(seen.px);
  c.putImageData(image, 0, 0);
  return canvas.toBuffer('image/png');
}

/** Everything in the tray that sticks out of it, where only rows that scroll sideways may. */
const spilled = (page: Page) =>
  page.locator('.panel').evaluate((el) => {
    const edge = el.getBoundingClientRect();
    return [...el.querySelectorAll('button, a, input, .ruler, p, .readout, .strip, .segmented, .wheel-strip')]
      .filter((child) => {
        const r = child.getBoundingClientRect();
        if (r.width === 0) return false;
        const scrolls = child.parentElement?.closest('.strip, .segmented, .wheel-strip, .near') != null;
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

test.describe('the photo screen', () => {
  test.use({ reducedMotion: 'reduce' });

  test('opens on a bike already measured', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Fitting Room');
    await expect(page.getByRole('button', { name: 'Use my photo' })).toBeVisible();
    await expect(page.getByTestId('on-now')).toHaveText('Your own wheels');
    // the sample bike is drawn with a 990 mm wheelbase and rims 45 mm deep, less its drawn lines
    for (const wheel of ['rear', 'front'] as const) {
      const mm = Number(await depth(page, wheel).textContent());
      expect(Math.abs(mm - 45)).toBeLessThanOrEqual(4);
    }
    await tab(page, 'Measure').click();
    const wheelbase = Number(await page.getByTestId('wheelbase').textContent());
    expect(Math.abs(wheelbase / 990 - 1)).toBeLessThan(0.01);
    await expect(page.getByTestId('tilt')).toHaveText(/^[0-3]°$/);
  });

  test('offers no wheel it has no picture of: without pictures there is only depth', async ({ page }) => {
    await open(page);
    await expect(tab(page, 'Wheels')).toHaveCount(0);
    await expect(tab(page, 'Depth')).toHaveAttribute('aria-current', 'true');
    await open(page, PHONE, true);
    await expect(tab(page, 'Wheels')).toHaveAttribute('aria-current', 'true');
    // the rider's own, and the two wheels there are pictures of
    const cards = page.getByRole('group', { name: 'Wheels' }).getByRole('button');
    await expect(cards).toHaveCount(3);
    // one is for the road and one for gravel, so they can be told apart
    const kinds = page.getByRole('group', { name: 'Kind of wheel' });
    await kinds.getByRole('button', { name: 'Gravel' }).click();
    await expect(cards).toHaveText([/Yours/, /G SES 6\.7 Pro/]);
    await kinds.getByRole('button', { name: 'Road' }).click();
    await expect(cards).toHaveText([/Yours/, /SES 4\.5 Pro/]);
  });

  test('puts the maker’s own wheel on the bike when it is picked', async ({ page }) => {
    await open(page, DESKTOP, true);
    const before = await bands(page);
    expect(await red(page)).toEqual([0, 0]);
    await wheelCard(page, 'ENVE SES 4.5 Pro').click();
    await expect(page.getByTestId('waiting')).toContainText('Tracing your frame');
    await wheelOn(page);

    // its picture is on both wheels, not just its depth
    await expect(page.getByTestId('summary')).toContainText('ENVE SES 4.5 Pro · 55/49 mm deep');
    const [rear, front] = await red(page);
    expect(rear).toBeGreaterThan(4000);
    expect(front).toBeGreaterThan(4000);
    await expect(page.getByTestId('wheel-facts')).toContainText('55/49 mm deep, yours about');
    // and nothing above the wheels has changed by a pixel
    const after = await bands(page);
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));

    // pressing shows the bike as photographed, and the rider's own wheels come back when picked
    const compare = page.getByRole('button', { name: 'Hold to compare' });
    const box = (await compare.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.getByText('As photographed')).toBeVisible();
    expect(await bands(page)).toEqual(before);
    await page.mouse.up();
    expect(await bands(page)).toEqual(after);
    await wheelCard(page, 'Your own wheels').click();
    await expect(page.getByTestId('on-now')).toHaveText('Your own wheels');
    expect(await red(page)).toEqual([0, 0]);
  });

  test('keeps the fork in front of a new wheel', async ({ page }) => {
    await open(page, DESKTOP, true);
    await wheelCard(page, 'ENVE SES 4.5 Pro').click();
    await wheelOn(page);
    // Along the front rim, the sample's pale fork crosses the red: there are places on the rim,
    // up and back from the hub, that stay the fork's own colour.
    const crossing = await photo(page).evaluate((el) => {
      const canvas = el as HTMLCanvasElement;
      const { data, width, height } = canvas
        .getContext('2d')!
        .getImageData(0, 0, canvas.width, canvas.height);
      const isRed = (o: number) => data[o] > 70 && data[o] > 2.2 * data[o + 1] && data[o] > 2.2 * data[o + 2];
      const isPale = (o: number) => data[o] > 170 && data[o + 1] > 160 && data[o + 2] > 140;
      // rows where the front wheel shows red, then something pale, then red again
      let rows = 0;
      for (let y = 0; y < height; y++) {
        let state = 0;
        let run = 0;
        for (let x = Math.floor(width * 0.5); x < width && state < 3; x++) {
          const o = (y * width + x) * 4;
          if (state === 0 && isRed(o)) state = 1;
          else if (state === 1 && isPale(o)) {
            if (++run > 6) state = 2;
          } else if (state === 2 && isRed(o)) state = 3;
        }
        if (state === 3) rows++;
      }
      return rows;
    });
    expect(crossing).toBeGreaterThan(8);
  });

  test('keeps the wheel cards inside the tray on a wide screen', async ({ page }) => {
    await open(page, DESKTOP, true);
    const [cards, tray] = await Promise.all(
      ['.wheel-strip', '.tray'].map(async (part) => (await page.locator(part).boundingBox())!),
    );
    expect(cards.x).toBeGreaterThanOrEqual(tray.x);
    expect(cards.x + cards.width).toBeLessThanOrEqual(tray.x + tray.width);
  });

  for (const size of PHONES) {
    test(`keeps every control on a ${size.width} by ${size.height} screen`, async ({ page }) => {
      await open(page, size, true);
      // the wheel, bike and tyre there is most to say about
      await nameBike(page, { bike: 'Specialized S-Works Tarmac SL9', tyre: '28 mm' });
      await tab(page, 'Wheels').click();
      await wheelCard(page, 'ENVE G SES 6.7 Pro').click();
      await wheelOn(page);
      for (const name of ['Photo', 'Wheels', 'Tyres', 'Depth', 'Measure']) {
        await tab(page, name).click();
        expect(await spilled(page), `${name} tab`).toEqual([]);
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
    await expect(page.getByTestId('on-now')).toHaveText('Your rims, redrawn');
    const after = await bands(page);
    // the top of the picture holds the saddle and bars, not the wheels: it is the same to the pixel
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    // the wheels are darker for having more rim
    expect(after[7]).toBeLessThan(before[7]);
  });

  test('leads from a depth to the real wheels near it', async ({ page }) => {
    await open(page, PHONE, true);
    await tab(page, 'Depth').click();
    await dragTo(page, 60);
    await page
      .getByRole('group', { name: 'Real wheels near this depth' })
      .getByRole('button', { name: 'ENVE SES 4.5 Pro' })
      .click();
    await expect(tab(page, 'Wheels')).toHaveAttribute('aria-current', 'true');
    await expect(wheelCard(page, 'ENVE SES 4.5 Pro')).toHaveAttribute('aria-pressed', 'true');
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

  test('says how it measured, and shows the rings it found on the photo as taken', async ({ page }) => {
    await open(page);
    const plain = await bands(page);
    await tab(page, 'Measure').click();
    await expect(page.getByTestId('ruler-note')).toContainText('where tyre meets rim');
    await expect(page.getByTestId('read-rear')).toHaveText(/^\d\d$/);
    // the rings are drawn over the wheels
    expect(await bands(page)).not.toEqual(plain);
  });

  test('lets the bike be named, and says plainly what that is for', async ({ page }) => {
    await open(page);
    await tab(page, 'Measure').click();
    await page.getByRole('button', { name: 'Name my bike' }).click();
    const sheet = page.getByRole('dialog', { name: 'Name your bike' });
    await expect(sheet).toContainText('Optional. Its maker’s wheelbase steadies the scale');
    // a bike that is not listed can still bring its widest tyre
    const widest = sheet.getByRole('group', { name: 'Widest tyre the frame is sold as taking' });
    await expect(widest).toBeVisible();
    await sheet.getByRole('group', { name: 'Bike' }).getByRole('button', { name: 'Cervélo S5' }).click();
    await expect(sheet.getByRole('group', { name: 'Frame size' })).toBeVisible();
    await expect(widest).toHaveCount(0);
    await expect(page.getByTestId('bike-note')).toContainText(
      /Cervélo publishes \d+ mm between the hubs of a size \d+\. Your photo reads \d+ mm\. Cervélo lists 34 mm as its widest tyre\./,
    );
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('.readout', { hasText: 'Wheelbase' })).toContainText('chart');
  });

  test('shows a wheel on a tyre it takes, where the one on the bike is too narrow', async ({ page }) => {
    await open(page, PHONE, true);
    await nameBike(page, { tyre: '25 mm' });
    await tab(page, 'Wheels').click();
    await wheelCard(page, 'ENVE SES 4.5 Pro').click();
    await expect(page.getByTestId('tyres')).toContainText('On 28 mm tyres, the narrowest ENVE lists.');
    await expect(page.getByTestId('tyres-now')).toHaveText('28 mm tyres');
    // nothing is known of the frame, so it is asked for
    await page.getByTestId('tyres').getByRole('button', { name: 'Name your bike' }).click();
    await expect(page.getByRole('dialog', { name: 'Name your bike' })).toBeVisible();
  });

  test('puts a gravel wheel on a road bike with the tyre it needs, and leaves the call to the rider', async ({
    page,
  }) => {
    await open(page, PHONE, true);
    await nameBike(page, { bike: 'Cervélo S5', tyre: '28 mm' });
    await tab(page, 'Wheels').click();
    // its card says so before it is picked, flagged because Cervélo lists less
    const card = wheelCard(page, 'ENVE G SES 6.7 Pro');
    await expect(card.locator('.wheel-tag')).toHaveText('44+ tyre');
    await expect(card.locator('.wheel-tag')).toHaveClass(/flag/);
    await expect(card).toBeEnabled();
    await card.click();
    await wheelOn(page);
    expect((await red(page))[1]).toBeGreaterThan(1000);
    await expect(page.getByTestId('summary')).toContainText('67/60 mm deep · 44 mm tyres');
    await expect(page.getByTestId('tyres')).toContainText('On 44 mm tyres, the narrowest ENVE lists.');
    await expect(page.getByTestId('tyres').locator('.flagged')).toHaveText('Cervélo lists 34 mm at most.');

    // the width a side view cannot show, against the frame's
    await tab(page, 'Tyres').click();
    await expect(page.getByTestId('gauge')).toHaveAttribute(
      'aria-label',
      'The tyre end-on: 44 millimetres wide, on a rim 42.6 wide, between lines 34 apart.',
    );
    const facts = page.getByTestId('tyre-facts');
    await expect(facts).toContainText('Cervélo lists 34 mm as the S5’s widest: 10 mm less.');
    await expect(facts).toContainText('Whether to run it is your call.');
    await expect(page.locator('.panel')).not.toContainText(/\bfits?\b/i);

    // the picture is on the bigger tyre, and back on the rider's own when they ask for it
    const wide = await black(page);
    const widths = page.getByRole('group', { name: 'Tyre width in millimetres' });
    await expect(widths.getByRole('button', { name: '44', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await widths.getByRole('button', { name: 'Yours 28' }).click();
    await expect(facts.locator('.flagged')).toHaveText(
      'On your own 28 mm tyres. ENVE lists 44 mm as the narrowest for it.',
    );
    await expect(page.getByTestId('tyres-now')).toHaveCount(0);
    expect(await black(page)).toBeLessThan(wide * 0.9);

    // a wheel that takes the rider's own tyres goes on them
    await tab(page, 'Wheels').click();
    await wheelCard(page, 'ENVE SES 4.5 Pro').click();
    await wheelOn(page);
    await expect(page.getByTestId('tyres-now')).toHaveCount(0);
    await expect(page.getByTestId('tyres')).toHaveCount(0);
  });

  test('changes the tyres alone, with no makers’ pictures to hand', async ({ page }) => {
    await open(page);
    const before = await bands(page);
    expect(await tan(page)).toEqual([0, 0]);
    await tab(page, 'Tyres').click();
    await expect(page.getByTestId('waiting')).toContainText('Tracing your frame');
    await wheelOn(page);
    // looking at the tab changes nothing by itself
    expect(await bands(page)).toEqual(before);
    await expect(page.getByRole('button', { name: 'Hold to compare' })).toHaveCount(0);

    await page.getByRole('group', { name: 'Side walls' }).getByRole('button', { name: 'Tan' }).click();
    await expect(page.getByTestId('tyres-now')).toHaveText('tan-wall tyres');
    await wheelOn(page);
    const walls = await tan(page);
    expect(Math.min(...walls)).toBeGreaterThan(300);
    await page
      .getByRole('group', { name: 'Tyre width in millimetres' })
      .getByRole('button', { name: '45', exact: true })
      .click();
    await expect(page.getByTestId('tyres-now')).toHaveText('45 mm tan-wall tyres');
    expect(Math.min(...(await tan(page)))).toBeGreaterThan(Math.max(...walls) * 1.2);
    // nothing above the wheels has changed by a pixel, and pressing shows the photo as it was taken
    expect((await bands(page)).slice(0, 3)).toEqual(before.slice(0, 3));
    const compare = page.getByRole('button', { name: 'Hold to compare' });
    const box = (await compare.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(page.getByText('As photographed')).toBeVisible();
    expect(await bands(page)).toEqual(before);
    await page.mouse.up();
  });

  test('reads a rider’s own photo on the device, slant and all', async ({ page }) => {
    await open(page, DESKTOP);
    await page
      .getByTestId('picker')
      .setInputFiles({ name: 'bike.png', mimeType: 'image/png', buffer: drawing('slanted') });
    await expect(photo(page)).toHaveAttribute('aria-label', /^Your photo\. Your own wheels/, {
      timeout: 30_000,
    });
    // drawn with a 60 mm rear rim and a 40 mm front one
    expect(Math.abs(Number(await depth(page, 'rear').textContent()) - 60)).toBeLessThanOrEqual(4);
    expect(Math.abs(Number(await depth(page, 'front').textContent()) - 40)).toBeLessThanOrEqual(4);
    await tab(page, 'Measure').click();
    await expect(page.getByTestId('tilt')).toHaveText(/^(19|20|21)°$/);
    const wheelbase = Number(await page.getByTestId('wheelbase').textContent());
    expect(Math.abs(wheelbase / 990 - 1)).toBeLessThan(0.01);
  });

  test('puts a wheel on a bike photographed from an angle, with nothing to tap', async ({ page }) => {
    await open(page, PHONE, true);
    await page
      .getByTestId('picker')
      .setInputFiles({ name: 'tree.png', mimeType: 'image/png', buffer: fromAnAngle(46) });
    await expect(photo(page)).toHaveAttribute('aria-label', /^Your photo\. Your own wheels/, {
      timeout: 60_000,
    });
    await expect(page.getByTestId('ask-taps')).toHaveCount(0);
    // drawn with rims 45 mm deep
    for (const mm of (await page.getByTestId('depths').textContent())!.split('/').map(Number))
      expect(Math.abs(mm - 45)).toBeLessThanOrEqual(8);
    await wheelCard(page, 'ENVE SES 4.5 Pro').click();
    await wheelOn(page);
    await expect(page.getByTestId('no-trace')).toHaveCount(0);
    // on both wheels, and bigger on the nearer one
    const [far, near] = await red(page);
    expect(far).toBeGreaterThan(500);
    expect(near).toBeGreaterThan(far);
    await tab(page, 'Measure').click();
    await expect(page.locator('.readout', { hasText: 'Wheelbase' })).toContainText('angled photo');
    await expect(page.getByTestId('ruler-note')).toContainText('each wheel is measured on its own');
    expect(await spilled(page)).toEqual([]);
    // with the longest name there is, on the smallest phone
    await nameBike(page, { bike: 'Specialized S-Works Tarmac SL9' });
    await page.setViewportSize(PHONES[2]);
    expect(await spilled(page)).toEqual([]);
  });

  test('asks for a tap on each wheel when it cannot make out a bike', async ({ page }) => {
    await open(page);
    await page
      .getByTestId('picker')
      .setInputFiles({ name: 'wall.png', mimeType: 'image/png', buffer: drawing('empty') });
    // it looks a second time, closer, before it asks
    await expect(page.getByTestId('ask-taps')).toContainText('Two wheels could not be made out', {
      timeout: 60_000,
    });
    await expect(page.getByTestId('depths')).toHaveCount(0);
  });

  test('gives its advice on photos as advice, not as buttons that do nothing', async ({ page }) => {
    await open(page);
    await tab(page, 'Photo').click();
    await expect(page.getByTestId('photo-tips')).toContainText('from an angle works too');
    await expect(page.locator('.panel').getByRole('button')).toHaveText(['Take or choose a photo']);
    await expect(page.getByTestId('photo-note')).toContainText('Nothing is sent anywhere');
    await page.getByRole('link', { name: '3D showroom' }).click();
    await expect(page).toHaveURL(/#showroom$/);
    await expect(page.getByTestId('showroom')).toBeVisible({ timeout: 30_000 });
  });
});

test.describe('the photo screen’s privacy', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sends a rider’s photo nowhere while it is measured, traced and given a wheel', async ({
    page,
    baseURL,
  }) => {
    const requests: { url: string; method: string; sent: boolean }[] = [];
    const problems: string[] = [];
    page.on('request', (r) =>
      requests.push({ url: r.url(), method: r.method(), sent: !!r.postDataBuffer() }),
    );
    page.on('console', (m) => {
      if (m.type() === 'error' || /Content Security Policy|Refused to/i.test(m.text()))
        problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(String(e)));

    await open(page, PHONE, true);
    await page
      .getByTestId('picker')
      .setInputFiles({ name: 'bike.png', mimeType: 'image/png', buffer: drawing('slanted') });
    await expect(photo(page)).toHaveAttribute('aria-label', /^Your photo\. Your own wheels/, {
      timeout: 30_000,
    });
    await wheelCard(page, 'ENVE SES 4.5 Pro').click();
    await wheelOn(page);
    await expect(page.getByTestId('no-trace')).toHaveCount(0);
    expect((await red(page))[1]).toBeGreaterThan(1000);
    for (const name of ['Tyres', 'Depth', 'Measure', 'Photo', 'Wheels']) await tab(page, name).click();
    await page.waitForTimeout(300);

    // everything asked for is a file of this site's own, and nothing is ever handed over with it
    const away = requests.filter(
      ({ url }) => !url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:'),
    );
    expect(away).toEqual([]);
    expect(requests.filter((r) => r.method !== 'GET' || r.sent)).toEqual([]);
    expect(problems).toEqual([]);
  });
});
