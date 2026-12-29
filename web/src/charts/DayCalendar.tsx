// The main chart of a yes or no and of levels, by day (stats/calendar.ts plans it): one calendar with a week per row, a
// small month beside another, or the twelve of a year, where a month's name opens it and, on a phone, all of it does. It
// is laid out by the browser, so its words grow with the text size and it fits any width; styles/chart-calendar.css has the sizes of
// the dots.
import { memo, type CSSProperties, type ReactNode } from 'react';
import { StatusSign } from '../components/StatusMark';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { Day } from '../model/types';
import { statusWord } from '../stats';
import type { Calendar, DayDot, MonthBlock, Tally, WeekRow } from '../stats/calendar';
import { capital, fmtDate, monthName, weekdayAbbr, weekdayLetter, WEEKDAYS } from '../util';
import { Reading } from './Reading';

interface Props {
  calendar: Calendar;
  name: string;
  spoken: (i: number) => string;
  label: (i: number) => ReactNode;
  onOpen?: (i: number) => void;
  /** A month of a year is pressed: its first day. */
  onMonth: (day: Day) => void;
}

/** Half of what a finger covers: a press this near a day is on it. */
const NEAR = 22;

/** The day under a point: its whole cell counts, not only its dot, and a press just beside one, or as it is drawn in. */
function dayAt(box: HTMLElement, x: number, y: number): string | null {
  const r = box.getBoundingClientRect();
  const [px, py] = [r.left + x, r.top + y];
  const under = document.elementFromPoint?.(px, py)?.closest<HTMLElement>('[data-day]');
  if (under && box.contains(under)) return under.dataset.day!;
  let best: string | null = null;
  let least = NEAR;
  for (const cell of box.querySelectorAll<HTMLElement>('[data-day]')) {
    const c = cell.getBoundingClientRect();
    const far = Math.hypot(Math.max(c.left - px, 0, px - c.right), Math.max(c.top - py, 0, py - c.bottom));
    if (far < least) [best, least] = [cell.dataset.day!, far];
  }
  return best;
}

export function DayCalendar({ calendar, name, spoken, label, onOpen, onMonth }: Props) {
  const { days, weeks, months, year } = calendar;
  return (
    <Reading
      className="is-calendar"
      name={name}
      count={days.length}
      at={(box, x, y) => {
        const day = dayAt(box, x, y);
        const i = day === null ? -1 : days.indexOf(day);
        return i < 0 ? null : i;
      }}
      // Up and down go a week, as the rows do.
      step={(i, key) => (key === 'ArrowUp' ? i - 7 : key === 'ArrowDown' ? i + 7 : null)}
      spoken={spoken}
      label={label}
      onOpen={onOpen}
      under={year}
    >
      {(i) => {
        const on = i === null ? null : days[i]!;
        return weeks ? (
          <div className="daycal reveal" data-rows={weeks.length}>
            <div className="daycal-row daycal-head">
              {WEEKDAYS.map((k) => (
                <span key={k}>
                  <span className="is-full">{weekdayAbbr(k)}</span>
                  <span className="is-short">{weekdayLetter(k)}</span>
                </span>
              ))}
              <span className="daycal-tally">
                {weeks.some((w) => w.tally) ? (
                  <>
                    <span className="is-full">{t('daycal.week')}</span>
                    <span className="is-short">{t('range.by.week')}</span>
                  </>
                ) : null}
              </span>
            </div>
            {weeks.map((w) => (
              <Week key={w.start} week={w} on={w.days.some((d) => d?.day === on) ? on : null} />
            ))}
          </div>
        ) : (
          <div className="monthgrid reveal" data-year={year || undefined}>
            {months.map((m) => (
              <Month
                key={m.month}
                block={m}
                on={on?.startsWith(m.month) ? on : null}
                onOpen={year ? onMonth : undefined}
              />
            ))}
          </div>
        );
      }}
    </Reading>
  );
}

const Week = memo(function Week({ week, on }: { week: WeekRow; on: Day | null }) {
  return (
    <div className="daycal-row">
      {week.days.map((d, k) => (
        <Cell key={k} d={d} on={d !== null && d.day === on} dated />
      ))}
      <span className="daycal-tally">{week.tally ? <WeekTally tally={week.tally} /> : null}</span>
    </div>
  );
});

function WeekTally({ tally }: { tally: Tally }) {
  const { mark } = tally;
  return (
    <>
      {mark && !mark.open ? (
        <span className={'sign s-' + mark.status}>
          <StatusSign status={mark.status} side={mark.side} />
        </span>
      ) : null}
      <span className="tally-words">
        <b className="is-full">{tally.text}</b>
        <b className="is-short">{tally.short}</b>
        {mark ? (
          <span className="is-full">{mark.open ? t('daycal.soFar') : statusWord(mark.status, false, mark.side)}</span>
        ) : null}
      </span>
    </>
  );
}

interface MonthProps {
  block: MonthBlock;
  on: Day | null;
  /** In a year: opens the month. */
  onOpen?: (day: Day) => void;
}

const Month = memo(function Month({ block, on, onOpen }: MonthProps) {
  const { month, rows, tally } = block;
  const first = month + '-01';
  return (
    <div className="monthblock" data-empty={!rows.length || undefined}>
      <div className="monthblock-head">
        {onOpen ? <YearMonth block={block} onOpen={onOpen} /> : null}
        {onOpen ? null : <b title={monthName(month)}>{fmtDate(first, { month: 'long' })}</b>}
        {tally ? (
          <span aria-hidden={!!onOpen || undefined}>
            {onOpen ? tally.short : tally.text}
            {tally.mark ? (
              <span className={'sign s-' + tally.mark.status}>
                <StatusSign status={tally.mark.status} side={tally.mark.side} />
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      {onOpen ? null : (
        <div className="monthblock-row is-head">
          {WEEKDAYS.map((k) => (
            <span key={k}>{weekdayLetter(k)}</span>
          ))}
        </div>
      )}
      {rows.map((row, k) => (
        <div key={k} className="monthblock-row" aria-hidden={!!onOpen || undefined}>
          {row.map((d, n) => (
            <Cell key={n} d={d} on={d !== null && d.day === on} />
          ))}
        </div>
      ))}
    </div>
  );
});

/** The name of a month in a year: the way into it, with what it came to; only its name while it has no day to show. */
function YearMonth({ block: { month, rows, tally }, onOpen }: { block: MonthBlock; onOpen: (day: Day) => void }) {
  const first = month + '-01';
  const names = (['long', 'short'] as const).map((width) => (
    <span key={width} className={width === 'long' ? 'is-full' : 'is-short'}>
      {capital(fmtDate(first, { month: width }))}
    </span>
  ));
  if (!rows.length) return <b>{names}</b>;
  const mark = tally?.mark;
  const said = [tally?.text, mark && statusWord(mark.status, mark.open, mark.side)].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      className="monthblock-open"
      aria-label={capital(monthName(month)) + (said ? ': ' + said : '')}
      onClick={() => onOpen(first)}
    >
      {names}
    </button>
  );
}

/** One day: its date where there is room, its dot, and a diamond for an event of the Timeline. */
function Cell({ d, on, dated }: { d: DayDot | null; on: boolean; dated?: boolean }) {
  if (!d) return <span className="daycell" />;
  const first = d.day.endsWith('-01');
  return (
    <span
      className="daycell"
      data-day={d.off ? undefined : d.day}
      data-pointed={on || undefined}
      data-off={d.off || undefined}
      data-outside={d.outside || undefined}
      data-joined={d.joined || undefined}
      data-on={on || undefined}
    >
      {dated ? (
        <span className="date">
          {/* The first of a month says which month, once the range holds two. */}
          {fmtDate(d.day, first && d.outside ? { day: 'numeric', month: 'short' } : { day: 'numeric' })}
        </span>
      ) : null}
      <Dot dot={d.dot} size={d.size} />
      {d.event ? <span className="diamond" /> : null}
    </span>
  );
}

/** A day's mark; also in the legend. */
export function Dot({ dot, size = 0 }: { dot: DayDot['dot']; size?: number }) {
  if (dot === 'none') return <span className="dot" />;
  if (dot === 'paused' || dot === 'skipped')
    return (
      <span className="dot" data-dot={dot}>
        <UiIcon name={dot === 'paused' ? 'circle-pause' : 'skip-forward'} />
      </span>
    );
  return (
    <span className="dot" data-dot={dot}>
      <span className="ink" style={{ '--share': size } as CSSProperties} />
    </span>
  );
}
