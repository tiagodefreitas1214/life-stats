// The main chart of Stats (docs/specs/design.md, "The main chart"): the metric and the one beside it, the number it is
// about, the drawing (a line, capsules for what adds up, or a calendar of dots for a yes or no by day), what its marks
// mean, and the same numbers as a table. What it draws comes planned from series.ts, amounts.ts, calendar.ts and
// draw.ts; its words from read.ts.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { AmountChart } from '../charts/AmountChart';
import type { AmountInput } from '../charts/amountPlan';
import { DayCalendar, Dot } from '../charts/DayCalendar';
import { LineChart } from '../charts/LineChart';
import { widthOf, type PlanInput } from '../charts/linePlan';
import { useSize } from '../charts/useSize';
import { ArchivedMark } from '../components/ArchivedMark';
import { CardBoundary } from '../components/CardBoundary';
import { StatusMark, StatusSign } from '../components/StatusMark';
import { Summary } from '../components/Summary';
import { MIN_PAIR_DAYS, pairValues, pearson } from '../correlations/maths';
import { columnsOf } from '../correlations/pairs';
import { openPair } from '../correlations/selection';
import { fmtR, linkWords } from '../correlations/words';
import { today } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { goDay } from '../log/session';
import { firstDay, type MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { showView } from '../nav';
import { IconButton } from '../parts/Button';
import { Card } from '../parts/surfaces';
import { changesIn, measuredBefore, shownOf, statusWord, type Bucket, type Gran, type Shown } from '../stats';
import { addDays, fmtDate, isWeekend, listDays, monthOf, numShort, plural, shortDate, weekStartOf } from '../util';
import type { Amounts } from './amounts';
import { amountText, capsulesTitle, turnWords } from './amountWords';
import { calendarOf } from './calendar';
import type { CardRoom } from './cards';
import {
  amountInput,
  amountLegend,
  amountUnit,
  axisWords,
  dotLegend,
  lineInput,
  lineLegend,
  type LegendItem,
  type Swatch,
} from './draw';
import { explainMain } from './explain';
import { GoalHow } from './GoalHow';
import { headlineOf } from './headline';
import { MetricPick } from './MetricPick';
import { InfoButton } from './InfoButton';
import { chooseCompare, chooseDates, chooseMetric } from './place';
import { isYear, lastPlace, type Previous, type RangeShown } from './range';
import { dayPlace, eventsOn, placeRead, spoken, type Mark, type PlaceRead } from './read';
import {
  acrossOf,
  hasValues,
  mainSeries,
  type AmountSeries,
  type LineSeries,
  type MainSeries,
  type MonthBand,
} from './series';
import { levelColor, toneColor } from './tones';

/** What the chart of a range is made of: the metrics picked, as measured at its end, and their days. */
export interface Charted {
  m: MetricDef;
  m2: MetricDef | null;
  /** Those that were there by the end of the range. */
  shown: Shown[];
  main: MainSeries | null;
}

export function chartedOver(
  range: RangeShown,
  m: MetricDef,
  m2: MetricDef | null,
  gran: Gran | null,
  room: CardRoom,
): Charted {
  const shown = (m2 ? [m, m2] : [m]).map((def) => shownOf(def, range.to)).filter((s): s is Shown => s !== null);
  return { m, m2, shown, main: shown.length ? mainSeries(range, shown, gran, room) : null };
}

interface Props {
  range: RangeShown;
  charted: Charted;
  prev: Previous | null;
  /** The quiet line under the chart: the days with nothing logged. */
  foot?: ReactNode;
  /** Opens a month of a metric in this chart, from the small calendars of a year. */
  onMonth: (def: MetricDef, day: Day) => void;
}

const openInLog = (day: Day) => {
  void showView('today');
  void goDay(day);
};

const word = (m: Mark) => statusWord(m.status, m.open, m.side);

export function MainChart({ range, charted, prev, foot, onMonth }: Props) {
  const { m, m2, shown, main } = charted;
  const drawn = main && hasValues(main) ? main : null;
  return (
    <Card className="mainchart" id="chart-panel" tabIndex={-1} aria-label={t('mainchart.heading')}>
      <h3 className="vh">{t('mainchart.heading')}</h3>
      <div className="has-info">
        <div className="mainchart-pick">
          <MetricPick id="chart-metric" label={t('mainchart.metric')} def={m} onChange={chooseMetric} />
          <ArchivedMark def={m} />
          <MetricPick
            id="chart-compare"
            label={t('mainchart.compare')}
            def={m2}
            onChange={chooseCompare}
            empty={t('mainchart.compareWith')}
          />
          {m2 ? <ArchivedMark def={m2} /> : null}
        </div>
        <InfoButton about={t('mainchart.heading')} parts={drawn ? explainMain(drawn, range) : []} />
      </div>
      <div className="headlines">
        {shown.map((s, k) => (
          <Headline key={s.key + k} s={s} range={range} prev={prev} tone={m2 ? (k ? 'second' : 'first') : null} />
        ))}
      </div>
      <Notes range={range} shown={shown} main={main} />
      {drawn ? (
        <CardBoundary name="chart">
          <Drawing range={range} main={drawn} onMonth={onMonth} />
        </CardBoundary>
      ) : (
        <p className="mainchart-none">
          {t(main ? 'mainchart.nothingFor' : 'mainchart.notYet', {
            names: (shown.length ? shown.map((s) => s.name) : [m.metric.name]).join(t('common.or')),
          })}
        </p>
      )}
      {foot}
      {drawn ? <ChartTable main={drawn} /> : null}
    </Card>
  );
}

/** The number, what it is, how it changed and how its goal did. Beside another metric, its name and no goal. */
function Headline(p: { s: Shown; range: RangeShown; prev: Previous | null; tone: 'first' | 'second' | null }) {
  const { s, range, prev, tone } = p;
  const h = headlineOf(s, range, prev);
  return (
    <div className="headline" data-tone={tone ?? undefined}>
      <div>
        {tone ? (
          <div className="headline-name" data-user-text>
            {s.name}
          </div>
        ) : null}
        <div className="headline-figure">
          <strong>{h.figure}</strong> {h.rest ? <span>{h.rest}</span> : null}
        </div>
        <div className="headline-about">{h.about}</div>
      </div>
      <div className="headline-side">
        {h.change ? (
          <div className="headline-change">
            {h.change.icon ? <UiIcon name={h.change.icon} lead /> : null}
            {h.change.text}
            {h.change.against}
          </div>
        ) : null}
        {h.goal && !tone ? (
          <>
            <div className="headline-how">
              <GoalHow goal={h.goal} running={h.ring?.running ?? null} />
            </div>
            <div>{h.goal.text}</div>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** Where the chart starts, how the two relate, and where days measured another way are. */
function Notes({ range, shown, main }: { range: RangeShown; shown: readonly Shown[]; main: MainSeries | null }) {
  const [a, b] = shown;
  const notes: ReactNode[] = [];
  if (a && main && main.start > range.from) {
    const what = b ? t('mainchart.eitherMetric') : a.name;
    notes.push(<span key="start">{t('mainchart.startsOn', { date: shortDate(main.start), what })}</span>);
  }
  if (a && b && main) notes.push(<PairNote key="pair" from={main.start} to={range.to} a={a} b={b} />);
  for (const s of shown) {
    const before = measuredBefore(s, range.from, range.to);
    if (!before) continue;
    notes.push(
      <button key={'way' + s.key} type="button" className="linkbtn" onClick={() => chooseDates(before.from, before.to)}>
        {t('mainchart.otherWay', { name: s.name, date: shortDate(before.to) })}
      </button>,
    );
  }
  return notes.length ? <p className="mainchart-notes">{notes}</p> : null;
}

/** As the correlations count them: days with nothing logged at all are left out. */
function PairNote({ from, to, a, b }: { from: Day; to: Day; a: Shown; b: Shown }) {
  const cols = columnsOf(listDays(from, to));
  const v = pairValues(cols.of(a), cols.of(b), cols.days, 0);
  const r = pearson(v.xs, v.ys);
  const enough = v.n >= MIN_PAIR_DAYS && r !== null;
  return (
    <span>
      {enough
        ? t('mainchart.sameDays', { link: linkWords(r), r: fmtR(r), days: plural(v.n, 'day') })
        : t('mainchart.notEnough')}{' '}
      <button type="button" className="linkbtn" onClick={() => openPair(a.key, b.key)}>
        {t('mainchart.explain')}
      </button>
    </span>
  );
}

// ------------------------------------------------------------ the drawing

/** Its height, on a laptop and where there is less width. */
const TALL = 340;
const SHORT = 300;
const NARROW = 560;

function Drawing({ range, main, onMonth }: { range: RangeShown; main: MainSeries } & Pick<Props, 'onMonth'>) {
  const { box, width, text } = useSize();
  const { shown } = main;
  const name = t('mainchart.reads', { names: shown.map((s) => s.name).join(t('common.or')) });
  // Drawn in again from left to right when the metric or the range changes, not when a value or the width does.
  const again = [range.first, range.last, main.gran, ...shown.map((s) => s.key)].join(' ');
  return (
    <div className="mainchart-chart" ref={box}>
      {main.kind === 'calendar' ? (
        <CalendarOf key={again} range={range} s={shown[0]!} name={name} onMonth={onMonth} />
      ) : !width ? null : main.kind === 'amounts' ? (
        <AmountsOf key={again} main={main} amounts={main.amounts!} name={name} width={width} text={text} />
      ) : (
        <LineOf key={again} range={range} main={main} name={name} width={width} text={text} />
      )}
    </div>
  );
}

interface CalendarProps extends Pick<Props, 'onMonth'> {
  range: RangeShown;
  s: Shown;
  name: string;
}

function CalendarOf({ range, s, name, onMonth }: CalendarProps) {
  const year = isYear(range);
  const calendar = useMemo(
    () =>
      year
        ? calendarOf(s, range.first, range.to, range.last, true)
        : calendarOf(s, range.from, range.to, lastPlace(range)),
    [s, range, year],
  );
  const openMonth = useCallback((day: Day) => onMonth(s.def, day), [onMonth, s]);
  const legend = dotLegend(s, calendar, range.to);
  const read = (i: number) => dayPlace([s], calendar.days[i]!);
  return (
    <>
      <DayCalendar
        calendar={calendar}
        name={name}
        spoken={(i) => spoken(read(i), word)}
        label={(i) => <PlaceLabel place={read(i)} />}
        onOpen={(i) => openInLog(calendar.days[i]!)}
        onMonth={openMonth}
      />
      {year ? <p className="monthgrid-hint">{t('mainchart.pressMonth')}</p> : null}
      <Legend items={legend} />
    </>
  );
}

/** The capsules that can be read: from the metric's first day to today. */
function readable(s: Shown, { capsules }: Amounts): { first: number; count: number } {
  const [now, began] = [today(), firstDay(s.def) ?? capsules[0]!.first];
  const first = capsules.findIndex((c) => c.last >= began);
  return { first, count: capsules.filter((c, i) => i >= first && c.first <= now).length };
}

interface AmountsProps {
  main: AmountSeries;
  amounts: Amounts;
  name: string;
  width: number;
  text: number;
}

function AmountsOf({ main, amounts, name, width, text }: AmountsProps) {
  const { gran, range, shown } = main;
  const { capsules } = amounts;
  const s = shown[0]!;
  const input = useMemo(
    (): AmountInput => ({ ...amountInput(main, amounts), width, text }),
    [main, amounts, width, text],
  );
  const [events, changes] = useMemo(() => {
    const [from, to] = [capsules[0]!.first, capsules.at(-1)!.last];
    const placeOf = (day: Day) => capsules.findIndex((c) => c.first <= day && c.last >= day);
    return [
      [...new Set(eventsOn([s], from, to).map((e) => placeOf(e.day)))],
      changesIn(s, from, to).map((c) => ({ i: placeOf(c.day), label: c.label })),
    ];
  }, [s, capsules]);
  const read = (i: number) => placeRead(main, i);
  return (
    <>
      <AmountChart
        input={input}
        title={capsulesTitle(amounts)}
        unit={amountUnit(s, range.to)}
        turn={turnWords(s, amounts.turn, range.range === 'week')}
        {...readable(s, amounts)}
        events={events}
        changes={changes}
        name={name}
        spoken={(i) => spoken(read(i), word)}
        label={(i) => <PlaceLabel place={read(i)} />}
        onOpen={gran === 'day' ? (i) => openInLog(capsules[i]!.first) : undefined}
      />
      <Legend items={amountLegend(amounts, { events: events.length > 0, changes: changes.length > 0 })} />
    </>
  );
}

function LineOf(p: { range: RangeShown; main: LineSeries; name: string; width: number; text: number }) {
  const { range, main, name, width, text } = p;
  const { list, gran } = main;
  const x = list[0]!;
  const events = useMemo(() => eventPlaces(main), [main]);
  const across = useMemo(() => acrossOf(main, range), [main, range]);
  // In a year, its own: the week it starts in may hold the end of the December before.
  const judged = useMemo(() => {
    if (list.length > 1) return [];
    return x.months.flatMap((m) => {
      const under = across.months ? across.months.find((y) => y.month === m.month) : m;
      return under ? [{ m, under: { start: under.start, end: under.end } }] : [];
    });
  }, [list, x, across]);
  const plan = useMemo((): PlanInput => {
    const alone = list.length === 1;
    const { buckets, changes } = list[0]!;
    const start = buckets[0]!.days[0]!;
    const { lead, slots, months: inYear } = across;
    return {
      width,
      height: width < NARROW ? SHORT : TALL,
      text,
      list: list.map((y) => lineInput(y, alone)),
      slots,
      lead,
      names:
        inYear?.map(({ month, ...at }) => ({
          ...at,
          text: fmtDate(month + '-01', { month: 'short' }),
          short: fmtDate(month + '-01', { month: 'narrow' }),
        })) ?? null,
      label: (i) => placeName(buckets[i], gran, addDays(start, i)),
      weekends: (i) => gran === 'day' && isWeekend(addDays(start, i)),
      events,
      changes: alone ? changes : [],
      months: judged.map(({ m, under }) => ({ start: m.start, end: m.end, v: m.v, under })),
    };
  }, [across, judged, list, gran, width, text, events]);
  const read = (i: number) => placeRead(main, i);
  // A twelfth of the chart, but for its axis and the words beside it.
  const tight = judged.some(
    ({ m }) => m.v !== null && widthOf(numShort(x.s.version, m.v), text) + 24 > (width * 0.86) / 12,
  );
  return (
    <>
      <LineChart
        plan={plan}
        name={name}
        axes={list.map((y) => axisWords(y, list.length === 1, width, text))}
        spoken={(i) => spoken(read(i), word)}
        label={(i) => <PlaceLabel place={read(i)} />}
        onOpen={gran === 'day' ? (i) => openInLog(x.buckets[i]!.key) : undefined}
        months={judged.map(({ m }) => ({
          key: m.month,
          tone: m.status,
          node: across.months ? <MonthFigure s={x.s} m={m} tight={tight} /> : <MonthUnder s={x.s} m={m} />,
        }))}
      />
      <Legend items={lineLegend(main, events.length > 0)} />
    </>
  );
}

/** Which places have an event of the Timeline. */
function eventPlaces({ list }: LineSeries): number[] {
  const { buckets } = list[0]!;
  const found = eventsOn(
    list.map((y) => y.s),
    buckets[0]!.days[0]!,
    buckets.at(-1)!.days.at(-1)!,
  );
  return found
    .map((e) => buckets.findIndex((b) => b.days[0]! <= e.day && b.days.at(-1)! >= e.day))
    .filter((i) => i >= 0);
}

/** The word under a place: a day, a week's Monday, a month, with its year in January. */
function placeName(b: Bucket | undefined, gran: Gran, day: Day): string {
  if (gran === 'day' || !b) return shortDate(day);
  if (gran === 'week') return shortDate(weekStartOf(b.days[0]!));
  const first = b.key + '-01';
  return fmtDate(first, first.slice(5, 7) === '01' ? { month: 'short', year: 'numeric' } : { month: 'short' });
}

/** Under a chart of a goal by month: the month, its value and its sign. */
function MonthUnder({ s, m }: { s: Shown; m: MonthBand }) {
  const month = fmtDate(m.month + '-01', { month: m.end - m.start > 20 ? 'long' : 'short' });
  const running = m.month === monthOf(today());
  return (
    <>
      <span>{running ? t('mainchart.soFar', { month }) : month}</span>
      <MonthFigure s={s} m={m} />
    </>
  );
}

/** What the month came to and its sign; its sign alone where a year has no room for more. */
function MonthFigure({ s, m, tight }: { s: Shown; m: MonthBand; tight?: boolean }) {
  if (m.v === null) return null;
  return (
    <b>
      {tight ? null : numShort(s.version, m.v)}
      {m.open ? null : (
        <span className={'sign s-' + m.status}>
          <StatusSign status={m.status} side={m.side} />
        </span>
      )}
    </b>
  );
}

/** What the place under the pointer says: the date, each metric, what the Timeline has, and the way to the day. */
function PlaceLabel({ place }: { place: PlaceRead }) {
  const many = place.metrics.length > 1;
  return (
    <>
      <div className="read-title">{[place.title, place.dates].filter(Boolean).join(' · ')}</div>
      {place.metrics.map((r, k) => (
        <div key={k} className="read-metric" data-tone={many ? (k ? 'second' : 'first') : undefined}>
          {many ? (
            <div className="read-name" data-user-text>
              {r.s.name}
            </div>
          ) : null}
          <div className="read-value">
            <span data-user-text={r.value.user || undefined}>{r.value.text}</span>
            {r.mark ? <MarkSaid mark={r.mark} /> : null}
          </div>
          {r.lines.map((l, n) => (
            <div key={n}>
              {l.text}
              {l.mark ? <MarkSaid mark={l.mark} /> : null}
            </div>
          ))}
        </div>
      ))}
      {place.events.map((e, k) => (
        <div key={'e' + k} className="read-event">
          <i className="diamond" />
          <span data-user-text>{e}</span>
        </div>
      ))}
      {place.day ? (
        <button type="button" className="btn btn-text read-open" onClick={() => openInLog(place.day!)}>
          <UiIcon name="notebook-pen" />
          {t('mainchart.openDay')}
        </button>
      ) : null}
    </>
  );
}

const MarkSaid = ({ mark }: { mark: Mark }) => (
  <span className={'said sign s-' + mark.status}>
    <StatusMark {...mark} />
  </span>
);

// ------------------------------------------------------------ what the marks mean

function Legend({ items }: { items: readonly LegendItem[] }) {
  if (!items.length) return null;
  return (
    <ul className="legend" aria-label={t('legend.label')}>
      {items.map((item, k) => (
        <li key={k} data-lead={item.lead ? (k ? 'too' : 'first') : undefined}>
          <SwatchOf swatch={item.swatch} />
          <span data-user-text={item.user || undefined}>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

function SwatchOf({ swatch: w }: { swatch: Swatch }) {
  if (w.kind === 'dot') return <Dot dot={w.dot} size={w.size} />;
  if (w.kind === 'tones')
    return (
      <span className="swatch is-tones">
        {w.tones.map((tone) => (
          <i key={tone} style={{ background: toneColor(tone) }} />
        ))}
      </span>
    );
  if (w.kind === 'event') return <i className="diamond" />;
  if (w.kind === 'level')
    return (
      <i
        className="swatch is-level"
        data-slips={w.slips || undefined}
        style={{ backgroundColor: levelColor(w.tone) }}
      />
    );
  return <i className={'swatch is-' + w.kind} data-tone={w.kind === 'line' ? w.tone : undefined} />;
}

// ------------------------------------------------------------ the same numbers as a table

/** Newest first, for reading exact values; each day has the way to change it. Its rows are made once it is opened. */
function ChartTable({ main }: { main: MainSeries }) {
  const [open, setOpen] = useState(false);
  const { gran, shown } = main;
  return (
    <details className="tableview" id="chart-table" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <Summary>{t('mainchart.table')}</Summary>
      {open ? (
        <div className="scroll">
          <table className="charttable">
            <thead>
              <tr>
                <th scope="col">{t('range.by.' + gran)}</th>
                {shown.map((s) => (
                  <th key={s.key} scope="col" data-user-text>
                    {s.name}
                  </th>
                ))}
                {main.kind === 'amounts' && main.amounts!.soFar ? <th scope="col">{t('amounts.soFar')}</th> : null}
                {gran === 'day' ? (
                  <th scope="col">
                    <span className="vh">{t('mainchart.edit')}</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {placesRead(main)
                .map((i) => <TableRow key={i} place={placeRead(main, i)} main={main} i={i} />)
                .reverse()}
            </tbody>
          </table>
        </div>
      ) : null}
    </details>
  );
}

/** The places of a chart that can be read, in order. */
function placesRead(main: MainSeries): number[] {
  if (main.kind !== 'amounts') return main.list[0]!.buckets.map((_, i) => i);
  const { first, count } = readable(main.shown[0]!, main.amounts!);
  return Array.from({ length: count }, (_, i) => first + i);
}

function TableRow({ place, main, i }: { place: PlaceRead; main: MainSeries; i: number }) {
  const valueAt = (k: number) =>
    main.kind === 'amounts' ? main.amounts!.capsules[i]!.value : main.list[k]!.values[i]!.v;
  const { soFar, capsules } = (main.kind === 'amounts' && main.amounts) || { soFar: null, capsules: [] };
  // the total of the last day of the place that has one: a week in progress says today's
  const total = soFar?.points.filter((p) => p.last <= capsules[i]!.last && p.total !== null).at(-1)?.total ?? null;
  return (
    <tr>
      <th scope="row">
        {place.title}
        {place.dates ? <span className="charttable-dates">{place.dates}</span> : null}
      </th>
      {place.metrics.map((r, k) => (
        <td key={k} className={valueAt(k) === null ? 'none' : undefined}>
          <span data-user-text={r.value.user || undefined}>{r.value.text}</span>
          {r.mark ? <MarkSaid mark={r.mark} /> : null}
        </td>
      ))}
      {soFar ? <td>{total === null ? null : amountText(main.shown[0]!, total)}</td> : null}
      {main.gran === 'day' ? (
        <td>
          {place.day ? (
            <IconButton
              icon="square-pen"
              className="is-plain"
              label={t('mainchart.editDay', { day: place.title })}
              onClick={() => openInLog(place.day!)}
            />
          ) : null}
        </td>
      ) : null}
    </tr>
  );
}
