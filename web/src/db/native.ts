// The SqlDriver of the Windows app (ADR 0012): the database is a file the app's Rust code opens, reached through its
// two commands, db_query and db_batch (desktop/src-tauri/src/db.rs). The page never names a file.
import { invoke } from '@tauri-apps/api/core';
import { DatabaseTaken, type SqlDriver } from './driver';

/** What a command answers when it can't do what it was asked (DbError in db.rs). */
interface DbError {
  kind: 'taken' | 'place' | 'refused' | 'sql';
  message: string;
}

const isDbError = (e: unknown): e is DbError =>
  typeof e === 'object' && e !== null && typeof (e as DbError).kind === 'string' && 'message' in e;

/** The command's error as the page's: DatabaseTaken when another Life Stats has the file. */
function failure(e: unknown): Error {
  if (!isDbError(e)) return e instanceof Error ? e : new Error(String(e));
  return e.kind === 'taken' ? new DatabaseTaken(e.message) : new Error(e.message);
}

/** How a command is sent: Tauri's invoke in the app; a stand-in in the tests. */
export type Send = (command: string, args: Record<string, unknown>) => Promise<unknown>;

/**
 * The app's database, opened by its first read: a folder that can't be used, or a file that is taken, says so here.
 * `send` is a parameter, not a module mock, because the test files of a Vitest worker share their modules
 * (`isolate: false`): a file that loaded this module first would keep the real invoke for every file after it.
 */
export async function nativeDriver(send: Send = invoke): Promise<SqlDriver> {
  const call = async <T>(command: 'db_query' | 'db_batch', args: Record<string, unknown>): Promise<T> => {
    try {
      return (await send(command, args)) as T;
    } catch (e) {
      throw failure(e);
    }
  };
  const driver: SqlDriver = {
    query: (sql, params = []) => call('db_query', { sql, params }),
    batch: async (statements) => {
      await call('db_batch', { statements });
    },
    // The app closes the file when it ends.
    close: async () => {},
  };
  await driver.query('SELECT 1');
  return driver;
}
