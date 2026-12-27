// @vitest-environment jsdom
// The two new starts (step 5.13b), on real SQLite in memory: the welcome's "Look around with made-up days" fills a new database and
// reloads; the demo line's "Start my own" asks once (Cancel changes nothing), offers the export, and makes the demo an
// empty new database, then reloads; on a database that isn't the demo it says why and reloads nothing.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { DataFiles, setDataFiles } from '../backup/files';
import { setRepository } from '../data';
import { memoryDriver } from '../db/memory';
import type { SqlDriver } from '../db/driver';
import { openDatabase, readInfo } from '../model/database';
import { openLocal } from '../repository/start';
import { fakeToday } from '../testing/clock';
import { DemoLine } from './DemoLine';
import { Welcome } from './Welcome';

let db: SqlDriver;
const reload = vi.fn();

beforeEach(() => {
  fakeToday('2026-12-08');
  reload.mockReset();
});

async function opened(demo: boolean) {
  db = await memoryDriver();
  const repo = await openLocal(db, demo ? { days: 10 } : null);
  setRepository(repo);
  setDataFiles(new DataFiles(db));
}

test('"Look around with made-up days" makes a new database the demo, then reloads', async () => {
  await opened(false);
  render(<Welcome reload={reload} />);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Look around with made-up days' })));
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  expect((await readInfo(db))?.origin).toBe('demo');
});

test('"Start my own" asks once; Cancel changes nothing, and yes empties the demo, then reloads', async () => {
  await opened(true);
  const profile = (await readInfo(db))?.profile_id;
  render(<DemoLine reload={reload} />);
  expect(screen.getByRole('note').textContent).toContain('This is the demo');

  fireEvent.click(screen.getByRole('button', { name: 'Start my own' }));
  let dialog = screen.getByRole('alertdialog');
  expect(within(dialog).getByRole('heading', { name: 'Start your own log?' })).toBeTruthy();
  expect(within(dialog).getByRole('button', { name: 'Save a copy' })).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect((await readInfo(db))?.origin).toBe('demo');

  fireEvent.click(screen.getByRole('button', { name: 'Start my own' }));
  dialog = screen.getByRole('alertdialog');
  await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: 'Delete and start' })));
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  const info = await readInfo(db);
  expect(info?.origin).toBe('new');
  expect(info?.profile_id).not.toBe(profile);
});

test('on a database that is not the demo, "Start my own" says why and reloads nothing', async () => {
  db = await memoryDriver();
  await openDatabase(db, 'user');
  setDataFiles(new DataFiles(db));
  render(<DemoLine reload={reload} />);
  fireEvent.click(screen.getByRole('button', { name: 'Start my own' }));
  const dialog = screen.getByRole('alertdialog');
  await act(async () => fireEvent.click(within(dialog).getByRole('button', { name: 'Delete and start' })));
  await vi.waitFor(() => expect(within(dialog).getByRole('status').textContent).toMatch(/^Not done: Only the demo/));
  expect(reload).not.toHaveBeenCalled();
  expect((await readInfo(db))?.origin).toBe('user');
});
