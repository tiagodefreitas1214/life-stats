// The export of the whole database (step 4.6): every row of every table, deleted ones included, with the schema
// version, the origin and the profile id, as one JSON file that import.ts reads back exactly. The origin travels, so
// an export of the demo imports as the demo again. Nothing is encrypted: the page says so where it offers the file.
import type { SqlDriver } from '../db/driver';
import { readInfo } from '../model/database';
import { TABLE_NAMES } from '../model/schema';
import type { Instant, Origin, Rows, TableName } from '../model/types';

/** What the file says it is, so the import can tell it from any other JSON. */
export const FORMAT = 'life-stats';

/**
 * Every table but database_info, which describes this database on this device: its origin and profile id travel in
 * the file's header, and the device id stays with the device.
 */
export type ExportedTable = Exclude<TableName, 'database_info'>;
export const EXPORTED = TABLE_NAMES.filter((t): t is ExportedTable => t !== 'database_info');

export interface Backup {
  format: typeof FORMAT;
  schema_version: number;
  origin: Origin;
  /** The local profile id: every synced row's user_id (ADR 0013). */
  profile_id: string;
  exported_at: Instant;
  tables: { [K in ExportedTable]: Rows[K][] };
}

/** Everything in the database, read now. */
export async function exportBackup(db: SqlDriver, now = new Date()): Promise<Backup> {
  const info = await readInfo(db);
  if (!info) throw new Error('There is nothing to export: this database is empty.');
  const tables: Partial<Record<ExportedTable, unknown[]>> = {};
  // In the order the rows were written, which the import keeps: an export of an import is the same file.
  for (const table of EXPORTED) tables[table] = await db.query(`SELECT * FROM ${table} ORDER BY rowid`);
  return {
    format: FORMAT,
    schema_version: info.schema_version,
    origin: info.origin,
    profile_id: info.profile_id,
    exported_at: now.toISOString(),
    tables: tables as Backup['tables'],
  };
}

/**
 * Everything in a database of another schema version, as one file: every table it has, whatever they are, with every
 * row and its version number. It is a copy to keep, made without understanding it: this version refuses to import it, as
 * it refuses any export of another version.
 */
export async function copyOfOther(db: SqlDriver, now = new Date()): Promise<string> {
  const info = await readInfo(db);
  if (!info) throw new Error('There is nothing to copy: this database is empty.');
  const names = await db.query<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  const tables: Record<string, unknown[]> = {};
  for (const { name } of names) tables[name] = await db.query(`SELECT * FROM "${name}"`);
  const { schema_version, origin, profile_id } = info;
  return fileText({ format: FORMAT, schema_version, origin, profile_id, exported_at: now.toISOString() }, tables);
}

/** The file's text of an export. */
export function backupJson({ tables, ...header }: Backup): string {
  return fileText(header, Object.fromEntries(EXPORTED.map((table) => [table, tables[table]])));
}

/** The header, then each table with one row a line, so a person or a diff can read it. */
function fileText(header: Record<string, unknown>, tables: Record<string, readonly unknown[]>): string {
  const fields = Object.entries(header).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
  const lists = Object.entries(tables).map(([table, all]) => {
    const rows = all.map((row) => '      ' + JSON.stringify(row));
    return `    ${JSON.stringify(table)}: [` + (rows.length ? '\n' + rows.join(',\n') + '\n    ]' : ']');
  });
  return ['{', ...fields, '  "tables": {', lists.join(',\n'), '  }', '}', ''].join('\n');
}
