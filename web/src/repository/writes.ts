// The rows a plan writes, as both repositories carry them out: a new row whole, or some columns of a row already there.
import type { Statement } from '../db/driver';
import { insert, update } from '../model/schema';
import type { Rows, TableName } from '../model/types';

/** One row to write in one of the tables `K`. */
export type WriteTo<K extends TableName> = {
  [T in K]: { table: T; insert: Rows[T] } | { table: T; id: string; set: Partial<Rows[T]> };
}[K];

/** Any planned row, whichever plan it comes from. */
export type AnyWrite = { table: TableName; insert: object } | { table: TableName; id: string; set: object };

/** Planned rows written in lists of rows, by table: how a database in memory carries them out. */
export function applyTo(tables: Partial<Record<TableName, { id: string }[]>>, writes: readonly AnyWrite[]) {
  for (const w of structuredClone(writes)) {
    const list = tables[w.table];
    if (!list) throw new Error('no list holds the rows of ' + w.table);
    if ('insert' in w) list.push(w.insert as { id: string });
    else Object.assign(list.find((r) => r.id === w.id) ?? {}, w.set);
  }
}

/** One planned row as SQL. */
export const statementOf = (w: AnyWrite): Statement =>
  'insert' in w ? insert(w.table, w.insert as never) : update(w.table, w.id, w.set as never);
