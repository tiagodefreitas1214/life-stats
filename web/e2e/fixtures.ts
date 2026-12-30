// Shared setup for the end-to-end tests: every test fails on an error in the page or its console, so a broken view
// can't pass just because the element a test looks for happens to be there. Each test's new database is filled with
// the demo's 150 days first, as the address asks (an empty one opens on the welcome screen, step 5.13b); a spec that
// starts elsewhere says `test.use({ demoDays: null })`.
import { test as base, expect, type Locator, type Page } from '@playwright/test';

/**
 * The day the tests run on, whatever today is: a Saturday near the end of a month and of a year, so each of them has days
 * behind it. On the computer's own day they would find something else each time (on a Monday, a week of one day).
 * `E2E_DAY=2027-01-01` runs them on another one, to see how the app does there; first-days.spec.ts has its own clock.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
const TEST_DAY = env?.E2E_DAY ?? '2026-12-26';
/** From the computer's clock to theirs, which starts in the morning and runs as fast. */
const SHIFT = Date.parse(TEST_DAY + 'T09:00:00Z') - Date.now();

export const test = base.extend<{ demoDays: number | null; page: Page }>({
  demoDays: [150, { option: true }],
  page: async ({ page, demoDays }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.context().addInitScript((shift) => {
      const real = Date;
      const now = () => real.now() + shift;
      globalThis.Date = new Proxy(real, {
        construct: (date, args, as) => Reflect.construct(date, args.length ? args : [now()], as) as Date,
        get: (date, key) => (key === 'now' ? now : (Reflect.get(date, key) as unknown)),
      });
    }, SHIFT);
    if (demoDays) {
      await page.goto('/?demo-days=' + demoDays);
      await expect(page.locator('#tab-today')).toBeVisible({ timeout: 60_000 }); // the panels are drawn with it
      await loaded(page);
    }
    await use(page);
    expect(errors, 'errors in the page').toEqual([]);
  },
});
export { expect };

/** The sections of the bar, in its order. */
export const TABS = [
  { view: 'today', name: 'Log' },
  { view: 'stats', name: 'Stats' },
  { view: 'timeline', name: 'Timeline' },
  { view: 'settings', name: 'Settings' },
] as const;

/** Press a section's button in the bar, as a person would. */
export const openTab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click();

/** The section that is open: the one the bar marks with aria-selected. */
export const selectedTab = (page: Page) => page.locator('[role="tab"][id^="tab-"][aria-selected="true"]');

/** The screens of Settings, in the order of their lines. */
export const SCREENS = ['metrics', 'lists', 'paused', 'archived', 'deleted', 'export', 'import'] as const;
type Screen = (typeof SCREENS)[number];

/** A screen of Settings as a person opens it, from any section: the bar, then its line on the first page. */
export async function openScreen(page: Page, screen: Screen) {
  const settings = page.locator('#tab-settings');
  const line = page.locator(`[data-screen="${screen}"]`);
  await settings.click();
  await expect(page.locator('#view-settings')).toBeVisible();
  // Settings is where it was left: pressed again on one of its screens, it goes to the first page.
  await expect(line.or(page.locator('.set-head'))).toBeVisible();
  if (await page.locator('.set-head').isVisible()) await settings.click();
  await expect(page).toHaveURL(/#settings$/);
  await line.click();
  await expect(page.locator('.set-head h2')).toBeFocused();
}

/** Choose on the first page of Settings, by the group's and the choice's names, and wait until it is saved. */
export async function choose(page: Page, group: string, choice: string | RegExp) {
  await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: choice, exact: true }).click();
  await expect(page.locator('#settings-status [data-icon="check"]')).toBeVisible(); // in any language
}

/**
 * Choose settings on the Settings tab by their values (`{ palette: 'ink-mint' }`), as a person would, then reload: each
 * one is on <html> again, read back from the page's database.
 */
export async function useSettings(page: Page, settings: Record<string, string>) {
  await openView(page, 'settings');
  for (const [key, value] of Object.entries(settings)) {
    const radio = page.locator(`#setting-${key} input[value="${value}"]`);
    if (await radio.isChecked()) continue;
    await radio.click();
    await expect(radio).toBeChecked();
    await expect(page.locator('#settings-status [data-icon="check"]')).toBeVisible();
  }
  await page.reload();
  for (const [key, value] of Object.entries(settings)) {
    await expect(page.locator(`#setting-${key} input[value="${value}"]`)).toBeChecked();
  }
}

/** Stats' range by its name ("Week", "All"), or its chart's grouping ("Day"), as radio buttons. */
export const range = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Range', exact: true }).getByRole('radio', { name, exact: true });
export const groupBy = (page: Page, name: string) =>
  page.getByRole('radiogroup', { name: 'Group by' }).getByRole('radio', { name, exact: true });
/** The main chart, a slider over its days, weeks or months: a line, or a calendar of dots. */
export const mainChart = (page: Page) => page.locator('#chart-panel').getByRole('slider');

/** A card of Stats, by its metric's name, or "Logging". */
export const statCard = (page: Page, name: string): Locator =>
  page.locator('.statcard').filter({ has: page.locator('.sc-name').getByText(name, { exact: true }) });

/** Turn a card of Stats, by its name, to its records: its back. */
export async function turnCard(page: Page, name: string): Promise<Locator> {
  const card = statCard(page, name);
  await card.getByRole('button', { name: `${name}, show records` }).click();
  await expect(card).toHaveAttribute('data-turned', 'true');
  return card.locator('.sc-back');
}

/** The same with every record it has: the card opened. */
export async function allRecords(page: Page, name: string): Promise<Locator> {
  const back = await turnCard(page, name);
  await back.locator('.sc-actions [aria-expanded="false"]').click();
  return back;
}

/** A metric's row on the Log, by its name; never the picture of one that has just gone (motion.ts). */
export const row = (page: Page, name: string): Locator =>
  page.locator('#metrics .metric:not(.moving-away)').filter({
    has: page.locator('.name', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }),
  });

/** Open a metric's row, if it isn't, by the button at its end: what answers it is drawn in it, and has slid into place. */
export async function openRow(page: Page, name: string): Promise<Locator> {
  const r = row(page, name);
  await expect(r).toBeVisible();
  const opener = r.locator('.answer [aria-expanded="false"]');
  if (await opener.count()) await opener.click();
  await expect(r).toHaveClass(/is-open/);
  await r.locator('.metric-panel').evaluate((el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)));
  return r;
}

/** Open every category that folded to one line, as one does once nothing in it is left to answer today. */
export async function unfoldAll(page: Page) {
  await expect(page.locator('#metrics .cat').first()).toBeVisible();
  const folded = page.locator('#metrics .cat.is-folded .catfold');
  while (await folded.count()) await folded.first().click();
}

/** The number typed in a metric's row, opened first. */
export const numberIn = async (page: Page, name: string): Promise<Locator> =>
  (await openRow(page, name)).getByRole('textbox', { name, exact: true });

/** Done: what the open row holds is stored, and it closes. */
export async function finish(page: Page, name: string): Promise<void> {
  await row(page, name).locator('.row-done').click();
  await expect(row(page, name)).not.toHaveClass(/is-open/);
}

/** What the end of a metric's row says: "Add", its answer ("7.5 h"), or a +1 metric's total. */
export const rowSays = (page: Page, name: string): Locator =>
  row(page, name).locator('.answer :is(.btn-row, .tap-total)');

/** Press a day in the calendar that is open, as a person would: by its month and its year when they aren't on screen. */
export async function pressDay(page: Page, day: string): Promise<void> {
  const calendar = page.locator('.calendar');
  const cell = calendar.locator(`[data-day="${day}"]`);
  await expect(calendar.locator('.cal-day').first()).toBeVisible();
  if (!(await cell.count())) {
    await calendar.locator('.cal-title').first().click();
    while ((await calendar.locator('.cal-title').textContent()) !== day.slice(0, 4))
      await calendar.getByRole('button', { name: 'Previous year' }).click();
    await calendar
      .locator('.cal-months button')
      .nth(Number(day.slice(5, 7)) - 1)
      .click();
  }
  await cell.click();
}

/** Open a day on the Log from its calendar. */
export async function pickDay(page: Page, day: string): Promise<void> {
  await page.getByRole('button', { name: 'Pick a day' }).click();
  await pressDay(page, day);
  await expect(page.locator('.calendar')).toBeHidden();
}

/** The menu of the open day on the Log, opened. */
export async function dayMenu(page: Page): Promise<Locator> {
  const menu = page.locator('.dayhead .menu');
  const opener = menu.getByLabel('Options for this day');
  if ((await opener.getAttribute('aria-expanded')) === 'false') await opener.click();
  await expect(menu.locator('.menu-items')).toBeVisible();
  return menu;
}

/** The menu of a category on the Log, opened by its name. */
export async function categoryMenu(page: Page, name: string): Promise<Locator> {
  await page.locator('#metrics').getByLabel(`Options for the category ${name}`).click();
  return page.locator('#metrics section.cat').filter({ has: page.getByRole('heading', { name }) });
}

/** The app's own question, while one is open; its safe button has the focus. */
export const question = (page: Page): Locator => page.getByRole('alertdialog');

/** A choice of the menu whose "⋯" has this label, as in Settings: "Options for Sleep". */
export async function pick(page: Page, label: string, choice: string): Promise<void> {
  await page.getByRole('button', { name: label, exact: true }).click();
  await page.locator('.menu-items').getByRole('button', { name: choice, exact: true }).click();
}

/** Answer the open question with one of its buttons, as a person would; what it said. */
export async function answer(page: Page, button: string): Promise<string> {
  const said = (await question(page).locator('.sheet-body').textContent()) ?? '';
  await question(page).getByRole('button', { name: button, exact: true }).click();
  await expect(question(page)).toHaveCount(0);
  return said;
}

/**
 * Open a day 20 days ago on the Log with nothing logged on it (its values deleted); its date in full, as the page says
 * it where it says what was done.
 */
export async function emptyDay(page: Page): Promise<string> {
  await openView(page, 'today');
  await pickDay(page, daysAgo(20));
  await expect(page.locator('#day-eyebrow')).toHaveText(/days ago$/);
  const menu = await dayMenu(page);
  const del = menu.getByRole('button', { name: 'Delete this day' });
  if (await del.count()) {
    await del.click();
    await answer(page, 'Delete');
    await expect(page.locator('#savestate')).toHaveText('Deleted');
  } else await page.keyboard.press('Escape');
  return (await page.locator('#day-label').getAttribute('title')) ?? '';
}

/** Until nothing moves by itself any more: what is measured before that is on its way somewhere else. */
export const settled = (page: Page) =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== 'running' ||
          a.timeline !== document.timeline ||
          a.effect?.getComputedTiming().endTime === Infinity,
      ),
  );

/** The day the page is on: it starts at 4:00, in the browser's own time zone (playwright.config.ts). */
const pageToday = () =>
  new Date(Date.now() + SHIFT - 4 * 3_600_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
/** The day `n` days after the page's today, "2026-12-31". */
export const inDays = (n: number): string =>
  new Date(Date.parse(pageToday()) + n * 86_400_000).toISOString().slice(0, 10);
export const daysAgo = (n: number): string => inDays(-n);

/** One finger on the screen, through the browser's own touch input (it makes the pointer events, as a phone's). */
export async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return {
    to: (type: 'touchStart' | 'touchMove', x: number, y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y, id: 1 }] }),
    lift: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  };
}

/** Open a view by its address, as a reload or a bookmark would, and wait until its data has loaded. */
export async function openView(page: Page, view: string) {
  await page.goto('/#' + view);
  await page.reload(); // a change of hash alone doesn't reload the page, and the page reads the hash as it loads
  const name = view.split('&')[0]!;
  await expect(page.locator('#view-' + name)).toBeVisible();
  await loaded(page, name);
}

/** Wait until a view's data has loaded: its panel is busy (aria-busy) until then. */
export async function loaded(page: Page, view = 'today') {
  await expect(page.locator('#view-' + view)).not.toHaveAttribute('aria-busy', 'true', { timeout: 60_000 });
}

type EditPart =
  | 'Name'
  | 'Answer'
  | 'Goal'
  | 'A day with nothing logged'
  | 'Category, icon and colour'
  | 'More'
  // A year goal's.
  | 'Number'
  | 'Items'
  | 'Dates'
  | 'Reminders'
  | 'Tag, icon and colour'
  | 'Why'
  | 'Timeline';

/** On the card that edits a metric or a year goal: open one of its parts, change something there, and come back to the card. */
export async function inPart(d: Locator, part: EditPart, change: () => Promise<unknown>) {
  await d.getByRole('button', { name: new RegExp('^' + part) }).click();
  await expect(d.getByRole('heading', { level: 2 })).toBeFocused();
  await change();
  await d.getByRole('button', { name: 'Back', exact: true }).click();
}

/** Save the card's changes, as many lines as it counts, and see it close. */
export async function saveChanges(d: Locator, lines = 1) {
  await d.getByRole('button', { name: lines === 1 ? 'Save 1 change' : `Save ${lines} changes` }).click();
  await expect(d).toBeHidden();
}
