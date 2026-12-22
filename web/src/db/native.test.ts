// The Windows app's driver passes each call to its command as Rust reads it (desktop/src-tauri/src/db.rs, whose own
// tests run the commands on a real file), and turns the commands' errors into the page's. The command function is a
// stand-in passed to nativeDriver, never a module mock: the test files of a worker share their modules, so a mock
// works only when its file happens to load the module first (eslint.config.js refuses vi.mock).
import { beforeEach, expect, test, vi } from 'vitest';
import { DatabaseTaken } from './driver';
import { nativeDriver, type Send } from './native';

const invoke = vi.fn<Send>();

beforeEach(() => {
  invoke.mockReset();
});

test('the driver opens the file with a read, then sends each call to its command', async () => {
  invoke.mockResolvedValue([]);
  const db = await nativeDriver(invoke);
  expect(invoke).toHaveBeenCalledWith('db_query', { sql: 'SELECT 1', params: [] });

  invoke.mockResolvedValueOnce([{ n: 2 }]);
  expect(await db.query('SELECT ? AS n', [2])).toEqual([{ n: 2 }]);
  expect(invoke).toHaveBeenLastCalledWith('db_query', { sql: 'SELECT ? AS n', params: [2] });

  const statements = [{ sql: 'INSERT INTO t VALUES (?)', params: ['a'] }, { sql: 'DELETE FROM t' }];
  invoke.mockResolvedValueOnce(null);
  await db.batch(statements);
  expect(invoke).toHaveBeenLastCalledWith('db_batch', { statements });
});

test('another Life Stats holding the file is DatabaseTaken, with the app’s words', async () => {
  invoke.mockRejectedValue({ kind: 'taken', message: 'Life Stats is already open in another window.' });
  const opening = nativeDriver(invoke);
  await expect(opening).rejects.toBeInstanceOf(DatabaseTaken);
  await expect(opening).rejects.toThrow('already open');
});

test('a refused folder or a failed statement is an error with the app’s message', async () => {
  invoke.mockRejectedValueOnce({ kind: 'place', message: 'Life Stats won’t use that folder.' });
  await expect(nativeDriver(invoke)).rejects.toThrow('Life Stats won’t use that folder.');

  invoke.mockResolvedValueOnce([]);
  const db = await nativeDriver(invoke);
  invoke.mockRejectedValueOnce({ kind: 'sql', message: 'statement 2 of 2: UNIQUE constraint failed: t.id' });
  const failed = db.batch([{ sql: 'x' }, { sql: 'y' }]);
  await expect(failed).rejects.toThrow('statement 2 of 2');
  await expect(failed).rejects.not.toBeInstanceOf(DatabaseTaken);
  invoke.mockRejectedValueOnce('a plain text error');
  await expect(db.query('SELECT 1')).rejects.toThrow('a plain text error');
});
