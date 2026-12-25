// The main chart of Stats (docs/specs/design.md, "Main chart"): the metric and the one beside it, the number it is
// about, the drawing (a line, or a calendar of dots for things done on days), what its marks mean, and the same
// numbers as a table. What it draws comes planned from series.ts, calendar.ts and draw.ts; its words from read.ts.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DayCalendar, Dot } from '../charts/DayCalendar';
import { LineChart } from '../charts/LineChart';
import type { PlanInput } from '../charts/linePlan';
import { ArchivedMark } from '../components/ArchivedMark';
import { CardBoundary } from '../components/CardBoundary';
import { StatusMark, StatusSign } from '../components/StatusMark';
import { Summary } from '../components/Summary';
import { MIN_PAIR_DAYS, pairValues, pearson } from '../correlations/maths';
import { columnsOf } from '../correlations/pairs';
import { openPair } from '../correlations/selection';
import { fmtR, linkWords } from '../correlations/words';
import { activeGroups, groupedDefs, isArchived, metricVars, today } from '../data';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';
import { goDay } from '../log/session';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { showView } from '../nav';
import { IconButton } from '../parts/Button';
import { Card } from '../parts/surfaces';
import { measuredBefore, shownOf, statusWord, valueText, type Bucket, type Gran, type Shown } from '../stats';
import {
  addDays,
  daysInclusive,
  fmtDate,
  isWeekend,
  listDays,
  monthOf,
  numShort,
  plural,
  shortDate,
  weekStartOf,
} from '../util';
import { calendarOf } from './calendar';
import { axisWords, dotLegend, lineInput, lineLegend, type LegendItem, type Swatch } from './draw';
import { headlineOf } from './headline';
import { chooseCompare, chooseDates, chooseMetric } from './place';
import type { Previous, RangeShown } from './range';
import { dayPlace, eventsOn, placeRead, spoken, type Mark, type PlaceRead } from './read';
import { hasValues, mainSeries, type MainSeries, type MonthBand } from './series';

/** What the chart of a range is made of: the metrics picked, as measured at its end, and their days. */
export interface Charted {
  m: MetricDef;
  m2: MetricDef | null;
  /** Those that were there by the end of the range. */
  shown: Shown[];
  main: MainSeries | null;
}

export function chartedOver(
  { from, to }: RangeShown,
  m: MetricDef,
  m2: MetricDef | null,
  gran: Gran | null,
  narrow: boolean,
): Charted {
  const shown = (m2 ? [m, m2] : [m]).map((def) => shownOf(def, to)).filter((s): s is Shown => s !== null);
  return { m, m2, shown, main: shown.length ? mainSeries(from, to, shown, gran, narrow) : null };
}

interface Props {
  range: RangeShown;
  charted: Charted;
  prev: Previous | null;
  /** The quiet line under the chart: the days with nothing logged. */
  foot?: ReactNode;
}

const openInLog = (day: Day) => {
  void showView('today');
  void goDay(day);
};

const word = (m: Mark) => statusWord(m.status, m.open, m.side);

export function MainChart({ range, charted, prev, foot }: Props) {
  const { m, m2, shown, main } = charted;
  const drawn = main?.list.some(hasValues) ? main : null;
  return (
    <Card className="mainchart" id="chart-panel" tabIndex={-1} aria-label={t('mainchart.heading')}>
      <h3 className="vh">{t('mainchart.heading')}</h3>
      <div className="mainchart-pick">
        <span className="pick" style={metricVars(m)}>
          <Icon name={m.metric.icon} />
          <select
            id="chart-metric"
            aria-label={t('mainchart.metric')}
            value={m.metric.id}
            onChange={(e) => chooseMetric(e.target.value)}
          >
            <MetricOptions />
          </select>
          <UiIcon name="chevron-down" />
        </span>
        <ArchivedMark def={m} />
        <span className="pick" style={m2 ? metricVars(m2) : undefined}>
          {m2 ? <Icon name={m2.metric.icon} /> : null}
          <select
            id="chart-compare"
            className={m2 ? undefined : 'is-empty'}
            aria-label={t('mainchart.compare')}
            value={m2 ? m2.metric.id : ''}
            onChange={(e) => chooseCompare(e.target.value)}
          >
            <option value="">{t('mainchart.compareWith')}</option>
            <MetricOptions />
          </select>
          <UiIcon name="chevron-down" />
        </span>
        {m2 ? <ArchivedMark def={m2} /> : null}
      </div>
      <div className="headlines">
        {shown.map((s, k) => (
          <Headline key={s.key + k} s={s} range={range} prev={prev} tone={m2 ? (k ? 'second' : 'first') : null} />
        ))}
      </div>
      <Notes range={range} shown={shown} main={main} />
      {drawn ? (
        <CardBoundary name="chart">
          <Drawing range={range} main={drawn} />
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

/**
 * The metrics in use by category, then the archived ones, for both lists. Each has its icon where the browser can draw
 * one in a list (style.css, "base-select"); anywhere else they are the names alone.
 */
function MetricOptions() {
  const archived = groupedDefs().flatMap((g) => g.metrics.filter(isArchived));
  const option = (x: MetricDef) => (
    <option key={x.metric.id} value={x.metric.id} style={metricVars(x)} data-user-text>
      {x.metric.icon ? <Icon name={x.metric.icon} /> : <i className="catdot" />}
      {x.metric.name}
    </option>
  );
  return [
    ...activeGroups().map((g) => (
      <optgroup key={g.cat.key} label={g.cat.label}>
        {g.metrics.map(option)}
      </optgroup>
    )),
    archived.length ? (
      <optgroup key="archived" label={t('lifecycle.archivedGroup')}>
        {archived.map(option)}
      </optgroup>
    ) : null,
  ];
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
              {h.goal.mark ? (
                <b className={'sign s-' + h.goal.mark.status}>
                  {h.goal.said ? <StatusSign {...h.goal.mark} /> : <StatusMark {...h.goal.mark} />}
                </b>
              ) : null}
              {h.goal.mark && h.goal.how && !h.goal.said ? ' · ' : null}
              {h.goal.how}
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

/** A width the chart can be drawn at before it is measured, and where nothing measures it. */
const WIDTH = 720;
/** Its height, on a laptop and where there is less width. */
const TALL = 340;
const SHORT = 300;
const NARROW = 560;

/** The real width of a box, and the text size in force there; both change while the page is open. */
function useSize() {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, text: 1 });
  const measure = () => {
    const node = box.current;
    if (!node) return;
    const width = node.clientWidth || WIDTH;
    const text = Number(getComputedStyle(node).getPropertyValue('--text-scale')) || 1;
    setSize((was) => (was.width === width && was.text === text ? was : { width, text }));
  };
  // Before the browser paints, so nothing jumps as the chart comes in; the text size can change with any drawing.
  useLayoutEffect(measure);
  useEffect(() => {
    if (typeof ResizeObserver !== 'function' || !box.current) return;
    const watch = new ResizeObserver(() => {
      if (box.current?.clientWidth) measure(); // nothing to measure while the tab is hidden
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return { box, ...size };
}

function Drawing({ range, main }: { range: RangeShown; main: MainSeries }) {
  const { box, width, text } = useSize();
  const shown = main.list.map((x) => x.s);
  const name = t('mainchart.reads', { names: shown.map((s) => s.name).join(t('common.or')) });
  // Drawn in again from left to right when the metric or the range changes, not when a value or the width does.
  const again = [range.first, range.last, main.gran, ...shown.map((s) => s.key)].join(' ');
  return (
    <div className="mainchart-chart" ref={box}>
      {main.calendar ? (
        <CalendarOf key={again} range={range} s={shown[0]!} name={name} />
      ) : width ? (
        <LineOf key={again} range={range} main={main} name={name} width={width} text={text} />
      ) : null}
    </div>
  );
}

/** A week or a month still running keeps the room of its days to come. */
const lastPlace = (r: RangeShown): Day => (r.range === 'week' || r.range === 'month' ? r.last : r.to);

function CalendarOf({ range, s, name }: { range: RangeShown; s: Shown; name: string }) {
  const calendar = useMemo(() => calendarOf(s, range.from, range.to, lastPlace(range)), [s, range]);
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
      />
      <Legend items={legend} />
    </>
  );
}

function LineOf(p: { range: RangeShown; main: MainSeries; name: string; width: number; text: number }) {
  const { range, main, name, width, text } = p;
  const { list, gran } = main;
  const x = list[0]!;
  const events = useMemo(() => eventPlaces(main), [main]);
  const plan = useMemo((): PlanInput => {
    const alone = list.length === 1;
    const { buckets, months, changes } = list[0]!;
    const start = buckets[0]!.days[0]!;
    const slots = gran === 'day' ? Math.max(buckets.length, daysInclusive(start, lastPlace(range))) : buckets.length;
    return {
      width,
      height: width < NARROW ? SHORT : TALL,
      text,
      list: list.map((y) => lineInput(y, alone)),
      slots,
      label: (i) => placeName(buckets[i], gran, addDays(start, i)),
      weekends: (i) => gran === 'day' && isWeekend(addDays(start, i)),
      events,
      changes: alone ? changes : [],
      months: alone ? months.map(({ start: from, end, v }) => ({ start: from, end, v })) : [],
    };
  }, [list, gran, width, text, range, events]);
  const read = (i: number) => placeRead(list, i);
  return (
    <>
      <LineChart
        plan={plan}
        name={name}
        axes={list.map((y) => axisWords(y, list.length === 1, width, text))}
        spoken={(i) => spoken(read(i), word)}
        label={(i) => <PlaceLabel place={read(i)} />}
        onOpen={gran === 'day' ? (i) => openInLog(x.buckets[i]!.key) : undefined}
        months={
          list.length === 1
            ? x.months.map((m) => ({ key: m.month, tone: m.status, node: <MonthUnder s={x.s} m={m} /> }))
            : []
        }
      />
      <Legend items={lineLegend(main, events.length > 0)} />
    </>
  );
}

/** Which places have an event of the Timeline. */
function eventPlaces({ list }: MainSeries): number[] {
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
      {m.v === null ? null : (
        <b>
          {s.summary === 'average' ? numShort(s.version, m.v) : valueText(s, m.v, 'month')}
          {m.open ? null : (
            <span className={'sign s-' + m.status}>
              <StatusSign status={m.status} />
            </span>
          )}
        </b>
      )}
    </>
  );
}

/** What the place under the pointer says: the date, each metric, what the Timeline has, and the way to the day. */
function PlaceLabel({ place }: { place: PlaceRead }) {
  const many = place.metrics.length > 1;
  return (
    <>
      <div className="read-title">{place.title}</div>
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
        <li key={k}>
          <SwatchOf swatch={item.swatch} />
          <span data-user-text={item.user || undefined}>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

function SwatchOf({ swatch: w }: { swatch: Swatch }) {
  if (w.kind === 'dot') return <Dot dot={w.dot} size={w.size} />;
  if (w.kind === 'amounts')
    return (
      <span className="swatch is-amounts">
        <Dot dot="amount" size={0.3} />
        <Dot dot="amount" size={1} />
      </span>
    );
  if (w.kind === 'event') return <i className="diamond" />;
  return (
    <i
      className={'swatch is-' + w.kind}
      data-tone={w.kind === 'line' ? w.tone : undefined}
      data-pale={w.kind === 'line' ? w.pale : undefined}
    />
  );
}

// ------------------------------------------------------------ the same numbers as a table

/** Newest first, for reading exact values; each day has the way to change it. Its rows are made once it is opened. */
function ChartTable({ main }: { main: MainSeries }) {
  const [open, setOpen] = useState(false);
  const { gran, list } = main;
  return (
    <details className="tableview" id="chart-table" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <Summary>{t('mainchart.table')}</Summary>
      {open ? (
        <div className="scroll">
          <table className="charttable">
            <thead>
              <tr>
                <th scope="col">{t('range.by.' + gran)}</th>
                {list.map((x) => (
                  <th key={x.s.key} scope="col" data-user-text>
                    {x.s.name}
                  </th>
                ))}
                {gran === 'day' ? (
                  <th scope="col">
                    <span className="vh">{t('mainchart.edit')}</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {list[0]!.buckets
                .map((b, i) => <TableRow key={b.key} place={placeRead(list, i)} main={main} i={i} />)
                .reverse()}
            </tbody>
          </table>
        </div>
      ) : null}
    </details>
  );
}

function TableRow({ place, main, i }: { place: PlaceRead; main: MainSeries; i: number }) {
  return (
    <tr>
      <th scope="row">{place.title}</th>
      {place.metrics.map((r, k) => (
        <td key={k} className={main.list[k]!.values[i]!.v === null ? 'none' : undefined}>
          <span data-user-text={r.value.user || undefined}>{r.value.text}</span>
          {r.mark ? <MarkSaid mark={r.mark} /> : null}
        </td>
      ))}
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
