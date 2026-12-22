// Every metric's records, pinned word for word: what rows.ts says for each metric of the demo's five years (made for
// a fixed day by demo/, read through LocalRepository and, until step 5.2d, the store's bridge to the old shape) and of
// the test config with every kind of metric, over all time and single years, with weeks starting on Monday and on
// Sunday. A metric is named by its label: the demo's keys are
// new ids each time. Written before metricRecords was split by kind (C.8b, #106), so
// a refactor can show it changed nothing. A change meant to alter the records updates the two files in
// __snapshots__/ on purpose: npx vitest run -u, then read their diff.
import { expect, test } from 'vitest';
import { CONFIG, setDefinitions, setLog, setWeekStart } from '../data';
import { memoryDriver } from '../db/memory';
import { fillDemo } from '../demo';
import { LocalRepository } from '../repository/local';
import type { Entry } from '../bridge';
import { SETTING_OPTIONS } from '../settings/options';
import { fakeToday } from '../testing/clock';
import { TEST_CONFIG } from '../testing/config';
import { seedStore } from '../testing/fixtures';
import type { Config, Values } from '../types';
import type { WeekStart } from '../util';
import { addDays } from '../util';
import { loggingRow, metricRows, rangeOf } from './rows';

/** The demo's last day: the records are pinned as they stand on it. */
const DEMO_TODAY = '2026-12-15';

/** Each scope's records, metric by metric, one line per record: "label | value | when". */
function recordsText(config: Config, scopes: [string, WeekStart][], today: string): string {
  const lines: string[] = [];
  for (const [scope, weekStart] of scopes) {
    setWeekStart(weekStart);
    const range = rangeOf(scope, config.startDate, today);
    lines.push(`== ${scope}, weeks from ${weekStart}`);
    const logging = loggingRow(range, config.requiredFrom);
    lines.push(logging ? [logging.label, logging.value, logging.when].join(' | ') : '(no logging row)');
    for (const m of config.metrics) {
      lines.push(`-- ${m.label}`);
      for (const r of metricRows(m, range)) lines.push([r.label, r.value, r.when].join(' | '));
    }
  }
  return lines.join('\n') + '\n';
}

// Five years of records in five scopes take seconds, and more when every test file runs at once: a minute, not 20 s.
test('the records of every metric in five years of the demo', { timeout: 60_000 }, async () => {
  fakeToday(DEMO_TODAY);
  const db = await memoryDriver();
  await fillDemo(db, { today: DEMO_TODAY, days: 1825 });
  const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
  seedStore({ repository: repo });
  setDefinitions(await repo.getDefinitions());
  setLog(await repo.getLog());
  const text = recordsText(
    CONFIG!,
    [
      ['all', 'monday'],
      ['all', 'sunday'],
      ['2021', 'monday'], // only its last two weeks
      ['2024', 'monday'], // a whole past year, with 29 February
      ['2026', 'monday'], // this year, up to today
    ],
    DEMO_TODAY,
  );
  await expect(text).toMatchFileSnapshot('./__snapshots__/demo-five-years.txt');
});

/** The test config, with the two kinds it doesn't have: a yes/no counted plainly, and nights over a threshold. */
const KINDS: Config = {
  ...TEST_CONFIG,
  startDate: '2025-06-01',
  metrics: [
    ...TEST_CONFIG.metrics,
    { key: 'nap', label: 'Nap', type: 'bool', stat: 'count', plainCount: true, category: 'body' },
    {
      key: 'deep',
      label: 'Deep sleep',
      type: 'number',
      unit: 'h',
      min: 0,
      max: 12,
      step: 0.5,
      stat: 'countAtLeast',
      threshold: 2,
      goal: { floor: 3, per: 'week' },
      category: 'body',
    },
  ],
};

/** The same made-up numbers between 0 and 1 on every run (Park–Miller: exact in JavaScript numbers). */
function madeUp(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** A year and a half of made-up days for KINDS: some days not logged, some values left blank, Screen time later. */
function kindsLog(): Entry[] {
  const next = madeUp(7);
  const step = (lo: number, hi: number, by: number) => lo + Math.round((next() * (hi - lo)) / by) * by;
  const entries: Entry[] = [];
  for (let day = '2025-06-01'; day <= '2026-12-06'; day = addDays(day, 1)) {
    if (next() < 0.05) continue; // a day not logged at all
    const values: Values = {
      sleep: next() < 0.04 ? null : step(5, 9.5, 0.5),
      gym: next() < 0.4,
      coffee: step(0, 5, 1),
      happy: step(3, 10, 0.25),
      energy: step(1, 10, 1),
      anger: next() < 0.85 ? 0 : step(1, 3, 1),
      read: next() < 0.5,
      nap: next() < 0.3,
      deep: step(0, 4, 0.5),
    };
    if (day >= '2026-03-01') values.screen = step(1, 7, 0.25); // tracked from March 2026
    entries.push({ day, values });
  }
  return entries;
}

test('the records of every kind of metric in the test config', async () => {
  const today = '2026-12-07'; // a Monday, not logged yet
  fakeToday(today);
  seedStore({ config: KINDS, entries: kindsLog() });
  const text = recordsText(
    KINDS,
    [
      ['all', 'monday'],
      ['all', 'sunday'],
      ['2025', 'monday'],
      ['2026', 'monday'],
    ],
    today,
  );
  await expect(text).toMatchFileSnapshot('./__snapshots__/test-config.txt');
});
