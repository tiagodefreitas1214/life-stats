// A fresh database of the new data model (ADR 0013) for a test: SQLite WASM in memory, the current schema made, its
// profile id read back, and row builders stamped with that id and a fixed time.
import type { SqlDriver, Statement } from '../db/driver';
import { memoryDriver } from '../db/memory';
import { openDatabase } from '../model/database';
import { makeRows } from '../model/rows';
import { insert } from '../model/schema';
import type { DatabaseInfoRow, Rows, TableName } from '../model/types';

export const NOW = '2026-12-19T20:30:00.000Z';

export interface TestModel {
  db: SqlDriver;
  info: DatabaseInfoRow;
  rows: ReturnType<typeof makeRows>;
  /** Writes rows in one transaction, each as [table, row]. */
  write(...rows: { [K in TableName]: [K, Rows[K]] }[TableName][]): Promise<void>;
  run(...statements: Statement[]): Promise<void>;
}

export async function testModel(): Promise<TestModel> {
  const db = await memoryDriver();
  const info = await openDatabase(db, 'user');
  return {
    db,
    info,
    rows: makeRows(info.profile_id, NOW),
    write: (...rows) => db.batch(rows.map(([table, row]) => insert(table, row as never))),
    run: (...statements) => db.batch(statements),
  };
}
