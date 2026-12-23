import { expect, test, type Page } from '@playwright/test';
import { photos } from './photos.ts';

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
const TABS = ['Bike', 'Wheels', 'Gears', 'Cockpit', 'Saddle', 'Extras', 'Colour'];

/**
 * What in the open panel spills out of it or off the screen. A row that scrolls sideways may
 * hold more than is in sight: its choices are held to the panel's top and bottom only.
 */
const spill = (page: Page) =>
  page.locator('.panel').evaluate((el) => {
    const edge = el.getBoundingClientRect();
    return [...el.querySelectorAll('button, input, .ruler, p, .readout, .strip, .segmented')]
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

/** The showroom's address: the app opens on the photo screen, and the showroom is asked for. */
const showroom = (path: string) =>
  path.includes('?') ? path.replace('?', '?showroom&') : `${path}?showroom`;

async function open(page: Page, size = PHONE, path = '/', withPhotos = false) {
  path = showroom(path);
  // Makers' photos are not in the repository. Every check runs without them unless it asks for
  // the stand-in drawings, so a machine that happens to hold real photos gives the same answers.
  await photos(page, withPhotos);
  await page.setViewportSize(size);
  await page.goto(withPhotos ? `${path}${path.includes('?') ? '&' : '?'}photos` : path);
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
    await expect(page.getByRole('link', { name: 'Use my photo' })).toBeVisible();
    await expect(depth(page, 'rear')).toHaveText('45');
    await expect(depth(page, 'front')).toHaveText('45');
    await expect(page.getByTestId('wheelbase')).toHaveText('981');
    await expect(tab(page, 'Wheels')).toHaveAttribute('aria-current', 'true');
    await expect(bike(page)).toHaveAccessibleName(/Sample frame, size 54.*Rear rim 45 millimetres/);
    await expect(page.getByTestId('bike-name')).toHaveText('Sample frame');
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

      for (const name of TABS) {
        await tab(page, name).click();
        expect(await spill(page), `${name} panel`).toEqual([]);
        const box = (await page.locator('.panel').boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(size.height);
      }
      // the tabs' names do not run into each other
      const names = await page
        .getByRole('navigation', { name: 'Part families' })
        .getByRole('button')
        .evaluateAll((tabs) =>
          tabs.map((t) => {
            const range = document.createRange();
            range.selectNodeContents(t);
            const r = range.getBoundingClientRect();
            return [r.left, r.right];
          }),
        );
      for (let i = 1; i < names.length; i++) expect(names[i][0] - names[i - 1][1]).toBeGreaterThanOrEqual(6);
      for (const control of [
        page.getByRole('link', { name: 'Use my photo' }),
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

  test('stands a real bike on the floor, drawn from its maker’s chart', async ({ page }) => {
    await open(page);
    await tab(page, 'Bike').click();
    await expect(choice(page, 'Bike', 'Sample Aero frame')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Sources' })).toHaveCount(0);
    const sample = await picture(page);

    await choice(page, 'Bike', 'Cervélo S5').click();
    await expect(page.getByTestId('bike-name')).toHaveText('Cervélo S5');
    // the size that puts the bar nearest where the sample 54 had it
    await expect(page.getByTestId('size')).toHaveText('54');
    await expect(page.getByTestId('stack')).toHaveText('542');
    await expect(page.getByTestId('reach')).toHaveText('384');
    // the drawing's wheelbase, and the chart's own beside it
    await expect(page.getByTestId('wheelbase')).toHaveText('975');
    await expect(page.locator('.panel')).toContainText('chart 975');
    await expect(page.getByTestId('frame-note')).toContainText('generic aero road frame');
    await expect(page.getByTestId('frame-note')).toContainText('The shapes are not Cervélo’s');
    await expect(page.getByRole('group', { name: 'Frame size' }).getByRole('button')).toHaveText([
      '48',
      '51',
      '54',
      '56',
      '58',
      '61',
    ]);
    expect(Buffer.compare(sample, await picture(page))).not.toBe(0);
    await expect(bike(page)).toHaveAccessibleName(/Cervélo S5, size 54/);

    // a bike its maker sells with a one-piece bar arrives with one
    await tab(page, 'Cockpit').click();
    await expect(choice(page, 'Cockpit type', 'One piece')).toHaveAttribute('aria-pressed', 'true');
  });

  test('offers a gravel bike wide tyres, and holds no road-race rule against it', async ({ page }) => {
    await open(page);
    await tab(page, 'Bike').click();
    await choice(page, 'Bike', 'Specialized S-Works Crux 5').click();
    await expect(page.getByTestId('frame-note')).toContainText('generic gravel frame');
    await expect(page.getByTestId('size')).toHaveText('52');
    await tab(page, 'Wheels').click();
    await expect(page.getByRole('group', { name: 'Tyre width' }).getByRole('button')).toHaveText([
      '35',
      '40',
      '45',
      '50',
    ]);
    await expect(choice(page, 'Tyre width', '45')).toHaveAttribute('aria-pressed', 'true');
    await dragRuler(page, 'ruler-rear-rim-depth', 80, 20, 90);
    await expect(depth(page, 'rear')).toHaveText('80');
    await expect(page.getByText('Over UCI road limit')).toHaveCount(0);
  });

  test('fits a named wheelset, with its maker’s depths, widths and tyre sizes', async ({ page }) => {
    await open(page);
    await expect(choice(page, 'Wheelset', 'Plain rim Any depth')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('tyres')).toHaveCount(0); // nothing published to hold a tyre against
    const plain = await picture(page);

    await choice(page, 'Wheelset', 'ENVE SES 4.5 Pro').click();
    await expect(depth(page, 'rear')).toHaveText('55');
    await expect(depth(page, 'front')).toHaveText('49');
    await expect(page.getByTestId('rim-facts')).toHaveText(/Rim 23\.5 inside 30\.8 outside · pair 1295 g/);
    await expect(page.locator('.panel')).toContainText('claimed');
    // a named rim's depth is its maker's: there is no ruler to drag
    await expect(page.getByTestId('ruler-rear-rim-depth')).toHaveCount(0);
    await expect(page.getByTestId('tyres')).toHaveText(
      'Published tyre sizes show no conflict with a 28 mm tyre.',
    );
    expect(Buffer.compare(plain, await picture(page))).not.toBe(0);

    // the published numbers can show a conflict
    await choice(page, 'Tyre width', '25').click();
    await expect(page.getByTestId('tyres')).toHaveText(
      'ENVE’s narrowest tyre for this rim is 28 mm. A 25 is fitted.',
    );
    await expect(page.getByTestId('tyres')).toHaveClass(/flag/);

    // back to a plain rim: the depths stay, and can be dialled again
    await choice(page, 'Wheelset', 'Plain rim Any depth').click();
    await expect(depth(page, 'rear')).toHaveText('55');
    await expect(page.getByTestId('tyres')).toHaveCount(0);
    await dragRuler(page, 'ruler-rear-rim-depth', 60, 20, 90);
    await expect(depth(page, 'rear')).toHaveText('60');
    await expect(depth(page, 'front')).toHaveText('54');
  });

  test('flags a tyre wider than the frame’s maker gives room for', async ({ page }) => {
    await open(page);
    await tab(page, 'Bike').click();
    await choice(page, 'Bike', 'Specialized S-Works Tarmac SL9').click();
    await tab(page, 'Wheels').click();
    await expect(page.getByTestId('tyres')).toHaveText(
      'Published tyre sizes show no conflict with a 28 mm tyre.',
    );
    await choice(page, 'Tyre width', '35').click();
    await expect(page.getByTestId('tyres')).toHaveText(
      'Specialized’s widest tyre for this frame is 32 mm. A 35 is fitted.',
    );
    // a gravel rim on it, too: both makers' numbers are named
    await choice(page, 'Wheelset', 'Zipp 303 XPLR SW').click();
    await expect(page.getByTestId('tyres')).toHaveText(
      'Zipp’s narrowest tyre for this rim is 40 mm, and Specialized’s widest tyre for this frame is 32 mm. A 35 is fitted.',
    );
    // and none of it says a part fits
    await expect(page.locator('.app')).not.toContainText(/\bfits\b|will fit|compatible/i);
  });

  test('fits a groupset: its chainrings, its cassette, one ring or two', async ({ page }) => {
    await open(page);
    await tab(page, 'Gears').click();
    await expect(choice(page, 'Groupset', 'Plain Road 2×12')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('rings')).toHaveText('52/36');
    await expect(page.getByTestId('cassette')).toHaveText('11–30');
    await expect(page.getByTestId('gear-count')).toHaveText('2×12');
    await expect(page.getByRole('group', { name: 'Chainrings' })).toHaveCount(0);
    const plain = await picture(page);

    await choice(page, 'Groupset', 'SRAM Red XPLR AXS').click();
    await expect(page.getByTestId('rings')).toHaveText('42');
    await expect(page.getByTestId('cassette')).toHaveText('10–46');
    await expect(page.getByTestId('gear-count')).toHaveText('1×13');
    await expect(page.getByTestId('gears-note')).toContainText('no front derailleur');
    const single = await picture(page);
    expect(Buffer.compare(plain, single)).not.toBe(0);
    await choice(page, 'Chainrings', '46').click();
    await expect(page.getByTestId('rings')).toHaveText('46');
    expect(Buffer.compare(single, await picture(page))).not.toBe(0);

    await choice(page, 'Groupset', 'Campagnolo Super Record 13').click();
    await expect(page.getByTestId('gear-count')).toHaveText('2×13');
    await expect(page.getByTestId('rings')).toHaveText('52/36');
    await choice(page, 'Cassette', '11–36').click();
    await expect(page.getByTestId('cassette')).toHaveText('11–36');
    // seven pairs of rings do not fit the row: the last can still be reached
    await choice(page, 'Chainrings', '45/29').click();
    await expect(page.getByTestId('rings')).toHaveText('45/29');
    await expect(choice(page, 'Chainrings', '45/29')).toBeInViewport();
  });

  test('says where every published number was read, and when', async ({ page }) => {
    await open(page);
    await tab(page, 'Bike').click();
    await choice(page, 'Bike', 'Canyon Aeroad CFR').click();
    await tab(page, 'Wheels').click();
    await choice(page, 'Wheelset', 'Zipp 303 S').click();
    await page.getByRole('button', { name: 'Sources' }).click();

    const sheet = page.getByRole('dialog', { name: 'Sources' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Canyon Aeroad CFR, size S' })).toBeVisible();
    await expect(sheet).toContainText('Stack 539 mm');
    await expect(sheet).toContainText('Wheelbase 982 mm');
    // a number the maker does not print is worked out, and says so
    await expect(sheet).toContainText(/Fork offset [\d.]+ mm \(worked out\)/);
    await expect(sheet.getByRole('heading', { name: 'Zipp 303 S' })).toBeVisible();
    await expect(sheet).toContainText('Rim depth 45 mm');
    await expect(sheet).toContainText('Read 22 Dec 2026 on');
    await expect(sheet.getByRole('link', { name: 'canyon.com' }).first()).toHaveAttribute(
      'href',
      /^https:\/\/www\.canyon\.com\//,
    );
    for (const link of await sheet.getByRole('link').all()) {
      await expect(link).toHaveAttribute('rel', /noreferrer/);
      await expect(link).toHaveAttribute('target', '_blank');
    }
    await expect(sheet).toContainText('provisional');
    await expect(sheet).toContainText('not affiliated');

    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await page.getByRole('button', { name: 'Sources' }).click();
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(sheet).toBeHidden();
  });

  test('keeps the fullest panels inside the tray on the smallest phone', async ({ page }) => {
    await open(page, PHONES[2]);
    await tab(page, 'Bike').click();
    await choice(page, 'Bike', 'Specialized S-Works Tarmac SL9').click();
    expect(await spill(page), 'a real bike').toEqual([]);
    await tab(page, 'Wheels').click();
    await choice(page, 'Wheelset', 'Zipp 303 XPLR SW').click();
    await choice(page, 'Tyre width', '35').click();
    await expect(page.getByTestId('tyres')).toContainText('and Specialized’s widest');
    expect(await spill(page), 'a wheelset with two conflicts').toEqual([]);
    await tab(page, 'Gears').click();
    await choice(page, 'Groupset', 'SRAM Red XPLR AXS').click();
    expect(await spill(page), 'a groupset with a note').toEqual([]);
    await choice(page, 'Groupset', 'Campagnolo Super Record 13').click();
    expect(await spill(page), 'a groupset with seven ring pairs').toEqual([]);
    const doc = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(doc).toBeLessThanOrEqual(PHONES[2].width);
  });

  test('shows a maker’s photo of a bike, with another maker’s wheels put in', async ({ page }) => {
    await open(page, PHONE, '/', true);
    await tab(page, 'Bike').click();
    await expect(choice(page, 'View', 'Photo')).toHaveCount(0); // the sample frame has no photo
    await choice(page, 'Bike', 'Cervélo S5').click();

    // the bike is shown as shot: the photo view, in the size that was photographed
    await expect(choice(page, 'View', 'Photo')).toHaveAttribute('aria-pressed', 'true');
    const photo = page.getByTestId('photo');
    await expect(photo).toBeVisible();
    await expect(photo).toHaveAttribute('data-drawn', 'frame.png|stock');
    await expect(photo).toHaveAccessibleName(/Cervélo’s photo of the S5, as shot/);
    await expect(bike(page)).toBeHidden();
    await expect(page.getByTestId('size')).toHaveText('56');
    await expect(page.getByTestId('credit')).toHaveText('Photo Cervélo · private preview');
    const asShot = await photo.screenshot();

    // another maker's wheels, put in behind the frame
    await tab(page, 'Wheels').click();
    await expect(depth(page, 'rear')).toHaveText('56'); // read off the photo
    await choice(page, 'Wheelset', 'ENVE SES 4.5 Pro').click();
    await expect(photo).toHaveAttribute('data-drawn', 'frame.png|wheel.png');
    await expect(page.getByTestId('credit')).toHaveText('Photo Cervélo · wheels ENVE · private preview');
    await expect(depth(page, 'rear')).toHaveText('55');
    await expect(page.getByTestId('photo-note')).toContainText('Only the rims and spokes change');
    const swapped = await photo.screenshot();
    expect(Buffer.compare(asShot, swapped)).not.toBe(0);

    // The red rim is in, and the blue frame still crosses in front of it: both colours are there,
    // and the red was not there before.
    const colours = (shot: Buffer) =>
      page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d')!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let red = 0;
        let blue = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] > 170 && d[i + 1] < 70 && d[i + 2] < 70) red++;
          if (d[i + 2] > 170 && d[i] < 60 && d[i + 1] < 110) blue++;
        }
        return { red, blue };
      }, shot.toString('base64'));
    const before = await colours(asShot);
    const after = await colours(swapped);
    expect(before.red).toBe(0);
    expect(after.red).toBeGreaterThan(500);
    expect(after.blue).toBeGreaterThan(500);
    // the frame is whole: no less blue than before the wheels went in behind it
    expect(after.blue).toBeGreaterThanOrEqual(before.blue * 0.98);

    // sources name the photos and where they were found
    await page.getByRole('button', { name: 'Sources' }).click();
    const sheet = page.getByRole('dialog', { name: 'Sources' });
    await expect(sheet.getByRole('heading', { name: 'Photos' })).toBeVisible();
    await expect(sheet).toContainText('shown in this private preview only');
    await page.keyboard.press('Escape');

    // wheels with no photo are drawn in 3D, and the page says so
    await choice(page, 'Wheelset', 'Zipp 303 S').click();
    await expect(photo).toHaveCount(0);
    await expect(bike(page)).toBeVisible();
    await expect(page.getByRole('status')).toContainText('No photo of these wheels yet');
    await choice(page, 'Wheelset', 'Plain rim Any depth').click();
    await expect(photo).toHaveAttribute('data-drawn', 'frame.png|stock');

    // another size than the one photographed is drawn in 3D too
    await tab(page, 'Bike').click();
    await choice(page, 'Frame size', '51').click();
    await expect(photo).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('The photo shows size 56');
    await choice(page, 'View', 'Photo').click();
    await expect(photo).toBeVisible();
  });

  test('has no photo view where the build carries no photos', async ({ page }) => {
    await open(page);
    await tab(page, 'Bike').click();
    await choice(page, 'Bike', 'Cervélo S5').click();
    await expect(choice(page, 'View', 'Photo')).toHaveCount(0);
    await expect(page.getByTestId('photo')).toHaveCount(0);
    await expect(bike(page)).toBeVisible();
  });

  test('leads back to the photo screen', async ({ page }) => {
    await open(page);
    await page.getByRole('link', { name: 'Use my photo' }).click();
    await expect(page).toHaveURL(/#photo$/);
    await expect(page.getByRole('button', { name: 'Use my photo' })).toBeVisible();
    await expect(bike(page)).toHaveCount(0);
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
    await page.goto('/?showroom');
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
    // Code from this site only. The one thing more it may do is run compiled code it carries
    // itself, which the segmentation model needs: not scripts made up on the spot, or inline.
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toMatch(/https?:/);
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
      await page.screenshot({ path: `../../shots/${name}-quarter-62mm.png` });

      // a named build: a real frame, a named wheelset and a named groupset
      await tab(page, 'Bike').click();
      await choice(page, 'Bike', 'Cervélo S5').click();
      await tab(page, 'Gears').click();
      await choice(page, 'Groupset', 'Shimano Dura-Ace R9200').click();
      await tab(page, 'Wheels').click();
      await choice(page, 'Wheelset', 'ENVE SES 4.5 Pro').click();
      await page.waitForTimeout(700);
      await page.screenshot({ path: `../../shots/${name}-named.png` });
    });
  }
});
