// The creator, the editor and History in the real page, on the demo: one metric of each answer, made in four screens
// from the end of the Log, shows on the Log with its own control, in Stats with its records and in Settings → Metrics, and
// stays after a reload. The keyboard can do all of it, and Escape asks before closing with something typed. Each
// answer is then changed from a day and for every day, and the older change undone from History; a value logged
// before a same-day change of type still reads.
import type { Locator, Page } from '@playwright/test';
import {
  expect,
  numberIn,
  openRow,
  openView,
  question,
  row as card,
  rowSays,
  statCard,
  test,
  turnCard,
  unfoldAll,
} from './fixtures';

const dialog = (page: Page) => page.getByRole('dialog');
const next = (page: Page) => dialog(page).getByRole('button', { name: 'Next', exact: true }).click();

/** What most metrics never change is behind a button. */
const openLimits = (d: Locator) => d.getByRole('button', { name: 'Limits and step' }).click();

/** A metric made in the creator: its name, its answer, its details on screen 2, its goal on screen 3, its look on 4. */
async function create(
  page: Page,
  name: string,
  answer: RegExp,
  details: (d: Locator) => Promise<void> = async () => {},
  goal: (d: Locator) => Promise<void> = async () => {},
  look: (d: Locator) => Promise<void> = async () => {},
) {
  await page.getByRole('button', { name: 'New metric' }).click();
  const d = dialog(page);
  await d.getByRole('textbox', { name: 'Name' }).fill(name);
  await d.getByRole('button', { name: `Create “${name}”` }).click();
  await expect(d.getByRole('heading', { name: 'How will you answer each day?' })).toBeFocused();
  await d.getByRole('radio', { name: answer }).check();
  await details(d);
  await next(page);
  await expect(d.getByRole('heading', { name: 'What do you want to achieve?' })).toBeVisible();
  await goal(d);
  await next(page);
  await expect(d.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await look(d);
  await d.getByRole('button', { name: 'Create metric' }).click();
  await expect(d).toBeHidden();
}

const buttons = (group: Locator) => group.getByRole('button').allTextContents();
/** The buttons that answer a metric in its row, opened first where they are inside it. */
const answers = async (page: Page, name: string) => {
  const texts = await buttons((await openRow(page, name)).getByRole('group', { name }));
  await page.keyboard.press('Escape'); // closed, its name opens its menu again
  await expect(card(page, name)).not.toHaveClass(/is-open/);
  return texts;
};

test('one metric of each answer: made from the Log, then on the Log, in Stats and in Settings', async ({ page }) => {
  test.slow(); // four metrics, four screens each, then three tabs
  await openView(page, 'today');
  await create(
    page,
    'Meditated',
    /^Yes or no/,
    async (d) => {
      await d.getByRole('textbox', { name: 'Word for yes' }).fill('Sat');
      await d.getByRole('textbox', { name: 'Word for no' }).fill('Did not');
    },
    (d) => d.getByRole('radio', { name: /^Get to/ }).check(),
    async (d) => {
      await d.getByRole('button', { name: 'All the icons' }).click();
      await d.getByRole('searchbox', { name: 'Search icons' }).fill('meditation');
      await d.getByRole('radio', { name: 'Leaf' }).check();
      await expect(d.getByRole('region', { name: 'Preview' }).locator('.place svg.icon')).toBeVisible();
    },
  );
  await create(
    page,
    'Pages read',
    /^Amount/,
    (d) => d.getByRole('textbox', { name: 'Unit' }).fill('pages'),
    async (d) => {
      await d.getByRole('radio', { name: /^Get to/ }).check();
      await d.getByRole('textbox', { name: 'Goal' }).fill('20');
    },
  );
  await create(page, 'Calm', /^Rating/, async (d) => {
    await openLimits(d);
    await d.getByRole('textbox', { name: 'Lowest', exact: true }).fill('1');
    await d.getByRole('textbox', { name: 'Highest', exact: true }).fill('5');
    await d.getByRole('textbox', { name: 'Step', exact: true }).fill('1');
  });
  await create(page, 'Noise', /^Levels/, undefined, (d) => d.getByRole('radio', { name: /^Stay under/ }).check());

  // The Log: each with its own control, and a value logged on one of them.
  expect(await buttons(card(page, 'Meditated').getByRole('group', { name: 'Meditated' }))).toEqual(['Sat', 'Did not']);
  await expect(card(page, 'Meditated').locator('.place svg.icon')).toBeVisible();
  // Made today, it already has its ring and its goal in words, and no "0 of 0 days".
  await expect(card(page, 'Pages read').locator('.line')).toHaveText(/^20 pages or more a day, going well/);
  await expect(await numberIn(page, 'Pages read')).toBeVisible();
  expect(await answers(page, 'Noise')).toEqual(['None', 'Low', 'Moderate', 'High']);
  expect(await answers(page, 'Calm')).toEqual(['1', '2', '3', '4', '5']);
  await (await openRow(page, 'Calm')).getByRole('button', { name: '4', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved for' })).toBeVisible();

  await page.reload();
  await expect(rowSays(page, 'Calm')).toHaveText('4');

  const names = ['Meditated', 'Pages read', 'Calm', 'Noise'];
  await openView(page, 'stats');
  for (const name of names) {
    await expect(statCard(page, name)).toHaveCount(1);
  }
  await expect((await turnCard(page, 'Calm')).getByText('Highest day')).toBeVisible();
  await expect(await turnCard(page, 'Pages read')).toContainText('Its first record needs 1 more day logged.');
  await openView(page, 'settings');
  const list = page.locator('#setting-metrics');
  for (const name of names) await expect(list.getByText(name, { exact: true })).toBeVisible();
  await expect(list).toContainText('Amount (pages) · Goal: 20 pages or more a day');
});

test('the keyboard makes a metric from Settings; Escape asks before closing with something typed', async ({ page }) => {
  await openView(page, 'settings');
  await page.locator('#setting-metrics').getByRole('button', { name: 'New metric' }).click();
  const d = dialog(page);
  const name = d.getByRole('textbox', { name: 'Name' });
  await expect(name).toBeFocused();
  await page.keyboard.type('Stretched');

  // However many times: the browser closes a dialog by itself on a second one in a row, and ours asks again.
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape');
    await expect(question(page).getByRole('button', { name: 'Keep editing' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(question(page)).toHaveCount(0);
    await expect(d).toBeVisible();
  }
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Stretched');

  await page.keyboard.press('Enter'); // the name box's Enter goes on, like "Create"
  await expect(d.getByRole('heading', { name: 'How will you answer each day?' })).toBeFocused();
  await page.keyboard.press('Tab'); // the first answer
  await page.keyboard.press('Space');
  await expect(d.getByRole('radio', { name: /^Yes or no/ })).toBeChecked();
  await next(page);
  await next(page);
  // The icon: the arrow opens all of them; a word in the search box, Enter does nothing there, Tab past the arrow to the
  // icons, an arrow key to the first found.
  await d.getByRole('button', { name: 'All the icons' }).press('Enter');
  await d.getByRole('searchbox', { name: 'Search icons' }).focus();
  await page.keyboard.type('sleep');
  await page.keyboard.press('Enter');
  await expect(d.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(d.getByRole('radio', { name: 'No icon' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(d.getByRole('radio', { name: 'Moon' })).toBeChecked();
  await d.getByRole('button', { name: 'Create metric' }).press('Enter');
  await expect(d).toBeHidden();
  await expect(page.locator('#setting-metrics').getByText('Stretched', { exact: true })).toBeVisible();
  await expect(page.locator('#setting-metrics li').filter({ hasText: 'Stretched' }).locator('svg.icon')).toBeVisible();
});

/** Where a control is on the screen, to the pixel. */
const placeOf = async (at: Locator) => {
  const box = (await at.boundingBox())!;
  return [Math.round(box.x + box.width), Math.round(box.y + box.height)];
};

for (const { size, width, height } of [
  { size: 'a laptop', width: 1280, height: 900 },
  { size: 'a low window', width: 720, height: 520 },
  { size: 'a phone', width: 390, height: 844 },
])
  test(`from step to step, "Back" and the main button stay in one place, in view, on ${size}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openView(page, 'today');
    await page.getByRole('button', { name: 'New metric' }).click();
    const d = dialog(page);
    const main = d.locator('.cr-foot .btn-main');
    await d.getByRole('textbox', { name: 'Name' }).fill('Guitar');
    const place = await placeOf(main);
    expect(place[1]).toBeLessThanOrEqual(height);
    await main.click();
    await d.getByRole('radio', { name: /^Amount/ }).check();
    const back = await placeOf(d.getByRole('button', { name: 'Back' }));
    for (const heading of ['How will you answer each day?', 'What do you want to achieve?', 'Preview']) {
      await expect(d.getByRole('heading', { name: heading })).toBeInViewport();
      expect(await placeOf(main)).toEqual(place);
      expect(await placeOf(d.getByRole('button', { name: 'Back' }))).toEqual(back);
      if (heading !== 'Preview') await main.click();
    }
    // A step already reached is one press away, and what was typed is there.
    await d.getByRole('button', { name: 'Step 1: Name' }).click();
    await expect(d.getByRole('textbox', { name: 'Name' })).toHaveValue('Guitar');
    await d.getByRole('button', { name: 'Step 2: Answer' }).click();
    await expect(d.getByRole('radio', { name: /^Amount/ })).toBeChecked();
  });

test('the row to try, with a real mouse: it opens, its bar moves, "Done" keeps it there, and the Log has nothing of it', async ({
  page,
}) => {
  await openView(page, 'today');
  const rows = await page.locator('#metrics .metric').count();
  await page.getByRole('button', { name: 'New metric' }).click();
  const d = dialog(page);
  await d.getByRole('textbox', { name: 'Name' }).fill('Focus');
  await page.keyboard.press('Enter');
  await d.getByRole('radio', { name: /^Rating/ }).check();
  const row = d.getByRole('region', { name: /^Try it/ });
  await row.getByRole('button', { name: 'Rate: Focus' }).click();
  const bar = (await row.getByRole('slider').boundingBox())!;
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width, bar.y + bar.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(row.getByRole('slider')).toHaveValue('10');
  // Esc closes the row and not the dialog; open again, "Done" keeps what it shows.
  await page.keyboard.press('Escape');
  await expect(row.getByRole('slider')).toHaveCount(0);
  await expect(d).toBeVisible();
  await expect(question(page)).toHaveCount(0);
  await row.getByRole('button', { name: 'Rate: Focus' }).click();
  await row.getByRole('button', { name: 'Increase Focus' }).click();
  await row.getByRole('button', { name: /^Done/ }).click();
  await expect(row.getByRole('button', { name: '5.25, change it: Focus' })).toBeVisible();

  // A press beside the dialog loses nothing; ✕ asks.
  await page.mouse.click(20, 450);
  await expect(d.getByRole('radio', { name: /^Rating/ })).toBeChecked();
  await d.getByRole('button', { name: 'Close', exact: true }).click();
  await question(page).getByRole('button', { name: 'Discard' }).click();
  await expect(d).toBeHidden();
  await expect(page.locator('#metrics .metric')).toHaveCount(rows);
  await expect(page.getByText('Not logged yet')).toBeVisible();
});

test('Escape with nothing typed closes at once', async ({ page }) => {
  await openView(page, 'today');
  await page.getByRole('button', { name: 'New metric' }).click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
});

/** A day `n` days before today, as the page's date input takes it. */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
}

test('a rating’s range changed from a past day: what changes is said before saving, and the Log uses it', async ({
  page,
}) => {
  await openView(page, 'today');
  const energy = card(page, 'Energy');
  await energy.getByLabel('Options for Energy').click();
  await energy.getByRole('button', { name: 'Edit', exact: true }).click();
  const d = dialog(page);
  await expect(d.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await expect(d).toContainText('Nothing has changed yet.');

  await d.getByRole('button', { name: 'Step 2: Answer' }).click();
  await openLimits(d);
  await d.getByRole('textbox', { name: 'Highest', exact: true }).fill('20');
  await d.getByRole('button', { name: 'Step 4: Save' }).click();
  await d.getByRole('radio', { name: 'A day' }).check();
  await d.getByRole('textbox', { name: 'The day it applies from' }).fill(daysAgo(10));

  // The demo logs Energy on 0 to 10 since halfway: the days from the one picked keep their range, with a mark.
  const changes = d.locator('.ed-changes');
  await expect(changes).toContainText(/\d+ days? from .+ (was|were) logged on 0 to 10\./);
  await expect(changes).toContainText(
    'The goal “6 or more on average, each week” becomes “12 or more on average, each week”',
  );
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeHidden();

  await openRow(page, 'Energy');
  await expect(energy.getByRole('slider', { name: 'Energy' })).toHaveAttribute('max', '20');
  await page.reload();
  await openRow(page, 'Energy');
  await expect(energy.getByRole('slider', { name: 'Energy' })).toHaveAttribute('max', '20');
});

/** Pick a choice in a Log card's menu. */
async function fromMenu(page: Page, name: string, choice: 'Edit' | 'History') {
  const c = card(page, name);
  await c.getByLabel(`Options for ${name}`).click();
  await c.getByRole('button', { name: choice, exact: true }).click();
}

/** Change a metric in the editor, which opens on screen 4: `steps` on its screens, then Save from screen 4. */
async function edit(page: Page, name: string, steps: (d: Locator) => Promise<void>) {
  await fromMenu(page, name, 'Edit');
  const d = dialog(page);
  await expect(d.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await steps(d);
  await d.getByRole('button', { name: 'Step 4: Save' }).click();
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeHidden();
}
const onScreen = (d: Locator, screen: 'Step 1: Name' | 'Step 2: Answer') =>
  d.getByRole('button', { name: screen }).click();

/**
 * Undo the older of a metric's two changes from its History, the newer one standing on top of it: the question says
 * what the undo will do first; then the undo is an entry of its own, and the older one is marked undone.
 */
async function undoOlder(page: Page, name: string, said?: RegExp) {
  await fromMenu(page, name, 'History');
  const d = dialog(page);
  await expect(d.getByRole('heading', { name: 'History' })).toBeFocused();
  const entries = d.locator('.hist > li');
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(2)).toContainText(/^Created, starting/);
  await entries
    .nth(1)
    .getByRole('button', { name: /^Undo the change of/ })
    .click();
  const question = d.getByRole('group', { name: 'Undo this change' });
  await expect(question).toContainText('Each field this change set goes back to what it was before it.');
  if (said) await expect(question).toContainText(said);
  await question.getByRole('button', { name: 'Undo this change' }).click();
  await expect(entries).toHaveCount(4);
  await expect(entries.nth(0)).toContainText(/^Undid the change of/);
  await expect(entries.nth(2)).toContainText('Undone');
  await d.getByRole('button', { name: 'Close' }).click();
  await expect(d).toBeHidden();
}

test('each answer changed from a day and for every day, then the older change undone from History', async ({
  page,
}) => {
  test.slow(); // four metrics, each made, changed twice and undone
  await openView(page, 'today');

  // Yes or no: required from today, then its word for yes; the undo takes "required" back and keeps the word.
  await create(page, 'Stretched', /^Yes or no/);
  await edit(page, 'Stretched', (d) => d.getByRole('radio', { name: 'Required' }).check());
  await edit(page, 'Stretched', async (d) => {
    await onScreen(d, 'Step 2: Answer');
    await d.getByRole('textbox', { name: 'Word for yes' }).fill('Stretched it');
  });
  await undoOlder(page, 'Stretched');
  // Optional again, one tap is all it takes: a circle, said with the word that was kept.
  await expect(card(page, 'Stretched').getByRole('button', { name: 'Stretched it: Stretched' })).toBeVisible();
  await fromMenu(page, 'Stretched', 'Edit');
  await expect(dialog(page).getByRole('radio', { name: 'Counts as “no”' })).toBeChecked();
  await page.keyboard.press('Escape'); // nothing typed: it closes at once
  await expect(dialog(page)).toBeHidden();

  // An amount: a unit of another size, a new measurement, then its name; the undo brings the old unit back.
  await create(page, 'Pages', /^Amount/, (d) => d.getByRole('textbox', { name: 'Unit' }).fill('pages'));
  await edit(page, 'Pages', async (d) => {
    await onScreen(d, 'Step 2: Answer');
    await d.getByRole('textbox', { name: 'Unit' }).fill('chapters');
    await d.getByRole('radio', { name: /^A unit of another size/ }).check();
  });
  await edit(page, 'Pages', async (d) => {
    await onScreen(d, 'Step 1: Name');
    await d.getByRole('textbox', { name: 'Name' }).fill('Book pages');
  });
  await undoOlder(page, 'Book pages', /the break in the charts goes/);
  await openRow(page, 'Book pages');
  await expect(card(page, 'Book pages').locator('.unit')).toHaveText('pages');

  // A rating: a new range from today, then its name; the undo brings the old range back under the new name.
  await create(page, 'Calm', /^Rating/, async (d) => {
    await openLimits(d);
    await d.getByRole('textbox', { name: 'Lowest', exact: true }).fill('1');
    await d.getByRole('textbox', { name: 'Highest', exact: true }).fill('5');
    await d.getByRole('textbox', { name: 'Step', exact: true }).fill('1');
  });
  await edit(page, 'Calm', async (d) => {
    await onScreen(d, 'Step 2: Answer');
    await openLimits(d);
    await d.getByRole('textbox', { name: 'Highest', exact: true }).fill('7');
  });
  expect(await answers(page, 'Calm')).toHaveLength(7);
  await edit(page, 'Calm', async (d) => {
    await onScreen(d, 'Step 1: Name');
    await d.getByRole('textbox', { name: 'Name' }).fill('Calmness');
  });
  await undoOlder(page, 'Calmness', /a new version, 1 to 5\./);
  expect(await answers(page, 'Calmness')).toEqual(['1', '2', '3', '4', '5']);

  // Levels: one added from today, then another renamed; the undo takes the added one away and keeps the new name.
  await create(page, 'Noise', /^Levels/);
  await edit(page, 'Noise', async (d) => {
    await onScreen(d, 'Step 2: Answer');
    await d.getByRole('button', { name: 'Add a level' }).click();
    await d.getByRole('textbox', { name: 'Name of level 5' }).fill('Loud');
  });
  await edit(page, 'Noise', async (d) => {
    await onScreen(d, 'Step 2: Answer');
    await d.getByRole('textbox', { name: 'Name of level 2' }).fill('Quiet');
  });
  await undoOlder(page, 'Noise');
  expect(await answers(page, 'Noise')).toEqual(['None', 'Quiet', 'Moderate', 'High']);

  await page.reload();
  await openRow(page, 'Calmness');
  await expect(card(page, 'Calmness').getByRole('button', { name: '5', exact: true })).toBeVisible();
  await expect(card(page, 'Calmness').getByRole('button', { name: '6', exact: true })).toHaveCount(0);
});

test('a value logged, then the type changed the same day: the value still reads, with its mark', async ({ page }) => {
  await openView(page, 'today');
  await create(page, 'Glasses', /^Amount/);
  const box = await numberIn(page, 'Glasses');
  await box.fill('3');
  await box.press('Enter'); // closes the row
  await expect(page.getByRole('status').filter({ hasText: 'Saved for' })).toBeVisible();
  await expect(page.locator('#log-other')).toHaveClass(/is-folded/); // it is alone in "Other", and answered
  await unfoldAll(page);

  await fromMenu(page, 'Glasses', 'Edit');
  const d = dialog(page);
  await onScreen(d, 'Step 2: Answer');
  await d.getByRole('radio', { name: /^Rating/ }).check();
  await d.getByRole('button', { name: 'Step 4: Save' }).click();
  await expect(d.locator('.ed-changes')).toContainText('Today’s value won’t count until today is answered again.');
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeHidden();

  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await unfoldAll(page);
    const glasses = card(page, 'Glasses');
    await expect(glasses).toContainText('Logged when it was measured another way');
    await expect(rowSays(page, 'Glasses')).toHaveText('3');
  }
});

test('a goal set since the start: the past is judged again before saving, and History dates it from the first day', async ({
  page,
}) => {
  await openView(page, 'today');
  await fromMenu(page, 'Water', 'Edit');
  const d = dialog(page);
  await d.getByRole('button', { name: 'Step 3: Goal' }).click();
  await d.getByRole('textbox', { name: 'Goal', exact: true }).fill('2.75');
  await d.getByRole('button', { name: 'Step 4: Save' }).click();
  const judged = d.getByRole('region', { name: 'The past, judged again' });
  await expect(judged).toHaveCount(0); // from today, no past day changes
  await d.getByRole('radio', { name: 'Since the start' }).check();
  await expect(judged).toContainText('Best streak:');
  await expect(judged).toContainText('Met:');
  await expect(d.locator('.ed-changes')).toContainText('the first day measured this way, the goal is');
  await expect(d.locator('.ed-changes')).toContainText('It replaces the goal set from');
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toBeHidden();

  await fromMenu(page, 'Water', 'History');
  const first = d.locator('.hist > li').first();
  await expect(first).toContainText(/^Changed, from /);
  await expect(first).toContainText('2.75 L or more a day on average, each week');
});

test('a template: "gym" finds Exercise; Meditation, chosen, opens on screen 4 and is saved in a new "Mind"', async ({
  page,
}) => {
  await openView(page, 'today');
  await page.getByRole('button', { name: 'New metric' }).click();
  const d = dialog(page);
  // With nothing typed, the four groups.
  for (const group of ['Body', 'Mind', 'Habits', 'Cut down'])
    await expect(d.getByRole('group', { name: group })).toBeVisible();
  await d.getByRole('textbox', { name: 'Name' }).fill('gym');
  await expect(d.locator('.cr-cards button')).toHaveCount(1);
  await expect(d.getByRole('button', { name: 'Exercise Yes or no' })).toBeVisible();
  await d.getByRole('textbox', { name: 'Name' }).fill('meditate');
  await d.getByRole('button', { name: /^Meditation/ }).click();
  await expect(d.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await expect(d.getByRole('combobox', { name: 'Category' })).toHaveValue(/.+/);
  await d.getByRole('button', { name: 'Create metric' }).click();
  await expect(d).toBeHidden();
  const made = card(page, 'Meditation');
  await expect(made).toBeVisible();
  await expect(made.locator('svg.icon')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mind', exact: true })).toBeVisible();
  await expect(card(page, 'Meditation')).toBeVisible();
});
