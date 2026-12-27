// The app's own calendar (design.md, "The calendar"): a month to choose a day from, and behind its name the twelve months
// of a year. Its rules are in month.ts. By the keyboard it is one stop, moved with the arrows by day and by week, with
// Page Up and Page Down by month, with Shift too by year, and with Home and End in the week; for a screen reader it is a
// grid, each day said in full. On the Log a dot under a day says that something is still to fill in.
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
import { addMonths, canChoose, dayOfKey, monthHasDays, monthOfKey, nearest, weeksOf, type Limits } from './month';

/** Days with a dot under them. */
export interface Dots {
  /** Those of the days between two, asked only for the month on screen. */
  on: (from: Day, to: Day) => ReadonlySet<Day>;
  /** What a dot says, under the calendar and after the day for a screen reader. */
  means: string;
}

export interface CalendarProps extends Limits {
  /** The day chosen; null for none yet. */
  value: Day | null;
  today: Day;
  onPick: (day: Day) => void;
  dots?: Dots | undefined;
}

/** The height of a week, and the weeks of the longest month: how much taller the calendar can still get. */
const WEEK = 44;
const MOST_WEEKS = 6;

export function Calendar({ value, today, min, max, onPick, dots }: CalendarProps) {
  const limits: Limits = { min, max };
  /** The day the keys move from; its month is the one on screen. */
  const [at, setAt] = useState(() => nearest(value ?? today, limits));
  const [months, setMonths] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const follow = useRef(false);
  const heading = useId();
  // The focus goes with what a key or a choice moved to, once it is drawn.
  useLayoutEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    root.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  });

  const month = monthOf(at);
  const go = (day: Day, withFocus: boolean) => {
    follow.current = withFocus;
    setAt(day);
  };
  /** An arrow above, by month or, over the twelve months, by year. At the last one it goes off, and the focus to the days. */
  const by = months ? 12 : 1;
  const canGo = (from: Day, n: number) => {
    const to = addMonths(from, n);
    if (!months) return monthHasDays(monthOf(to), limits);
    const year = to.slice(0, 4);
    return (!min || year >= min.slice(0, 4)) && (!max || year <= max.slice(0, 4));
  };
  const arrow = (n: -1 | 1) => (
    <IconButton
      icon={n < 0 ? 'chevron-left' : 'chevron-right'}
      label={
        n < 0
          ? t(months ? 'calendar.earlierYear' : 'calendar.earlierMonth')
          : t(months ? 'calendar.laterYear' : 'calendar.laterMonth')
      }
      disabled={!canGo(at, n * by)}
      onClick={() => {
        const to = nearest(addMonths(at, n * by), limits);
        go(to, !canGo(to, n * by));
      }}
    />
  );

  return (
    <div className="calendar" ref={root}>
      <div className="cal-head">
        {months ? (
          <span className="cal-title" id={heading} aria-live="polite">
            {at.slice(0, 4)}
          </span>
        ) : (
          <button
            type="button"
            className="cal-title"
            aria-label={t('calendar.months', { month: monthName(month) })}
            onClick={() => {
              follow.current = true;
              setMonths(true);
            }}
          >
            <span id={heading} aria-live="polite">
              {monthTitle(month)}
            </span>
            <UiIcon name="chevron-down" />
          </button>
        )}
        {arrow(-1)}
        {arrow(1)}
      </div>
      {months ? (
        <Months
          at={at}
          limits={limits}
          heading={heading}
          onMove={(day) => go(day, true)}
          onPick={(day) => {
            setMonths(false);
            go(day, true);
          }}
        />
      ) : (
        <Month
          month={month}
          at={at}
          value={value}
          today={today}
          limits={limits}
          dots={dots}
          heading={heading}
          onMove={(day) => go(day, true)}
          onPick={onPick}
        />
      )}
      {months ? null : (
        <CalendarFoot dots={dots} month={month} onToday={canChoose(today, limits) ? () => onPick(today) : undefined} />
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
  heading: string;
  onMove: (day: Day) => void;
  onPick: (day: Day) => void;
}

function Month({ month, at, value, today, limits, dots, heading, onMove, onPick }: MonthProps) {
  const weeks = weeksOf(month);
  const dotted = dots?.on(firstOfMonth(month), lastOfMonth(month));
  const keys = (e: KeyboardEvent) => {
    const to = dayOfKey(e.key, e.shiftKey, at, limits);
    if (to === null) return;
    e.preventDefault();
    onMove(to);
  };
  return (
    <table
      className="cal-days"
      role="grid"
      aria-labelledby={heading}
      onKeyDown={keys}
      data-grows={(MOST_WEEKS - weeks.length) * WEEK}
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
        {weeks.map((week, w) => (
          <tr key={w}>
            {week.map((day, i) => {
              if (!day || monthOf(day) !== month)
                return (
                  <td key={i} aria-hidden="true">
                    {day ? <span className="cal-before">{Number(day.slice(8))}</span> : null}
                  </td>
                );
              const dot = dotted?.has(day) ?? false;
              return (
                <td key={i} role="gridcell" aria-selected={day === value}>
                  <button
                    type="button"
                    className={'cal-day' + (dot ? ' has-dot' : '')}
                    data-day={day}
                    data-first={day === at ? '' : undefined}
                    tabIndex={day === at ? 0 : -1}
                    aria-label={longDate(day) + (dot ? ', ' + dots!.means : '')}
                    aria-current={day === today ? 'date' : undefined}
                    disabled={!canChoose(day, limits)}
                    onClick={() => onPick(day)}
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
