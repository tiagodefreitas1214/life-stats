// The browser's database (ADR 0012): SQLite WASM in this worker, its file kept in the origin's private file system
// through the "opfs-sahpool" VFS, which needs no special headers. One database, opened once; the page talks to it
// through db/browser.ts with numbered messages, and each answer carries the number of the question it answers.
//
// One writer: before it opens the file, the worker takes a Web Lock and holds it for as long as it lives, so the lock
// goes when the file's handles go. A reload's new page waits a moment for the old one to let go; a second tab that
// still finds it taken is told so, instead of two pages writing one file.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { SqlValue, Statement } from './driver';
import { batch, query, type OoDb } from './sqlite-ops';

/** What the page asks. */
export type Ask =
  | { id: number; kind: 'open' }
  | { id: number; kind: 'query'; sql: string; params?: SqlValue[] }
  | { id: number; kind: 'batch'; statements: Statement[] }
  | { id: number; kind: 'close' };

/** What the worker answers: the rows of a query, or the error's message (and whether another page has the file). */
export type Answer = { id: number; rows?: unknown } | { id: number; error: string; taken?: boolean };

/** The file inside the VFS's own folder. */
const FILE = '/lifestats.sqlite';
const LOCK = 'life-stats-database';
/** How long a new page waits for the page before it to let go (a reload), before it says the file is taken. */
const LOCK_WAIT_MS = 4000;

let db: OoDb | null = null;

class Taken extends Error {}

/** Take the lock, waiting a moment for another page to let go of it, and keep it while this worker lives. */
function takeLock(): Promise<void> {
  return new Promise((resolve, reject) => {
    navigator.locks
      .request(LOCK, { signal: AbortSignal.timeout(LOCK_WAIT_MS) }, () => {
        resolve();
        return new Promise<void>(() => {});
      })
      .catch(() => reject(new Taken('Life Stats is already open in another tab or window.')));
  });
}

type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>;

/**
 * The pool's files. A reload's old worker can still hold them for a moment after its lock went, so a failure is
 * tried again a few times. preserveOnInitFailure: a failed start never empties the pool's files.
 */
async function installPool(sqlite3: Sqlite3) {
  for (let attempt = 0; ; attempt++) {
    try {
      const options = { name: 'life-stats', preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: attempt > 0 };
      return await sqlite3.installOpfsSAHPoolVfs(options as Parameters<Sqlite3['installOpfsSAHPoolVfs']>[0]);
    } catch (e) {
      if (attempt >= 10) throw e;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}

async function open(): Promise<void> {
  if (db) return;
  await takeLock();
  const pool = await installPool(await sqlite3InitModule());
  db = new pool.OpfsSAHPoolDb(FILE) as unknown as OoDb;
}

function opened(): OoDb {
  if (!db) throw new Error('The database is not open yet.');
  return db;
}

self.onmessage = async (e: MessageEvent<Ask>) => {
  const ask = e.data;
  try {
    let rows: unknown;
    if (ask.kind === 'open') await open();
    else if (ask.kind === 'query') rows = query(opened(), ask.sql, ask.params);
    else if (ask.kind === 'batch') batch(opened(), ask.statements);
    else {
      db?.close();
      db = null;
    }
    self.postMessage({ id: ask.id, rows } satisfies Answer);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    self.postMessage({ id: ask.id, error: message, taken: error instanceof Taken } satisfies Answer);
  }
};
