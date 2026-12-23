// The import (step 4.6): a JSON export (export.ts) written into this database in one transaction. It never mixes two
// logs: it fills an empty database, or replaces the demo once the person has said yes, and refuses a database that
// holds their own data. The whole file is checked before anything is written: what it is, its schema version, every
// table and column against the schema (a file's own names never reach SQL), each value's type, whose rows they are,
// and the data model's rules (checkRows), as the app's own writes keep them. Its messages are in English, like the
// Repository's.
import type { Row, SqlDriver, SqlValue, Statement } from '../db/driver';
import { checkRows } from '../model/check';
import { createStatements, readInfo } from '../model/database';
import { isUuid, newId } from '../model/ids';
import { COLUMNS, SCHEMA_VERSION, TABLES, TABLE_NAMES, insert } from '../model/schema';
import type { DatabaseInfoRow, Instant, Origin, TableName } from '../model/types';
import { EXPORTED, FORMAT, type Backup } from './export';

/** The import was refused, and nothing was written. */
export class ImportRefused extends Error {}

/**
 * What an import would do here: fill an empty database or a new one (the welcome screen's), replace the demo (after a
 * yes), or refuse ('user').
 */
export type ImportTarget = 'empty' | Origin;

const damaged = (why: string) => new ImportRefused(`This file is a damaged Life Stats export: ${why}.`);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCell = (v: unknown): v is SqlValue =>
  v === null || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

/** The database_info row an import writes: the file's origin and profile, this device's id and first day. */
function infoFor(backup: Pick<Backup, 'origin' | 'profile_id'>, old: DatabaseInfoRow | null, now: Instant) {
  const info: DatabaseInfoRow = {
    id: 'database',
    schema_version: SCHEMA_VERSION,
    origin: backup.origin,
    profile_id: backup.profile_id,
    device_id: old?.device_id ?? newId(),
    created_at: old?.created_at ?? now,
    updated_at: now,
  };
  return info;
}

/** A file's text as an export this app can import; otherwise ImportRefused, saying why. */
export function readBackup(text: string): Backup {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new ImportRefused("This file isn't a Life Stats export: it isn't JSON.");
  }
  if (!isObject(doc) || doc.format !== FORMAT) throw new ImportRefused("This file isn't a Life Stats export.");
  if (doc.schema_version !== SCHEMA_VERSION) {
    throw new ImportRefused(
      `This export has schema version ${String(doc.schema_version)}, and this app reads version ${SCHEMA_VERSION}.`,
    );
  }
  const { origin, profile_id: profileId, tables } = doc;
  if (origin !== 'demo' && origin !== 'user') throw damaged("it doesn't say whether it holds the demo or a log");
  if (typeof profileId !== 'string' || !isUuid(profileId)) throw damaged('its profile id is not a UUID');
  if (typeof doc.exported_at !== 'string') throw damaged('it has no export time');
  if (!isObject(tables)) throw damaged('it has no tables');
  for (const name of Object.keys(tables)) {
    if (!(EXPORTED as string[]).includes(name)) throw damaged(`it has a table this app doesn't know, ${name}`);
  }

  const rows = new Map<TableName, Row[]>();
  for (const table of EXPORTED) {
    const list = tables[table];
    if (!Array.isArray(list)) throw damaged(`the table ${table} is missing`);
    const columns = COLUMNS[table];
    for (const row of list as unknown[]) {
      const fits =
        isObject(row) && Object.keys(row).length === columns.length && columns.every((c) => Object.hasOwn(row, c));
      if (!fits) throw damaged(`a row of ${table} doesn't have the table's columns`);
      if (!columns.every((c) => isCell(row[c])))
        throw damaged(`a row of ${table} holds something other than text or a number`);
      if (TABLES[table].scope === 'synced' && row.user_id !== profileId) {
        throw damaged(`a row of ${table} belongs to another profile`);
      }
    }
    rows.set(table, list as Row[]);
  }
  rows.set('database_info', [infoFor({ origin, profile_id: profileId }, null, new Date().toISOString()) as never]);
  const problems = checkRows(rows);
  if (problems.length) {
    const [first] = problems;
    throw damaged(
      `${problems.length === 1 ? 'one row breaks' : `${problems.length} rows break`} the data model's rules, ` +
        `the first in ${first!.table}: ${first!.problem}`,
    );
  }
  return doc as unknown as Backup;
}

/** What importing here would do (see ImportTarget). */
export async function importTarget(db: SqlDriver): Promise<ImportTarget> {
  return (await readInfo(db))?.origin ?? 'empty';
}

/**
 * Write `backup` into `db`, in one transaction: into an empty database, or in place of the demo when `replaceDemo`
 * says the person agreed. A database with their own data is refused, and so is the demo without that yes.
 */
export async function importBackup(
  db: SqlDriver,
  backup: Backup,
  { replaceDemo }: { replaceDemo: boolean },
  now: Instant = new Date().toISOString(),
): Promise<void> {
  const old = await readInfo(db);
  if (old?.origin === 'user') {
    throw new ImportRefused('This app already holds your own log, and an import never overwrites it.');
  }
  if (old?.origin === 'demo' && !replaceDemo) {
    throw new ImportRefused('This app holds the demo, and replacing it needs a yes first.');
  }
  if (old && old.schema_version !== SCHEMA_VERSION) {
    throw new ImportRefused(`This database has schema version ${old.schema_version}: start with an empty one.`);
  }
  const info = infoFor(backup, old, now);
  const statements: Statement[] = old
    ? [...TABLE_NAMES.map((table) => ({ sql: `DELETE FROM ${table}` })), insert('database_info', info)]
    : createStatements(info);
  for (const table of EXPORTED) {
    const columns = COLUMNS[table];
    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
    for (const row of backup.tables[table] as unknown as Row[]) {
      statements.push({ sql, params: columns.map((c) => row[c] ?? null) });
    }
  }
  await db.batch(statements);
}
