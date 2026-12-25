// The goal ring on the developers' page: every state, every kind of goal and the small drawings, worked out by the real
// calculation from made-up days of one week, and the "extremes" profile, where the numbers and the names are at their
// longest. The icon's colour goes round the eight a category can have.
import type { CSSProperties, ReactNode } from 'react';
import { GoalRing, RingStatus, SmallDrawing } from '../../components/Ring';
import { COLORS, colorVar } from '../../colors';
import { eachDay } from '../../metrics/calendar';
import { lastDaysOf } from '../../metrics/lastDays';
import { readDays, type DayLog } from '../../metrics/reading';
import { ringOf } from '../../metrics/ring';
import { judgeSlips } from '../../metrics/slips';
import type { Day, MetricGoalRow, MetricRow, MetricVersionRow } from '../../model/types';
import { extremes } from '../../testing/extremes';
import { logOf, picked, TestMetric, typed } from '../../testing/metric';

const [MON, , WED, THU, FRI, , SUN] = eachDay('2026-10-12', '2026-10-18') as Day[];
const START = '2026-08-03';

interface Example {
  name: string;
  m: TestMetric;
  log: ReadonlyMap<Day, DayLog>;
  day: Day;
}

/** One metric with a value on each day of that week, up to `day`, as if it were today. */
function week(
  name: string,
  icon: string | null,
  version: Partial<MetricVersionRow>,
  goal: Partial<MetricGoalRow> | null,
  values: (number | null)[],
  {
    day = FRI!,
    from = START,
    before = [],
    ...metric
  }: { day?: Day; from?: Day; before?: [Day, number][] } & Partial<MetricRow> = {},
): Example {
  const m = new TestMetric({ name, icon, ...metric });
  const v = m.version(from, version);
  const levels = version.type === 'level' ? ['Bad', 'OK', 'Good'].map((l) => m.level(l)) : [];
  if (goal) m.goal(from, goal);
  const entries = eachDay(MON!, day).flatMap((d, i) => {
    const n = values[i] ?? null;
    return n === null ? [] : [[d, levels.length ? picked(v, levels[n]!) : typed(v, n)] as const];
  });
  const earlier = before.map(([d, n]) => [d, typed(v, n)] as const);
  return { name, m, day, log: logOf(Object.fromEntries([...earlier, ...entries])) };
}

const HOURS = { unit: 'h', decimals: 1 };
const STUDY: Partial<MetricGoalRow> = { measure: 'total', period: 'week', target: 5, ideal: 8 };
const YES: Partial<MetricVersionRow> = { type: 'bool' };
const days = (n: number, ideal?: number): Partial<MetricGoalRow> => ({
  target: 1,
  days_count: n,
  days_limit: 'at_least',
  period: 'week',
  ideal,
});

const STATES: Example[] = [
  week('Going well', 'book-open', HOURS, STUDY, [1, null, null, null, 2]),
  week('Behind', 'book-open', HOURS, STUDY, [1, null, null], { day: WED }),
  week('Far behind', 'book-open', HOURS, STUDY, [1, null, null, null], { day: THU }),
  week('Goal met', 'book-open', HOURS, STUDY, [1, 2, 1, 2]),
  week('Ideal', 'book-open', HOURS, STUDY, [1, 2, 1, 2, 2]),
  week('Not reached', 'dumbbell', YES, days(4), [1, null, null, null, null, null, null], { day: SUN }),
  week('A first week', 'dumbbell', YES, days(3), [null, null, null, null, 1], { from: FRI }),
];

const KINDS: Example[] = [
  week('Every day', 'person-cycling', HOURS, { target: 1, ideal: 2 }, [1, 2, 0.5, null, 0.6]),
  week('Set weekdays', 'pencil', YES, { target: 1, weekdays: 21 }, [1, null, 1, null, null]),
  week('A limit', 'coffee', { unit: 'cups', decimals: 0 }, { direction: 'at_most', measure: 'total', period: 'week', target: 14 }, [2, 2, 3, 0, 1]), // prettier-ignore
  week('Past a limit', 'coffee', { unit: 'cups', decimals: 0 }, { direction: 'at_most', measure: 'total', period: 'week', target: 5 }, [2, 2, 3]), // prettier-ignore
  week('Stay between', 'weight', { unit: 'kg' }, { direction: 'between', target: 70, target_high: 75 }, [71]),
  week('Outside it', 'weight', { unit: 'kg' }, { direction: 'between', target: 70, target_high: 75 }, [77]),
  week('None at all', 'cigarette', YES, { direction: 'none' }, [1]),
  week('Every 10 days', 'bed', YES, { target: 1, every_days: 10 }, [1]),
  week('Every 2 days, late', 'bed', YES, { target: 1, every_days: 2 }, [1]),
  week('Not done yet', 'bed', YES, { target: 1, every_days: 7 }, []),
];

const DRAWINGS: Example[] = [
  week('Rating', 'face-slightly-smiling', { type: 'scale', min: 0, max: 10 }, null, [4, 6, 5, 8, 7]),
  week('A calm week, a day missing', 'cloud', { type: 'scale', min: 0, max: 10 }, null, [5.5, 6, 5, null, 5.75], {
    before: [
      ['2026-09-01', 1],
      ['2026-09-20', 9],
    ],
  }),
  week('Amount summed', 'footprints', { unit: 'km' }, null, [5, null, 12, 3, 8], { summary: 'total' }),
  week('Yes or no', 'phone', YES, null, [1, null, 1, 1, null]),
  week('Levels', 'moon', { type: 'level' }, null, [0, 2, 1, 2, 2]),
  week('One day', 'moon', HOURS, null, [null, null, null, null, 7]),
  week('No day yet', 'moon', HOURS, null, [null, null, null, null, null]),
  week('No icon', null, HOURS, null, [7, 8, 6, 7, 9]),
];

/** The drawing of a metric in its place: its goal's ring, or its last days. */
export function InPlace({ m, log, day, color }: Omit<Example, 'name'> & { color: number }): ReactNode {
  const def = m.def;
  const readings = readDays(def, m.versions[0]!.valid_from, day, log, day);
  const ring = ringOf(def, day, day, { readings, slips: judgeSlips(def, readings, day).slips });
  const style = { '--cat': colorVar(COLORS[color % COLORS.length]!) } as CSSProperties;
  return (
    <span className="ring-shown" style={style}>
      {ring ? (
        <GoalRing ring={ring} icon={def.metric.icon} />
      ) : (
        <SmallDrawing days={lastDaysOf(def, day, readings)} icon={def.metric.icon} />
      )}
      {ring ? <RingStatus ring={ring} /> : null}
    </span>
  );
}

const Shown = ({ all }: { all: Example[] }) => (
  <div className="states on-card">
    {all.map((e, i) => (
      <div key={e.name} className="state">
        <InPlace {...e} color={i} />
        <span className="statename">{e.name}</span>
      </div>
    ))}
  </div>
);

export function Rings() {
  return (
    <>
      <section className="group" aria-label="Goal ring: states">
        <h2>Goal ring: states</h2>
        <Shown all={STATES} />
      </section>
      <section className="group" aria-label="Goal ring: kinds of goal">
        <h2>Goal ring: kinds of goal</h2>
        <Shown all={KINDS} />
      </section>
      <section className="group" aria-label="Without a goal">
        <h2>Without a goal</h2>
        <Shown all={DRAWINGS} />
      </section>
      <section className="group" aria-label="Extremes">
        <h2>Extremes</h2>
        <div className="on-card extremes">
          {extremes(FRI!).map(({ m, log }, i) => (
            <div key={i} className="extreme">
              <InPlace m={m} log={log} day={FRI!} color={i} />
              <span className="statename">{m.metric.name}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
