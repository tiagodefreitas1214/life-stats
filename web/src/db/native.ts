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

async function call<T>(command: 'db_query' | 'db_batch', args: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (e) {
    throw failure(e);
  }
}

/** The app's database, opened by its first read: a folder that can't be used, or a file that is taken, says so here. */
export async function nativeDriver(): Promise<SqlDriver> {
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
