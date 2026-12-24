// The developers' page (web/parts.html): every part in every state and look, on the dev server, the only place that
// has it. Contrast and the size of what is pressed are read from the parts themselves, as drawn.
import { expect, test } from '@playwright/test';
import { tooFaint } from './contrast';
import { MODES, PALETTES } from './views';

const GROUPS = ['Button: main', 'Button: soft', 'Button: text', 'Button: danger', 'A sign alone', "A row's end button"];
GROUPS.push('Field', 'Tick, switch, chips and choice', 'Bar', 'Messages', 'Card, menu and sheet', 'Chart frame');

test('the page shows the eight looks, each with every part', async ({ page }) => {
  await page.goto('/parts.html');
  await expect(page.locator('.look')).toHaveCount(8);
  for (const look of await page.locator('.look').all()) {
    expect(await look.locator('.group').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(
      GROUPS,
    );
  }
});

for (const palette of PALETTES) {
  test(`${palette}: every text and icon can be read, and what is pressed is 44 px`, async ({ page }) => {
    for (const mode of MODES) {
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/parts.html?palette=${palette}&mode=${mode}`);
        const look = page.locator('.look');
        await expect(look).toHaveCount(1);
        const { read, faint } = await tooFaint(look);
        expect(read).toBeGreaterThan(100);
        expect(faint, `${mode}, ${width} px`).toEqual([]);
        const small = await look.locator('button, summary, input, .segment label').evaluateAll((els) =>
          // The box's own height: what opens or is pressed is drawn a little smaller for a moment.
          els.flatMap((el) => {
            const { offsetHeight: high } = el as HTMLElement;
            if (el.matches('[type="radio"]') || !high) return [];
            // A choice is drawn 38 px high inside its own 3 px of padding, which presses it too.
            return high + (el.matches('label') ? 6 : 0) < 44 ? [`${el.outerHTML.slice(0, 90)}: ${high}`] : [];
          }),
        );
        expect(small).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      }
    }
  });
}

test('the bar, the choice, the menu and the sheet work with the keyboard alone', async ({ page }) => {
  await page.goto('/parts.html?palette=blue-violet&mode=light');
  // Untouched, the bar waits in the middle with nothing filled; one arrow is an answer.
  const bar = page.getByRole('slider', { name: 'Stress' });
  await expect(page.locator('.slide.is-untouched')).toHaveCount(1);
  await bar.focus();
  await page.keyboard.press('ArrowRight');
  await expect(bar).toHaveValue('6');
  await expect(page.locator('.slide.is-untouched')).toHaveCount(0);

  await page.getByRole('radio', { name: 'Month' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Year' })).toBeChecked();
  await page.keyboard.press('ArrowRight'); // past "Off", which can't be chosen
  await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked();

  const menu = page.locator('summary');
  await menu.focus();
  await page.keyboard.press('Enter');
  const edit = page.locator('details[open]').getByRole('button', { name: 'Edit' });
  await expect(edit).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(edit).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(edit).toBeHidden();
  await expect(menu).toBeFocused();

  const open = page.getByRole('button', { name: 'Open the sheet' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'A sheet' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(open).toBeFocused();
});

test('on a phone the sheet comes from the bottom edge; with "reduce motion" nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/parts.html?palette=blue-violet&mode=dark');
  await page.getByRole('button', { name: 'Open the sheet' }).click();
  const sheet = page.getByRole('dialog', { name: 'A sheet' });
  await expect(sheet).toBeVisible();
  const box = (await sheet.boundingBox())!;
  expect(box.width).toBe(390);
  expect(Math.round(box.y + box.height)).toBe(844);
  const moving = await page.evaluate(() =>
    document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect!.getTiming().duration) > 1),
  );
  expect(moving).toEqual([]);
});
