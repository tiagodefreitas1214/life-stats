// @vitest-environment jsdom
// The screen for the user's data of another version, on real SQLite in memory holding a made-up database: it says
// whether it is older or newer, the copy holds every row, the demo leaves the database as it is, and starting from
// zero takes two yeses, the second saying whether a copy was saved.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { copyOfOther } from '../backup/export';
import { DataFiles, setDataFiles } from '../backup/files';
import { readBackup } from '../backup/import';
import { memoryDriver } from '../db/memory';
import type { SqlDriver } from '../db/driver';
import { checkModel } from '../model/check';
import { OtherSchema, readInfo } from '../model/database';
import { SCHEMA_VERSION } from '../model/schema';
import { memoryDemo } from '../repository/memoryDemo';
import { openLocal, startAgain } from '../repository/start';
import { everythingIn, OTHER_ROWS, otherVersionStatements } from '../testing/otherVersion';
import { DemoLine } from './DemoLine';
import { OtherVersion } from './OtherVersion';

let db: SqlDriver;
let before: unknown;
const copied = vi.fn<(text: string) => void>();
const reload = vi.fn();
const demo = vi.fn();

const press = (name: string, within_ = document.body) =>
  act(async () => fireEvent.click(within(within_).getByRole('button', { name })));

beforeEach(async () => {
  copied.mockReset();
  reload.mockReset();
  demo.mockReset();
});

/** The page's own start on a made-up database of `version`, and the screen it leads to. */
async function shown(version: number) {
  db = await memoryDriver();
  await db.batch(otherVersionStatements(version));
  before = await everythingIn(db);
  const refused: unknown = await openLocal(db).then(
    () => null,
    (e: unknown) => e,
  );
  expect(refused).toBeInstanceOf(OtherSchema);
  render(
    <OtherVersion
      newer={(refused as OtherSchema).info.schema_version > SCHEMA_VERSION}
      copy={async () => {
        copied(await copyOfOther(db));
        return 'life-stats-version.json';
      }}
      seeDemo={async () => {
        memoryDemo({});
        demo();
      }}
      startAgain={async () => {
        await startAgain(db, { language: 'es', mode: 'dark' });
        reload();
      }}
    />,
  );
}

test.each([
  [SCHEMA_VERSION - 1, 'Your data is from an earlier version'],
  [SCHEMA_VERSION + 1, 'Your data is from a newer version'],
])('version %i: it says so, and opening it, a copy and the demo change nothing', async (version, title) => {
  await shown(version);
  expect(screen.getByRole('heading', { name: title })).toBeTruthy();
  expect(document.body.textContent).toContain('Nothing was changed or deleted.');

  await press('Save a copy');
  expect(screen.getByRole('status').textContent).toContain('Saved as life-stats-version.json');
  const text = copied.mock.calls[0]![0];
  const file = JSON.parse(text) as { schema_version: number; tables: Record<string, unknown[]> };
  expect(file.schema_version).toBe(version);
  const { database_info: info, ...rows } = file.tables;
  expect(rows).toEqual(OTHER_ROWS);
  expect(info).toMatchObject([{ schema_version: version, origin: 'user' }]);
  expect(() => readBackup(text)).toThrow(`has schema version ${version}`); // it is to keep, as the screen says

  await press('See the demo');
  expect(demo).toHaveBeenCalledTimes(1);
  expect(await everythingIn(db)).toEqual(before);
});

test('a copy that can’t be made says why, and is not taken for one', async () => {
  await shown(SCHEMA_VERSION - 1);
  copied.mockImplementation(() => {
    throw new Error('no room');
  });
  await press('Save a copy');
  expect(screen.getByRole('status').textContent).toBe("The copy wasn't saved: no room");
  await press('Start from zero');
  await press('Continue');
  expect(screen.getByRole('alertdialog').textContent).toContain("You haven't saved a copy here.");
});

test('"Start from zero" takes two yeses; each question’s Cancel changes nothing', async () => {
  await shown(SCHEMA_VERSION - 1);
  await press('Start from zero');
  expect(screen.getByRole('alertdialog', { name: 'Start from zero?' })).toBeTruthy();
  expect(document.activeElement?.textContent).toBe('Cancel');
  await press('Cancel', screen.getByRole('alertdialog'));
  expect(screen.queryByRole('alertdialog')).toBeNull();

  await press('Start from zero');
  await press('Continue');
  const dialog = screen.getByRole('alertdialog', { name: 'Delete your data for good?' });
  expect(document.activeElement?.textContent).toBe('Cancel'); // a press meant for the first one never answers it
  expect(dialog.textContent).toContain("You haven't saved a copy here.");
  await press('Save a copy', dialog);
  expect(dialog.textContent).toContain('life-stats-version.json, will be the only one left');
  await press('Cancel', dialog);
  expect(await everythingIn(db)).toEqual(before);

  await press('Start from zero');
  expect(screen.getByRole('alertdialog').textContent).toContain('Start from zero?'); // from the first question again
  await press('Continue');
  expect(await everythingIn(db)).toEqual(before);
  await press('Delete and start');
  expect(reload).toHaveBeenCalledTimes(1);
  expect(await readInfo(db)).toMatchObject({ schema_version: SCHEMA_VERSION, origin: 'new' });
  expect(await checkModel(db)).toEqual([]);
  const repo = await openLocal(db);
  expect(await repo.getSettings()).toMatchObject({ language: 'es', mode: 'dark', palette: 'blue-violet' });
  expect((await repo.getDefinitions()).metrics).toEqual([]);
});

test('starting again that fails changes nothing and says so', async () => {
  await shown(SCHEMA_VERSION - 1);
  const batch = db.batch.bind(db);
  db.batch = (all) => batch([...all, { sql: 'INSERT INTO nowhere VALUES (1)' }]);
  await press('Start from zero');
  await press('Continue');
  await press('Delete and start');
  expect(screen.getByRole('alert').textContent).toMatch(/^Nothing was deleted: .*nowhere/);
  expect(reload).not.toHaveBeenCalled();
  expect(await everythingIn(db)).toEqual(before);
});

test('in the demo in memory, the line says its changes are lost, and only leads out', async () => {
  setDataFiles(null);
  render(<DemoLine reload={reload} />);
  expect(screen.getByRole('note').textContent).toContain('What you change here is lost when you reload.');
  expect(screen.queryByRole('button', { name: 'Start my own' })).toBeNull();
  await press('Leave the demo');
  expect(reload).toHaveBeenCalledTimes(1);
  setDataFiles(new DataFiles(await memoryDriver()));
});
