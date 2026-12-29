// Three drawings of one pair (docs/specs/design/stats-patterns.md, "How your metrics move together"): the average of
// each group of days, a dot for each day, or both metrics over time, each on its own scale. One sentence says how to
// read the one that is shown. What they draw is worked out in groups.ts and charts/pairPlan.ts.
import { useMemo, type ReactNode } from 'react';
import { LineChart } from '../charts/LineChart';
import type { LineInput, PlanInput } from '../charts/linePlan';
import { PairChart } from '../charts/PairChart';
import type { PairAxis, PairInput } from '../charts/pairPlan';
import { useSize } from '../charts/useSize';
import { Named } from '../components/Named';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { isAverage, rollingAverage, type Shown } from '../stats';
import { fmt, fmt1, fmtClock, isHM, numShort, shortDate } from '../util';
import { answersOf, FEW, groupsOf, measureOf, type Measure } from './groups';
import type { Column } from './maths';
import {
  answerSaid,
  axisSaid,
  groupLines,
  groupSaid,
  heightSaid,
  howAverage,
  measured,
  whatSaid,
  type Said,
} from './pairWords';
import type { Columns, PairFacts } from './pairs';

export const VIEWS = ['average', 'days', 'time'] as const;
export type View = (typeof VIEWS)[number];

const Words = ({ said }: { said: Said }) => <Named text={said.text} names={said.names} />;

/** How to read the drawing shown. */
export function HowTo({ f, cols, view }: { f: PairFacts; cols: Columns; view: View }): ReactNode {
  const m = measureOf(f.b, f.ys);
  const answers = answersOf(f.a, f.xs);
  if (view === 'time') {
    const own = linesOf(f, cols)?.lines.find((x) => x.own)?.s.name;
    if (!own) return t('corr.how.time');
    return <Named text={t('corr.how.timeOwn', { name: own })} names={[own]} />;
  }
  if (view === 'average') return <Words said={howAverage(f, m, groupsOf(f, m, answers), !!answers)} />;
  return t(answersOf(f.b, f.ys) && m.kind === 'share' ? 'corr.how.days' : 'corr.how.daysLine');
}

export function PairDrawing({ f, cols, view }: { f: PairFacts; cols: Columns; view: View }) {
  const { box, width, text } = useSize();
  const again = [view, f.a.key, f.b.key, f.lag].join(' ');
  return (
    <div className="pr-chart" ref={box}>
      {!width ? null : view === 'time' ? (
        <OverTime key={again} f={f} cols={cols} width={width} text={text} />
      ) : (
        <Groups key={again} f={f} days={view === 'days'} width={width} text={text} />
      )}
    </div>
  );
}

const axisOf = (s: Shown, values: readonly number[]): PairAxis => ({
  min: isAverage(s) ? (s.version.min ?? 0) : 0,
  max: isAverage(s) ? s.version.max : null,
  zero: !isAverage(s),
  whole: !isHM(s.version) && values.every(Number.isInteger),
  tick: isHM(s.version) ? fmtClock : (v) => fmt(v),
});

interface GroupsProps {
  f: PairFacts;
  /** A dot for each day, not only their average. */
  days: boolean;
  width: number;
  text: number;
}

function Groups({ f, days, width, text }: GroupsProps) {
  const { a, b, xs, ys } = f;
  const m = useMemo(() => measureOf(b, ys), [b, ys]);
  const answers = useMemo(() => answersOf(a, xs), [a, xs]);
  // A yes or no and levels are answers, not places on a scale: their days are in a row each.
  const rows = useMemo(() => (days && m.kind === 'share' ? answersOf(b, ys) : null), [days, m, b, ys]);
  const groups = useMemo(() => groupsOf(f, m, answers), [f, m, answers]);
  const input = useMemo(
    (): PairInput => ({
      width,
      text,
      groups,
      answers,
      over: (g) => (m.kind === 'share' ? measured(f, m, g.value) : shortNumber(b, g.value)),
      share: m.kind === 'share',
      x: axisOf(a, xs),
      y: axisOf(b, ys),
      days: days ? { xs, ys, rows } : null,
    }),
    [width, text, groups, answers, m, f, a, b, xs, ys, days, rows],
  );
  const read = (i: number) => {
    const g = groups[i]!;
    return {
      title: groupSaid(a, g, !!answers),
      value: measured(f, m, g.value),
      what: whatSaid(f, m),
      lines: groupLines(f, g, g.n < FEW),
    };
  };
  const [across, up] = [axisSaid(a), rows ? axisSaid(b, !!f.lag) : heightSaid(f, m)];
  return (
    <>
      {/* The names of a yes or no are in its two rows, or under its two columns. */}
      {rows && b.summary === 'yes' && !f.lag ? null : <Axis said={up} way="up" />}
      <PairChart
        input={input}
        columns={answers ? answers.map((v) => answerSaid(a, v)) : []}
        rows={rows ? rows.map((v) => answerSaid(b, v)) : []}
        name={t('corr.chartReads', { a: a.name, b: b.name })}
        spoken={(i) => {
          const { title, value, what, lines } = read(i);
          return [title.text, value + ' ' + what.text, ...lines].join('. ');
        }}
        label={(i) => {
          const { title, value, what, lines } = read(i);
          return (
            <>
              <div className="read-title">
                <Words said={title} />
              </div>
              <div className="read-value">{value}</div>
              <div>
                <Words said={what} />
              </div>
              {lines.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </>
          );
        }}
      />
      {a.summary === 'yes' ? null : <Axis said={across} way="across" />}
    </>
  );
}

/** Beside a column there is little room: "7:30", "2.5", never the unit, which the axis says. */
const shortNumber = (s: Shown, v: number) =>
  isHM(s.version) ? fmtClock(v) : numShort({ ...s.version, unit: null }, v);

/** What an axis measures, with an arrow for which way is more. */
const Axis = ({ said, way }: { said: Said; way: 'up' | 'across' }) => (
  <div className="pr-axis" data-way={way} aria-hidden="true">
    {way === 'up' ? <UiIcon name="arrow-up" /> : null}
    <span>
      <Words said={said} />
    </span>
    {way === 'across' ? <UiIcon name="arrow-up" /> : null}
  </div>
);

// ------------------------------------------------------------ over time

/** The most places a line needs to be read, each the average of the 7 days up to it, and the room of one. */
const PLACES = 90;
const PLACE = 6;

interface Line {
  s: Shown;
  m: Measure;
  /** One value for each place. */
  at: (number | null)[];
  /** Logged on too few days a week for averages, as a weight is: the days themselves, joined. */
  own: boolean;
}

const points = (at: readonly (number | null)[]) => at.filter((v) => v !== null).length;

/** Both metrics as averages of the last 7 days, from the first day either has one; null while one has no line. */
export function linesOf(f: PairFacts, cols: Columns, places = PLACES): { days: string[]; lines: [Line, Line] } | null {
  const line = (s: Shown, values: readonly number[]): Line => {
    const m = measureOf(s, values);
    const column: Column = cols.of(s);
    const at = rollingAverage(column.map((v) => (v === null ? null : m.of(v))));
    // Fewer places than one in three of its days: most of what was logged would not be on the line.
    const own = m.kind === 'average' && points(at) * 3 < points(column);
    return { s, m, at: own ? [...column] : at, own };
  };
  const [a, b] = [line(f.a, f.xs), line(f.b, f.ys)];
  const first = cols.days.findIndex((_, i) => a.at[i] !== null || b.at[i] !== null);
  const left = first < 0 ? 0 : cols.days.length - first;
  // The last day is always there; one of every few of the days before it.
  const step = Math.max(1, Math.ceil(left / places));
  const kept = cols.days.map((_, i) => i).filter((i) => i >= first && (cols.days.length - 1 - i) % step === 0);
  // Days of its own keep their place: the last one since the place before.
  const lastIn = (at: Line['at'], i: number) => {
    const since = at.slice(Math.max(0, i - step + 1), i + 1).filter((v) => v !== null);
    return since.at(-1) ?? null;
  };
  const thin = (x: Line): Line => ({ ...x, at: kept.map((i) => (x.own ? lastIn(x.at, i) : x.at[i]!)) });
  const out: [Line, Line] = [thin(a), thin(b)];
  if (first < 0 || out.some((x) => points(x.at) < 2)) return null;
  return { days: kept.map((i) => cols.days[i]!), lines: out };
}

const shareText = (v: number) => Math.round(v * 100) + '%';

function lineOf({ s, m, at, own }: Line): LineInput {
  const share = m.kind === 'share';
  return {
    line: at,
    days: null,
    spread: null,
    joined: own,
    goals: at.map(() => null),
    zoned: false,
    kept: null,
    zero: false,
    min: share ? 0 : isAverage(s) ? (s.version.min ?? 0) : 0,
    max: share ? 1 : isAverage(s) ? s.version.max : null,
    tick: share ? shareText : isHM(s.version) ? fmtClock : s.summary === 'total' ? fmt1 : (v) => fmt(v),
    labels: { goal: '', high: '', ideal: '' },
  };
}

/** The width of a letter over an axis, near enough to know what fits. */
const LETTER = 6.9;

/** What an axis measures, its metric's name cut to the half of the chart it has. */
function overAxis(f: PairFacts, { s, m }: Line, width: number, text: number): string {
  const said = m.kind === 'share' ? heightSaid({ ...f, b: s, lag: 0 }, m) : axisSaid(s);
  const over = said.text.length - Math.floor((width / 2 - 10) / (LETTER * text));
  if (over <= 0) return said.text;
  const name = said.names[0]!;
  const short = name.slice(0, Math.max(3, name.length - over - 1)).trimEnd() + '…';
  return short.length < name.length ? said.text.replace(name, () => short) : said.text;
}

function OverTime({ f, cols, width, text }: { f: PairFacts; cols: Columns; width: number; text: number }) {
  const places = Math.min(PLACES, Math.max(20, Math.floor(width / PLACE)));
  const drawn = useMemo(() => linesOf(f, cols, places), [f, cols, places]);
  const plan = useMemo(
    (): PlanInput | null =>
      drawn && {
        width,
        height: 300,
        text,
        list: drawn.lines.map(lineOf),
        slots: drawn.days.length,
        label: (i) => shortDate(drawn.days[i]!),
        weekends: () => false,
        events: [],
        changes: [],
        months: [],
      },
    [drawn, width, text],
  );
  if (!drawn || !plan) return <p className="muted">{t('corr.timeFew')}</p>;
  const { days, lines } = drawn;
  const read = (i: number) => ({
    title: t('corr.weekTo', { date: shortDate(days[i]!) }),
    each: lines.map(({ s, m, at, own: asLogged }) => {
      const v = at[i]!;
      // Its own words, not the pair's: which of the two it is.
      const own: PairFacts = { ...f, b: s, lag: 0 };
      if (v === null) return { s, value: t(asLogged ? 'amounts.notLogged' : 'corr.timeNone'), what: null };
      const what = asLogged ? { text: t('corr.timeOwn'), names: [] } : whatSaid(own, m);
      return { s, value: measured(own, m, v), what };
    }),
  });
  return (
    <LineChart
      plan={plan}
      name={t('corr.timeReads', { a: f.a.name, b: f.b.name })}
      axes={lines.map((x) => overAxis(f, x, width, text))}
      spoken={(i) => {
        const { title, each } = read(i);
        return [title, ...each.map((x) => [x.s.name, x.value, x.what?.text ?? ''].join(' ').trim())].join('. ');
      }}
      label={(i) => {
        const { title, each } = read(i);
        return (
          <>
            <div className="read-title">{title}</div>
            {each.map(({ s, value, what }, k) => (
              <div key={k} className="read-metric" data-tone={k ? 'second' : 'first'}>
                <div className="read-name" data-user-text>
                  {s.name}
                </div>
                <div className="read-value">{value}</div>
                {what ? (
                  <div>
                    <Words said={what} />
                  </div>
                ) : null}
              </div>
            ))}
          </>
        );
      }}
    />
  );
}
