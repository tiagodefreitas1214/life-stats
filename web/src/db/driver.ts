// The one interface every SQLite driver implements (ADR 0012): the native file under Tauri (step 4.5), SQLite WASM on
// OPFS in a browser (step 4.3), and SQLite WASM in memory for the tests (memory.ts). The Repository is built on it and
// never knows which driver it has.

/** What a column holds: text, a number, or null (PowerSync's client rules: no blobs, yes/no as 1/0, JSON as text). */
export type SqlValue = string | number | null;

/** One SQL statement with its parameters (`?` placeholders, in order). */
export interface Statement {
  sql: string;
  params?: SqlValue[];
}

export type Row = Record<string, SqlValue>;

export interface SqlDriver {
  /** A read, outside any transaction: the rows as objects, keyed by column name. */
  query<T extends Row = Row>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** Every statement in one transaction: committed whole, or (on the first error) rolled back whole. */
  batch(statements: Statement[]): Promise<void>;
  close(): Promise<void>;
}
