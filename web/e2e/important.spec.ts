// "Important" in the real page, on the demo (step 5.10): switched on in the editor's screen 4, a metric comes first in
// its category on the Log, marked "★ Important" in words, after a reload too; its History says so. From the sixth one
// a sentence next to the switch warns, and never blocks the save.
import type { Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

const cardsOf = (page: Page, category: string) =>
  page
    .locator('#metrics section.cat')
    .filter({ has: page.locator('.cathead', { hasText: category }) })
    .locator('.metric');
/** A card by its exact name (the demo has "Sleep" and a name with "Sleep" in it). */
const card = (page: Page, name: string) =>
  page.locator('#metrics .metric').filter({
    has: page.locator('.name', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }),
  });
const dialog = (page: Page) => page.getByRole('dialog');

/** Turn "Important" on or off for `name`, from its card's menu, and save. */
async function setImportant(page: Page, name: string, on: boolean, sentence?: string) {
  const c = card(page, name);
  await c.getByLabel(`Options for ${name}`).click();
  await c.getByRole('button', { name: 'Edit', exact: true }).click();
  const d = dialog(page);
  await expect(d.getByRole('heading', { name: 'Preview and save' })).toBeVisible();
  const important = d.getByRole('switch', { name: 'Important' });
  if (on) await important.check();
  else await important.uncheck();
  if (sentence) await expect(d.getByRole('status').filter({ hasText: sentence })).toBeVisible();
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeHidden();
}

test('an important metric comes first in its category, marked in words, after a reload too', async ({ page }) => {
  await openView(page, 'today');
  const names = cardsOf(page, 'Body & health').locator('.name');
  const before = await names.allTextContents();
  const last = before.at(-1)!;
  await setImportant(page, last, true);
  await expect(names).toHaveText([last, ...before.slice(0, -1)]);
  await expect(card(page, last).locator('.importantmark')).toHaveText('★ Important');
  await expect(page.locator('#metrics .importantmark')).toHaveCount(1);
  await page.reload();
  await expect(names).toHaveText([last, ...before.slice(0, -1)]);

  await card(page, last).getByLabel(`Options for ${last}`).click();
  await card(page, last).getByRole('button', { name: 'History', exact: true }).click();
  await expect(dialog(page)).toContainText('Important: no → yes');
});

test('the sixth important metric gets a sentence next to the switch, and is saved all the same', async ({ page }) => {
  await openView(page, 'today');
  const names = await cardsOf(page, 'Body & health').locator('.name').allTextContents();
  for (const name of names.slice(0, 5)) await setImportant(page, name, true);
  const sixth = names[5]!;
  await setImportant(
    page,
    sixth,
    true,
    'You already have 5 important metrics. If everything is important, nothing is.',
  );
  await expect(page.locator('#metrics .importantmark')).toHaveCount(6);
  await expect(cardsOf(page, 'Body & health').locator('.name')).toHaveText(names);
});
