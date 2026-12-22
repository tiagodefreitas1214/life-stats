// The card and the chart say the same of a goal: on the demo, over all time, every metric whose goal is judged by
// the day, the week or the month gives the same two numbers on its card ("Goal met in 15 of 22 weeks") and on its
// chart grouped by that period ("15 of 22 weeks at the goal or better"), with weeks from Monday and from Sunday.
import { expect, test } from 'vitest';
import { DEFS, dataStartDay, setDefinitions, setLog, setWeekStart } from '../data';
import { memoryDriver } from '../db/memory';
import { fillDemo } from '../demo';
import { goalOn } from '../metrics/defs';
import { judgedOver } from '../metrics/goals';
import { LocalRepository } from '../repository/local';
import { SETTING_OPTIONS } from '../settings/options';
import { goalSummary, shownOf } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import { overTime, seriesSummary } from './series';

const TODAY = '2026-12-22'; // a Tuesday: a week and a month still running

/** "15 of 22", from the card's words or the chart's sentence; null when it says nothing of the goal. */
const numbers = (text: string, after: RegExp): string | null => text.match(after)?.slice(1, 3).join(' of ') ?? null;

test(
  'on the demo, the card and the chart give the same two numbers in the goal’s own period',
  { timeout: 60_000 },
  async () => {
    fakeToday(TODAY);
    const db = await memoryDriver();
    await fillDemo(db, { today: TODAY, days: 150 });
    const repo = await LocalRepository.open(db, { settingOptions: SETTING_OPTIONS });
    seedStore({ repository: repo });
    setDefinitions(await repo.getDefinitions());
    setLog(await repo.getLog());
    const from = dataStartDay()!;
    for (const weekStart of ['monday', 'sunday'] as const) {
      setWeekStart(weekStart);
      const compared: string[] = [];
      for (const def of DEFS!.metrics) {
        const goal = goalOn(def, TODAY);
        const s = shownOf(def, TODAY);
        if (!s || !goal || goal.direction === 'none' || goal.every_days !== null) continue;
        const period = judgedOver(goal);
        if (period === 'year') continue;
        const chart = overTime(from, TODAY, [s], period)!;
        if (chart.gran !== period) {
          expect(s.summary).toBe('yes'); // a yes/no is never charted day by day
          continue;
        }
        const card = numbers(goalSummary(s, from, TODAY)!.text, /Goal met (?:in|on) (\d+) of (\d+)/);
        const said = numbers(seriesSummary(chart.list[0]!, chart.gran), /(\d+) of (\d+) \w+ at the goal or better/);
        expect([def.metric.name, weekStart, said]).toEqual([def.metric.name, weekStart, card]);
        compared.push(def.metric.name);
      }
      // Every kind of goal the demo has: averages, totals, days a week or a month, daily marks and limits.
      expect(compared).toEqual(
        expect.arrayContaining(['Sleep', 'Water', 'Energy', 'Phone screen time', 'Diet', 'Coffee']),
      );
      expect(compared.length).toBeGreaterThanOrEqual(12);
    }
  },
);
