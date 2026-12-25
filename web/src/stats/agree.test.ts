// The card and the chart say the same of a goal: on the demo, over all time, every metric whose goal is judged by
// the day, the week or the month gives the same two numbers on its card ("goal met in 15 of 22 weeks") as its chart does
// place by place, read one at a time: 15 weeks with the goal's sign, of the 22 that are over, undecided ones too.
import { expect, test } from 'vitest';
import { DEFS, dataStartDay, setDefinitions, setLog } from '../data';
import { memoryDriver } from '../db/memory';
import { fillDemo } from '../demo';
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { judgedOver } from '../metrics/goals';
import { LocalRepository } from '../repository/local';
import { SETTING_OPTIONS } from '../settings/options';
import { goalSummary, shownOf } from '../stats';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import { between } from './fixtures';
import { placeRead } from './read';
import { mainSeries } from './series';

const TODAY = '2026-12-22'; // a Tuesday: a week and a month still running

/** "15 of 22", from the card's words; null when they say nothing of the goal. */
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
    const compared: string[] = [];
    for (const def of DEFS!.metrics) {
      const goal = goalOn(def, TODAY);
      const s = shownOf(def, TODAY);
      if (!s || !goal || goal.direction === 'none' || goal.every_days !== null) continue;
      const period = judgedOver(goal);
      if (period === 'year') continue;
      const chart = mainSeries(between(from, TODAY), [s], period)!;
      expect(chart.gran).toBe(period);
      // The days of a yes or no asked for each day are said once: "19 of 21 days".
      const text = goalSummary(s, from, TODAY)!.text;
      const card = numbers(text, /goal met (?:in|on) (\d+) of (\d+)/i) ?? numbers(text, /^(\d+) of (\d+) days/);
      const places = chart.kind === 'amounts' ? chart.amounts!.capsules : chart.list[0]!.buckets;
      const read = places.map((_, i) => placeRead(chart, i).metrics[0]!);
      const undecided = (l: { text: string }) => l.text === t('series.undecided');
      const over = read.filter((r) => (r.mark ? !r.mark.open : r.lines.some(undecided)));
      const met = (r: (typeof read)[number]) => r.mark?.status === 'ok' || r.mark?.status === 'good';
      const said = over.filter(met).length + ' of ' + over.length;
      expect([def.metric.name, said]).toEqual([def.metric.name, card]);
      compared.push(def.metric.name);
    }
    // Every kind of goal the demo has: averages, totals, days a week or a month, daily marks and limits.
    expect(compared).toEqual(
      expect.arrayContaining(['Sleep', 'Water', 'Energy', 'Phone screen time', 'Diet', 'Coffee']),
    );
    expect(compared.length).toBeGreaterThanOrEqual(12);
  },
);
