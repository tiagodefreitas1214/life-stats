// Opening the page's database at start: a database with nothing in it yet is filled with the demo, marked 'demo' in
// the same transaction (until step 5.13's welcome replaces the fill); a database already made is opened as it is and
// never filled. One made for another schema version is rebuilt as the new demo when it is the demo, and refused,
// untouched, when it holds the user's data (ADR 0015: no migrations before 0.7.0). The demo's length can be chosen in
// the address (?demo-days=1825), for the speed tests.
import type { SqlDriver } from '../db/driver';
import { DEMO_DAYS, fillDemo, replaceDemo } from '../demo';
import { dayOf } from '../model/day';
import { readInfo } from '../model/database';
import { SCHEMA_VERSION } from '../model/schema';
import { SETTING_OPTIONS } from '../settings/options';
import { LocalRepository } from './local';

/** The demo's day start, so its last day is the one before today's. */
const DEMO_DAY_START = 4;
const MAX_DEMO_DAYS = 3650;

/** How many demo days the address asks for, or the usual number. */
export function demoDaysIn(search: string): number {
  const n = Number(new URLSearchParams(search).get('demo-days'));
  return Number.isInteger(n) && n > 0 && n <= MAX_DEMO_DAYS ? n : DEMO_DAYS;
}

export async function openLocal(db: SqlDriver, demoDays = DEMO_DAYS, now = new Date()): Promise<LocalRepository> {
  const info = await readInfo(db);
  const demo = { today: dayOf(now, DEMO_DAY_START), days: demoDays };
  if (!info) await fillDemo(db, demo);
  else if (info.schema_version !== SCHEMA_VERSION && info.origin === 'demo') await replaceDemo(db, demo);
  // The user's database of another version is refused here, before anything is read or written (OtherSchema).
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  await repo.eraseDue(now); // what has waited long enough goes, before anything reads it
  return repo;
}
