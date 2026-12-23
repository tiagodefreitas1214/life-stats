// Making and opening a database of the current schema version (ADR 0013, 0015, 0018). database_info is local to the
// device: it holds the schema version, whether the data is new, the demo's or the user's, and the local profile id that
// every synced row carries as user_id from the first write. That id is made once, here, and never changes. Every
// database made here starts with its profile's "Other" category; an import brings its own (backup/import.ts).
import type { SqlDriver, Statement } from '../db/driver';
import { newId } from './ids';
import { makeRows } from './rows';
import { SCHEMA_VERSION, insert, schemaStatements } from './schema';
import type { DatabaseInfoRow, Origin } from './types';

/** A new database's info: its origin, and a profile id and a device id made now, once. */
export function newInfo(origin: Origin, now = new Date().toISOString()): DatabaseInfoRow {
  return {
    id: 'database',
    schema_version: SCHEMA_VERSION,
    origin,
    profile_id: newId(),
    device_id: newId(),
    created_at: now,
    updated_at: now,
  };
}

/**
 * The statements that make an empty database: every table, then its database_info row. They are returned, not run,
 * so the caller can run them in the same transaction as the first rows (the demo marks itself 'demo' that way, in
 * one go with its data, whose rows carry info.profile_id). An import writes the file's rows after them, its "Other"
 * category included.
 */
export function createStatements(info: DatabaseInfoRow): Statement[] {
  return [...schemaStatements(), insert('database_info', info)];
}

/** A new database: its tables and info, and its profile's "Other" category. */
export function newDatabaseStatements(info: DatabaseInfoRow): Statement[] {
  return [...createStatements(info), insert('categories', makeRows(info.profile_id, info.created_at).otherCategory())];
}

/** This database's info, or null when it is empty (no tables yet). */
export async function readInfo(db: SqlDriver): Promise<DatabaseInfoRow | null> {
  const tables = await db.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'database_info'");
  if (!tables.length) return null;
  const [info] = await db.query<DatabaseInfoRow & Record<string, string | number>>(
    "SELECT * FROM database_info WHERE id = 'database'",
  );
  if (!info) throw new Error('This database has no database_info row, so it was not made by Life Stats.');
  return info;
}

/**
 * A database made for another schema version. There are no migrations before 0.7.0 (ADR 0015):
 * repository/start.ts rebuilds an older demo, and one that holds the user's own data is refused and left as it is.
 */
export class OtherSchema extends Error {
  constructor(readonly info: DatabaseInfoRow) {
    super(
      `This database has schema version ${info.schema_version}, and this app reads version ${SCHEMA_VERSION}. ` +
        (info.origin === 'user'
          ? 'It holds your own data, so nothing was changed. There are no migrations before 0.7.0: keep its folder ' +
            'somewhere safe, and start again with an empty database.'
          : 'There are no migrations before 0.7.0: start again with an empty database.'),
    );
    this.name = 'OtherSchema';
  }
}

/**
 * The database's info, making the database first if it is empty. A database of another schema version is refused
 * (OtherSchema) before anything is read or written.
 */
export async function openDatabase(db: SqlDriver, originIfNew: Origin): Promise<DatabaseInfoRow> {
  let info = await readInfo(db);
  if (!info) {
    await db.batch(newDatabaseStatements(newInfo(originIfNew)));
    info = await readInfo(db);
    if (!info) throw new Error('The new database lost its database_info row.');
  }
  if (info.schema_version !== SCHEMA_VERSION) throw new OtherSchema(info);
  return info;
}
