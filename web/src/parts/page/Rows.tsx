// Metrics' rows on the developers' page, each as the Log draws it from its own made-up days, opened and answered as
// there: one of each way to answer, all open, and the "extremes" profile, where names, units, words and numbers are at
// their longest. Nothing is stored.
import { useState } from 'react';
import { COLORS, colorVar } from '../../colors';
import { eachDay } from '../../metrics/calendar';
import { readDays, type DayLog } from '../../metrics/reading';
import type { Day, MetricGoalRow, MetricRow as Metric, MetricVersionRow } from '../../model/types';
import type { Answer } from '../../repository/types';
import { extremes, type Extreme } from '../../testing/extremes';
import { logOf, picked, TestMetric, typed } from '../../testing/metric';
import { logSource, rowLine } from '../../log/line';
import { MetricRow } from '../../log/MetricRow';
import { cardOf, shownOf } from '../../log/model';
import { quickValues } from '../../log/quick';

const [TODAY] = eachDay('2026-10-16', '2026-10-16') as [Day]; // a Friday
const FIRST: Day = '2026-10-01';

function Row({ x, i, open, onOpen }: { x: Extreme; i: number; open: boolean; onOpen: (open: boolean) => void }) {
  const [answer, setAnswer] = useState<Answer | undefined>(undefined);
  const { def } = x.m;
  const src = logSource(x.log, TODAY);
  const card = cardOf(def, TODAY, readDays(def, TODAY, TODAY, x.log, TODAY)[0]);
  if (!card) return null;
  return (
    <MetricRow
      card={card}
      shown={shownOf(card, answer === undefined ? {} : { [def.metric.id]: answer })}
      touched={answer !== undefined}
      line={rowLine(def, TODAY, answer, src)}
      open={open}
      onOpen={onOpen}
      onChange={setAnswer}
      quick={open ? quickValues(def, src.all(def), TODAY, TODAY) : undefined}
      color={colorVar(COLORS[i % COLORS.length]!)}
    />
  );
}

/** A metric begun on FIRST, with a value a day up to yesterday, from the last ones back, and today's if it has one. */
function usual(
  metric: Partial<Metric>,
  version: Partial<MetricVersionRow>,
  goal: Partial<MetricGoalRow> | null,
  values: readonly number[],
  today: number | null,
  levels: readonly string[] = [],
  hints: readonly string[] = [],
): Extreme {
  const m = new TestMetric(metric);
  const v = m.version(FIRST, { when_blank: 'blank', ...version });
  const named = levels.map((l, i) => m.level(l, { hint: hints[i] || null }));
  if (goal) m.goal(FIRST, goal);
  const log: Record<Day, DayLog> = {};
  const say = (n: number) => ({ value: named.length ? picked(v, named[n]!) : typed(v, n) });
  eachDay(FIRST, TODAY).forEach((day, at, days) => {
    const ago = days.length - 1 - at;
    const n = ago ? values[(ago - 1) % values.length]! : today;
    if (n !== null) log[day] = say(n);
  });
  return { m, log: logOf(log) };
}

const RATING = { type: 'scale', min: 0, max: 10, step: 0.25 } as const;
const HOURS = { unit: 'h', decimals: 1 } as const;
/** One of each way to answer, with the goals that draw something of their own in it. */
const OPEN: Extreme[] = [
  usual({ name: 'Mood', hint: 'How was the day?' }, RATING, { target: 7 }, [7, 5.5, 8], 6.25),
  usual({ name: 'Energy, not rated yet' }, RATING, { direction: 'between', target: 4, target_high: 6 }, [5], null),
  usual({ name: 'Stress, its goal at an end' }, RATING, { direction: 'at_most', target: 0 }, [2, 1], 3),
  usual(
    { name: 'Deep work', hint: 'Without interruptions', summary: 'total' },
    HOURS,
    { measure: 'total', period: 'week', target: 25, ideal: 30 },
    [4, 5, 3.5, 4, 5],
    4.5,
  ),
  usual({ name: 'Bedtime reading' }, { unit: 'min', decimals: 0 }, { direction: 'between', target: 20, target_high: 40 }, [30], 25), // prettier-ignore
  usual({ name: 'Screen time' }, { unit: 'h', time_format: 'hm' }, { direction: 'at_most', target: 2 }, [1.5, 2, 3], 2.75), // prettier-ignore
  usual({ name: 'Weight, without a goal' }, { unit: 'kg', decimals: 1 }, null, [72.4, 72.8, 73], null),
  usual({ name: 'Focus' }, { type: 'scale', min: 1, max: 5, step: 1 }, { target: 4 }, [3, 4], 4),
  usual({ name: 'Anger' }, { type: 'level' }, null, [0, 1], 1, ['None', 'Low', 'Moderate', 'High'], ['', 'It went away', 'A while, and I said something', 'Most of the day']), // prettier-ignore
  usual({ name: 'Noise' }, { type: 'level', when_blank: 'default' }, null, [0, 1], null, ['Quiet', 'Some', 'A lot']),
  usual({ name: 'Smoking', icon: 'cigarette' }, { type: 'bool', yes_label: 'I did', no_label: 'None' }, { direction: 'none', target: null }, [0], 0), // prettier-ignore
  usual({ name: 'Office or home' }, { type: 'bool', yes_label: 'Office', no_label: 'Home' }, null, [0, 1], 1),
  usual({ name: 'Made the bed' }, { type: 'bool', required: 1 }, { target: 1 }, [1, 1, 0], 1),
];

export function Rows() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <section className="group" aria-label="A metric's row: open">
        <h2>A metric&#39;s row: open</h2>
        <div className="surface rows">
          {OPEN.map((x, i) => (
            <Row key={i} x={x} i={i} open onOpen={() => {}} />
          ))}
        </div>
      </section>
      <section className="group" aria-label="A metric's row: extremes">
        <h2>A metric&#39;s row: extremes</h2>
        <div className="surface rows">
          {extremes(TODAY).map((x, i) => (
            <Row key={i} x={x} i={i} open={open === i} onOpen={(to) => setOpen(to ? i : null)} />
          ))}
        </div>
      </section>
    </>
  );
}
