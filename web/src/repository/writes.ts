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

/** One planned row as SQL. */
export const statementOf = (w: AnyWrite): Statement =>
  'insert' in w ? insert(w.table, w.insert as never) : update(w.table, w.id, w.set as never);
