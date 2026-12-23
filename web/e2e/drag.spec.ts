// Dragging into order in the real page, on the demo (step 5.9d): in Settings → Metrics, a metric dragged by the mouse
// into another category lands where it was dropped, with a History entry, and is still there after a reload; Esc
// puts a dragged row back; by touch (the browser's own touch events, so the handle's `touch-action: none` is what
// keeps the page from panning), a category held at the window's top edge scrolls the page and goes first.
import type { CDPSession, Locator, Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

const group = (page: Page, name: string) =>
  page.locator('#setting-metrics [data-drag-row="category"]').filter({
    has: page.locator('.cathead-set b', { hasText: name }),
  });
const namesIn = (page: Page, name: string) => group(page, name).locator('[data-drag-row="metric"] b');
const metricRow = (page: Page, name: string) =>
  page.locator('#setting-metrics [data-drag-row="metric"]').filter({ has: page.locator('b', { hasText: name }) });
const handleOf = (row: Locator) => row.locator('[data-drag-handle]').first();
const categoryOrder = (page: Page) => expect(page.locator('#setting-metrics .cathead-set b'));

/** The middle of an element's box, in the window. */
async function middle(el: Locator) {
  const box = (await el.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.y };
}

/** The mouse pressed on `handle` and moved, in small steps, to just inside the top of `target`. */
async function mouseDrag(page: Page, handle: Locator, target: Locator) {
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const from = await middle(handle);
  const to = await middle(target);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, to.top + 4, { steps: 10 });
}

test('a metric dragged by the mouse into another category lands where it was dropped, with a History entry', async ({
  page,
}) => {
  await openView(page, 'settings');
  const body = await namesIn(page, 'Body & health').allTextContents();
  const home = await namesIn(page, 'Home').allTextContents();
  const moved = body.at(-1)!;
  await mouseDrag(page, handleOf(metricRow(page, moved)), metricRow(page, home[1]!));
  await expect(metricRow(page, moved)).toHaveClass(/is-dragging/);
  await expect(metricRow(page, home[1]!)).toHaveClass(/drop-before/);
  await page.mouse.up();

  const after = [home[0]!, moved, ...home.slice(1)];
  await expect(namesIn(page, 'Home')).toHaveText(after);
  await expect(namesIn(page, 'Body & health')).toHaveText(body.slice(0, -1));
  await expect(page.locator('.is-dragging, .drop-before, .drop-end, .drop-after')).toHaveCount(0);
  await page.reload();
  await expect(namesIn(page, 'Home')).toHaveText(after);

  await page.getByRole('button', { name: `History of ${moved}` }).click();
  const history = page.getByRole('dialog');
  await expect(history).toContainText('Body & health');
  await expect(history).toContainText('Home');
});

test('Esc puts a dragged row back where it was, and nothing is saved', async ({ page }) => {
  await openView(page, 'settings');
  const home = await namesIn(page, 'Home').allTextContents();
  const mood = await namesIn(page, 'Mood').allTextContents();
  await mouseDrag(page, handleOf(metricRow(page, home[0]!)), metricRow(page, mood[1]!));
  await expect(metricRow(page, mood[1]!)).toHaveClass(/drop-before/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.is-dragging, .drop-before, .drop-end, .drop-after')).toHaveCount(0);
  await page.mouse.up();
  await page.reload();
  await expect(namesIn(page, 'Home')).toHaveText(home);
  await expect(namesIn(page, 'Mood')).toHaveText(mood);
});

test.describe('by touch, at 390 px', () => {
  test.use({ viewport: { width: 390, height: 700 }, hasTouch: true });

  /** One finger on the screen, through the browser's own touch input (it makes the pointer events, as a phone's). */
  const finger = (cdp: CDPSession) => ({
    to: (type: 'touchStart' | 'touchMove', x: number, y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y, id: 1 }] }),
    lift: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  });

  test('a category held at the top edge scrolls the page up, and dropped there goes first', async ({ page }) => {
    await openView(page, 'settings');
    await categoryOrder(page).toHaveText(['Mind & learning', 'Body & health', 'Home', 'Mood', 'Other']);
    const handle = handleOf(group(page, 'Other').locator('.cathead-set'));
    await handle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const scrolled = await page.evaluate(() => window.scrollY);
    expect(scrolled).toBeGreaterThan(700); // "Mind & learning" is far above, out of sight
    const from = await middle(handle);
    const touch = finger(await page.context().newCDPSession(page));
    await touch.to('touchStart', from.x, from.y);
    await touch.to('touchMove', from.x, from.y - 20);
    // The finger moving up the handle drags; it does not pan the page (touch-action: none).
    await expect(group(page, 'Other')).toHaveClass(/is-dragging/);
    await touch.to('touchMove', from.x, 12);
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 15_000 }).toBe(0);
    await expect(group(page, 'Mind & learning')).toHaveClass(/drop-before/);
    await touch.lift();
    await categoryOrder(page).toHaveText(['Other', 'Mind & learning', 'Body & health', 'Home', 'Mood']);
    await page.reload();
    await categoryOrder(page).toHaveText(['Other', 'Mind & learning', 'Body & health', 'Home', 'Mood']);
  });
});
