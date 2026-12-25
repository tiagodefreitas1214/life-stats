// A made-up database of the user's, as another version of the app might have left it: tables this version doesn't know,
// some with the names it uses, and its info with that version's number. For the screen that says what can be done with
// it (shell/OtherVersion.tsx), in the unit tests and, through the dev server, end to end (e2e/dev.spec.ts).
import type { SqlDriver, Statement } from '../db/driver';

/** What each of its tables holds. */
export const OTHER_ROWS = {
  metrics: [
    { id: 'a', kind: 'quit' },
    { id: 'b', kind: 'it\'s "quoted"\nand 🙂' },
  ],
  habits_of_then: Array.from({ length: 30 }, (_, i) => ({ day: i + 1, hours: i / 4, note: i % 7 ? null : 'más' })),
  'odd name': [{ n: 1 }],
};

/** Every statement that makes it, `origin` 'user' unless said. */
export function otherVersionStatements(version: number, origin = 'user'): Statement[] {
  const at = '2026-12-01T00:00:00.000Z';
  return [
    { sql: 'CREATE TABLE metrics (id TEXT NOT NULL PRIMARY KEY, kind TEXT NOT NULL)' },
    { sql: 'CREATE TABLE habits_of_then (day INTEGER, hours REAL, note TEXT)' },
    { sql: 'CREATE TABLE "odd name" (n INTEGER)' },
    { sql: 'CREATE VIEW logged AS SELECT day FROM habits_of_then' },
    {
      sql: `CREATE TABLE database_info (id TEXT NOT NULL PRIMARY KEY, schema_version INTEGER NOT NULL, origin TEXT NOT NULL,
            profile_id TEXT NOT NULL, device_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    },
    { sql: "INSERT INTO database_info VALUES ('database', ?, ?, 'p', 'd', ?, ?)", params: [version, origin, at, at] },
    ...Object.entries(OTHER_ROWS).flatMap(([table, rows]) =>
      rows.map((row) => ({
        sql: `INSERT INTO "${table}" VALUES (${Object.keys(row)
          .map(() => '?')
          .join(', ')})`,
        params: Object.values(row),
      })),
    ),
  ];
}

/** Everything a database holds, to compare before and after. */
export async function everythingIn(db: SqlDriver): Promise<unknown> {
  const made = await db.query<{ type: string; name: string }>(
    'SELECT type, name, sql FROM sqlite_master ORDER BY name',
  );
  const tables = made.filter((m) => m.type === 'table').map((m) => m.name);
  return [made, ...(await Promise.all(tables.map((name) => db.query(`SELECT * FROM "${name}"`))))];
}
