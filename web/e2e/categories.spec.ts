// Categories in the real page, on the demo (step 5.9a): in Settings, a new category is made, renamed, recoloured and put in another place, and "Other" moved; the Log follows, after a reload too. On screen 4, "New
// category…" makes one with the metric. An empty category is deleted at once, and Undo brings it back.
import type { Page } from '@playwright/test';
import { expect, openView, pick, test } from './fixtures';

/** The names of the categories' cards in Settings, in their order (the assertion waits for the page to draw). */
const settingsOrder = (page: Page) => expect(page.locator('#setting-metrics .set-catname h3'));
const menuOf = (page: Page, name: string) => page.getByRole('button', { name: 'Options for the category ' + name });
const move = (page: Page, name: string) => pick(page, 'Options for the category ' + name, 'Move up');

test('a category made, renamed, recoloured and moved in Settings; "Other" moved; the Log follows', async ({ page }) => {
  await openView(page, 'settings&screen=metrics');
  await settingsOrder(page).toHaveText(['Mind & learning', 'Body & health', 'Home', 'Mood', 'Other']);

  await page.getByRole('button', { name: 'New category' }).click();
  const form = page.getByRole('dialog', { name: 'New category' });
  await expect(form.getByLabel('Name')).toBeFocused();
  await form.getByLabel('Name').fill('Work');
  await form.getByRole('radio', { name: 'Teal' }).check();
  await page.keyboard.press('Enter');
  await expect(form).toBeHidden();
  await settingsOrder(page).toHaveText(['Mind & learning', 'Body & health', 'Home', 'Mood', 'Work', 'Other']);
  await expect(menuOf(page, 'Work')).toBeFocused();
  await expect(menuOf(page, 'Work')).toBeInViewport();

  await pick(page, 'Options for the category Work', 'Change name and colour');
  const edit = page.getByRole('dialog', { name: 'Change name and colour' });
  await edit.getByLabel('Name').fill('Job');
  await edit.getByRole('radio', { name: 'Gold' }).check();
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(menuOf(page, 'Job')).toBeFocused();
  const job = page.locator('.set-cathead').filter({ hasText: 'Job' });
  await expect(job.locator('.catdot')).toHaveCSS('background-color', await colorOf(page, '--color-gold'));

  // Moved up twice, by the keyboard alone: the focus comes back to its “⋯” each time.
  await move(page, 'Job');
  await expect(menuOf(page, 'Job')).toBeFocused();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Move up' })).toBeFocused();
  await page.keyboard.press('Enter');
  await settingsOrder(page).toHaveText(['Mind & learning', 'Body & health', 'Job', 'Home', 'Mood', 'Other']);
  // "Other" to the top, and Mood above Home.
  for (let i = 0; i < 5; i++) await move(page, 'Other');
  await move(page, 'Mood');
  await settingsOrder(page).toHaveText(['Other', 'Mind & learning', 'Body & health', 'Job', 'Mood', 'Home']);

  // The Log draws its groups in that order, after a reload too (in one column, on a phone); Job holds no metric, so it
  // has no group there.
  await page.setViewportSize({ width: 390, height: 844 });
  await openView(page, 'today');
  await expect(page.locator('#metrics .cat .cathead h2')).toHaveText([
    'Mind & learning',
    'Body & health',
    'Mood',
    'Home',
  ]);
  await expect(page.locator('#log-' + (await jobId(page)))).toHaveCount(0);
});

test('"New category…" on screen 4 makes one with the metric; an empty one is deleted at once, with Undo', async ({
  page,
}) => {
  await openView(page, 'today');
  await page.getByRole('button', { name: 'New metric' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Name' }).fill('Piano');
  await d.getByRole('button', { name: 'Create “Piano”' }).click();
  await d.getByRole('radio', { name: /^Yes or no/ }).check();
  await d.getByRole('button', { name: 'Next', exact: true }).click();
  await d.getByRole('button', { name: 'Next', exact: true }).click();
  await d.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'New category…' });
  await expect(d.getByRole('textbox', { name: 'Name of the new category' })).toBeFocused();
  await d.getByRole('textbox', { name: 'Name of the new category' }).fill('Music');
  await d.getByRole('group', { name: 'Colour of the new category' }).getByRole('radio', { name: 'Pink' }).check();
  await d.getByRole('button', { name: 'Create metric' }).click();
  await expect(d).toBeHidden();
  const music = page.locator('#metrics .cat').filter({ has: page.getByText('Piano', { exact: true }) });
  await expect(music.locator('.cathead')).toContainText('Music');

  await openView(page, 'settings&screen=metrics');
  await settingsOrder(page).toHaveText(['Mind & learning', 'Body & health', 'Home', 'Mood', 'Music', 'Other']);
  // A new empty one goes at once, as one whose metrics have nothing logged would (Music and Piano).
  await page.getByRole('button', { name: 'New category' }).click();
  await page.getByRole('dialog', { name: 'New category' }).getByLabel('Name').fill('Spare');
  await page.keyboard.press('Enter');
  await pick(page, 'Options for the category Spare', 'Delete…');
  await expect(page.locator('#setting-metrics .set-catname h3', { hasText: 'Spare' })).toHaveCount(0);
  await expect(page.locator('.noticebar')).toContainText(/The category Spare will be erased for good on \d+ \w+\./);
  const undo = page.getByRole('button', { name: 'Undo: the category Spare as it was' });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(page.locator('.noticebar')).toContainText('The category Spare is back.');
  await settingsOrder(page).toHaveText(['Mind & learning', 'Body & health', 'Home', 'Mood', 'Music', 'Spare', 'Other']);
});

/** A colour token's value on the page, as the browser writes a border colour. */
async function colorOf(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('div');
    probe.style.borderLeft = `3px solid var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).borderLeftColor;
    probe.remove();
    return color;
  }, token);
}

/** The id of the category called Job, as the page's own database holds it. */
async function jobId(page: Page): Promise<string> {
  await openView(page, 'settings&screen=metrics');
  const id = await page.locator('.set-cathead').filter({ hasText: 'Job' }).getAttribute('id');
  await openView(page, 'today');
  return (id ?? '').replace('set-cat-', '');
}
