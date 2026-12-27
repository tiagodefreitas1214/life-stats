// The app's own questions (design.md, "The app's own questions") in a real browser, where they have to hold: while one is
// open the day, the section and the row behind it stay as they are, whatever comes: a double press, the browser's Back,
// a new morning. And what was asked is done with what it was asked about, or not at all.
import type { Page } from '@playwright/test';
import {
  answer,
  dayMenu,
  expect,
  finish,
  loaded,
  numberIn,
  openView,
  question,
  rowSays,
  selectedTab,
  test,
} from './fixtures';

/** From here on no save of the page works, or they do again: its database answers every write with an error. */
async function saves(page: Page, work: boolean) {
  await page.evaluate((work) => ((window as { savesFail?: boolean }).savesFail = !work), work);
}
test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, message: { kind?: string; id?: number }, ...rest) {
      if (!(window as { savesFail?: boolean }).savesFail || message.kind !== 'batch')
        return post.call(this, message, ...(rest as unknown as []));
      const data = { id: message.id, error: 'the disk is full' };
      setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data })));
    } as typeof post;
  }),
);

/** The day open on the Log, in full: what "Today" is may move, and this doesn't. */
const day = async (page: Page) => (await page.locator('#day-label').getAttribute('title'))!;
const goTo = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** Sleep answered, and the save that failed says so. */
async function answerInVain(page: Page) {
  await saves(page, false);
  await (await numberIn(page, 'Sleep')).fill('6.25');
  await finish(page, 'Sleep');
  await expect(page.locator('.savefail')).toContainText('the disk is full');
}
/** The next morning at 5:00, seen as the person comes back to the page. */
async function nextMorning(page: Page) {
  const at = new Date();
  at.setDate(at.getDate() + 1);
  at.setHours(5, 0, 0, 0);
  await page.clock.setFixedTime(at);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

test('with a save that failed, another day waits for the answer; so do Back and a new morning', async ({ page }) => {
  await openView(page, 'today');
  // A step of the browser's history to go back to: yesterday, from a ring.
  await goTo(page, 'Previous day').click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
  await page.getByRole('button', { name: 'See Energy in Stats', exact: true }).click();
  await expect(selectedTab(page)).toHaveText('Stats');
  await page.getByRole('tab', { name: 'Log' }).click();
  await goTo(page, 'Next day').click();
  await expect(page.locator('#day-eyebrow')).toHaveText('Today');
  await answerInVain(page);
  const asked = await day(page);
  const asItWas = async () => {
    expect(await day(page)).toBe(asked);
    await expect(selectedTab(page)).toHaveText('Log');
    await expect(rowSays(page, 'Sleep')).toHaveText('6.25 h');
  };

  // Two quick presses: one question, and no answer to it.
  await goTo(page, 'Previous day').dblclick();
  await expect(question(page)).toHaveCount(1);
  await expect(question(page)).toContainText('Discard what isn’t saved?');
  await expect(question(page).getByRole('button', { name: 'Stay on this day' })).toBeFocused();
  await asItWas();

  // Back is its Escape, and the page under it stays.
  await page.goBack();
  await expect(question(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#today$/);
  await asItWas();
  // With nothing open, Back is a move to yesterday, which asks too.
  await page.goBack();
  await expect(question(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(question(page)).toHaveCount(0);
  await asItWas();

  // A new morning waits for the answer; and then for the save.
  await goTo(page, 'Previous day').click();
  await expect(question(page)).toHaveCount(1);
  await nextMorning(page);
  await expect(question(page)).toHaveCount(1);
  await asItWas();
  await answer(page, 'Stay on this day');
  await expect(page.locator('#day-eyebrow')).toHaveText('Yesterday');
  await asItWas();

  // "Discard" does it, for the day it was asked about.
  await goTo(page, 'Next day').click();
  await answer(page, 'Discard');
  await expect(page.locator('#day-eyebrow')).toHaveText('Today');
  await saves(page, true);
  await goTo(page, 'Previous day').click();
  await expect(page.locator('#day-label')).toHaveAttribute('title', asked);
  await expect(rowSays(page, 'Sleep')).toHaveText('Add');
});

test('leaving the Log with a save that failed asks nothing, because nothing is lost', async ({ page }) => {
  await openView(page, 'today');
  await answerInVain(page);
  await page.getByRole('tab', { name: 'Stats' }).click();
  await expect(selectedTab(page)).toHaveText('Stats');
  await expect(question(page)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Log' }).click();
  await expect(rowSays(page, 'Sleep')).toHaveText('6.25 h');
  await saves(page, true);
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('.savefail')).toHaveCount(0);
  await page.reload();
  await loaded(page);
  await expect(rowSays(page, 'Sleep')).toHaveText('6.25 h');
});

test('a day is deleted as it was asked about, also when a new one began meanwhile', async ({ page }) => {
  await openView(page, 'today');
  await (await numberIn(page, 'Sleep')).fill('6.25');
  await finish(page, 'Sleep');
  await expect(page.locator('#savestate')).toContainText('Saved');
  const asked = await day(page);
  const ask = async () => (await dayMenu(page)).getByRole('button', { name: 'Delete this day' }).click();

  await ask();
  await expect(question(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter'); // the safe one
  await expect(question(page)).toHaveCount(0);
  await expect(rowSays(page, 'Sleep')).toHaveText('6.25 h');

  await ask();
  await expect(question(page)).toContainText(asked);
  await nextMorning(page);
  expect(await day(page)).toBe(asked);
  await answer(page, 'Delete');
  await expect(page.locator('#day-label')).not.toHaveAttribute('title', asked); // the new day, now
  await goTo(page, 'Previous day').click();
  await expect(page.locator('#day-label')).toHaveAttribute('title', asked);
  await expect(rowSays(page, 'Sleep')).toHaveText('Add');
  await expect(page.locator('#savestate')).toHaveText('Not logged yet');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true });

  test('a question comes from the bottom edge, and its two buttons are easy to press', async ({ page }) => {
    await openView(page, 'today');
    await page.getByRole('note').getByRole('button', { name: 'Start my own' }).tap();
    const sheet = question(page);
    await expect(sheet).toBeVisible();
    await expect.poll(async () => Math.round((await sheet.boundingBox())!.y + (await sheet.boundingBox())!.height)).toBe(640); // prettier-ignore
    for (const name of ['Cancel', 'Delete and start', 'Save a copy']) {
      const button = sheet.getByRole('button', { name, exact: true });
      await expect(button).toBeInViewport({ ratio: 1 });
      expect((await button.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
    }
    await sheet.getByRole('button', { name: 'Cancel' }).tap();
    await expect(sheet).toHaveCount(0);
  });
});
