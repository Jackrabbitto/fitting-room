import { createCanvas, loadImage } from '@napi-rs/canvas';
import { expect, test, type Page } from '@playwright/test';
import { drawing } from './drawings.ts';
import { COLOURS, photos, type Colour } from './photos.ts';

/*
 * The first screen, driven in Chrome: a bike, a row of wheels to put on it, before and after; then a photo
 * of the rider's own, and the next visit.
 *
 * The bike is a drawing and the wheels are drawn ones, each in a colour of its own, so that a check can
 * tell which is on the bike from a picture of the screen alone. The model that traces the frame is the
 * real one.
 */

const PHONE = { width: 390, height: 664 };
const PHONES = [
  { width: 390, height: 844 },
  { width: 390, height: 760 },
  PHONE,
  { width: 390, height: 610 },
  { width: 360, height: 640 },
  { width: 320, height: 568 },
];
const SCREENS = [
  ...PHONES,
  { width: 700, height: 800 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  // a phone on its side
  { width: 844, height: 390 },
  { width: 667, height: 331 },
];
/** How long the frame may take to be traced, which the real samples have had done beforehand. */
const TRACED = { timeout: process.env.CI ? 150_000 : 60_000 };

const main = (page: Page) => page.getByTestId('main');
const name = (page: Page) => page.getByTestId('name');
const numbers = (page: Page) => page.getByTestId('numbers');
const note = (page: Page) => page.getByTestId('note');
/** The two that say whether the bike is as it was, or as it would be. */
const before = (page: Page) => page.getByRole('button', { name: 'Before', exact: true });
const after = (page: Page) => page.getByRole('button', { name: 'After', exact: true });
const stage = (page: Page) => page.getByTestId('stage');
const wheel = (page: Page, id: string) => page.locator(`[data-wheel="${id}"]`);
const sheet = (page: Page, title: string) => page.getByRole('dialog', { name: title });
const mine = { name: 'mine.png', mimeType: 'image/png', buffer: drawing('slanted') };

/** Opens the page as a visit begins: on the example, or on whatever was open the last time. */
async function visit(page: Page, size = PHONE) {
  await photos(page, 'many');
  await page.setViewportSize(size);
  await page.goto('/?photos');
}

/** Keeps back whatever is asked for at some address, until it is let go. */
async function keepBack(page: Page, what: string | RegExp): Promise<() => void> {
  let go = () => {};
  const held = new Promise<void>((done) => (go = done));
  await page.route(what, async (route) => {
    await held;
    await route.fallback();
  });
  return () => go();
}

/** What is to be seen in a part of the screen, pixel by pixel. */
async function look(page: Page, clip: { x: number; y: number; width: number; height: number }) {
  const shot = await loadImage(await page.screenshot({ clip }));
  const c = createCanvas(shot.width, shot.height).getContext('2d');
  c.drawImage(shot, 0, 0);
  const { data } = c.getImageData(0, 0, shot.width, shot.height);
  return Array.from({ length: data.length / 4 }, (_, i) => [data[4 * i], data[4 * i + 1], data[4 * i + 2]]);
}

/** Waits for wheels to be on the bike, so that there is a before and an after. */
const wheelsOn = (page: Page) => expect(before(page)).toBeVisible(TRACED);

/** Shows another bike, from the list of them. */
async function open(page: Page, bike: string) {
  await page.getByTestId('bikes').click();
  await sheet(page, 'Bikes').getByRole('button', { name: bike, exact: true }).click();
  await expect(sheet(page, 'Bikes')).toBeHidden();
  await wheelsOn(page);
}

/** Puts on a wheel from the list of all of them. */
async function put(page: Page, kind: string, one: string) {
  await page.getByTestId('all').click();
  const all = sheet(page, 'All wheels');
  await all.getByRole('button', { name: kind, exact: true }).click();
  await all.getByRole('button', { name: one, exact: true }).click();
  await expect(all).toBeHidden();
}

/** The wheel that stands in the middle of the row, whatever is said to be on the bike. */
const inTheMiddle = (page: Page) =>
  page.getByTestId('row').evaluate((row) => {
    const box = row.getBoundingClientRect();
    const off = (el: Element) => {
      const { left, width } = el.getBoundingClientRect();
      return Math.abs(left + width / 2 - box.left - box.width / 2);
    };
    const all = [...row.querySelectorAll<HTMLElement>('[data-wheel]')].sort((p, q) => off(p) - off(q));
    return off(all[0]) < 2 ? all[0].dataset.wheel : 'none';
  });

/** How much of the bike in view is each stand-in wheel's colour, in the left half of the screen and the right. */
async function colours(page: Page): Promise<Map<string, [number, number]>> {
  const clip = (await stage(page).boundingBox())!;
  const shot = await loadImage(await page.screenshot({ clip }));
  const c = createCanvas(shot.width, shot.height).getContext('2d');
  c.drawImage(shot, 0, 0);
  const { data, width, height } = c.getImageData(0, 0, shot.width, shot.height);
  const hue = (r: number, g: number, b: number): number | null => {
    const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
    if (most < 60 || most - least < 0.5 * most) return null;
    const third =
      most === r
        ? (g - b) / (most - least)
        : most === g
          ? 2 + (b - r) / (most - least)
          : 4 + (r - g) / (most - least);
    return (third * 60 + 360) % 360;
  };
  const known = Object.entries(COLOURS).map(([colour, code]) => {
    const part = (at: number) => parseInt(code.slice(at, at + 2), 16);
    return { colour, hue: hue(part(1), part(3), part(5))! };
  });
  const count = new Map<string, [number, number]>();
  for (let o = 0; o < data.length; o += 4) {
    const h = hue(data[o], data[o + 1], data[o + 2]);
    const near = h !== null && known.find((one) => Math.abs(((h - one.hue + 540) % 360) - 180) < 14);
    if (!near) continue;
    const halves = count.get(near.colour) ?? [0, 0];
    halves[(o / 4) % width < width / 2 ? 0 : 1]++;
    count.set(near.colour, halves);
  }
  return height ? count : new Map();
}

/** Which stand-in wheel is on the bike in view, at the left and at the right, or none: its own are grey. */
async function onBike(page: Page): Promise<[Colour | null, Colour | null]> {
  const all = [...(await colours(page))];
  const at = (half: 0 | 1) => {
    const found = all.filter(([, halves]) => halves[half] > 250);
    expect(found.length, 'one kind of wheel at a time').toBeLessThan(2);
    return (found[0]?.[0] as Colour) ?? null;
  };
  return [at(0), at(1)];
}

/** How far down the screen the rear tyre reaches: the lowest of it, straight under its hub. */
async function foot(page: Page): Promise<number> {
  const { x, y, width, height } = (await stage(page).boundingBox())!;
  const shot = await loadImage(
    await page.screenshot({ clip: { x: x + 0.22 * width, y, width: 0.08 * width, height } }),
  );
  const c = createCanvas(shot.width, shot.height).getContext('2d');
  c.drawImage(shot, 0, 0);
  const { data } = c.getImageData(0, 0, shot.width, shot.height);
  // black, as a tyre is: the shade on the floor under it is only grey
  for (let o = data.length - 4; o >= 0; o -= 4)
    if (Math.max(data[o], data[o + 1], data[o + 2]) < 60) return Math.floor(o / 4 / shot.width);
  return 0;
}

/** Whatever sticks out of the screen, and words that lie over other words or over a button. */
const muddled = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const shown = (el: Element) => el.getBoundingClientRect().width > 0 && !el.closest('.visually-hidden');
    const about = (el: Element) =>
      `${el.tagName.toLowerCase()} “${(el.textContent ?? '').trim().slice(0, 30)}”`;
    const all = [...document.querySelectorAll('.room > :not(dialog, .notice, i) *')].filter(
      (el) => shown(el) && !el.closest('.lineup-rail, .stage-line, canvas'),
    );
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5)
        out.push(`${about(el)} is off the screen`);
    }
    /** Each line of words, and each button, as a box of its own. */
    const boxes: { el: Element; what: string; r: DOMRect }[] = [];
    const walk = document.createTreeWalker(document.querySelector('.room')!, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement!;
      if (!walk.currentNode.textContent?.trim() || !shown(el) || el.closest('dialog, .notice')) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) if (r.width > 1) boxes.push({ el, what: about(el), r });
    }
    for (const el of document.querySelectorAll('.room button'))
      if (shown(el) && !el.closest('dialog, .lineup-rail'))
        boxes.push({ el, what: about(el), r: el.getBoundingClientRect() });
    const middle = document.querySelector('.lineup [aria-checked="true"]');
    if (middle)
      boxes.push({ el: middle, what: 'the wheel in the middle', r: middle.getBoundingClientRect() });
    boxes.forEach((p, i) => {
      for (const q of boxes.slice(i + 1)) {
        if (p.el.contains(q.el) || q.el.contains(p.el)) continue;
        const across = Math.min(p.r.right, q.r.right) - Math.max(p.r.left, q.r.left);
        const down = Math.min(p.r.bottom, q.r.bottom) - Math.max(p.r.top, q.r.top);
        // a line's box is taller than its letters
        if (across > 1 && down > 4) out.push(`${p.what} and ${q.what} lie over each other`);
      }
    });
    return out;
  });

test.describe('wheels on the bike', () => {
  test.use({ reducedMotion: 'reduce' });

  test('says what it is for, and shows it: the old wheels on one side and new ones on the other', async ({
    page,
  }) => {
    await visit(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /^See new wheels\s+on your bike\s+before you buy\.$/,
    );
    await wheelsOn(page);
    await expect(stage(page)).toHaveAttribute('data-share', '0.5');
    expect(await onBike(page)).toEqual([null, 'cyan']);

    // the wheel in the middle of the row is the one on the bike, with its maker's numbers
    await expect(wheel(page, 'zipp-404-firecrest')).toBeChecked();
    await expect(name(page)).toHaveText('Zipp 404 Firecrest');
    await expect(numbers(page)).toHaveText('rim depth58 mmthe pair1,559 groad tyres28 mm');
    await expect(note(page)).toHaveText('264 g heavier, 6 mm deeper than the ENVE.');
    await expect(main(page)).toHaveText('Use a photo of my bike');
    await expect(page.getByTestId('room')).not.toContainText(/\bfits?\b/i);
  });

  test('has its shape before the photo is here, and nothing moves when it comes', async ({ page }) => {
    await photos(page, 'many');
    const come = await keepBack(page, '**/bike.png');
    await page.setViewportSize(PHONE);
    await page.goto('/?photos');
    /** What is on the screen, and where each of it is. */
    const seen = () =>
      page.evaluate(() =>
        ['h1', '.which', '[data-testid="row"]', '.wheel[data-wheel]', '[data-testid="name"]', '.go'].map(
          (what) => {
            const el = document.querySelector(what)!;
            const { x, y, width, height } = el.getBoundingClientRect();
            return `${what} “${el.textContent}” ${[x, y, width, height].map(Math.round).join(' ')}`;
          },
        ),
      );
    await expect(name(page)).toHaveText('Zipp 404 Firecrest');
    await expect(wheel(page, 'zipp-404-firecrest')).toBeVisible();
    // it is the example's photo that is waited for: a rider who has given none is not told of theirs
    await expect(page.getByTestId('state')).toHaveCount(0);
    const first = await seen();
    come();
    await wheelsOn(page);
    expect(await seen()).toEqual(first);
  });

  test('is as light as the room from the first moment, with its words there to read', async ({ page }) => {
    await photos(page, 'many');
    // not even which bikes there are is known yet
    const come = await keepBack(page, '**/samples.json');
    await page.setViewportSize(PHONE);
    await page.goto('/?photos');
    const words = page.getByRole('heading', { level: 1 });
    await expect(words).toBeVisible();
    const there = await look(page, (await words.boundingBox())!);
    const share = (what: (light: number) => boolean) =>
      there.filter((px) => what((px[0] + px[1] + px[2]) / 3)).length / there.length;
    expect(share((light) => light > 200)).toBeGreaterThan(0.6);
    expect(share((light) => light < 60)).toBeGreaterThan(0.05);
    // and no name is given to a bike that is another one a moment later
    await expect(page.getByTestId('bikes')).toBeHidden();
    come();
    await expect(page.getByTestId('bikes')).toHaveText('Cervélo S5');
    await wheelsOn(page);
  });

  test('puts on whichever wheel is tapped, and the old ones back', async ({ page }) => {
    await visit(page);
    await wheelsOn(page);
    await wheel(page, 'scope-artech-6').click();
    await expect(name(page)).toHaveText('Scope Artech 6');
    await expect.poll(() => onBike(page)).toEqual(['blue', 'blue']);

    // back to before is back to its own wheels everywhere: on the bike, in the row, in the name and numbers
    const isOnItsOwn = async () => {
      await expect(before(page)).toHaveAttribute('aria-pressed', 'true');
      expect(await onBike(page)).toEqual([null, null]);
      await expect(name(page)).toHaveText('ENVE SES 4.5 Pro');
      await expect(numbers(page)).toHaveText('rim depth49/55 mmthe pair1,295 groad tyres28 mm');
      await expect(note(page)).toHaveText('These are the wheels on it now.');
      await expect(wheel(page, 'enve-ses-4-5-pro')).toBeChecked();
      await expect.poll(() => inTheMiddle(page)).toBe('enve-ses-4-5-pro');
    };
    // and on to after is on to the ones being tried, everywhere again
    const isOnTheNew = async () => {
      await expect(after(page)).toHaveAttribute('aria-pressed', 'true');
      expect(await onBike(page)).toEqual(['blue', 'blue']);
      await expect(name(page)).toHaveText('Scope Artech 6');
      await expect(numbers(page)).toHaveText('rim depth65 mmthe pair1,244 groad tyres28 mm');
      await expect.poll(() => inTheMiddle(page)).toBe('scope-artech-6');
    };
    await before(page).click();
    await isOnItsOwn();
    await after(page).click();
    await isOnTheNew();
    // its own wheels stand in the row too, and say that they are
    const own = page.getByRole('radio', { name: 'ENVE SES 4.5 Pro, on the bike now' });
    await own.click();
    await isOnItsOwn();
    await after(page).click();
    await isOnTheNew();

    // a tap on the bike goes from one to the other as well
    const bike = page.getByTestId('touch');
    await bike.click({ position: { x: 120, y: 200 } });
    await isOnItsOwn();
    await bike.click({ position: { x: 120, y: 200 } });
    await isOnTheNew();

    // and the line between the two goes where it is dragged
    const box = (await bike.boundingBox())!;
    const [y, middle] = [box.y + 0.6 * box.height, box.x + box.width / 2];
    await page.mouse.move(box.x + box.width - 4, y);
    await page.mouse.down();
    await page.mouse.move(middle + 40, y, { steps: 4 });
    await page.mouse.move(middle, y, { steps: 4 });
    expect(await onBike(page)).toEqual([null, 'blue']);
    await page.mouse.move(box.x + 6, y, { steps: 6 });
    await page.mouse.up();
    await expect(stage(page)).toHaveAttribute('data-share', '0');
    await isOnTheNew();

    // by the keys of a keyboard too, from the wheel in the middle
    await page.getByRole('radio', { checked: true }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(name(page)).toHaveText('Zipp 808 Firecrest');
    await expect.poll(() => onBike(page)).toEqual(['magenta', 'magenta']);
    await expect(wheel(page, 'zipp-808-firecrest')).toBeFocused();
    await expect(note(page)).toHaveText('Over the UCI’s 65 mm limit for road races.');
  });

  test('shows the bike that is picked, on the wheels it is sold with', async ({ page }) => {
    await visit(page);
    await wheelsOn(page);
    await wheel(page, 'scope-artech-6').click();
    await expect.poll(() => onBike(page)).toEqual(['blue', 'blue']);

    await open(page, 'Canyon Aeroad CFR');
    await expect(page.getByTestId('bikes')).toHaveText('Aeroad CFR');
    await expect(page.getByTestId('photo')).toHaveAccessibleName(/^The stand-in for another bike/);
    await expect(before(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await onBike(page)).toEqual([null, null]);
    await expect(name(page)).toHaveText('DT Swiss ARC 1100 Dicut 55');
    await expect(numbers(page)).toHaveText('rim depth55 mmthe pair1,480 groad tyres26/28 mm');
    await expect(note(page)).toHaveText('The wheels it is sold with.');
    expect(await inTheMiddle(page)).toBe('dt-swiss-arc-1100-dicut-55');

    // the wheels go on that bike, and beside the ones it is sold with
    await wheel(page, 'zipp-404-firecrest').click();
    await expect.poll(() => onBike(page)).toEqual(['cyan', 'cyan']);
    await expect(note(page)).toHaveText('79 g heavier, 3 mm deeper than the DT Swiss.');
    // what was tried on the other one is on it still
    await open(page, 'Cervélo S5');
    await expect(page.getByTestId('photo')).toHaveAccessibleName(/^The stand-in bike/);
    await expect(name(page)).toHaveText('Scope Artech 6');
    await expect.poll(() => onBike(page)).toEqual([null, 'blue']);
  });

  test('has nothing round a bike but the room, while its new wheels are still to come', async ({ page }) => {
    const left = JSON.stringify({ v: 2, last: 'aeroad.png', bikes: {} });
    await page.addInitScript((notes) => localStorage.setItem('fitting-room', notes), left);
    await photos(page, 'many');
    const come = await keepBack(page, new RegExp(`/real/(${Object.keys(COLOURS).join('|')})[.]png`));
    await page.setViewportSize(PHONE);
    await page.goto('/?photos');
    // its picture is here, and in focus
    await expect(page.getByTestId('photo')).toHaveAccessibleName(/^The stand-in for another bike/);
    await expect(page.locator('.stage-rings path').first()).toBeVisible();
    const settled = () => stage(page).evaluate((el) => el.getAnimations({ subtree: true }).length);
    await expect.poll(settled).toBe(0);
    // the saddle and the bars, over the wheels, where nothing is said meanwhile
    const { x, y, width } = (await stage(page).boundingBox())!;
    const ring = (await page.locator('.stage-rings path').first().boundingBox())!;
    const over = { x, y, width, height: ring.y - y - 4 };
    const meanwhile = await look(page, over);
    come();
    await wheelsOn(page);
    await before(page).click();
    await expect(stage(page)).toHaveAttribute('data-share', '1');
    await expect.poll(settled).toBe(0);
    const once = await look(page, over);
    const other = once.filter((px, i) => px.some((one, j) => Math.abs(one - meanwhile[i][j]) > 8));
    expect(other.length / once.length).toBeLessThan(0.002);
  });

  test('shows nothing of the last bike while another is on its way', async ({ page }) => {
    await visit(page);
    await wheelsOn(page);
    /** How many hard edges there are where the bike is. What stands in for it until it is here has none. */
    const edges = async () => {
      const { x, y, width, height } = (await stage(page).boundingBox())!;
      const words = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
      const top = words.y + words.height + 4;
      const all = await look(page, { x, y: top, width, height: y + height - 24 - top });
      return all.filter((px, i) => i && Math.abs(px[1] - all[i - 1][1]) > 40).length;
    };
    expect(await edges()).toBeGreaterThan(1000);
    const come = await keepBack(page, '**/real/crux.png');
    await page.getByTestId('bikes').click();
    const list = sheet(page, 'Bikes');
    await list.getByRole('button', { name: 'Specialized S-Works Crux 5', exact: true }).click();
    await expect(list).toBeHidden();
    await expect(page.getByTestId('bikes')).toHaveText('Crux 5');
    expect(await edges()).toBeLessThan(20);
    come();
    await wheelsOn(page);
    await expect(page.getByTestId('photo')).toHaveAccessibleName(/^The stand-in for a gravel bike/);
  });

  test('has an example be the bike it is, whatever was said of it on an earlier visit', async ({ page }) => {
    const said = { bike: 'specialized-crux-5', size: '54', tyreMm: 45, wheels: 'enve-g23' };
    const left = {
      v: 2,
      last: 'bike.png',
      bikes: { 'bike.png': { known: said, tried: ['scope-artech-6'] } },
    };
    await page.addInitScript((notes) => localStorage.setItem('fitting-room', notes), JSON.stringify(left));
    await visit(page);
    await wheelsOn(page);
    await expect(page.getByTestId('bikes')).toHaveText('Cervélo S5');
    // the wheels to choose from, the tyres and the ones to compare with are for that bike
    await expect(name(page)).toHaveText('Scope Artech 6');
    await expect(numbers(page)).toContainText('road tyres28 mm');
    await expect(note(page)).toHaveText('51 g lighter, 13 mm deeper than the ENVE.');
    await expect(wheel(page, 'zipp-404-firecrest')).toBeVisible();
    await before(page).click();
    await expect(name(page)).toHaveText('ENVE SES 4.5 Pro');
  });

  test('brings the tyres a wheel is for: road ones with a road wheel, on a gravel bike too', async ({
    page,
  }) => {
    await visit(page);
    await wheelsOn(page);
    await open(page, 'Specialized S-Works Crux 5');
    await expect(name(page)).toHaveText('Roval Terra Aero CLX');
    await expect(numbers(page)).toHaveText('rim depth50/45 mmthe pair1,340 ggravel tyres45 mm');
    const own = await foot(page);

    await put(page, 'Road', 'Zipp 404 Firecrest');
    await expect.poll(() => onBike(page)).toEqual(['cyan', 'cyan']);
    // its maker lists 28 to 35 mm for it and suggests none, so they are of the usual width
    await expect(numbers(page)).toHaveText('rim depth58 mmthe pair1,559 groad tyres30 mm');
    // they are lower ones in the picture as well, and with its own wheels back its own are back
    expect(await foot(page)).toBeLessThan(own - 2);
    await before(page).click();
    await expect(numbers(page)).toContainText('gravel tyres45 mm');
    expect(await foot(page)).toBe(own);

    // a gravel wheel takes the ones that are on it
    await put(page, 'Gravel', 'ENVE G23');
    await expect.poll(() => onBike(page)).toEqual(['green', 'green']);
    await expect(numbers(page)).toContainText('gravel tyres45 mm');
    expect(Math.abs((await foot(page)) - own)).toBeLessThan(2);
  });

  test('has every wheel in one place, by maker, and those already tried first', async ({ page }) => {
    await visit(page);
    await page.getByTestId('all').click();
    const all = sheet(page, 'All wheels');
    await expect(all.locator('.tile')).toHaveCount(7);
    await all.getByRole('button', { name: 'Scope', exact: true }).click();
    await expect(all.locator('.tile')).toHaveCount(2);
    await all.getByRole('button', { name: 'Scope Artech 4', exact: true }).click();
    await expect(all).toBeHidden();
    await expect(name(page)).toHaveText('Scope Artech 4');
    await expect(wheel(page, 'scope-artech-4')).toBeInViewport({ ratio: 1 });
    await wheelsOn(page);
    expect(await onBike(page)).toEqual(['yellow', 'yellow']);
    await wheel(page, 'zipp-303-firecrest').click();
    await page.getByTestId('all').click();
    await all.getByRole('button', { name: 'Tried', exact: true }).click();
    await expect(all.locator('.tile')).toHaveText([/Scope.*Artech 4/, /Zipp.*303 Firecrest/]);
  });

  test('puts gravel wheels on a road bike, says what the makers publish, and leaves the call', async ({
    page,
  }) => {
    await visit(page);
    await page.getByTestId('all').click();
    const all = sheet(page, 'All wheels');
    await all.getByRole('button', { name: 'Gravel', exact: true }).click();
    await all.getByRole('button', { name: 'ENVE G SES 6.7 Pro' }).click();
    await expect(name(page)).toHaveText('ENVE G SES 6.7 Pro');
    await wheelsOn(page);
    await expect.poll(() => onBike(page)).toEqual(['red', 'red']);
    await expect(note(page)).toHaveText('On 44 mm tyres. Cervélo lists 34 mm at most.');
    await expect(note(page)).toHaveAttribute('data-flag', 'true');

    await note(page).click();
    const details = sheet(page, 'Before you buy');
    await expect(details.getByTestId('checks')).toContainText('Whether to run it is your call.');
    await expect(details.getByTestId('checks')).toContainText(
      'Not checked here: price, freehub and brake rotors.',
    );
    // beside the wheels on it now, and with the pages it was all read on
    await expect(details.getByTestId('beside').locator('tr').nth(1)).toHaveText(
      /^Rim depth49\/55 mm60\/67 mm$/,
    );
    for (const link of await details.getByRole('link').all())
      await expect(link).toHaveAttribute('href', /^https:\/\//);
    await expect(details).toContainText('not affiliated with any maker');
    await expect(details).not.toContainText(/\bfits?\b/i);
  });

  test('says when a wheel’s picture does not come, and fetches it when asked again', async ({ page }) => {
    await visit(page);
    let cut = true;
    await page.route('**/real/magenta.png', (route) => (cut ? route.abort() : route.fallback()));
    await wheelsOn(page);
    await wheel(page, 'zipp-808-firecrest').click();
    await expect(note(page)).toContainText('could not be fetched', TRACED);
    // an empty ring stands in its place, and no browser's sign for a broken picture
    const its = wheel(page, 'zipp-808-firecrest');
    await expect(its.locator('img')).toHaveCount(0);
    await expect(its.locator('.tile-blank')).toBeVisible();
    cut = false;
    await note(page).click();
    await expect.poll(() => onBike(page)).toEqual(['magenta', 'magenta']);
    await expect(note(page)).not.toContainText('could not be fetched');
    await expect(its.locator('img')).toHaveJSProperty('naturalWidth', 220);
  });

  for (const size of SCREENS) {
    test(`has a place for everything on a ${size.width} by ${size.height} screen`, async ({ page }) => {
      await visit(page, size);
      await wheelsOn(page);
      await page.evaluate(() => document.fonts.ready);
      expect(await muddled(page), 'on the example').toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(size.width);

      // the bike has the most of it, and the row stands on the floor in front of its photo, or beside it
      const bike = (await stage(page).boundingBox())!;
      const low = size.height < 540 && size.width > size.height;
      expect(bike.height).toBeGreaterThan(size.height * (low ? 0.9 : 0.4));
      const chosen = (await page.getByRole('radio', { checked: true }).boundingBox())!;
      expect(chosen.width).toBeGreaterThanOrEqual(low ? 60 : 70);
      if (low) expect(chosen.x).toBeGreaterThan(bike.x + bike.width);
      else expect(chosen.y).toBeGreaterThan(bike.y + bike.height);

      // nothing moves from wheel to wheel, the one with the longest name included
      if (size.width >= 360)
        for (const one of await page.getByRole('radio').all()) {
          await one.evaluate((el) => (el as HTMLElement).click());
          await expect(name(page)).toHaveText((await one.getAttribute('aria-label'))!.split(',')[0]);
          expect(
            (await stage(page).boundingBox())!.height,
            `with the ${await name(page).textContent()}`,
          ).toBe(bike.height);
        }

      // a long name, and a line that warns
      await page.getByTestId('all').click();
      await sheet(page, 'All wheels').getByRole('button', { name: 'Gravel', exact: true }).click();
      await sheet(page, 'All wheels').getByRole('button', { name: 'ENVE G SES 6.7 Pro' }).click();
      await expect(note(page)).toContainText('at most');
      expect(await muddled(page), 'with a long name').toEqual([]);

      // on the next visit the row stands where it was left
      await page.reload();
      await expect(name(page)).toHaveText('ENVE G SES 6.7 Pro');
      await wheelsOn(page);
      await expect.poll(() => inTheMiddle(page)).toBe('enve-g-ses-6-7-pro');

      // and with a longer name of a bike over it, and of the wheels it is sold with under it
      await open(page, 'Canyon Aeroad CFR');
      await expect(name(page)).toHaveText('DT Swiss ARC 1100 Dicut 55');
      expect(await muddled(page), 'on another bike').toEqual([]);
    });
  }
});

test.describe('moving', () => {
  test.use({ hasTouch: true });

  test('the row stops where it is swiped to, and that wheel goes on the bike', async ({ page }) => {
    await visit(page);
    await wheelsOn(page);
    const row = (await page.getByTestId('row').boundingBox())!;
    const y = Math.round(row.y + row.height / 3);
    const middle = (await wheel(page, 'zipp-404-firecrest').boundingBox())!;
    const step = (await wheel(page, 'scope-artech-6').boundingBox())!.x - middle.x;
    const touch = await page.context().newCDPSession(page);
    /** A finger put on the middle of the row, moved so many wheels along, held there and taken off. */
    const swipe = async (wheels: number) => {
      const across = -wheels * step;
      const at = (x: number) => ({ touchPoints: [{ x: PHONE.width / 2 + x, y }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', ...at(0) });
      for (let i = 1; i <= 12; i++) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', ...at((across * i) / 12) });
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(150);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await swipe(0.8);
    await expect(name(page)).toHaveText('Scope Artech 6');
    await expect(wheel(page, 'scope-artech-6')).toBeChecked();
    await expect.poll(() => onBike(page)).toEqual(['blue', 'blue']);
    // the row comes to rest with that wheel in the middle, and with another when it is swiped back
    await expect.poll(() => inTheMiddle(page)).toBe('scope-artech-6');
    await swipe(-1.7);
    await expect(wheel(page, 'scope-artech-6')).not.toBeChecked();
    const rests = async () =>
      (await inTheMiddle(page)) ===
      (await page.getByRole('radio', { checked: true }).getAttribute('data-wheel'));
    await expect.poll(rests).toBe(true);
  });
});

test.describe('a finger on the row', () => {
  test.use({ hasTouch: true });

  test('rolls the wheels sideways, and never up or down', async ({ page }) => {
    await visit(page);
    await wheelsOn(page);
    const row = page.getByTestId('row');
    const box = (await row.boundingBox())!;
    /** Watches, on every picture the page draws, how far the row has gone and where the wheels stand. */
    await row.evaluate((el) => {
      const seen = { up: [] as number[], floor: [] as number[], page: [] as number[], left: el.scrollLeft };
      Object.assign(window, { seen });
      const look = () => {
        seen.up.push(el.scrollTop);
        seen.page.push(window.scrollY, document.querySelector('.room')!.scrollTop);
        for (const one of el.querySelectorAll('[aria-checked="true"] .wheel-body'))
          seen.floor.push(Math.round(one.getBoundingClientRect().bottom * 10) / 10);
        requestAnimationFrame(look);
      };
      look();
    });
    const touch = await page.context().newCDPSession(page);
    const drag = async (across: number, down: number) => {
      const at = (t: number) => ({
        touchPoints: [{ x: PHONE.width / 2 + across * t, y: box.y + box.height / 2 + down * t }],
      });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', ...at(0) });
      for (let i = 1; i <= 14; i++) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', ...at(i / 14) });
        await page.waitForTimeout(16);
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(500);
    };
    await drag(0, -140);
    await drag(0, 140);
    await drag(24, -110);
    // and one that goes as far across as it goes down does roll
    await drag(-120, 90);
    await page.mouse.move(PHONE.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(300);
    const seen = await page.evaluate(
      () =>
        (window as unknown as { seen: Record<'up' | 'floor' | 'page', number[]> & { left: number } }).seen,
    );
    expect(seen.up.length).toBeGreaterThan(30);
    expect(Math.max(...seen.up.map(Math.abs)), 'how far the row went up or down').toBe(0);
    expect(Math.max(...seen.page.map(Math.abs)), 'how far the page did').toBe(0);
    expect(Math.max(...seen.floor) - Math.min(...seen.floor), 'how far the wheels bobbed').toBeLessThan(0.2);
    expect(await row.evaluate((el) => el.scrollHeight - el.clientHeight), 'nothing to go to').toBe(0);
    expect(await row.evaluate((el) => el.scrollLeft)).not.toBe(seen.left);
  });
});

test.describe('a mouse', () => {
  test.use({ reducedMotion: 'reduce' });

  test('has an arrow at either end of the wheels, and none there is cut off', async ({ page }) => {
    await visit(page, { width: 1280, height: 800 });
    await wheelsOn(page);
    const [last, next] = ['The wheel before', 'The next wheel'].map((what) =>
      page.getByRole('button', { name: what }),
    );
    const was = await inTheMiddle(page);
    await next.click();
    await expect.poll(() => inTheMiddle(page)).not.toBe(was);
    await wheelsOn(page);
    await last.click();
    await expect.poll(() => inTheMiddle(page)).toBe(was);

    const from = (await last.boundingBox())!;
    const to = (await next.boundingBox())!;
    const seen = await page.getByRole('radio').evaluateAll((all) =>
      all
        .filter((one) => getComputedStyle(one).opacity !== '0')
        .map((one) => one.querySelector('.wheel-body')!.getBoundingClientRect())
        .map(({ left, right }) => [left, right]),
    );
    expect(seen.length).toBeGreaterThanOrEqual(5);
    for (const [left, right] of seen) {
      expect(left).toBeGreaterThanOrEqual(from.x + from.width - 1);
      expect(right).toBeLessThanOrEqual(to.x + 1);
    }

    // at the end of the row there is none to go on to
    await page.getByRole('radio', { checked: true }).press('End');
    await expect(next).toBeDisabled();
    await last.click();
    await expect(next).toBeEnabled();
  });
});

test.describe('the rider’s own bike', () => {
  test.use({ reducedMotion: 'reduce' });

  test('gets the wheel that was picked while it was measured, and is there on the next visit', async ({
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
    await wheelsOn(page);
    await page.getByTestId('picker').setInputFiles(mine);

    // their photo is there at once, and what is being done to it is said
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
    await expect(page.getByTestId('bikes')).toHaveText('Your bike');
    await expect(page.getByTestId('state')).toBeVisible();
    // meanwhile they can say what the comparison needs, and pick
    await expect(main(page)).toHaveText('Which wheels are on it now?');
    await main(page).click();
    await sheet(page, 'Which wheels are on it now?').getByRole('button', { name: 'Scope Artech 6' }).click();
    await expect(main(page)).toHaveText('Which bike is it?');
    await wheel(page, 'zipp-303-firecrest').click();
    await expect(name(page)).toHaveText('Zipp 303 Firecrest');
    await expect(note(page)).toHaveText('164 g heavier, 25 mm shallower than the Scope.');
    expect(await muddled(page), 'while it is measured').toEqual([]);

    await wheelsOn(page);
    await expect(page.getByTestId('state')).toHaveCount(0);
    expect(await onBike(page)).toEqual(['green', 'green']);
    await expect(main(page)).toHaveText('Save or send this');
    expect(await muddled(page), 'when it is ready').toEqual([]);
    await page.close();

    const again = await context.newPage();
    watch(again);
    await visit(again);
    // it was traced the last time: the wheels are on in a moment
    await expect(again.getByRole('button', { name: 'Before', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(name(again)).toHaveText('Zipp 303 Firecrest');
    expect(await inTheMiddle(again)).toBe('zipp-303-firecrest');
    expect(await onBike(again)).toEqual(['green', 'green']);

    // nothing was handed to anyone, and all of it can be forgotten
    expect(away).toEqual([]);
    expect(handed).toEqual([]);
    expect(problems).toEqual([]);
    await again.getByTestId('bikes').click();
    const bikes = sheet(again, 'Bikes');
    const theirs = bikes.getByRole('button', { name: /Your photo, / });
    await expect(theirs).toBeVisible();
    await expect(theirs.locator('img')).toHaveJSProperty('naturalWidth', 1500);
    await bikes.getByRole('button', { name: 'Forget them all' }).click();
    await again.reload();
    await expect(again.getByRole('heading', { level: 1 })).toBeVisible();
    await again.getByTestId('bikes').click();
    await expect(bikes.locator('.bike-tile')).toHaveCount(3);
  });

  test('is compared with whichever wheels are said to be on it now', async ({ page }) => {
    await visit(page);
    await page.getByTestId('picker').setInputFiles(mine);
    await wheelsOn(page);
    await wheel(page, 'zipp-404-firecrest').click();
    await expect.poll(() => onBike(page)).toEqual(['cyan', 'cyan']);
    // before anyone has said, they are what the photo shows of them
    await before(page).click();
    await expect(name(page)).toHaveText('Your wheels');
    await expect(numbers(page)).toHaveText(
      /^rim depthabout \d\d mmweight not known–road tyresabout \d\d mm$/,
    );
    await expect(wheel(page, 'own-wheels').locator('img')).toHaveJSProperty('naturalWidth', 480);
    await expect.poll(() => inTheMiddle(page)).toBe('own-wheels');

    // the line under them asks which they are
    await expect(note(page)).toHaveText('Say which these are, to compare weight too.');
    await note(page).click();
    await sheet(page, 'Which wheels are on it now?').getByRole('button', { name: 'Scope Artech 6' }).click();
    await expect(name(page)).toHaveText('Scope Artech 6');
    await expect(note(page)).toHaveText('These are the wheels on it now.');
    expect(await onBike(page)).toEqual([null, null]);
    await expect.poll(() => inTheMiddle(page)).toBe('scope-artech-6');
    await after(page).click();
    await expect(name(page)).toHaveText('Zipp 404 Firecrest');
    await expect(note(page)).toHaveText('315 g heavier, 7 mm shallower than the Scope.');
    await page.getByTestId('bikes').click();
    await expect(sheet(page, 'Bikes').getByRole('button', { name: /^Wheels on it now/ })).toContainText(
      'Scope Artech 6',
    );
  });

  test('can be taken along: a picture to keep, and words for the shop', async ({ page }) => {
    await visit(page);
    await page.getByTestId('picker').setInputFiles(mine);
    await main(page).click();
    await sheet(page, 'Which wheels are on it now?')
      .getByRole('button', { name: 'Not here, or not sure' })
      .click();
    await main(page).click();
    const naming = sheet(page, 'Which bike is in your photo?');
    await naming.getByRole('button', { name: /Cervélo.*S5/ }).click();
    await naming.getByRole('button', { name: 'Done' }).click();
    await wheel(page, 'zipp-404-firecrest').click();
    await wheelsOn(page);
    await main(page).click();
    const take = sheet(page, 'Save or send');
    const picture = take.getByRole('img');
    await expect(picture).toBeVisible();
    const size = await picture.evaluate(async (el) => {
      const img = el as HTMLImageElement;
      await img.decode();
      return img.naturalWidth;
    });
    expect(size).toBe(1080);
    const saved = page.waitForEvent('download');
    await take.getByRole('button', { name: 'Save the picture' }).click();
    expect((await saved).suggestedFilename()).toBe('fitting-room.jpg');
    const words = take.getByTestId('message');
    await expect(words).toHaveValue(/^I’m looking at the Zipp 404 Firecrest for my Cervélo S5/);
    await expect(words).toHaveValue(/58 mm deep, 1,559 g, 28–35 mm tyres\. https:\/\//);
  });

  test('has what traces a photo on its way as soon as a rider reaches for one', async ({ page }) => {
    const fetched: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('mobile-sam-look')) fetched.push(r.url());
    });
    // the example cannot be traced here, so nothing that does it is there yet
    await page.route('**/models/**', (route) => route.abort());
    await visit(page);
    await expect(note(page)).toContainText('could not be put on this photo', TRACED);
    await page.unroute('**/models/**');
    const already = fetched.length;

    const reached = page.waitForEvent('filechooser');
    await main(page).click();
    const chooser = await reached;
    await expect.poll(() => fetched.length).toBe(already + 1);

    // and it is fetched only the once: the photo that comes back is traced with it
    await chooser.setFiles(mine);
    await wheelsOn(page);
    expect(fetched).toHaveLength(already + 1);
  });

  test('is not lost when they leave before it is measured, or look at the example meanwhile', async ({
    page,
  }) => {
    await visit(page);
    await page.getByTestId('picker').setInputFiles(mine);
    await expect(page.getByTestId('state')).toHaveText('Measuring', TRACED);
    await wheel(page, 'scope-artech-6').click();
    const bikes = sheet(page, 'Bikes');
    const theirs = bikes.getByRole('button', { name: /Your photo, / });
    await page.getByTestId('bikes').click();
    await expect(theirs.locator('img')).toHaveJSProperty('naturalWidth', 1500);
    await bikes.getByRole('button', { name: 'Cervélo S5', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(name(page)).toHaveText('ENVE SES 4.5 Pro');
    await page.getByTestId('bikes').click();
    await theirs.click();
    await expect(page.getByTestId('state')).toHaveText('Measuring', TRACED);

    // the next visit does not start on it unasked, in case it was too much for the device, and offers it
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(note(page)).toHaveText('Your photo is not measured yet. Go on with it');
    await note(page).click();
    await expect(name(page)).toHaveText('Scope Artech 6');
    await wheelsOn(page);
    expect(await onBike(page)).toEqual(['blue', 'blue']);
    // and once it is, the visit after opens on it
    await page.reload();
    await expect(name(page)).toHaveText('Scope Artech 6');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
  });

  test('is asked for again where the device no longer has it, and goes on with the wheels it had', async ({
    page,
  }) => {
    // the notes on it are still here, and the photo is not
    const key = `own-${Date.UTC(2026, 11, 20).toString(36)}`;
    const bike = { known: { wheels: 'scope-artech-6' }, tried: ['zipp-303-firecrest', 'zipp-808-firecrest'] };
    const left = { v: 2, last: key, bikes: { [key]: bike } };
    await page.addInitScript((notes) => {
      if (!localStorage.getItem('fitting-room')) localStorage.setItem('fitting-room', notes);
    }, JSON.stringify(left));
    await visit(page);

    // something real is there at once, and the way back to their own bike with it
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(note(page)).toHaveText('Your photo is no longer here. Bring it again');
    // looking at the bikes there are loses nothing, and it is still offered on the visit after
    await page.getByTestId('bikes').click();
    const bikes = sheet(page, 'Bikes');
    await expect(bikes.getByRole('button', { name: /Photo no longer here/ })).toBeVisible();
    await bikes.getByRole('button', { name: 'Close' }).click();
    await page.reload();
    await expect(note(page)).toHaveText('Your photo is no longer here. Bring it again');

    const reached = page.waitForEvent('filechooser');
    await note(page).click();
    await (await reached).setFiles(mine);
    await expect(name(page)).toHaveText('Zipp 808 Firecrest');
    await wheelsOn(page);
    expect(await onBike(page)).toEqual(['magenta', 'magenta']);
    // it is the same bike as before, not another one
    await page.getByTestId('bikes').click();
    await expect(bikes.getByRole('button', { name: /Your photo, 20 Dec/ })).toHaveCount(1);
    await expect(bikes.locator('.bike-tile')).toHaveCount(4);
    await expect(bikes.getByRole('button', { name: /^Wheels on it now/ })).toContainText('Artech 6');
  });

  test('is asked for by a tap on each wheel where none can be made out', async ({ page }) => {
    await visit(page);
    await page.getByTestId('picker').setInputFiles({ ...mine, buffer: drawing('empty') });
    await expect(page.getByTestId('state')).toHaveText('Tap both wheels in your photo', TRACED);
    await expect(main(page)).toHaveText('Use another photo');
    const photo = page.getByTestId('touch');
    await photo.click({ position: { x: 100, y: 150 } });
    await expect(page.getByTestId('state')).toHaveText('Now the other wheel');
    const mark = (await page.locator('.stage-point').boundingBox())!;
    const box = (await photo.boundingBox())!;
    expect(mark.x + mark.width / 2 - box.x).toBeCloseTo(100, 0);
    expect(mark.y + mark.height / 2 - box.y).toBeCloseTo(150, 0);
    await photo.click({ position: { x: 280, y: 150 } });
    await expect(page.locator('.notice')).toContainText('No wheel could be made out there.', TRACED);
    await expect(page.getByTestId('state')).toHaveText('Tap both wheels in your photo');
    expect(await muddled(page)).toEqual([]);
  });

  test('is not lost to a file that is no photo', async ({ page }) => {
    await visit(page);
    await wheelsOn(page);
    await page
      .getByTestId('picker')
      .setInputFiles({ ...mine, name: 'notes.jpg', buffer: Buffer.from('not a photo') });
    await expect(page.locator('.notice')).toHaveText('That file could not be opened as a photo.');
    await expect(name(page)).toHaveText('Zipp 404 Firecrest');
    expect(await onBike(page)).toEqual([null, 'cyan']);
  });

  test('can be tried where nothing can be kept', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get: () => {
          throw new DOMException('denied', 'SecurityError');
        },
      });
      Object.defineProperty(window, 'indexedDB', { get: () => undefined });
    });
    await visit(page);
    await wheelsOn(page);
    await wheel(page, 'scope-artech-6').click();
    await expect.poll(() => onBike(page)).toEqual(['blue', 'blue']);
    await page.getByTestId('picker').setInputFiles(mine);
    await expect(page.getByTestId('bikes')).toHaveText('Your bike');
    await wheelsOn(page);
    // it begins where any bike does that no wheel has been tried on: in the middle of its row
    await expect(name(page)).toHaveText('ENVE SES 4.5 Pro');
    await wheel(page, 'zipp-404-firecrest').click();
    await expect.poll(() => onBike(page)).toEqual(['cyan', 'cyan']);
  });
});

/*
 * `npm run shots` saves real screenshots to shots/ at the repository root: on the makers' pictures and the
 * sample photos where this machine has them, on stand-ins where it does not.
 */
test.describe('screenshots @shots', () => {
  test.use({ deviceScaleFactor: 2, reducedMotion: 'reduce' });
  for (const size of [PHONES[0], PHONE, PHONES[4], { width: 1280, height: 800 }]) {
    test(`room-${size.width}x${size.height}`, async ({ page, request }) => {
      const real = await request.get('/real/samples.json');
      if (!real.ok() || !(await real.text()).startsWith('{')) await photos(page, 'many');
      await page.setViewportSize(size);
      await page.goto('/?photos');
      await wheelsOn(page);
      const shot = (what: string) =>
        page.screenshot({ path: `../../shots/room-${size.width}x${size.height}${what}.png` });
      await shot('');
      await page.locator('[aria-checked="true"] + button').click();
      await page.waitForTimeout(1500);
      await shot('-next');
      await page.getByTestId('all').click();
      await page.waitForTimeout(600);
      await shot('-all');
    });
  }
});
