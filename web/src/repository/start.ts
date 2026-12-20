// Opening the page's database at start: a database with nothing in it yet is filled with the demo, marked 'demo' in
// the same transaction (until step 5.13's welcome replaces the fill); a database already made is opened as it is and
// never filled. The demo's length can be chosen in the address (?demo-days=1825), for the speed tests.
import type { SqlDriver } from '../db/driver';
import { DEMO_DAYS, fillDemo } from '../demo';
import { dayOf } from '../model/day';
import { readInfo } from '../model/database';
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
  if (!(await readInfo(db))) await fillDemo(db, { today: dayOf(now, DEMO_DAY_START), days: demoDays });
  return LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
}
