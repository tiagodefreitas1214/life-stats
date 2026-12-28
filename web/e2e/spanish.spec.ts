// The page in Spanish (plan step 3.7): the language changes from Settings without a reload, stays after one, and no
// English text from the page's own words is left on any tab, nor on the creator's last screen, where an icon is found
// by a Spanish word. Names the user wrote ([data-user-text]) are skipped:
// they are never translated. The test puts the language back at the end, as the other tests expect English.
import { englishOn } from './english';
import { SCREENS, TABS, answer, choose, expect, openScreen, openTab, openView, question, test } from './fixtures';

test('in Spanish no English is left on any view, and the choice stays after a reload', async ({ page }) => {
  test.slow(); // every view, reloaded, then the creator's four screens
  await openView(page, 'settings');
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));
  await choose(page, 'Language', 'Español');

  // At once, without a reload: the tabs, <html lang> and the status line.
  await expect(page.getByRole('tab', { name: 'Registro' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#settings-status')).toHaveText('Guardado');
  expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true);

  // Saved: a reload comes back in Spanish.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('html')).toHaveAttribute('data-language', 'es');
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Ajustes');

  const left: string[] = [];
  for (const { view } of TABS) {
    await page.goto('/#' + (view === 'stats' ? 'stats&range=3m' : view));
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#view-' + view)).toBeVisible();
    // Open what is folded away, so its words are checked too.
    if (view === 'stats') {
      await page.locator('details.allpairs > summary').click();
      await page.locator('#chart-table > summary').click();
      // Every card turned, and two of them opened: a metric's records and the days fully logged.
      for (const press of await page.locator('.sc-front .sc-press').all()) await press.click();
      await page.locator('.statcard[data-turned] .sc-actions [aria-expanded="false"]').first().click();
      await page.locator('.statcard[data-open] details > summary').click();
      await page.locator('.rangebar-dates').click(); // last: a press anywhere else closes it
      await expect(page.locator('.twodates')).toBeVisible();
    }
    if (view === 'timeline') {
      await page.locator('button.ev-strip').first().click();
      await page.getByRole('button', { name: 'Buscar eventos' }).click();
      await page.getByRole('button', { name: 'Nuevo evento' }).click(); // beside the events on a laptop
      await expect(page.getByRole('dialog', { name: 'Nuevo evento' })).toBeVisible();
    }
    if (view === 'today') await page.locator('#fill-head').click();
    left.push(...(await englishOn(page)).map((x) => view + ': ' + x));
  }
  for (const screen of SCREENS) {
    await openScreen(page, screen);
    left.push(...(await englishOn(page)).map((x) => screen + ': ' + x));
  }
  for (const [screen, button] of [
    ['metrics', 'Nueva categoría'],
    ['lists', 'Nueva lista'],
  ] as const) {
    await openScreen(page, screen);
    await page.getByRole('button', { name: button }).click();
    await expect(page.getByRole('dialog', { name: button })).toBeVisible();
    left.push(...(await englishOn(page)).map((x) => button + ': ' + x));
    await page.keyboard.press('Escape');
  }

  // The creator, in Spanish too: its templates, each answer with what it folds away, and its last screen; and an icon
  // found by a Spanish word.
  await page.goto('/#settings&screen=metrics');
  await page.reload();
  await page.getByRole('button', { name: 'Nueva métrica' }).click();
  const d = page.getByRole('dialog');
  left.push(...(await englishOn(page)).map((x) => 'templates: ' + x));
  await d.getByRole('textbox', { name: 'Nombre' }).fill('Descanso');
  await d.getByRole('button', { name: 'Crear «Descanso»' }).click();
  for (const kind of ['Cantidad', 'Valoración', 'Niveles', 'Sí o no']) {
    await d.getByRole('radio', { name: new RegExp('^' + kind) }).check();
    const limits = d.getByRole('button', { name: 'Límites y paso' });
    if (await limits.count()) await limits.click();
    left.push(...(await englishOn(page)).map((x) => kind + ': ' + x));
  }
  await d.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await d.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await d.getByRole('button', { name: 'Color, primer día y más' }).click();
  await d.getByRole('button', { name: 'Todos los iconos' }).click();
  await d.getByRole('searchbox', { name: 'Buscar iconos' }).fill('sueño');
  left.push(...(await englishOn(page)).map((x) => 'creator: ' + x));
  await d.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(question(page)).toContainText('¿Descartar lo que has escrito?');
  left.push(...(await englishOn(page)).map((x) => 'question: ' + x));
  await answer(page, 'Seguir editando');
  await d.getByRole('radio', { name: 'Luna' }).check();
  await d.getByRole('button', { name: 'Crear métrica' }).click();
  await expect(d).toBeHidden();
  const row = page.locator('#setting-metrics li').filter({ hasText: 'Descanso' });
  await expect(row.locator('svg.icon')).toBeVisible();
  expect(left, 'English on the Spanish page').toEqual([]);

  // Back to the default, which is English in this browser.
  await page.goto('/#settings');
  await page.reload();
  await choose(page, 'Idioma', 'Sistema');
  await expect(page.getByRole('tab', { name: 'Settings' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('in Spanish, "gimnasio" finds Exercise: made as "Ejercicio", it reads "Exercise" in English', async ({ page }) => {
  await openView(page, 'settings');
  await choose(page, 'Language', 'Español');
  await openScreen(page, 'metrics');
  await page.getByRole('button', { name: 'Nueva métrica' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('textbox', { name: 'Nombre' }).fill('gimnasio');
  await d.getByRole('button', { name: 'Ejercicio Sí o no' }).click();
  await d.getByRole('button', { name: 'Crear métrica', exact: true }).click();
  await expect(d).toBeHidden();
  const named = (name: string) => page.locator('#setting-metrics').getByText(name, { exact: true });
  await expect(named('Ejercicio')).toHaveCount(1);
  // The template's name follows the language: the demo's own Exercise and the new one, in English.
  await openTab(page, 'Ajustes'); // pressed again, the first page
  await choose(page, 'Idioma', 'English');
  await openScreen(page, 'metrics');
  await expect(named('Ejercicio')).toHaveCount(0);
  await expect(named('Exercise')).toHaveCount(2);
  await openTab(page, 'Settings');
  await choose(page, 'Language', 'System');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
