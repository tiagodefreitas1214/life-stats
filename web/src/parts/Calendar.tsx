// The app's own calendar (design.md, "The calendar"): a month to choose a day from, and behind its name the twelve months
// of a year. Its rules are in month.ts. By the keyboard it is one stop, moved with the arrows by day and by week, with
// Page Up and Page Down by month, with Shift too by year, and with Home and End in the week; for a screen reader it is a
// grid, each day said in full. On the Log a dot under a day says that something is still to fill in. In Stats two dates
// are picked on it, with a soft band between them and, where there is room, two months side by side.
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { Day } from '../model/types';
import {
  firstOfMonth,
  fmtDate,
  lastOfMonth,
  longDate,
  monthName,
  monthOf,
  monthTitle,
  WEEKDAYS,
  weekdayLetter,
} from '../util';
import { Button, IconButton } from './Button';
import {
  addMonths,
  canChoose,
  dayOfKey,
  monthHasDays,
  monthOfKey,
  monthsShown,
  nearest,
  nextMonth,
  weeksOf,
  type Limits,
} from './month';

/** Days with a dot under them. */
export interface Dots {
  /** Those of the days between two, asked only for the month on screen. */
  on: (from: Day, to: Day) => ReadonlySet<Day>;
  /** What a dot says, under the calendar and after the day for a screen reader. */
  means: string;
}

/** Two dates picked on one calendar. */
export interface Two {
  from: Day | null;
  to: Day | null;
  /** The days with the soft band: those picked, or up to the one pointed at. */
  band: { from: Day; to: Day } | null;
  /** What each of the two is, after its day, for a screen reader. */
  says: { from: string; to: string };
  /** The day under the mouse or with the focus; null once there is none. */
  onPoint: (day: Day | null) => void;
}

export interface CalendarProps extends Limits {
  /** The day chosen, or the last one of two; null for none yet. When it changes, its month comes on screen. */
  value: Day | null;
  today: Day;
  onPick: (day: Day) => void;
  dots?: Dots | undefined;
  two?: Two | undefined;
  /** Two months side by side, where two have days to choose. */
  wide?: boolean;
}

/** The height of a week, and the weeks of the longest month: how much taller the calendar can still get. */
const WEEK = 44;
const MOST_WEEKS = 6;

export function Calendar({ value, today, min, max, onPick, dots, two, wide = false }: CalendarProps) {
  const limits: Limits = { min, max };
  /** The day the keys move from; its month is on screen. */
  const [at, setAt] = useState(() => nearest(value ?? today, limits));
  /** The first month on screen, as it was last left. */
  const [first, setFirst] = useState(() => monthOf(at));
  const shown = monthsShown(first, at, limits, wide);
  /** Which month's name opened the twelve of its year. */
  const [picking, setPicking] = useState<number | null>(null);
  const [seen, setSeen] = useState(value);
  const root = useRef<HTMLDivElement>(null);
  const follow = useRef(false);
  const heading = useId();
  // The focus goes with what a key or a choice moved to, once it is drawn.
  useLayoutEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    root.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  });

  const go = (day: Day, from = shown[0]!) => {
    setAt(day);
    setFirst(monthsShown(from, day, limits, wide)[0]!);
  };
  // A date typed beside it, or an event, brings its month.
  if (value !== seen) {
    setSeen(value);
    if (value) go(nearest(value, limits));
  }
  const move = (day: Day, from?: string) => {
    follow.current = true;
    go(day, from);
  };

  /** An arrow above goes by month or, over the twelve months, by year. */
  const canTurn = (n: -1 | 1, day = at, months: readonly string[] = shown) => {
    if (picking === null) return monthHasDays(nextMonth(months.at(n < 0 ? 0 : -1)!, n), limits);
    const year = addMonths(day, 12 * n).slice(0, 4);
    return (!min || year >= min.slice(0, 4)) && (!max || year <= max.slice(0, 4));
  };
  const turn = (n: -1 | 1) => {
    const to = nearest(addMonths(at, picking === null ? n : 12 * n), limits);
    const from = picking === null ? nextMonth(shown[0]!, n) : shown[0]!;
    // At the last one the arrow goes off, and the focus to the days.
    follow.current = !canTurn(n, to, monthsShown(from, to, limits, wide));
    go(to, from);
  };
  const arrow = (n: -1 | 1) => (
    <IconButton
      icon={n < 0 ? 'chevron-left' : 'chevron-right'}
      label={
        n < 0
          ? t(picking === null ? 'calendar.earlierMonth' : 'calendar.earlierYear')
          : t(picking === null ? 'calendar.laterMonth' : 'calendar.laterYear')
      }
      disabled={!canTurn(n)}
      onClick={() => turn(n)}
    />
  );

  const weeks = Math.max(...shown.map((month) => weeksOf(month).length));
  return (
    <div
      className={'calendar' + (shown.length > 1 ? ' is-wide' : '')}
      ref={root}
      data-grows={picking === null ? (MOST_WEEKS - weeks) * WEEK : 0}
    >
      {picking !== null ? (
        <div className="cal-year">
          <div className="cal-head">
            <span className="cal-title" id={heading} aria-live="polite">
              {at.slice(0, 4)}
            </span>
            {arrow(-1)}
            {arrow(1)}
          </div>
          <Months
            at={at}
            limits={limits}
            heading={heading}
            onMove={move}
            onPick={(day) => {
              setPicking(null);
              // In the place of the month whose name was pressed.
              move(day, nextMonth(monthOf(day), -picking));
            }}
          />
        </div>
      ) : (
        shown.map((month, i) => (
          <div className="cal-month" key={i}>
            <div className="cal-head">
              {shown.length > 1 && i === 0 ? arrow(-1) : null}
              <button
                type="button"
                className="cal-title"
                aria-label={t('calendar.months', { month: monthName(month) })}
                onClick={() => {
                  setPicking(i);
                  move(nearest(monthOf(at) === month ? at : addMonths(at, i === 0 ? -1 : 1), limits));
                }}
              >
                <span id={heading + i} aria-live="polite">
                  {monthTitle(month)}
                </span>
                <UiIcon name="chevron-down" />
              </button>
              {shown.length > 1 ? null : arrow(-1)}
              {i === shown.length - 1 ? arrow(1) : null}
            </div>
            <Month
              month={month}
              at={at}
              value={value}
              today={today}
              limits={limits}
              dots={dots}
              two={two}
              heading={heading + i}
              onMove={move}
              onPick={onPick}
            />
          </div>
        ))
      )}
      {picking !== null || two ? null : (
        <CalendarFoot
          dots={dots}
          month={shown[0]!}
          onToday={canChoose(today, limits) ? () => onPick(today) : undefined}
        />
      )}
    </div>
  );
}

/** What the dots mean, while the month has one, and "Today". */
function CalendarFoot({
  dots,
  month,
  onToday,
}: {
  dots: Dots | undefined;
  month: string;
  onToday?: (() => void) | undefined;
}) {
  const some = dots && dots.on(firstOfMonth(month), lastOfMonth(month)).size > 0;
  if (!some && !onToday) return null;
  return (
    <div className="cal-foot">
      {some ? <p>{dots.means}</p> : null}
      {onToday ? (
        <Button kind="text" onClick={onToday}>
          {t('calendar.today')}
        </Button>
      ) : null}
    </div>
  );
}

interface MonthProps {
  month: string;
  at: Day;
  value: Day | null;
  today: Day;
  limits: Limits;
  dots: Dots | undefined;
  two: Two | undefined;
  heading: string;
  onMove: (day: Day) => void;
  onPick: (day: Day) => void;
}

function Month({ month, at, value, today, limits, dots, two, heading, onMove, onPick }: MonthProps) {
  const dotted = dots?.on(firstOfMonth(month), lastOfMonth(month));
  const keys = (e: KeyboardEvent) => {
    const to = dayOfKey(e.key, e.shiftKey, at, limits);
    if (to === null) return;
    e.preventDefault();
    onMove(to);
  };
  const band = two?.band;
  /** The band's shape on a day: round where it starts and ends, also at the edges of its month. */
  const bandOn = (day: Day) => {
    if (!band || day < band.from || day > band.to) return undefined;
    const starts = day === band.from || day === firstOfMonth(day);
    const ends = day === band.to || day === lastOfMonth(day);
    return 'in-band' + (starts ? ' is-start' : '') + (ends ? ' is-end' : '');
  };
  return (
    <table
      className="cal-days"
      role="grid"
      aria-labelledby={heading}
      aria-multiselectable={two ? true : undefined}
      onKeyDown={keys}
      onPointerLeave={two ? () => two.onPoint(null) : undefined}
    >
      <thead>
        <tr>
          {WEEKDAYS.map((i) => (
            <th key={i} scope="col" abbr={fmtDate(`2024-01-0${i + 1}`, { weekday: 'long' })}>
              {weekdayLetter(i)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeksOf(month).map((week, w) => (
          <tr key={w}>
            {week.map((day, i) => {
              if (!day || monthOf(day) !== month)
                return (
                  <td key={i} aria-hidden="true">
                    {day ? <span className="cal-before">{Number(day.slice(8))}</span> : null}
                  </td>
                );
              const dot = dotted?.has(day) ?? false;
              const chosen = two ? day === two.from || day === two.to : day === value;
              const says = [
                longDate(day),
                dot && dots!.means,
                two && day === two.from && two.says.from,
                two && day === two.to && two.says.to,
              ];
              return (
                <td
                  key={i}
                  role="gridcell"
                  className={bandOn(day)}
                  aria-selected={chosen || !!(two?.from && two.to && day > two.from && day < two.to)}
                >
                  <button
                    type="button"
                    className={'cal-day' + (chosen ? ' is-chosen' : '') + (dot ? ' has-dot' : '')}
                    data-day={day}
                    data-first={day === at ? '' : undefined}
                    tabIndex={day === at ? 0 : -1}
                    aria-label={says.filter(Boolean).join(', ')}
                    aria-current={day === today ? 'date' : undefined}
                    disabled={!canChoose(day, limits)}
                    onClick={() => onPick(day)}
                    onPointerEnter={two ? () => two.onPoint(day) : undefined}
                    onFocus={two ? () => two.onPoint(day) : undefined}
                  >
                    <span>{Number(day.slice(8))}</span>
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface MonthsProps {
  at: Day;
  limits: Limits;
  heading: string;
  onMove: (day: Day) => void;
  onPick: (day: Day) => void;
}

/** The twelve months of a year: one gives its month, to choose the day in. */
function Months({ at, limits, heading, onMove, onPick }: MonthsProps) {
  const year = at.slice(0, 4);
  return (
    <div
      className="cal-months"
      role="group"
      aria-labelledby={heading}
      onKeyDown={(e) => {
        const to = monthOfKey(e.key, at, limits);
        if (to === null) return;
        e.preventDefault();
        onMove(to);
      }}
    >
      {Array.from({ length: 12 }, (_, i) => {
        const month = `${year}-${String(i + 1).padStart(2, '0')}`;
        const here = month === monthOf(at);
        return (
          <button
            key={month}
            type="button"
            data-first={here ? '' : undefined}
            tabIndex={here ? 0 : -1}
            aria-label={monthName(month)}
            aria-pressed={here}
            disabled={!monthHasDays(month, limits)}
            onClick={() => onPick(nearest(addMonths(at, i + 1 - Number(at.slice(5, 7))), limits))}
          >
            {fmtDate(month + '-01', { month: 'short' })}
          </button>
        );
      })}
    </div>
  );
}
