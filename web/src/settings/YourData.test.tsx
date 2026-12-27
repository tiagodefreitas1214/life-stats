// @vitest-environment jsdom
// The two screens of "Your data" in Settings as the user meets them: the three exports as downloads, the warning that
// they are not encrypted, and the import, which replaces the demo after a yes and refuses a log of the user's own.
// backup.test.ts covers what the files hold.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { backupJson, exportBackup } from '../backup/export';
import { DataFiles, setDataFiles } from '../backup/files';
import { readBackup } from '../backup/import';
import type { SqlDriver } from '../db/driver';
import { memoryDriver } from '../db/memory';
import { fillDemo } from '../demo';
import { readInfo } from '../model/database';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import { testModel } from '../testing/model';
import { answering } from '../testing/questions';
import { ExportScreen, ImportScreen } from './YourData';

let db: SqlDriver;
let downloads: { name: string; blob: Blob }[];
const reload = vi.fn();

beforeEach(async () => {
  fakeToday('2026-12-20');
  seedStore();
  db = await memoryDriver();
  await fillDemo(db, { today: '2026-12-19', days: 20 });
  setDataFiles(new DataFiles(db));
  reload.mockReset();
  // jsdom has no object URLs and doesn't download: each download is recorded instead.
  downloads = [];
  const blobs = new Map<string, Blob>();
  URL.createObjectURL = (blob: Blob) => {
    const url = 'blob:' + blobs.size;
    blobs.set(url, blob as Blob);
    return url;
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, blob: blobs.get(this.href)! });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const drawExport = () => render(<ExportScreen />);
const drawImport = () => render(<ImportScreen reload={reload} />);
const lastStatus = () => screen.getByRole('status').textContent;
const exportOf = (name: string) => screen.getByRole('button', { name: 'Export: ' + name });

/** Choose `text` as a file in the import's file field. */
function chooseFile(text: string) {
  const input = screen.getByLabelText('Choose an export…');
  fireEvent.change(input, { target: { files: [new File([text], 'export.json', { type: 'application/json' })] } });
}

test('three exports, and the warning that the files are not encrypted', () => {
  drawExport();
  for (const name of ['Everything (JSON)', 'Days (CSV)', 'Timeline (CSV)']) expect(exportOf(name)).toBeTruthy();
  expect(screen.getByText(/These files are not encrypted/)).toBeTruthy();
});

test('Everything downloads the JSON the import reads, named with the day', async () => {
  drawExport();
  fireEvent.click(exportOf('Everything (JSON)'));
  await waitFor(() => expect(lastStatus()).toBe('Exported life-stats-2026-12-20.json'));
  expect(downloads.map((d) => d.name)).toEqual(['life-stats-2026-12-20.json']);
  const backup = readBackup(await downloads[0]!.blob.text());
  expect(backup.origin).toBe('demo');
  expect(downloads[0]!.blob.type).toBe('application/json');
});

test('the days and the timeline download as CSV files', async () => {
  drawExport();
  fireEvent.click(exportOf('Days (CSV)'));
  fireEvent.click(exportOf('Timeline (CSV)'));
  await waitFor(() => expect(downloads).toHaveLength(2));
  expect(downloads.map((d) => d.name).sort()).toEqual([
    'life-stats-days-2026-12-20.csv',
    'life-stats-timeline-2026-12-20.csv',
  ]);
  // The bytes: text() would drop the byte order mark Excel needs.
  const bytes = new Uint8Array(await downloads.find((d) => d.name.includes('days'))!.blob.arrayBuffer());
  expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).startsWith('\uFEFFDay,')).toBe(true);
});

test('an import replaces the demo after a yes, then the page reloads', async () => {
  const theirs = await testModel();
  const asked = answering();
  drawImport();
  chooseFile(backupJson(await exportBackup(theirs.db)));
  await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  expect(asked.mock.calls).toEqual([
    [
      expect.objectContaining({
        title: 'Replace the demo?',
        text: 'The demo’s made-up days are deleted, and your export takes their place.',
        action: 'Replace the demo',
      }),
    ],
  ]);
  expect(lastStatus()).toBe('Imported. Opening it…');
  expect(await readInfo(db)).toMatchObject({ origin: 'user', profile_id: theirs.info.profile_id });
});

test('without the yes, the demo stays', async () => {
  const theirs = await testModel();
  const asked = answering().mockReturnValue(false);
  drawImport();
  chooseFile(backupJson(await exportBackup(theirs.db)));
  await waitFor(() => expect(asked).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Choose an export…').disabled).toBe(false));
  expect(lastStatus()).toBe('');
  expect(reload).not.toHaveBeenCalled();
  expect((await readInfo(db))?.origin).toBe('demo');
});

test("a log of the user's own is never overwritten, and nobody is asked", async () => {
  const mine = await testModel();
  setDataFiles(new DataFiles(mine.db));
  const asked = answering();
  drawImport();
  chooseFile(backupJson(await exportBackup(db)));
  await waitFor(() =>
    expect(lastStatus()).toBe('Not imported: this app already holds your own log, and an import never overwrites it.'),
  );
  expect(asked).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

test('a file that is not an export says so, and nothing changes', async () => {
  const asked = answering();
  drawImport();
  chooseFile('name,value\nsleep,7');
  await waitFor(() => expect(lastStatus()).toBe("Not imported: This file isn't a Life Stats export: it isn't JSON."));
  expect(asked).not.toHaveBeenCalled();
  expect((await readInfo(db))?.origin).toBe('demo');
});
