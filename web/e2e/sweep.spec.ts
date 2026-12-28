// The closing check of Phase 5 (step 5.14), on the demo: every view and every dialog, in light and in dark, at 390 px
// and at full width. Nothing is wider than the window, so the page only scrolls up and down; every button, link and
// field has a name a screen reader can say, and is what a press on its middle reaches, never something over it; and with
// the keyboard alone, Tab goes through each view and each dialog without the focus landing on something hidden or
// getting stuck. In the smallest window of the app every dialog shows its buttons.
import type { Locator, Page } from '@playwright/test';
import {
  SCREENS,
  TABS,
  answer,
  expect,
  inPart,
  openView,
  question,
  selectedTab,
  test,
  unfoldAll,
  useSettings,
} from './fixtures';

const WIDTHS = [390, 1280] as const;
const MODES = ['light', 'dark'] as const;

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
 * them (design.md, "An open row"), which is every shadow but a black one.
 */
const shining = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('dialog[open] :is(.primary, .btn-main)')]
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

/**
 * Tab through `scope` up to `times` times: the focus must move each time, stay inside a dialog that is open, and never
 * land on something hidden or of no size.
 */
async function tabThrough(page: Page, scope: string, times: number) {
  const seen: string[] = [];
  for (let i = 0; i < times; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate((scope) => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return { where: 'body', shown: true, inside: true };
      const box = el.getBoundingClientRect();
      return {
        where: `${el.tagName.toLowerCase()}#${el.id}.${el.className} ${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}`,
        shown: box.width > 0 && box.height > 0 && !el.closest('[hidden]'),
        inside: !!el.closest(scope),
      };
    }, scope);
    expect(at.shown, `Tab ${i + 1} in ${scope}: ${at.where} is hidden`).toBe(true);
    if (scope !== 'body') expect(at.inside, `Tab ${i + 1} left ${scope}: ${at.where}`).toBe(true);
    seen.push(at.where);
  }
  expect(new Set(seen).size, `the focus moved in ${scope}`).toBeGreaterThan(Math.min(times, 3) - 1);
}

/** Until every card has stopped turning: one half way has its buttons somewhere else. */
const still = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll('.sc-turn')].every((c) => c.getAnimations().every((a) => a.playState === 'finished')),
  );

async function check(page: Page, what: string, scope = 'body') {
  await still(page);
  expect(await sideways(page), `${what}: nothing sideways`).toEqual([]);
  expect(await unnamed(page, scope), `${what}: every control has a name`).toEqual([]);
  expect(await covered(page, scope), `${what}: nothing is over a control`).toEqual([]);
  expect(await bare(page, scope), `${what}: no control has the browser's own look`).toEqual([]);
  expect(await plainLists(page, scope), `${what}: no list or tick has the browser's own look`).toEqual([]);
}

/** The buttons at the foot of the open dialog are in the window, whatever its height. */
async function footInView(page: Page, what: string) {
  const last = page.locator('dialog[open] button:visible').last();
  await expect(last, `${what}: its last button`).toBeInViewport({ ratio: 1 });
  const foot = page.locator('dialog[open] :is(.cr-foot, .ed-foot, .sheet-foot)');
  if (await foot.count()) await expect(foot.last(), `${what}: its foot`).toBeInViewport({ ratio: 1 });
}

/** Every row of the Log that opens, opened and checked one at a time. */
async function openRows(page: Page, label: string) {
  await unfoldAll(page);
  const openers = page.locator('#metrics .metric .answer [aria-expanded="false"]');
  const ids = await openers.evaluateAll((all) => all.map((b) => b.closest('.metric')!.id));
  expect(ids.length).toBeGreaterThan(8);
  for (const id of ids) {
    const one = page.locator(`[id="${id}"]`);
    await one.locator('.answer [aria-expanded="false"]').click();
    await expect(one).toHaveClass(/is-open/);
    await check(page, `the row ${await one.locator('.name').textContent()}, ${label}`, `[id="${id}"]`);
  }
}

/** The dialogs, each opened from where a person opens it, checked, then closed with Esc. */
async function dialogs(page: Page, label: string, keyboard: boolean, also?: (what: string) => Promise<void>) {
  const dialog = page.getByRole('dialog');
  const seen = async (what: string, asks = false) => {
    const scope = asks ? 'dialog[open].is-question' : 'dialog[open]';
    await expect(asks ? question(page) : dialog).toBeVisible();
    await check(page, `${label}, ${what}`, scope);
    expect(await shining(page), `${label}, ${what}: no main button shines`).toEqual([]);
    await also?.(what);
    if (keyboard) await tabThrough(page, scope, 12);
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

  // An event's form: a panel beside the events on a laptop, a sheet on anything narrower. And its menu.
  await openView(page, 'timeline');
  await page.getByRole('button', { name: 'New event' }).click();
  await expect(dialog).toBeVisible();
  await check(page, `${label}, a new event`, '.ev-panel, dialog.sheet[open]');
  await dialog.getByRole('textbox', { name: 'What happened' }).fill('A walk');
  await also?.('a new event');
  await close(true);
  await page
    .getByRole('button', { name: /^Options for / })
    .first()
    .click();
  await check(page, `${label}, an event's menu`, '.menu-items');
  await page.keyboard.press('Escape');

  await page.getByRole('note').getByRole('button', { name: 'Start my own' }).click();
  await seen('Start my own', true);
  await answer(page, 'Cancel');
}

test('in the smallest window of the app every dialog shows its foot', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 720, height: 520 }); // SMALLEST, desktop/src-tauri/src/main.rs
  await dialogs(page, '720 × 520', false, (what) => footInView(page, what));
});

for (const mode of MODES) {
  for (const width of WIDTHS) {
    test(`every view and dialog in ${mode} at ${width} px: nothing sideways, every control named`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width, height: 900 });
      if (mode === 'dark') await useSettings(page, { mode });
      for (const { view, name } of TABS) {
        await openView(page, view === 'stats' ? 'stats&range=3m' : view);
        await check(page, `${name}, ${mode}, ${width} px`, '#view-' + view);
        if (view === 'today') await openRows(page, `${mode}, ${width} px`);
        if (view === 'timeline') {
          await page.getByRole('button', { name: 'Search events' }).click();
          await page.locator('button.ev-strip').first().click();
          await check(page, `the search and a month's numbers, ${mode}, ${width} px`, '#view-timeline');
        }
        if (view === 'settings') {
          for (const screen of SCREENS) {
            await openView(page, 'settings&screen=' + screen);
            await expect(page.locator('.set-head h2')).toBeVisible();
            await check(page, `Settings, ${screen}, ${mode}, ${width} px`, '#view-settings');
          }
          await openView(page, 'settings&screen=lists');
          await page.getByRole('button', { name: 'New list' }).click();
          await expect(page.getByRole('dialog', { name: 'New list' })).toBeVisible();
          await check(page, `the form of a list, ${mode}, ${width} px`, 'dialog[open]');
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);
        }
        if (view !== 'stats') continue;
        // The "i" of each part: a panel on a laptop, the sheet on a phone.
        for (const info of await page.locator('.info-button').all()) {
          const part = await info.getAttribute('aria-label');
          await info.click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await check(page, `${part}, ${mode}, ${width} px`, '.info-panel, dialog.sheet[open]');
          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);
        }
        for (const press of await page.locator('.sc-front .sc-press').all()) await press.click();
        await page.locator('.sc-back .sc-actions [aria-expanded="false"]').first().click();
        await check(page, `the cards turned, ${mode}, ${width} px`, '#stat-cards');
      }
      await dialogs(page, `${mode}, ${width} px`, false);
    });
  }
}

test('with the keyboard alone: Tab goes through every view and every dialog, never into something hidden', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const view of [...TABS.map((t) => t.view), ...SCREENS.map((s) => 'settings&screen=' + s)]) {
    await openView(page, view);
    await selectedTab(page).focus();
    await tabThrough(page, 'body', 40);
  }
  await dialogs(page, 'keyboard', true);
});

test.describe('the welcome screen, on a new database', () => {
  test.use({ demoDays: null });
  for (const mode of MODES) {
    test(`in ${mode} at 390 px and full width, and with the keyboard alone`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'What would you like to understand?', level: 1 })).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-mode', mode);
        await check(page, `the welcome screen, ${mode}, ${width} px`);
      }
      await tabThrough(page, 'body', 30);
    });
  }
});
