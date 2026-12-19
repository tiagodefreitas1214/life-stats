// A database in memory on SQLite WASM: the same engine and version as the app's (ADR 0012), so the model's and the
// Repository's tests run on real SQLite in Node. Nothing is kept once it is closed.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { SqlDriver } from './driver';
import { batch, query, type OoDb } from './sqlite-ops';

let engine: ReturnType<typeof sqlite3InitModule> | undefined;

export async function memoryDriver(): Promise<SqlDriver> {
  engine ??= sqlite3InitModule();
  const sqlite3 = await engine;
  const db = new sqlite3.oo1.DB(':memory:') as unknown as OoDb;
  return {
    query: async (sql, params) => query(db, sql, params) as never,
    batch: async (statements) => batch(db, statements),
    close: async () => db.close(),
  };
}
