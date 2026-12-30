// A walk through the whole app, on the demo: every view, every row of the Log open, its menus, its calendar and its days to
// fill in, every screen of Settings, what folds in Stats, its two dates and its "i", the cards turned, and every dialog, each opened from where a person opens it. Whoever walks says what to do at
// each stop: sweep.spec.ts in light and dark, on a phone and on a laptop, with the keyboard and in the smallest window;
// everywhere.spec.ts in Spanish and in the 8 looks. The walk itself is in English.
import type { Locator, Page } from '@playwright/test';
import {
  SCREENS,
  TABS,
  answer,
  categoryMenu,
  dayMenu,
  expect,
  inPart,
  openView,
  question,
  saveChanges,
  unfoldAll,
} from './fixtures';

/** What is done at each place: what it is, in words, where it is on the page, and what kind of place. */
export type Stop = (what: string, scope: string, kind?: 'dialog' | 'form') => Promise<void>;

/** What sticks out sideways: the page wider than the window, with the widest culprits named. */
const sideways = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return [];
    return [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => el.getClientRects().length && el.getBoundingClientRect().right > width + 1)
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').trim().slice(0, 30)}"`);
  });

/** The controls shown with no name to say: each by its tag, classes and place. */
const unnamed = (page: Page, scope: string) =>
  page.evaluate((scope) => {
    const root = document.querySelector(scope) ?? document.body;
    const controls = root.querySelectorAll<HTMLElement>(
      'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=radio], [role=switch], [role=slider], [role=checkbox]',
    );
    const text = (id: string) => document.getElementById(id)?.textContent?.trim() ?? '';
    return [...controls]
      .filter((el) => el.getClientRects().length && !el.closest('[hidden], [inert], [aria-hidden="true"]'))
      .filter((el) => {
        const input = el as HTMLInputElement;
        const name =
          el.getAttribute('aria-label') ||
          (el.getAttribute('aria-labelledby') ?? '').split(' ').map(text).join(' ').trim() ||
          [...(input.labels ?? [])].map((l) => l.textContent?.trim()).join(' ') ||
          el.textContent?.trim() ||
          el.getAttribute('title') ||
          (input.type === 'file' ? el.closest('label')?.textContent?.trim() : '') ||
          '';
        return !name;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}#${el.id}`);
  }, scope);

/**
 * The controls with the browser's own look: its border, corners and fill, as a bare one of the same kind has them in
 * this mode. Ticks and dots of a choice are the browser's on purpose, in the main colour.
 */
const bare = (page: Page, scope: string) =>
  page.evaluate((scope) => {
    const look = (el: Element) => {
      const s = getComputedStyle(el);
      return [s.borderStyle, s.borderWidth, s.borderRadius, s.backgroundColor, s.backgroundImage].join(' ');
    };
    const root = document.querySelector(scope) ?? document.body;
    const kinds =
      'button, select, textarea, input:not([type=hidden], [type=radio], [type=checkbox], [type=range], [type=file])';
    const plain = new Map<string, string>();
    const plainOf = (el: Element) => {
      const kind = el.tagName + (el.getAttribute('type') ?? '');
      if (!plain.has(kind)) {
        const one = document.createElement(el.tagName);
        if (el.getAttribute('type')) one.setAttribute('type', el.getAttribute('type')!);
        one.style.setProperty('all', 'revert');
        root.append(one);
        plain.set(kind, look(one));
        one.remove();
      }
      return plain.get(kind);
    };
    return [...root.querySelectorAll<HTMLElement>(kinds)]
      .filter((el) => el.checkVisibility() && look(el) === plainOf(el))
      .map(
        (el) =>
          `${el.tagName.toLowerCase()}.${el.className} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`,
      );
  }, scope);

/**
 * The lists and ticks without the app's own look (parts/Select.tsx, TickLine): a list opens with it where the browser
 * lets a page give it one, as the app's window does, and a tick is drawn by its line.
 */
const plainLists = (page: Page, scope: string) =>
  page.evaluate((scope) => {
    const root = document.querySelector(scope) ?? document.body;
    const own = CSS.supports('appearance', 'base-select') ? 'base-select' : 'none';
    return [...root.querySelectorAll<HTMLElement>('select, input[type=checkbox]')]
      .filter((el) =>
        el.matches('select')
          ? !el.closest('.pick') || getComputedStyle(el).appearance !== own
          : !el.nextElementSibling?.matches('.tickline-mark') || getComputedStyle(el).opacity !== '0',
      )
      .map((el) => `${el.tagName.toLowerCase()}#${el.id} "${el.closest('label')?.textContent?.trim().slice(0, 30)}"`);
  }, scope);

/**
 * The main buttons that shine: in a dialog they have the main colour, a quieter one in dark, with no light of it around
 * them (design/log.md, "An open row"), which is every shadow but a black one.
 */
export const shining = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('dialog[open] .btn-main')]
      .filter((el) => {
        const { boxShadow, backgroundImage } = getComputedStyle(el);
        const colours = boxShadow.match(/[\w-]+\([^)]*\)/g) ?? [];
        return backgroundImage !== 'none' || colours.some((c) => !c.startsWith('rgba(0, 0, 0,'));
      })
      .map((el) => `"${el.textContent}": ${getComputedStyle(el).boxShadow}`),
  );

/**
 * The controls that something else covers: a press on their middle would land on it. Each is scrolled to first, as a
 * person does. A control drawn by its label (a chip, a switch) is pressed on the label, and the side of a card that
 * turns is pressed anywhere, so its middle may be another button's.
 */
const covered = (page: Page, scope: string) =>
  page.evaluate((scope) => {
    const root = document.querySelector(scope) ?? document.body;
    const controls = root.querySelectorAll<HTMLElement>(
      'button:not(:disabled, .sc-press), a[href], input:not([type=hidden], :disabled), select, textarea, summary, [role=slider]',
    );
    const [x, y] = [scrollX, scrollY];
    const found: string[] = [];
    for (const el of controls) {
      if (el.closest('[hidden], [inert], .vh') || !el.checkVisibility({ visibilityProperty: true })) continue;
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      const box = el.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const label = el.closest('label') ?? (el as HTMLInputElement).labels?.[0];
      if (hit && (el.contains(hit) || label?.contains(hit))) continue;
      const over = hit ? `${hit.tagName.toLowerCase()}.${hit.getAttribute('class')}` : 'nothing';
      found.push(
        `${el.tagName.toLowerCase()}.${el.className} "${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30)}": ${over}`,
      );
    }
    scrollTo({ left: x, top: y, behavior: 'instant' });
    return found;
  }, scope);

/** Until every card has stopped turning: one half way has its buttons somewhere else. */
const still = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll('.sc-turn')].every((c) => c.getAnimations().every((a) => a.playState === 'finished')),
  );

/** What every place needs, whatever the look: checked inside `scope`, but for the width, which is the whole page's. */
export async function check(page: Page, what: string, scope = 'body') {
  await still(page);
  expect(await sideways(page), `${what}: nothing sideways`).toEqual([]);
  expect(await unnamed(page, scope), `${what}: every control has a name`).toEqual([]);
  expect(await covered(page, scope), `${what}: nothing is over a control`).toEqual([]);
  expect(await bare(page, scope), `${what}: no control has the browser's own look`).toEqual([]);
  expect(await plainLists(page, scope), `${what}: no list or tick has the browser's own look`).toEqual([]);
}

/** Every row of the Log that opens, opened and checked one at a time. */
async function openRows(page: Page, stop: Stop) {
  await unfoldAll(page);
  const openers = page.locator('#metrics .metric .answer [aria-expanded="false"]');
  const ids = await openers.evaluateAll((all) => all.map((b) => b.closest('.metric')!.id));
  expect(ids.length).toBeGreaterThan(8);
  for (const id of ids) {
    const one = page.locator(`[id="${id}"]`);
    await one.locator('.answer [aria-expanded="false"]').click();
    await expect(one).toHaveClass(/is-open/);
    await stop(`the row ${await one.locator('.name').textContent()}`, `[id="${id}"]`);
  }
}

/** The box of a year goal of each kind, opened in its card, with what it can hold. */
async function openGoals(page: Page, stop: Stop) {
  const goals = [
    'Read 24 books',
    'Save €3,000',
    'Weigh 75 kg',
    'Finish the language course with 8',
    'See the northern lights',
  ];
  for (const name of goals) {
    const one = page.locator('article.goal').filter({ has: page.getByRole('heading', { name, exact: true }) });
    await one.locator('.goal-foot [aria-expanded="false"]').click();
    await expect(one).toHaveClass(/is-open/);
    if (name === 'Save €3,000') {
      await one.getByRole('button', { name: 'Increase Save €3,000' }).click();
      await one.locator('button.goal-note').click();
      await expect(one.locator('.goal-will')).not.toBeEmpty();
    }
    await stop('the goal ' + name, `[id="${await one.getAttribute('id')}"]`);
    await one.locator('.goal-foot [aria-expanded="true"]').click();
    // What it held can be brought back: the message says so, and stays in the language it was said in.
    if (name === 'Save €3,000') await page.locator('.noticebar').getByRole('button', { name: 'Close' }).click();
  }
}

/** A goal of each kind, open: its months, its line, its dots or its list, and a box in its place. */
async function goalsOpen(page: Page, stop: Stop) {
  const sheet = page.locator('dialog.sheet[open]');
  for (const [name, opens] of [
    ['Read 24 books', 'a'],
    ['Weigh 75 kg', '.goal-entry'],
    ['Finish the language course with 8', null],
    ['Cook a dish from 12 countries', '.goal-item [data-opens]'],
    ['Run a half marathon', '.goal-entry'],
  ] as const) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(sheet).toBeVisible();
    await stop('open, ' + name, 'dialog[open]');
    if (opens === 'a') {
      await sheet.getByRole('button', { name: /^See all/ }).click();
      await stop('all that was written in ' + name, 'dialog[open]');
    } else if (opens) {
      await sheet.locator(opens).first().click();
      await expect(sheet.locator('.goal-box')).toBeVisible();
      await stop('something written in ' + name, 'dialog[open]');
      await page.keyboard.press('Escape');
    }
    await sheet.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet).toHaveCount(0);
  }
}

/** The sheet of the tags, from the form of an event: one is made, and its menu and its page. Its form is as it was after. */
async function tagsOf(page: Page, stop: Stop) {
  await page.getByRole('button', { name: 'Choose tags' }).click();
  const sheet = page.locator('dialog.sheet[open]:not(.is-bare)');
  await sheet.getByRole('button', { name: 'Reading', exact: true }).click();
  await stop('the tags', 'dialog[open]');
  await sheet.getByRole('searchbox').fill('Garden');
  await stop('a tag that isn’t there yet', 'dialog[open]');
  await sheet.getByRole('button', { name: 'Create “Garden”' }).click();
  await sheet.getByRole('button', { name: 'Options for Garden' }).click();
  await stop("a tag's menu", '.menu-items');
  await page.getByRole('button', { name: 'Name and colour' }).click();
  await expect(sheet.getByRole('textbox', { name: 'Name' })).toHaveValue('Garden');
  await stop('the name and colour of a tag', 'dialog[open]');
  await sheet.getByRole('button', { name: 'Back' }).click();
  await expect(sheet.getByRole('searchbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet.getByRole('searchbox')).toHaveCount(0);
}

/** Making a year goal: its four steps, every tag, three ways of measuring with all they can ask, and the card to try. */
async function goalMade(page: Page, seen: (what: string) => Promise<void>) {
  const d = page.getByRole('dialog');
  const next = () => d.getByRole('button', { name: 'Next', exact: true }).click();
  await openView(page, 'timeline&side=goals');
  await page.getByRole('button', { name: 'New goal' }).click();
  await d.getByRole('textbox', { name: 'What do you want to achieve?' }).fill('Swim 200 lengths');
  await seen('making a goal, its name');
  await d.getByRole('button', { name: /^See all/ }).click();
  await seen('making a goal, every tag');
  await d.getByRole('button', { name: 'Entertainment' }).click();
  await next();
  await d.getByRole('radio', { name: /^A list/ }).check();
  await d.getByRole('textbox', { name: 'Item 1' }).fill('Breaststroke');
  await d.getByRole('radio', { name: 'Only some' }).check();
  await seen('making a goal, a list');
  await d.getByRole('radio', { name: /^Reach a value/ }).check();
  await d.getByRole('radio', { name: /^Reach it once/ }).check();
  await seen('making a goal, a value');
  await d.getByRole('radio', { name: /^Add up to a number/ }).check();
  await d.getByRole('textbox', { name: 'Number' }).fill('200');
  await d.getByRole('button', { name: 'Decimals and time' }).click();
  await seen('making a goal, a sum');
  await next();
  await d.getByRole('button', { name: 'In 6 months' }).click();
  await d.getByRole('button', { name: 'Change the first day' }).click();
  await d.getByRole('radio', { name: /^Quarters/ }).check();
  await seen('making a goal, its days');
  await next();
  await d.getByRole('button', { name: 'Add: Swim 200 lengths' }).click();
  await expect(d.locator('.goal-box')).toBeVisible();
  await seen('making a goal, its card to try');
  await d.locator('.goal-foot [aria-expanded="true"]').click();
}

/** Changing a year goal: the menu of one in each group, each part of the card that edits, a list's, its History, more time and doing it again;
 * and one reached, celebrated. */
async function goalChanged(
  page: Page,
  stop: Stop,
  seen: (what: string) => Promise<void>,
  close: (asks?: boolean) => Promise<void>,
) {
  const d = page.getByRole('dialog');
  await openView(page, 'timeline&side=goals');
  await page.getByRole('button', { name: /^Abandoned/ }).click();
  const menu = (name: string) => page.getByRole('button', { name: 'Options for ' + name, exact: true });
  const act = (name: string) => page.locator('.menu-items').getByRole('button', { name, exact: true });
  for (const name of ['Learn 1,000 words of Italian', 'Paint every room', 'Run a half marathon', 'Read 24 books']) {
    await menu(name).click();
    await expect(page.locator('.menu-items')).toBeVisible();
    await stop('the menu of the goal ' + name, '.menu-items');
    if (name === 'Read 24 books') continue;
    await page.keyboard.press('Escape');
    await expect(page.locator('.menu-items')).toHaveCount(0);
  }
  await act('Edit').click();
  await expect(d.getByText('How it is measured')).toBeVisible();
  await seen('the card that edits a goal');
  for (const part of ['Name', 'Number', 'Dates', 'Reminders', 'Tag, icon and colour', 'Why', 'Timeline'] as const)
    await inPart(d, part, async () => {
      if (part === 'Number') await d.getByRole('textbox', { name: 'Number', exact: true }).fill('1');
      await seen('the card that edits a goal: ' + part);
    });
  await seen('the card that edits a goal, with a mistake');
  await inPart(d, 'Number', () => d.getByRole('textbox', { name: 'Number', exact: true }).fill('30'));
  await saveChanges(d);

  await menu('Paint every room').click();
  await act('Edit').click();
  await inPart(d, 'Items', () => seen("the card that edits a goal: a list's items"));
  await close();
  await menu('Paint every room').click();
  await act('Give it more time').click();
  await seen('more time for a goal');
  await close();
  await menu('Finish the photography course with 7').click();
  await act('Do it again').click();
  await d.getByRole('button', { name: 'Make goal' }).click();
  await seen('doing a goal again, with nothing chosen');
  await d.getByRole('button', { name: 'In 6 months' }).click();
  await seen('doing a goal again');
  await close(true);
  await menu('Read 24 books').click();
  await act('History').click();
  await expect(d.locator('.hist')).toBeVisible();
  await seen("a goal's History");
  await d.getByRole('button', { name: /^Undo the change of/ }).click();
  await expect(d.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await seen("a goal's History, asking before an Undo");
  await d.getByRole('button', { name: 'Cancel' }).click();
  await close();

  const lights = page.locator('article.goal').filter({ hasText: 'See the northern lights' });
  await lights.locator('.goal-foot [aria-expanded="false"]').click();
  await lights.locator('.goal-box').getByText('I did it!', { exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Goal reached: See the northern lights' })).toBeVisible();
  await stop('a goal reached, celebrated', 'dialog[open]');
  await close();
}

/** The Log's days to fill in, its menus and its calendar. */
async function aroundTheRows(page: Page, stop: Stop) {
  await page.locator('#fill-head').click();
  await stop('the days to fill in', '#view-today');
  await page.locator('#fill-head').click();
  const menu = async (what: string) => {
    await expect(page.locator('.menu-items')).toBeVisible();
    await stop(what, '.menu-items');
    await page.keyboard.press('Escape');
    await expect(page.locator('.menu-items')).toHaveCount(0);
  };
  await dayMenu(page);
  await menu("the day's menu");
  await categoryMenu(page, 'Mind & learning');
  await menu("a category's menu");
  await page.getByLabel('Options for Energy').click();
  await menu("a metric's menu");
  await page.getByRole('button', { name: 'Pick a day' }).click();
  await expect(page.locator('.calendar')).toBeVisible();
  await stop('the calendar', '.popup, dialog[open]');
  await page.keyboard.press('Escape');
  await expect(page.locator('.calendar')).toHaveCount(0);
}

/** Every view, with a stop at each and at what opens in it that isn't a dialog. */
export async function walkViews(page: Page, stop: Stop) {
  for (const { view, name } of TABS) {
    await openView(page, view === 'stats' ? 'stats&range=3m' : view);
    await stop(name, '#view-' + view);
    if (view === 'today') {
      await openRows(page, stop);
      await aroundTheRows(page, stop);
    }
    if (view === 'timeline') {
      await page.getByRole('button', { name: 'Search events' }).click();
      await page.locator('button.ev-strip').first().click();
      await stop("the search and a month's numbers", '#view-timeline');
      await openView(page, 'timeline&side=goals');
      await page.getByRole('button', { name: /^Abandoned/ }).click();
      await page.getByRole('button', { name: 'Search goals' }).click();
      await stop('the year goals', '#view-timeline');
      await openGoals(page, stop);
      await goalsOpen(page, stop);
    }
    if (view === 'settings') {
      for (const screen of SCREENS) {
        await openView(page, 'settings&screen=' + screen);
        await expect(page.locator('.set-head h2')).toBeVisible();
        await stop('Settings, ' + screen, '#view-settings');
      }
      await openView(page, 'settings&screen=lists');
      await page.getByRole('button', { name: 'New list' }).click();
      await expect(page.getByRole('dialog', { name: 'New list' })).toBeVisible();
      await stop('the form of a list', 'dialog[open]');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    if (view !== 'stats') continue;
    await page.locator('details.allpairs > summary').click();
    await page.locator('#chart-table > summary').click();
    await stop('the table and all pairs', '#view-stats');
    await page.locator('.rangebar-dates').click();
    await expect(page.locator('.twodates')).toBeVisible();
    await stop('two dates', '.popup:has(.twodates), dialog[open]');
    await page.keyboard.press('Escape');
    await expect(page.locator('.twodates')).toHaveCount(0);
    // The "i" of each part: a panel on a laptop, the sheet on a phone.
    for (const info of await page.locator('.info-button').all()) {
      const part = await info.getAttribute('aria-label');
      await info.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await stop(part!, '.info-panel, dialog.sheet[open]');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    for (const press of await page.locator('.sc-front .sc-press').all()) await press.click();
    await page.locator('.sc-back .sc-actions [aria-expanded="false"]').first().click();
    await stop('the cards turned', '#stat-cards');
  }
}

/** The dialogs, each opened from where a person opens it, a stop at each, then closed with Esc. */
export async function walkDialogs(page: Page, stop: Stop) {
  const dialog = page.getByRole('dialog');
  const seen = async (what: string, asks = false) => {
    const scope = asks ? 'dialog[open].is-question' : 'dialog[open]';
    await expect(asks ? question(page) : dialog).toBeVisible();
    await stop(what, scope, 'dialog');
  };
  /** Esc closes it; with something typed it first asks, and the answer is yes. */
  const close = async (asks = false) => {
    await page.keyboard.press('Escape');
    if (asks) {
      await seen('the question before it closes', true);
      await answer(page, 'Discard');
    }
    await expect(dialog).toBeHidden();
  };
  const menu = (name: string): Locator => page.getByLabel(`Options for ${name}`);

  await openView(page, 'today');
  await page.getByRole('button', { name: 'New metric' }).click();
  await seen('the creator, screen 1');
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Walks');
  await dialog.getByRole('button', { name: 'Create “Walks”' }).click();
  await expect(dialog.getByRole('heading', { name: 'How will you answer each day?' })).toBeVisible();
  await seen('the creator, screen 2');
  await dialog.getByRole('radio', { name: /^Amount/ }).check();
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'What do you want to achieve?' })).toBeVisible();
  await seen('the creator, screen 3');
  await dialog.getByRole('radio', { name: /^Get to/ }).check();
  await dialog.getByRole('combobox', { name: 'Which days' }).selectOption({ label: 'Set weekdays' });
  await dialog.getByRole('button', { name: 'Mon', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Mon', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('spinbutton').or(dialog.getByRole('textbox')).first().fill('5');
  await seen('the creator, screen 3, on set weekdays');
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Preview' })).toBeVisible();
  await seen('the creator, screen 4');
  await dialog.getByRole('button', { name: 'Colour, first day and more' }).click();
  await expect(dialog.getByRole('combobox', { name: 'Comes after' })).toBeVisible();
  await seen('the creator, screen 4 with More');
  await close(true);

  for (const [item, what] of [
    ['Edit', 'the card that edits'],
    ['History', 'History'],
    ['Pause…', 'Pause'],
    ['Delete…', 'Delete'],
  ] as const) {
    await menu('Energy').click();
    await page.getByRole('button', { name: item, exact: true }).click();
    await seen(what);
    // The questions these two ask in their place, once something calls for one.
    if (item === 'Edit') {
      const parts = [
        'Name',
        'Answer',
        'A day with nothing logged',
        'Category, icon and colour',
        'More',
        'Goal',
      ] as const;
      for (const part of parts) {
        await inPart(dialog, part, async () => {
          if (part === 'Goal') {
            await dialog.getByRole('radio', { name: /^Stay under/ }).check();
            await expect(dialog.getByRole('button', { name: /^Change to / }).first()).toBeVisible();
          }
          await seen('the card that edits: ' + part);
        });
      }
      await dialog.getByRole('radio', { name: 'The past too' }).check();
      await seen('the card that edits, before saving a goal');
    } else if (item === 'History') {
      await dialog.getByRole('button', { name: /^Undo the change of/ }).first().click(); // prettier-ignore
      await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
      await seen('History, asking before an Undo');
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    }
    await close(item === 'Edit');
  }

  await page.getByLabel('Options for the category Mind & learning').click();
  await page.getByRole('button', { name: 'Change name and colour' }).click();
  await seen('the name and colour of a category');
  await close();

  await goalMade(page, seen);
  await close(true);
  await goalChanged(page, stop, seen, close);

  // An event's form: a panel beside the events on a laptop, a sheet on anything narrower. And its menu.
  await openView(page, 'timeline');
  await page.getByRole('button', { name: 'New event' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox', { name: 'What happened' }).fill('A walk');
  await stop('a new event', '.ev-panel, dialog.sheet[open]', 'form');
  await tagsOf(page, stop);
  await close(true);
  await page
    .getByRole('button', { name: /^Options for / })
    .first()
    .click();
  await stop("an event's menu", '.menu-items');
  await page.keyboard.press('Escape');

  await page.getByRole('note').getByRole('button', { name: 'Start my own' }).click();
  await seen('Start my own', true);
  await answer(page, 'Cancel');
}
