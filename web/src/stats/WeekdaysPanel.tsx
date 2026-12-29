// By weekday (docs/specs/design/stats-patterns.md): one sentence, seven bars with a line for any day, and beside them
// the clearest habits of all the metrics or, with a bar pressed, that day. weekdays.ts says what is in each. "Compare
// every metric" opens the grid of all of them.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { LabelBeside } from '../charts/CardLabel';
import { ArchivedMark } from '../components/ArchivedMark';
import { CatDot } from '../components/CatDot';
import { Named } from '../components/Named';
import { catVars, metricVars } from '../data';
import { t, useLanguage } from '../i18n';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { Button } from '../parts/Button';
import { Choice } from '../parts/choices';
import { capital, plural, WEEKDAYS, weekdayAbbr } from '../util';
import { WEEKDAYS_EXPLAINED } from './explain';
import { InfoButton } from './InfoButton';
import { MetricPick } from './MetricPick';
import { NeedsMore } from './NeedsMore';
import { metricById } from './place';
import { toneColor } from './tones';
import {
  anyDay,
  barsOf,
  brightest,
  dayNames,
  firstRow,
  footText,
  gridCells,
  habitText,
  habitsOf,
  isShare,
  onDay,
  sentence,
  shareText,
  sureText,
  WEEKDAY,
  weekdays,
  type Bar,
  type Show,
  type WeekdayRow,
} from './weekdays';

interface Props {
  from: Day;
  to: Day;
  /** The store's version: with the days and the language, all that changes what is in it. */
  version: number;
  onChart: (def: MetricDef) => void;
}

const SHOWS: readonly Show[] = ['chance', 'average'];

/** How strong the highest bar is (tones.ts): the bright one stands out among six almost as high. */
const BARS = 0.25;

export function WeekdaysPanel({ from, to, version, onChart }: Props) {
  const language = useLanguage();
  const { rows, weeks } = useMemo(
    () => ({ at: [version, language], ...weekdays(from, to) }),
    [from, to, version, language],
  );
  // The metric picked, else the one with the clearest habit; how it is shown, and the weekday pressed.
  const [picked, setPicked] = useState<string | null>(null);
  const [show, setShow] = useState<Show>('chance');
  const [day, setDay] = useState<number | null>(null);
  const [grid, setGrid] = useState(false);
  const missing = WEEKDAY.shown - weeks;
  if (missing > 0)
    return <NeedsMore>{t('weekdays.needMore', { part: t('weekdays.heading'), count: missing })}</NeedsMore>;

  const chosen = picked === null ? null : (metricById(picked) ?? null);
  const at = chosen ? (rows.find((r) => r.s.key === picked) ?? null) : firstRow(rows);
  const def = chosen ?? at!.s.def;
  const most = at ? Math.max(...at.days.map((d) => d.n)) : 0;
  const open = (r: WeekdayRow) => {
    setPicked(r.s.key);
    setShow('chance');
  };
  return (
    <div className="panel wd" id="weekday-panel">
      <div className="has-info">
        <div className="wd-head">
          <h2>{t('weekdays.heading')}</h2>
          <MetricPick id="weekday-metric" label={t('weekdays.metric')} def={def} onChange={setPicked} />
          <ArchivedMark def={def} />
          <Choice
            label={t('weekdays.show')}
            options={SHOWS.map((value) => ({ value, text: t('weekdays.shows.' + value) }))}
            value={show}
            onChange={setShow}
          />
        </div>
        <InfoButton about={t('weekdays.heading')} parts={at ? [WEEKDAYS_EXPLAINED] : []} />
      </div>
      {at && most >= WEEKDAY.shown ? (
        <>
          <p className="wd-say" id="weekday-say">
            <Named text={sentence(at, show)} names={[at.s.name]} />
          </p>
          <p className="hint" id="weekday-sure">
            {sureText(at, show)}
          </p>
        </>
      ) : (
        <p className="muted" id="weekday-say">
          <Named
            text={
              at
                ? t('weekdays.needMore', { part: def.metric.name, count: WEEKDAY.shown - most })
                : t('weekdays.nothingFor', { name: def.metric.name })
            }
            names={[def.metric.name]}
          />
        </p>
      )}
      <div className="wd-body">
        {at ? <Bars r={at} show={show} day={day} onDay={(i) => setDay(i === day ? null : i)} /> : null}
        {day === null ? (
          <Habits rows={rows} on={def} onOpen={open} />
        ) : (
          <OneDay rows={rows} i={day} on={def} onOpen={open} />
        )}
      </div>
      <div className="wd-foot">
        <Button aria-expanded={grid} onClick={() => setGrid(!grid)}>
          {t(grid ? 'weekdays.hideAll' : 'weekdays.compareAll')}
        </Button>
        <Button kind="text" icon="chart-column" onClick={() => onChart(def)}>
          <span>
            <Named text={t('stats.showInChart', { name: def.metric.name })} names={[def.metric.name]} />
          </span>
        </Button>
      </div>
      {grid ? <Grid rows={rows} show={show} weeks={weeks} onOpen={(r) => setPicked(r.s.key)} /> : null}
    </div>
  );
}

/** Seven bars, each in the pale column that is 100%, and a dotted line for any day. A press opens that day. */
function Bars(p: { r: WeekdayRow; show: Show; day: number | null; onDay: (i: number) => void }) {
  const { r, show, day } = p;
  const [here, setHere] = useState<{ el: HTMLElement; bar: Bar } | null>(null);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const bars = barsOf(r, show);
  const any = anyDay(r, show);
  const bright = day ?? brightest(r, show);
  const foot = footText(r, show);
  return (
    <div className="wd-chart" ref={setBox}>
      <div
        className="wd-bars"
        role="group"
        aria-label={t('weekdays.heading')}
        data-full={show === 'chance' || isShare(r.s) || undefined}
      >
        {bars.map((bar) => (
          <button
            key={bar.i}
            type="button"
            className="wd-day"
            aria-pressed={bar.i === day}
            aria-label={bar.says}
            data-bright={bar.i === bright || undefined}
            onClick={() => p.onDay(bar.i)}
            onPointerEnter={(e) => (e.pointerType === 'touch' ? undefined : setHere({ el: e.currentTarget, bar }))}
            onPointerLeave={() => setHere(null)}
            onFocus={(e) =>
              e.currentTarget.matches(':focus-visible') ? setHere({ el: e.currentTarget, bar }) : undefined
            }
            onBlur={() => setHere(null)}
          >
            <span className="wd-column">
              {bar.v === null ? null : <BarDrawn bar={bar} bright={bar.i === bright} />}
              <span className="wd-v" style={{ '--at': bar.v === null ? 0 : bar.to } as CSSProperties}>
                <span>{bar.text || '·'}</span>
              </span>
            </span>
            <span className="wd-name">{weekdayAbbr(bar.i)}</span>
          </button>
        ))}
        {any ? <span className="wd-any" aria-hidden="true" style={{ '--at': any.at } as CSSProperties} /> : null}
      </div>
      <p className="hint">
        {any ? t('weekdays.dotted', { v: any.text }) : null} {foot ? t('weekdays.foot', { v: foot }) : null}
      </p>
      <p className="hint" id="weekday-day" aria-live="polite">
        {day === null ? t('weekdays.press') : bars[day]!.says + '.'}
      </p>
      {here && box ? (
        <LabelBeside
          within={box}
          marks={() => [here.el.querySelector('.wd-bar') ?? here.el]}
          words={{
            title: capital(dayNames(here.bar.i)),
            value: { text: here.bar.value },
            lines: [here.bar.line],
            goal: null,
          }}
        />
      ) : null}
    </div>
  );
}

/** Stronger the higher it is; the bright one is the page's main colour (styles/stats-weekdays.css). */
const BarDrawn = ({ bar, bright }: { bar: Bar; bright: boolean }) => {
  const height = { '--at': bar.from, '--share': bar.to - bar.from } as CSSProperties;
  const background = bright ? undefined : toneColor(BARS * bar.to);
  return <span className="wd-bar" style={{ ...height, background }} />;
};

interface ListProps {
  rows: readonly WeekdayRow[];
  /** The metric in the bars. */
  on: MetricDef;
  onOpen: (r: WeekdayRow) => void;
}

/** One metric of a list: a press shows it in the bars. */
function Item(p: { r: WeekdayRow; on: boolean; say: ReactNode; v: string; onOpen: ListProps['onOpen'] }) {
  const { r, on, say, v, onOpen } = p;
  return (
    <li>
      <button
        type="button"
        className="item-row"
        aria-pressed={on}
        style={metricVars(r.s.def)}
        onClick={() => onOpen(r)}
      >
        {r.s.def.metric.icon ? <Icon name={r.s.def.metric.icon} /> : <CatDot />}
        <span>
          <b data-user-text>{r.s.name}</b>
          <span className="hint">{say}</span>
        </span>
        <strong>{v}</strong>
      </button>
    </li>
  );
}

/** The surest habits of all the metrics; none is said plainly, and is no fault of the user's. */
function Habits({ rows, on, onOpen }: ListProps) {
  const habits = habitsOf(rows);
  return (
    <div className="wd-list">
      <h3>{t('weekdays.habits')}</h3>
      <p className="hint">{t(habits.length ? 'weekdays.habitsHint' : 'weekdays.noHabit')}</p>
      <ul>
        {habits.map((r) => (
          <Item
            key={r.s.key}
            r={r}
            on={r.s.def === on}
            say={habitText(r, r.habit)}
            v={shareText(r.days[r.habit.i]!.chance!)}
            onOpen={onOpen}
          />
        ))}
      </ul>
    </div>
  );
}

function OneDay({ rows, i, on, onOpen }: ListProps & { i: number }) {
  return (
    <div className="wd-list">
      <h3>{t('weekdays.your', { day: dayNames(i) })}</h3>
      <p className="hint">{t('weekdays.yourHint')}</p>
      <ul>
        {onDay(rows, i).map(({ r, v, points, say }) => (
          <Item
            key={r.s.key}
            r={r}
            on={r.s.def === on}
            say={
              <>
                {points !== null && Math.abs(points) >= WEEKDAY.same ? (
                  <UiIcon name={points > 0 ? 'arrow-up' : 'arrow-down'} lead />
                ) : null}
                {say}
              </>
            }
            v={v}
            onOpen={onOpen}
          />
        ))}
      </ul>
    </div>
  );
}

/** Every metric on every day. A name shows that metric in the bars. */
function Grid(p: { rows: readonly WeekdayRow[]; show: Show; weeks: number; onOpen: ListProps['onOpen'] }) {
  const { rows, show, weeks, onOpen } = p;
  const groups = useMemo(() => {
    const by = new Map<string, WeekdayRow[]>();
    for (const r of rows) by.set(r.cat.key, [...(by.get(r.cat.key) ?? []), r]);
    return [...by.values()];
  }, [rows]);
  return (
    <div className="wd-grid">
      <p className="hint">
        {weeks < WEEKDAY.trust ? t('weekdays.early', { weeks: plural(weeks, 'week') }) + ' ' : ''}
        {t(show === 'chance' ? 'weekdays.readChance' : 'weekdays.read')}
      </p>
      <div className="scroll" id="weekdays">
        <table className="months weekdays">
          <thead>
            <tr>
              <th />
              {WEEKDAYS.map((i) => (
                <th key={i} scope="col" className={i > 4 ? 'wkend' : undefined}>
                  {weekdayAbbr(i)}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map(([first, ...more]) => (
            <tbody key={first!.cat.key} style={catVars(first!.cat)}>
              <tr className="catrow">
                <th colSpan={8} scope="colgroup" data-user-text={first!.cat.own || undefined}>
                  <CatDot />
                  {first!.cat.label}
                </th>
              </tr>
              {[first!, ...more].map((r) => (
                <GridRow key={r.s.key} r={r} show={show} onOpen={onOpen} />
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

function GridRow({ r, show, onOpen }: { r: WeekdayRow; show: Show; onOpen: ListProps['onOpen'] }) {
  return (
    <tr>
      <th scope="row">
        <button
          type="button"
          className="linkbtn plain"
          title={t('weekdays.showName', { name: r.s.name })}
          onClick={() => onOpen(r)}
          data-user-text
        >
          {r.s.short}
        </button>
        <ArchivedMark def={r.s.def} />
      </th>
      {gridCells(r, show).map((c, i) => (
        // A tint of 6% to 44% of the metric's colour under its number: e2e/colors.spec.ts checks the number's contrast
        // on the strongest, in every look.
        <td
          key={i}
          className={'wdcell' + (c.none ? ' none' : '')}
          title={c.title}
          style={
            c.none
              ? undefined
              : { background: 'color-mix(in oklab, var(--cat) ' + Math.round(6 + 38 * c.shade) + '%, var(--card))' }
          }
        >
          {c.text}
        </td>
      ))}
    </tr>
  );
}
