// Opening the page's database at start (step 5.13b): a database with nothing in it yet is made empty and marked 'new',
// and the page opens on the welcome screen; the demo fills it only when the address asks (?demo-days=150, for the
// end-to-end and speed tests). A database already made is opened as it is and never filled, but the demo when the
// address asks for another one (other days, other metrics): then it is filled again. One made for another schema version
// is rebuilt when it is the demo (as the new demo) or new (empty again), and refused, untouched, when it holds the
// user's data (ADR 0015: no migrations before 0.7.0).
//
// Below the Repository, on the driver, as the import is (the plan round's question 2): the welcome's "Open the demo"
// (startDemo, only on a 'new' database) and the demo's "Start my own" (startOwn, only on the demo), each one
// transaction, after which the page reloads. Neither can touch a database of the user's: the check is here. A database
// of the user's made for another version gives way only to "Start from zero" (startAgain), which refuses one this
// version can read; the page asks twice first (shell/OtherVersion.tsx).
import type { Row, SqlDriver, Statement } from '../db/driver';
import { DEMO_DAYS, demoDatabase, demoStatements } from '../demo';
import { METRICS } from '../demo/metrics';
import { newDatabaseStatements, newInfo, readInfo } from '../model/database';
import { addDays, DAY_START, dayOf } from '../model/day';
import { makeRows } from '../model/rows';
import { insert, SCHEMA_VERSION } from '../model/schema';
import type { DatabaseInfoRow, Origin } from '../model/types';
import { settingRow } from '../model/settings';
import { SETTING_OPTIONS } from '../settings/options';
import { LocalRepository } from './local';
import { beginDay } from './newDay';
import type { Settings } from './types';

const MAX_DEMO_DAYS = 3650;
const MAX_DEMO_METRICS = 200;
const MAX_DEMO_GOALS = 200;

/** What the address asks of the demo: how many days, and for the speed tests, how many metrics and year goals. */
export interface DemoAsk {
  days: number;
  metrics?: number;
  /** Read only as a demo is made: one that is there is never made again for this alone. */
  goals?: number;
}

const whole = (value: string | null, max: number): number | null => {
  const n = Number(value);
  return value !== null && Number.isInteger(n) && n > 0 && n <= max ? n : null;
};

/**
 * The demo the address asks for (`?demo-days=1825`, and `&demo-metrics=200&demo-goals=200` for the speed tests), or null
 * when it asks for none: then an empty database opens on the welcome screen. A number out of range is the usual one.
 */
export function demoIn(search: string): DemoAsk | null {
  const params = new URLSearchParams(search);
  if (!params.has('demo-days')) return null;
  const metrics = whole(params.get('demo-metrics'), MAX_DEMO_METRICS);
  const goals = whole(params.get('demo-goals'), MAX_DEMO_GOALS);
  const days = whole(params.get('demo-days'), MAX_DEMO_DAYS) ?? DEMO_DAYS;
  return { days, ...(metrics ? { metrics } : {}), ...(goals ? { goals } : {}) };
}

/** A database's start was refused: the welcome's demo on a database in use, or "Start my own" on one not the demo. */
export class StartRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StartRefused';
  }
}

export async function openLocal(
  db: SqlDriver,
  demo: DemoAsk | null = null,
  now = new Date(),
): Promise<LocalRepository> {
  const info = await readInfo(db);
  const options = {
    today: dayOf(now, DAY_START),
    days: demo?.days ?? DEMO_DAYS,
    metrics: demo?.metrics,
    goals: demo?.goals,
  };
  if (!info && demo) await db.batch(demoStatements(options));
  else if (info && info.schema_version !== SCHEMA_VERSION && info.origin === 'demo')
    await db.batch([...(await dropping(db)), ...demoStatements(options)]);
  else if (info && info.schema_version !== SCHEMA_VERSION && info.origin === 'new')
    await db.batch([...(await dropping(db)), ...newDatabaseStatements(newInfo('new'))]);
  else if (demo && info?.origin === 'demo' && (await isAnotherDemo(db, info, demo))) {
    const fresh = demoDatabase(options);
    await db.batch([...(await dropping(db)), ...fresh.statements, ...(await kept(db, fresh.info, now.toISOString()))]);
  }
  // The user's database of another version is refused here, before anything is read or written (OtherSchema).
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS, originIfNew: 'new' });
  await beginDay(repo, now);
  return repo;
}

/**
 * Whether the address asks for another demo than the one the database holds. That one's days run from the evening its
 * "Other" was made (it can't be deleted) to its last evening, and its metrics are the ones made that first evening. A
 * deleted metric is erased a week later, so the count can be short by as many as were erased: any number in between is
 * the same demo, since one the user has been changing must never be filled again by mistake.
 */
async function isAnotherDemo(db: SqlDriver, info: DatabaseInfoRow, ask: DemoAsk): Promise<boolean> {
  const [made] = await db.query<{ first: string; metrics: number; erased: number }>(
    `SELECT c.created_at AS first,
       (SELECT COUNT(*) FROM metrics m WHERE m.created_at = c.created_at) AS metrics,
       (SELECT COUNT(*) FROM erase_requests e WHERE e.target = 'metric' AND e.done_at IS NOT NULL) AS erased
     FROM categories c WHERE c.key = 'other'`,
  );
  if (!made) return false;
  const first = addDays(info.created_at.slice(0, 10), 1 - ask.days);
  const metrics = ask.metrics ?? METRICS.length;
  return made.first.slice(0, 10) !== first || metrics < made.metrics || metrics > made.metrics + made.erased;
}

/** Every table (and view, should another version have one) dropped, in the transaction that writes the new one. */
async function dropping(db: SqlDriver): Promise<Statement[]> {
  const held = await db.query<{ type: string; name: string }>(
    "SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'",
  );
  return held.map((t) => ({ sql: `DROP ${t.type.toUpperCase()} "${t.name}"` }));
}

/**
 * What a new start keeps of the database it replaces: this device's look (device_settings, as they are) and the
 * language, chosen on the welcome screen or in the demo, under the new profile. Nothing else of the old one.
 */
async function kept(db: SqlDriver, info: DatabaseInfoRow, now: string): Promise<Statement[]> {
  // Not the Log's list: it names a list of the database that goes.
  const device = await db.query<Row>("SELECT * FROM device_settings WHERE key <> 'logList'");
  const [language] = await db.query<{ value: string }>(
    "SELECT value FROM user_settings WHERE key = 'language' AND deleted_at IS NULL",
  );
  return [
    ...device.map((row) => insert('device_settings', row as never)),
    ...(language
      ? [insert('user_settings', makeRows(info.profile_id, now).userSetting('language', JSON.parse(language.value)))]
      : []),
  ];
}

/** The welcome's "Open the demo": a 'new' database, and only that, becomes the demo, in one transaction. */
export async function startDemo(db: SqlDriver, now = new Date()): Promise<void> {
  const origin = await originOf(db);
  if (origin !== 'new')
    throw new StartRefused(`The demo opens only in an empty app, and this one holds ${said(origin)}.`);
  const { info, statements } = demoDatabase({ today: dayOf(now, DAY_START), days: DEMO_DAYS });
  await db.batch([...(await dropping(db)), ...statements, ...(await kept(db, info, now.toISOString()))]);
}

/**
 * The demo's "Start my own": the demo's database, with every change made in it, gives way to an empty one marked
 * 'new', with a new profile (the demo's rows were made under the demo's), in one transaction. Only on the demo.
 */
export async function startOwn(db: SqlDriver, now = new Date()): Promise<void> {
  const origin = await originOf(db);
  if (origin !== 'demo')
    throw new StartRefused(`Only the demo can be removed this way, and this app holds ${said(origin)}.`);
  const info = newInfo('new', now.toISOString());
  await db.batch([
    ...(await dropping(db)),
    ...newDatabaseStatements(info),
    ...(await kept(db, info, now.toISOString())),
  ]);
}

/**
 * "Start from zero", on a database made for another schema version: everything in it gives way to an empty one marked
 * 'new', in one transaction, which either finishes or changes nothing. `look` is what the page shows now, since the old
 * database's settings can't be read. Never on a database this version can read.
 */
export async function startAgain(db: SqlDriver, look: Settings, now = new Date()): Promise<void> {
  const old = await readInfo(db);
  if (!old || old.schema_version === SCHEMA_VERSION)
    throw new StartRefused('Only a database this version can’t read is emptied this way.');
  const info = newInfo('new', now.toISOString());
  const rows = makeRows(info.profile_id, now.toISOString());
  await db.batch([
    ...(await dropping(db)),
    ...newDatabaseStatements(info),
    ...Object.entries(look).map(([key, value]) => {
      const { table, row } = settingRow(rows, key, value);
      return insert(table, row as never);
    }),
  ]);
}

const originOf = async (db: SqlDriver): Promise<Origin | null> => (await readInfo(db))?.origin ?? null;
const said = (origin: Origin | null) =>
  origin === 'user'
    ? 'your own log'
    : origin === 'demo'
      ? 'the demo'
      : origin === 'new'
        ? 'nothing yet'
        : 'no database';
