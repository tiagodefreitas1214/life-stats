// The driver's two operations on an open SQLite WASM database (its oo1 API), shared by the in-memory driver the tests
// use and, from step 4.3, the browser's OPFS worker. A batch prepares each distinct statement once and runs inside
// BEGIN IMMEDIATE … COMMIT, rolling back on the first error.
import type { Row, SqlValue, Statement } from './driver';

interface Prepared {
  bind(values: SqlValue[]): Prepared;
  stepReset(): Prepared;
  finalize(): void;
}

/** The part of SQLite WASM's oo1 database these operations use. */
export interface OoDb {
  exec(sql: string): void;
  prepare(sql: string): Prepared;
  selectObjects(sql: string, bind?: SqlValue[]): Row[];
  close(): void;
}

export function query(db: OoDb, sql: string, params: SqlValue[] = []): Row[] {
  return db.selectObjects(sql, params);
}

export function batch(db: OoDb, statements: Statement[]): void {
  const prepared = new Map<string, Prepared>();
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const s of statements) {
      let stmt = prepared.get(s.sql);
      if (!stmt) {
        stmt = db.prepare(s.sql);
        prepared.set(s.sql, stmt);
      }
      if (s.params?.length) stmt.bind(s.params);
      stmt.stepReset();
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    for (const stmt of prepared.values()) stmt.finalize();
  }
}
