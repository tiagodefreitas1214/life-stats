// The year goals, the second side of Timeline (docs/specs/design/goals.md): the switch and the address, how many columns
// of cards there are at each width, the groups after them, the tags and the search, writing in a goal on its card, a goal,
// open: its address, Back, what was written in it and its whole list; making one, from its name to its card; and changing one:
// its menu, the card that edits it, its History, and its end: more time, doing it again, its event, and Settings' Restore; and the
// ones that wait to be checked, on the Log.
import type { Locator, Page } from '@playwright/test';
import {
  answer,
  daysAgo,
  expect,
  inPart,
  loaded,
  openTab,
  openView,
  pick,
  pressDay,
  question,
  saveChanges,
  settled,
  test,
} from './fixtures';

const side = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const card = (page: Page, name: string) =>
  page.locator('article.goal').filter({ has: page.getByRole('heading', { name, exact: true }) });

test('the switch goes to the goals, the address keeps the side, and Back leaves Timeline as it did', async ({
  page,
}) => {
  await openTab(page, 'Timeline');
  await expect(side(page, 'Events')).toBeChecked();
  await side(page, 'Goals').check();
  await expect(card(page, 'Read 24 books')).toBeVisible();
  await expect(page).toHaveURL(/#timeline&side=goals$/);
  await page.reload();
  await loaded(page);
  await expect(card(page, 'Read 24 books')).toBeVisible();
  // Another section, and back: the side that was open.
  await openTab(page, 'Log');
  await openTab(page, 'Timeline');
  await expect(side(page, 'Goals')).toBeChecked();
  // The arrow keys move the switch, and the focus stays on it.
  await side(page, 'Goals').press('ArrowLeft');
  await expect(side(page, 'Events')).toBeFocused();
  await expect(page.locator('article.event').first()).toBeVisible();
  await expect(card(page, 'Read 24 books')).toBeHidden();
  await expect(page).toHaveURL(/#timeline$/);
});

test('three columns of cards on a laptop, two on a tablet and one on a phone, and nothing sideways', async ({
  page,
}) => {
  for (const [width, columns] of [
    [1280, 3],
    [1000, 3],
    [999, 2],
    [641, 2],
    [640, 1],
    [320, 1],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await openView(page, 'timeline&side=goals');
    const lefts = await page
      .locator('article.goal')
      .evaluateAll((all) => all.map((c) => Math.round(c.getBoundingClientRect().left)));
    expect(new Set(lefts).size, `at ${width}`).toBe(columns);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}`).toBeLessThanOrEqual(width);
    // From 1000 px, Out of time and Abandoned stand beside Reached; under that, one after another.
    const box = async (name: string) => (await page.locator('.goal-group', { hasText: name }).boundingBox())!;
    const [out, reached] = [await box('Out of time'), await box('Reached')];
    expect(reached.x > out.x, `at ${width}`).toBe(width >= 1000);
  }
});

test('the groups after the cards, the tags and the search', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const group = (name: string) => page.locator('.goal-group', { has: page.getByRole('heading', { name }) });
  await expect(group('Reached').getByText('I ran my first half marathon')).toBeVisible();
  await expect(group('Out of time').getByText(/^Got to 3 of 5 · ended on/)).toBeVisible();
  await expect(group('Abandoned').getByText('Learn 1,000 words of Italian')).toHaveCount(0);
  await group('Abandoned').getByRole('button').click();
  await expect(group('Abandoned').getByText('Learn 1,000 words of Italian')).toBeVisible();

  await page.getByRole('group', { name: 'Show goals with these tags' }).getByRole('button', { name: 'Money' }).click();
  await expect(page.locator('article.goal')).toHaveCount(2);
  await expect(page.getByRole('status').filter({ hasText: '2 goals of 16' })).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('button', { name: 'Search goals' }).click();
  await page.getByRole('searchbox').fill('georgia'); // an item of a checklist
  await expect(page.locator('article.goal')).toHaveCount(1);
  await expect(card(page, 'Cook a dish from 12 countries')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('article.goal')).toHaveCount(11);
  await expect(page.getByRole('button', { name: 'Search goals' })).toBeFocused();
});

// ------------------------------------------------------------ writing in a goal

/** A goal's card with its box open, by the button at its foot. */
async function openBox(page: Page, name: string): Promise<Locator> {
  await card(page, name).locator('.goal-foot [aria-expanded="false"]').click();
  const box = card(page, name).locator('.goal-box');
  await expect(box).toBeVisible();
  return box;
}
const message = (page: Page) => page.locator('.noticebar');
const done = (box: Locator) => box.getByText('Done', { exact: true }).click();

test('each kind of goal is written in with its own box, which says what will happen first', async ({ page }) => {
  await openView(page, 'timeline&side=goals');

  // A sum: added, taken away, on another day, with a note.
  const savings = card(page, 'Save €3,000');
  let box = await openBox(page, 'Save €3,000');
  await expect(box.getByRole('textbox', { name: 'Save €3,000', exact: true })).toBeFocused();
  await page.keyboard.type('50');
  await expect(box.getByText('You will have 800 €')).toBeVisible();
  await box.getByRole('button', { name: 'Take away', exact: true }).click();
  await expect(box.getByText('You will have 700 €')).toBeVisible();
  await box.getByRole('button', { name: 'Today, when you did it' }).click();
  await pressDay(page, daysAgo(2));
  await box.getByRole('button', { name: 'Note', exact: true }).click();
  await page.keyboard.type('A present');
  await done(box);
  await expect(savings.locator('.goal-number')).toHaveText('700 € of 3,000 €');
  await expect(box).toHaveCount(0);
  await expect(message(page)).toContainText('700 € of 3,000 €');
  await message(page).getByRole('button', { name: /^Undo/ }).click();
  await expect(savings.locator('.goal-number')).toHaveText('750 € of 3,000 €');

  // A value starts from the last one; a time is typed as it is said.
  box = await openBox(page, 'Weigh 75 kg');
  await box.getByRole('button', { name: /^Decrease/ }).click();
  await expect(box.getByRole('textbox', { name: 'Weigh 75 kg', exact: true })).toHaveValue('78');
  await expect(box.getByText('3 kg to go')).toBeVisible();
  await done(box);
  await expect(card(page, 'Weigh 75 kg').locator('.goal-number')).toContainText('78 kg');
  box = await openBox(page, '5 km under 25 minutes');
  await page.keyboard.type('24:50');
  await expect(box.getByText(/^With this you get to/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await message(page)
    .getByRole('button', { name: /^Recover/ })
    .click();
  await expect(box.getByRole('textbox', { name: '5 km under 25 minutes' })).toHaveValue('24:50');
  await page.keyboard.press('Escape');

  // An average, and a goal that is done or not.
  box = await openBox(page, 'Finish the language course with 8');
  await page.keyboard.type('9');
  await expect(box.getByText(/^The average will go from .+ to /)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(card(page, 'Finish the language course with 8').locator('.goal-number')).toContainText('5 results');
  box = await openBox(page, 'See the northern lights');
  await box.getByRole('textbox', { name: 'This is how your Timeline will say it' }).fill('We saw the northern lights');
  await box.getByText('I did it!', { exact: true }).click();
  const party = page.getByRole('dialog', { name: 'Goal reached: We saw the northern lights' });
  await party.getByRole('button', { name: 'Great!' }).click();
  await expect(card(page, 'See the northern lights').locator('.goal-number')).toHaveText('Done!');
  await expect(message(page)).toContainText('See the northern lights, done today');
  // It stays where it was until one goes elsewhere: then it is with the reached ones, and on the Timeline.
  await side(page, 'Events').check();
  await expect(page.locator('article.event').filter({ hasText: 'We saw the northern lights' })).toBeVisible();
  await side(page, 'Goals').check();
  await expect(card(page, 'See the northern lights')).toHaveCount(0);
});

test('twenty quick presses on “+1” are twenty, and nothing moves under the finger', async ({ page }) => {
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await openView(page, 'timeline&side=goals');
    const trips = card(page, 'Visit 30 countries');
    const plus = trips.getByRole('button', { name: 'Add 1: Visit 30 countries' });
    await plus.scrollIntoViewIfNeeded();
    const start = Number(await trips.locator('.goal-number b').textContent());
    // In whole pixels, and one of them is nothing: a page scrolled part of one draws the same place a little higher.
    const place = async () => (await plus.boundingBox())!;
    const before = await place();
    for (let i = 0; i < 6; i++) await plus.click();
    await expect(trips.locator('.goal-number b')).toHaveText(String(start + 6));
    const after = await place();
    expect(Math.abs(after.y - before.y), `at ${width}`).toBeLessThan(1);
    expect([after.x, after.width], `at ${width}`).toEqual([before.x, before.width]);
  }
  // One that is down while the one before it is saved, and the total drawn again under it, counts too.
  const trips = card(page, 'Visit 30 countries');
  const plus = trips.getByRole('button', { name: 'Add 1: Visit 30 countries' });
  const start = Number(await trips.locator('.goal-number b').textContent());
  await plus.focus();
  await plus.hover();
  await page.mouse.down();
  await page.keyboard.press('Enter');
  await expect(trips.locator('.goal-number b')).toHaveText(String(start + 1));
  await page.mouse.up();
  await expect(trips.locator('.goal-number b')).toHaveText(String(start + 2));
  // As quick as a computer can: each press before the one before it is saved.
  const books = card(page, 'Read 24 books');
  await books.getByRole('button', { name: 'Add 1: Read 24 books' }).evaluate((plus: HTMLElement) => {
    for (let i = 0; i < 20; i++) plus.click();
  });
  await expect(books.locator('.goal-number')).toContainText('31 of 24');
  await expect(books.getByText('Reached')).toBeVisible();
});

test('a card that opens leaves its neighbours as they were, and closes with a press outside', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const others = page.locator('article.goal').filter({ hasNot: page.getByRole('heading', { name: 'Read 24 books' }) });
  const heights = () => others.locator('.goal-face').evaluateAll((all) => all.map((c) => c.clientHeight));
  // On the page, which scrolls when the box has no room under it.
  const beside = () => others.first().evaluate((c) => Math.round(c.getBoundingClientRect().top + scrollY));
  const before = [await heights(), await beside()];
  await openBox(page, 'Read 24 books');
  await settled(page);
  expect([await heights(), await beside()]).toEqual(before);
  // The number is already in it: closed with nothing changed, nothing is said.
  await page.getByRole('heading', { name: 'Active' }).click();
  await expect(page.locator('.goal-box')).toHaveCount(0);
  await expect(message(page).locator('.noticebar-box')).toHaveCount(0);
});

test('one press ticks an item, a double one ticks no more, and Undo brings it back', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const dishes = card(page, 'Cook a dish from 12 countries');
  await expect(dishes.locator('.goal-number')).toContainText('5 of 12');
  const items = dishes.getByRole('checkbox');
  await expect(items.first()).toHaveText('Ethiopia');
  await items.first().dblclick();
  await expect(dishes.locator('.goal-number')).toContainText('6 of 12');
  await expect(items.first()).toHaveText('Georgia');
  await expect(items.first()).toBeFocused();
  await expect(message(page)).toContainText('Ethiopia, done today');
  await message(page).getByRole('button', { name: /^Undo/ }).click();
  await expect(items.first()).toHaveText('Ethiopia');
  await expect(message(page)).toContainText('Ethiopia, still to do');
});

test('a goal taken back under its number asks what becomes of its event', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const books = card(page, 'Read 24 books');
  const total = async (n: string) => {
    const box = await openBox(page, 'Read 24 books');
    await page.keyboard.type(n);
    await expect(box.locator('.goal-will')).not.toBeEmpty();
    await page.keyboard.press('Enter');
  };
  await total('24');
  await expect(books.locator('.goal-number')).toContainText('24 of 24');
  await page
    .getByRole('dialog', { name: 'Goal reached: Read 24 books' })
    .getByRole('button', { name: 'Great!' })
    .click();
  await total('23');
  const box = books.locator('.goal-box');
  // Closed without an answer, nothing is saved and the box stays as it was.
  await expect(question(page)).toContainText('Read 24 books goes back under its number');
  await page.keyboard.press('Escape');
  await expect(question(page)).toHaveCount(0);
  await expect(box.getByRole('textbox', { name: 'Read 24 books', exact: true })).toHaveValue('23');
  await done(box);
  await answer(page, 'Take it off');
  await expect(books.locator('.goal-number')).toContainText('23 of 24');
  await side(page, 'Events').check();
  await expect(page.locator('article.event').filter({ hasText: 'Read 24 books' })).toHaveCount(0);
});

test('leaving the page with something typed in a goal asks first', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  await openBox(page, 'Run 300 km');
  await page.keyboard.type('12');
  const asked: string[] = [];
  page.on('dialog', (d) => {
    asked.push(d.type());
    void d.accept();
  });
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
});

// ------------------------------------------------------------ a goal, open

const sheet = (page: Page) => page.locator('dialog.sheet:not(.is-question, .is-bare)');
async function openGoal(page: Page, name: string): Promise<Locator> {
  await page.getByRole('button', { name, exact: true }).click();
  await expect(sheet(page).getByRole('heading', { name, exact: true, level: 2 })).toBeVisible();
  return sheet(page);
}

test('a press on a card opens its goal, which a reload comes back to; Back closes it, and with something over it only that', async ({
  page,
}) => {
  await openView(page, 'timeline&side=goals');
  // Anywhere on the card that isn't something else's: its name's button lies over the drawing too, so the press is by place.
  await card(page, 'Save €3,000')
    .locator('.goal-bar')
    .click({ position: { x: 200, y: 5 }, force: true });
  await expect(sheet(page).getByRole('heading', { name: 'Save €3,000' })).toBeVisible();
  await expect(page).toHaveURL(/#timeline&side=goals&goal=[\w-]+$/);
  await page.reload();
  await loaded(page);
  await expect(sheet(page).getByRole('heading', { name: 'Save €3,000' })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#timeline&side=goals$/);

  await openGoal(page, 'Read 24 books');
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Read 24 books', exact: true })).toBeFocused();
  await page.goForward();
  await expect(sheet(page).getByRole('heading', { name: 'Read 24 books' })).toBeVisible();

  // The calendar over its second page: one Back for each.
  await sheet(page).getByRole('button', { name: 'See all · 11' }).click();
  await sheet(page).locator('.goal-entry').first().click();
  await sheet(page).locator('.goal-day-pick').click();
  await expect(page.locator('.calendar')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.calendar')).toHaveCount(0);
  await expect(sheet(page).getByRole('heading', { name: 'What you wrote' })).toBeVisible();
  await page.goBack();
  await expect(sheet(page).getByRole('heading', { name: 'Read 24 books' })).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#timeline&side=goals$/);
});

test('Back answers the question about the event, and leaves the goal open as it was', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const open = await openGoal(page, 'Cook 5 new dishes'); // reached, with six done
  for (const name of [/^Curry/, /^Gnocchi/]) await open.getByRole('checkbox', { name }).click();
  await expect(question(page)).toBeVisible();
  await page.goBack();
  await expect(question(page)).toHaveCount(0);
  await expect(open.getByRole('checkbox', { name: /^Gnocchi/ })).toBeChecked();
  await expect(open.getByRole('checkbox', { name: /^Curry/ })).not.toBeChecked();
});

test('what was written is changed and deleted in its place, and said in the sheet', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const open = await openGoal(page, 'Save €3,000');
  const rows = open.locator('.goal-entry');
  await rows.filter({ hasText: 'New glasses' }).click();
  await expect(open.getByRole('textbox', { name: 'Save €3,000', exact: true })).toBeFocused();
  await page.keyboard.type('100');
  await expect(open.getByText('You will have 800 €')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(rows.filter({ hasText: 'New glasses' })).toContainText('−100 €');
  await expect(open.locator('.goal-number')).toContainText('800 €');
  await expect(rows.filter({ hasText: 'New glasses' })).toBeFocused();
  await rows.filter({ hasText: 'New glasses' }).click();
  await open.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(rows.filter({ hasText: 'New glasses' })).toHaveCount(0);
  await expect(open.locator('.noticebar')).toContainText('900 € of 3,000 €');
  await open.getByRole('button', { name: /^Undo/ }).click();
  await expect(rows.filter({ hasText: 'New glasses' })).toBeVisible();
});

test('the whole list: a second press on the same place is on the same item, and “See what’s done” is already there', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await openView(page, 'timeline&side=goals');
  const list = await openGoal(page, 'Cook a dish from 12 countries');
  const georgia = list.getByRole('checkbox', { name: /^Georgia/ });
  await georgia.scrollIntoViewIfNeeded();
  const before = (await georgia.boundingBox())!;
  await georgia.click();
  await expect(georgia).toBeChecked();
  await expect(list.getByRole('heading', { name: 'To go 6' })).toBeVisible();
  expect(Math.abs((await georgia.boundingBox())!.y - before.y)).toBeLessThan(1);
  for (const name of [/^Ethiopia/, /^Lebanon/]) {
    await list.getByRole('checkbox', { name }).click();
    await expect(list.getByRole('checkbox', { name })).toBeChecked();
  }
  await page.goBack();
  await page.getByRole('button', { name: 'See what’s done · 8: Cook a dish from 12 countries' }).click();
  const heading = sheet(page).getByRole('heading', { name: 'Done 8' });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(sheet(page).getByRole('heading', { name: 'To go 4' })).not.toBeInViewport();
});

// ------------------------------------------------------------ making a goal

const creator = (page: Page) => page.getByRole('dialog');
const go = (page: Page) => creator(page).getByRole('button', { name: 'Next', exact: true }).click();
const step = (page: Page, name: string) =>
  expect(creator(page).getByRole('heading', { name, exact: true, level: 2 })).toBeVisible();
async function newGoal(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'New goal' }).click();
  await step(page, 'What do you want to achieve?');
  return creator(page);
}

test('a goal is made in four steps, tried on its own card, and then it is on the page to be written in', async ({
  page,
}) => {
  await openView(page, 'timeline&side=goals');
  const d = await newGoal(page);
  await expect(d.getByRole('textbox', { name: 'What do you want to achieve?' })).toBeFocused();
  await page.keyboard.type('Swim 200 lengths');
  // Every tag is a page of the same dialog, and one chosen there comes back with it.
  await d.getByRole('button', { name: /^See all/ }).click();
  await d.getByRole('button', { name: 'Entertainment' }).click();
  await expect(d.getByRole('button', { name: 'Entertainment' })).toHaveAttribute('aria-pressed', 'true');
  await go(page);

  await step(page, 'How will you know you got there?');
  await d.getByRole('radio', { name: /^Add up to a number/ }).check();
  await d.getByRole('textbox', { name: 'Number' }).fill('2oo');
  await go(page);
  await expect(d.getByText('Write a number.')).toBeVisible();
  await expect(d.getByRole('textbox', { name: 'Number' })).toBeFocused();
  await d.getByRole('textbox', { name: 'Number' }).fill('200');
  await d.getByRole('textbox', { name: 'Unit' }).fill('lengths');
  await go(page);

  await step(page, 'When does it end?');
  await d.getByRole('button', { name: 'In 6 months' }).click();
  await expect(d.getByText(/^To get there: \d+ lengths a month$/)).toBeVisible();
  await d.getByRole('radio', { name: /^Thirds/ }).check();
  await expect(d.getByRole('list', { name: 'The days it reminds you' }).getByRole('listitem')).toHaveCount(4);
  await go(page);

  await step(page, 'This is how it will look');
  const example = d.locator('article.goal');
  await expect(example.locator('.goal-number')).toHaveText('67 lengths of 200 lengths');
  await example.getByRole('button', { name: 'Add: Swim 200 lengths' }).click();
  await expect(example.getByRole('textbox', { name: 'Swim 200 lengths', exact: true })).toBeFocused();
  await page.keyboard.type('10');
  await expect(example.getByText('You will have 77 lengths')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(example.locator('.goal-number')).toHaveText('77 lengths of 200 lengths');
  // Esc in its box closes only the box.
  await example.getByRole('button', { name: 'Add: Swim 200 lengths' }).click();
  await page.keyboard.press('Escape');
  await expect(example.locator('.goal-box')).toHaveCount(0);
  await expect(example).toBeVisible();
  await d.getByRole('button', { name: 'Make goal' }).click();

  await expect(d).toHaveCount(0);
  const mine = card(page, 'Swim 200 lengths');
  await expect(mine).toBeInViewport();
  await expect(mine.locator('.goal-number')).toHaveText('0 lengths of 200 lengths');
  await expect(message(page)).toContainText('Swim 200 lengths is one of your goals now.');
  const box = await openBox(page, 'Swim 200 lengths');
  await page.keyboard.type('20');
  await done(box);
  await expect(mine.locator('.goal-number')).toHaveText('20 lengths of 200 lengths');
  await page.reload();
  await loaded(page);
  await expect(mine.locator('.goal-number')).toHaveText('20 lengths of 200 lengths');
});

test('on a phone, an idea and a list written with the keyboard; and Undo takes the goal out again', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await openView(page, 'timeline&side=goals');
  const d = await newGoal(page);
  await d.getByRole('button', { name: /^Visit places/ }).click();
  await step(page, 'How will you know you got there?');
  await d.getByRole('textbox', { name: 'Item 1' }).focus();
  for (const place of ['Rome', 'Oslo', 'Fès']) {
    await page.keyboard.type(place);
    await page.keyboard.press('Enter');
  }
  await expect(d.getByRole('textbox', { name: 'Item 4' })).toBeFocused();
  await go(page);
  await d.getByRole('button', { name: 'Until I reach it' }).click();
  await go(page);
  // The example has the first of them done, and the others in alphabetical order.
  await expect(d.locator('article.goal').getByRole('checkbox')).toHaveText(['Fès', 'Oslo']);
  await d.getByRole('button', { name: 'Make goal' }).click();
  await expect(card(page, 'Visit places').locator('.goal-number')).toHaveText('0 of 3');
  await message(page).getByRole('button', { name: /^Undo/ }).click();
  await expect(card(page, 'Visit places')).toHaveCount(0);
  await expect(message(page)).toContainText('Visit places is not one of your goals any more.');
});

test('Back leaves the page of the tags, then asks before losing what was typed', async ({ page }) => {
  // With a step of the page's own behind it: from the first one, Back leaves the page itself.
  await openView(page, 'stats');
  await page.goto('/#timeline&side=goals');
  const d = await newGoal(page);
  await page.goBack();
  await expect(d).toHaveCount(0);

  await newGoal(page);
  await page.keyboard.type('Paint');
  await d.getByRole('button', { name: /^See all/ }).click();
  await expect(d.getByRole('searchbox')).toBeVisible();
  await page.goBack();
  await step(page, 'What do you want to achieve?');
  await page.goBack();
  await expect(question(page)).toBeVisible();
  await answer(page, 'Keep editing');
  await expect(d.getByRole('textbox', { name: 'What do you want to achieve?' })).toHaveValue('Paint');
  await page.keyboard.press('Escape');
  await answer(page, 'Discard');
  await expect(d).toHaveCount(0);
  await expect(page).toHaveURL(/#timeline&side=goals$/);
});

// ------------------------------------------------------------ changing one, and its end

test('a goal is changed from its menu, one part at a time, and its History undoes it', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const books = card(page, 'Read 24 books');
  await pick(page, 'Options for Read 24 books', 'Edit');
  const d = creator(page);
  await inPart(d, 'Number', async () => {
    await d.getByRole('textbox', { name: 'Number', exact: true }).fill('1');
    await expect(d.getByText('This is already done')).toBeVisible();
    await d.getByRole('textbox', { name: 'Number', exact: true }).fill('30');
  });
  await inPart(d, 'Why', () => d.getByRole('textbox').fill('To look at a screen less'));
  await saveChanges(d, 2);
  await expect(books.locator('.goal-number')).toHaveText(/of 30 books$/);
  await expect(books).toBeInViewport();

  await pick(page, 'Options for Read 24 books', 'History');
  const change = d.locator('.hist > li').first();
  await expect(change).toContainText('2 changes');
  await expect(change).toContainText('30 books');
  await change.getByRole('button', { name: /^Undo/ }).click();
  await d.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(d.getByRole('status')).toHaveText(/^Undone/);
  await d.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(d).toHaveCount(0);
  await expect(books.locator('.goal-number')).toHaveText(/of 24 books$/);
  await page.reload();
  await loaded(page);
  await expect(books.locator('.goal-number')).toHaveText(/of 24 books$/);
});

test('from a goal, open: Edit closes it first, and Back leaves the part, then asks, then the card', async ({
  page,
}) => {
  await openView(page, 'stats');
  await page.goto('/#timeline&side=goals');
  const open = await openGoal(page, 'Read 24 books');
  await open.getByRole('button', { name: 'Edit', exact: true }).click();
  const d = creator(page);
  await expect(d.getByText('How it is measured')).toBeVisible();
  await expect(page).toHaveURL(/#timeline&side=goals$/);
  await d.getByRole('button', { name: /^Name/ }).click();
  await d.getByRole('textbox', { name: 'Name' }).fill('Read more');
  await page.goBack();
  await expect(d.getByRole('button', { name: /^Name/ })).toContainText('Read more');
  await page.goBack();
  await answer(page, 'Discard');
  await expect(d).toHaveCount(0);
  await expect(page).toHaveURL(/#timeline&side=goals$/);
  await expect(page.getByRole('button', { name: 'Read 24 books', exact: true })).toBeFocused();
});

test('Back closes whatever a goal’s menu opened, one page at a time, and leaves the goals as they were', async ({
  page,
}) => {
  await openView(page, 'stats');
  await page.goto('/#timeline&side=goals');
  const d = page.getByRole('dialog');
  const here = async () => {
    await expect(d).toHaveCount(0);
    await expect(page).toHaveURL(/#timeline&side=goals$/);
  };
  // The History: first the question of an Undo, then the History.
  await pick(page, 'Options for Read 24 books', 'Edit');
  await inPart(d, 'Why', () => d.getByRole('textbox').fill('To rest'));
  await saveChanges(d);
  await pick(page, 'Options for Read 24 books', 'History');
  await d
    .getByRole('button', { name: /^Undo the change of/ })
    .first()
    .click();
  await expect(d.getByRole('heading', { name: 'Undo this change?' })).toBeVisible();
  await page.goBack();
  await expect(d.getByRole('heading', { name: 'Undo this change?' })).toHaveCount(0);
  await expect(d).toBeVisible();
  await page.goBack();
  await here();
  // More time, with nothing changed: at once.
  await pick(page, 'Options for Paint every room', 'Give it more time');
  await expect(d.getByText('you keep the 3')).toBeVisible();
  await page.goBack();
  await here();
  // Doing it again, with a day chosen: it asks.
  await pick(page, 'Options for Paint every room', 'Do it again');
  await d.getByRole('button', { name: 'In 3 months' }).click();
  await page.goBack();
  await answer(page, 'Discard');
  await here();
  // The question of a delete: nothing is deleted.
  await pick(page, 'Options for Cook 5 new dishes', 'Delete…');
  await expect(question(page)).toBeVisible();
  await page.goBack();
  await here();
  await expect(page.locator('.goal-row', { hasText: 'Cook 5 new dishes' })).toBeVisible();
  // And no step was left behind them.
  await page.goBack();
  await expect(page.locator('#view-stats')).toBeVisible();
});

test('a goal is abandoned and brought back with the keyboard, and a deleted one comes back with its Undo', async ({
  page,
}) => {
  await openView(page, 'timeline&side=goals');
  await pick(page, 'Options for Read 24 books', 'Abandon');
  await expect(card(page, 'Read 24 books')).toHaveCount(0);
  await expect(message(page)).toContainText('You have abandoned Read 24 books.');
  await page.keyboard.press('Enter'); // the focus is on Undo
  await expect(card(page, 'Read 24 books')).toBeFocused();

  const ran = page.locator('.goal-row', { hasText: 'Run a half marathon' });
  await pick(page, 'Options for Run a half marathon', 'Delete…');
  expect(await answer(page, 'Delete')).toContain('Its event stays on your Timeline.');
  await expect(ran).toHaveCount(0);
  await message(page).getByRole('button', { name: /^Undo/ }).click();
  await expect(ran).toBeVisible();
});

test('out of time: more time from its line, with Undo, and done again as another goal', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const out = page.locator('.goal-group', { has: page.getByRole('heading', { name: 'Out of time' }) });
  await out.getByRole('button', { name: 'Give it more time: Paint every room' }).click();
  const d = creator(page);
  await expect(d.getByText('you keep the 3')).toBeVisible();
  await d.getByRole('button', { name: '3 more months' }).click();
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(d).toHaveCount(0);
  await expect(card(page, 'Paint every room')).toBeInViewport();
  await message(page).getByRole('button', { name: /^Undo/ }).click();
  await expect(card(page, 'Paint every room')).toHaveCount(0);

  await out.getByRole('button', { name: 'Do it again: Paint every room' }).click();
  await d.getByRole('button', { name: 'In 6 months' }).click();
  await d.getByRole('button', { name: 'Make goal' }).click();
  await expect(card(page, 'Paint every room').locator('.goal-number')).toHaveText('0 of 5');
  await expect(card(page, 'Paint every room')).toBeFocused();
  await expect(out.getByText('Paint every room')).toBeVisible();
});

test('a reached goal, open, goes to its event; deleted, it is restored in Settings', async ({ page }) => {
  await openView(page, 'timeline&side=goals');
  const open = await openGoal(page, 'Cook 5 new dishes');
  await open.getByRole('button', { name: 'Options for Cook 5 new dishes' }).click();
  await page.locator('.menu-items').getByRole('button', { name: 'See it on the Timeline' }).click();
  await expect(page).toHaveURL(/#timeline$/);
  const event = page.locator('article.event', { hasText: 'Cook 5 new dishes' });
  await expect(event).toBeInViewport();
  await expect(event.getByRole('button', { name: /^Options for/ })).toBeFocused();

  await side(page, 'Goals').check();
  await pick(page, 'Options for Cook 5 new dishes', 'Delete…');
  await answer(page, 'Delete');
  await expect(message(page)).toContainText('Deleted Cook 5 new dishes');
  await openView(page, 'settings&screen=deleted');
  await expect(page.getByText(/^Erased for good on/)).toBeVisible();
  await page.getByRole('button', { name: 'Restore Cook 5 new dishes' }).click();
  await expect(page.getByText(/^Nothing is deleted/)).toBeVisible();
  await openView(page, 'timeline&side=goals');
  await expect(page.locator('.goal-row', { hasText: 'Cook 5 new dishes' })).toBeVisible();
});

for (const width of [390, 1280])
  test(`at ${width} px, a goal that waits is on the Log’s notice; it opens in Timeline, which checks it, and Back returns to the same place`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    await openView(page, 'today');
    const head = page.locator('#fill-head');
    const waiting = page.locator('.fill-goal');
    await expect(head).toHaveText(/^\d+ days? to fill in and 1 goal$/);
    const days = (await head.textContent())!.replace(' and 1 goal', '');
    await head.click();
    await expect(waiting).toHaveText(/^Check your goal 5 km under 25 minutes 26:01 · \d+%, at your own pace$/);
    // First on the list, and some way down the page.
    await expect(page.locator('.fill-list > .fill-cards').first()).toHaveId('missing-goals');
    await page.evaluate(() => scrollTo(0, 60));
    await waiting.click();
    await expect(sheet(page)).toBeVisible();
    await expect(page).toHaveURL(/#timeline&side=goals&goal=/);
    await page.goBack();
    await expect(page).toHaveURL(/#today$/);
    await expect(sheet(page)).toHaveCount(0);
    // Checked: the days are all that is left, on the same list and at the same place, with the focus on it.
    await expect(head).toHaveText(days);
    await expect(head).toHaveAttribute('aria-expanded', 'true');
    await expect(waiting).toHaveCount(0);
    await expect(head).toBeFocused();
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(60);
    // Forward, the goal again; its ✕ stays in Timeline, and Back still leads to the Log.
    await page.goForward();
    await sheet(page).getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(side(page, 'Goals')).toBeChecked();
    await page.goBack();
    await expect(page.locator('#view-today')).toBeVisible();
  });

test('the event of a reached goal says how it went, and its menu opens the goal over the events', async ({ page }) => {
  await openView(page, 'timeline');
  const event = page.locator('article.event', { hasText: 'Cook 5 new dishes' });
  await expect(event.locator('.ev-body')).toContainText('Goal reached');
  await expect(event.locator('.ev-body')).toContainText(/In 3 months\. You are at 6 now\./);
  await event.getByRole('button', { name: /^Options for/ }).click();
  await page.locator('.menu-items').getByRole('button', { name: 'See the goal' }).click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(event).toBeInViewport();
});

// ------------------------------------------------------------ a new day with the page open

test('a new day with the page open: the reached one goes to its group, and the ones whose term is over ask', async ({
  page,
}) => {
  await openView(page, 'timeline&side=goals');
  const group = (name: string) =>
    page.locator('.goal-group', { has: page.getByRole('heading', { name, exact: true }) });
  const newDay = async (inDays: number) => {
    await page.clock.setFixedTime(new Date(daysAgo(-inDays) + 'T10:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  };
  // Reached today, it stays where it was.
  await openBox(page, 'Read 24 books');
  await page.keyboard.type('24');
  await page.keyboard.press('Enter');
  const party = page.getByRole('dialog', { name: 'Goal reached: Read 24 books' });
  await party.getByRole('button', { name: 'Great!' }).click();
  await expect(card(page, 'Read 24 books')).toBeVisible();
  await expect(group('Reached').getByText('Read 24 books')).toHaveCount(0);

  // Something typed and not stored is still there on the new day.
  const box = await openBox(page, 'Run 300 km');
  await page.keyboard.type('12');
  await newDay(1);
  await expect(card(page, 'Read 24 books')).toHaveCount(0);
  await expect(group('Reached').getByText('Read 24 books')).toBeVisible();
  await expect(box.getByRole('textbox', { name: 'Run 300 km', exact: true })).toHaveValue('12');
  await done(box);
  await expect(card(page, 'Run 300 km').locator('.goal-number')).toContainText('42 km of 300 km');

  // Months later two of them are over, with nobody having asked, and the goal that is open says so too.
  const open = await openGoal(page, 'Run 300 km');
  await newDay(70);
  await expect(open.getByRole('button', { name: 'Give it more time' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card(page, 'Run 300 km')).toHaveCount(0);
  await expect(group('Out of time').getByText(/^Got to 42 of 300 km/)).toBeVisible();
  await expect(group('Out of time').getByText('5 km under 25 minutes')).toBeVisible();
  // It ended while it was open, which isn't opening it: the Log asks about both, until each is opened.
  await openTab(page, 'Log');
  await page.locator('#fill-head').click();
  const waits = (name: string) => page.locator('.fill-goal', { hasText: name });
  await expect(waits('5 km under 25 minutes')).toContainText('The time is up.');
  await waits('Run 300 km').click();
  await expect(open.getByRole('button', { name: 'Give it more time' })).toBeVisible();
  await page.keyboard.press('Escape');
  await openTab(page, 'Log');
  await expect(waits('Run 300 km')).toHaveCount(0);
});
