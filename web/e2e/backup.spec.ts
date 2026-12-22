// Your data, end to end on the demo (step 4.6): the exports download, the warning that they are not encrypted is
// there, an export imports back in place of the demo after a yes, and a log of the user's own is never overwritten.
import type { Download, Page } from '@playwright/test';
import { expect, openView, test } from './fixtures';

interface Exported {
  format: string;
  schema_version: number;
  origin: string;
  exported_at: string;
  tables: Record<string, unknown[]>;
}

interface Downloaded {
  download: Download;
  /** The file as text, a byte order mark kept. */
  text: string;
  /** Its first three bytes. */
  head: number[];
}

/** Click an export: its download, read by the page from the download's own address. */
async function exportFile(page: Page, name: string): Promise<Downloaded> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
  const read = await page.evaluate(async (url) => {
    const bytes = await (await fetch(url)).arrayBuffer();
    return {
      text: new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes),
      head: [...new Uint8Array(bytes, 0, 3)],
    };
  }, download.url());
  return { download, ...read };
}

const everything = async (page: Page) => JSON.parse((await exportFile(page, 'Everything (JSON)')).text) as Exported;

/** Choose a file made in the test, as the file field would get it. */
async function chooseText(page: Page, content: string) {
  await page.locator('#setting-import input[type=file]').evaluate((input: HTMLInputElement, json) => {
    const files = new DataTransfer();
    files.items.add(new File([json], 'export.json', { type: 'application/json' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, content);
}

test('three exports download, and the page says they are not encrypted', async ({ page }) => {
  await openView(page, 'settings');
  await expect(page.getByText(/These files are not encrypted/)).toBeVisible();

  const json = await exportFile(page, 'Everything (JSON)');
  expect(json.download.suggestedFilename()).toMatch(/^life-stats-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(json.text) as Exported;
  expect(backup).toMatchObject({ format: 'life-stats', schema_version: 2, origin: 'demo' });
  expect(backup.tables.metric_values!.length).toBeGreaterThan(100);
  await expect(page.locator('#settings-status')).toHaveText(/^✓ Exported life-stats-/);

  const days = await exportFile(page, 'Days (CSV)');
  expect(days.download.suggestedFilename()).toMatch(/^life-stats-days-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(days.head, 'the byte order mark Excel needs').toEqual([0xef, 0xbb, 0xbf]);
  expect(days.text).toMatch(/^\uFEFFDay,/);

  const timeline = await exportFile(page, 'Timeline (CSV)');
  expect(timeline.download.suggestedFilename()).toMatch(/^life-stats-timeline-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(timeline.text).toMatch(/^\uFEFFDay,Title,Tags,Description,Created,Updated\r\n/);
});

test('an export imports back in place of the demo after a yes, and exports as the same data', async ({ page }) => {
  await openView(page, 'settings');
  const json = await exportFile(page, 'Everything (JSON)');
  const before = JSON.parse(json.text) as Exported;

  const asked: string[] = [];
  page.once('dialog', (dialog) => {
    asked.push(dialog.message());
    void dialog.accept();
  });
  await Promise.all([
    page.waitForEvent('load'),
    page.getByLabel('Choose an export…').setInputFiles((await json.download.path())!),
  ]);
  expect(asked).toEqual(["Replace the demo with this export? The demo's made-up days are deleted."]);

  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  const after = await everything(page);
  expect({ ...after, exported_at: '' }).toEqual({ ...before, exported_at: '' });
});

test("once the app holds the user's own log, an import never overwrites it", async ({ page }) => {
  await openView(page, 'settings');
  const mine = { ...(await everything(page)), origin: 'user' };
  page.once('dialog', (dialog) => void dialog.accept());
  await Promise.all([page.waitForEvent('load'), chooseText(page, JSON.stringify(mine))]);
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  expect((await everything(page)).origin).toBe('user');

  // Nobody is asked: the import is refused outright, and the log is as it was.
  page.on('dialog', (dialog) => {
    throw new Error('asked: ' + dialog.message());
  });
  await chooseText(page, JSON.stringify({ ...mine, origin: 'demo' }));
  await expect(page.locator('#settings-status')).toHaveText(
    'Not imported: this app already holds your own log, and an import never overwrites it.',
  );
  await page.reload();
  const still = await everything(page);
  expect({ ...still, exported_at: '' }).toEqual({ ...mine, exported_at: '' });
});
