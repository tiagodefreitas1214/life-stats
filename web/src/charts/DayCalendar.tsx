// The main chart of things done on days, by day (stats/calendar.ts plans it): one calendar with a week per row, or a
// small month beside another. It is laid out by the browser, so its words grow with the text size and it fits any
// width; style.css has the sizes of the dots.
import { memo, type CSSProperties, type ReactNode } from 'react';
import { StatusSign } from '../components/StatusMark';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { Day } from '../model/types';
import { statusWord } from '../stats';
import type { Calendar, DayDot, MonthBlock, Tally, WeekRow } from '../stats/calendar';
import { fmtDate, monthName, weekdayAbbr, weekdayLetter, WEEKDAYS } from '../util';
import { Reading } from './Reading';

interface Props {
  calendar: Calendar;
  name: string;
  spoken: (i: number) => string;
  label: (i: number) => ReactNode;
  onOpen?: (i: number) => void;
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

export function DayCalendar({ calendar, name, spoken, label, onOpen }: Props) {
  const { days, weeks, months } = calendar;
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
      anchor={(box, i) => {
        const cell = box.querySelector<HTMLElement>(`[data-day="${days[i]}"]`);
        if (!cell) return null;
        const [a, b] = [box.getBoundingClientRect(), cell.getBoundingClientRect()];
        return { x: b.left - a.left + b.width / 2, half: b.width / 2 + 8, y: b.top - a.top - 12 };
      }}
      // Up and down go a week, as the rows do.
      step={(i, key) => (key === 'ArrowUp' ? i - 7 : key === 'ArrowDown' ? i + 7 : null)}
      spoken={spoken}
      label={label}
      onOpen={onOpen}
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
          <div className="monthgrid reveal">
            {months.map((m) => (
              <Month key={m.month} block={m} on={on?.startsWith(m.month) ? on : null} />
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
          <StatusSign status={mark.status} />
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

const Month = memo(function Month({ block, on }: { block: MonthBlock; on: Day | null }) {
  const { month, rows, tally } = block;
  return (
    <div className="monthblock">
      <div className="monthblock-head">
        <b title={monthName(month)}>{fmtDate(month + '-01', { month: 'long' })}</b>
        {tally ? (
          <span>
            {tally.text}
            {tally.mark ? (
              <span className={'sign s-' + tally.mark.status}>
                <StatusSign status={tally.mark.status} />
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      <div className="monthblock-row is-head">
        {WEEKDAYS.map((k) => (
          <span key={k}>{weekdayLetter(k)}</span>
        ))}
      </div>
      {rows.map((row, k) => (
        <div key={k} className="monthblock-row">
          {row.map((d, n) => (
            <Cell key={n} d={d} on={d !== null && d.day === on} />
          ))}
        </div>
      ))}
    </div>
  );
});

/** One day: its date where there is room, its dot, and a diamond for an event of the Timeline. */
function Cell({ d, on, dated }: { d: DayDot | null; on: boolean; dated?: boolean }) {
  if (!d) return <span className="daycell" />;
  const first = d.day.endsWith('-01');
  return (
    <span
      className="daycell"
      data-day={d.off ? undefined : d.day}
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
      <Dot dot={d.dot} size={d.size} text={dated ? d.text : ''} />
      {d.event ? <span className="diamond" /> : null}
    </span>
  );
}

/** A day's mark; also in the legend. */
export function Dot({ dot, size = 0, text = '' }: { dot: DayDot['dot']; size?: number; text?: string }) {
  if (dot === 'none') return <span className="dot" />;
  if (dot === 'paused' || dot === 'skipped')
    return (
      <span className="dot" data-dot={dot}>
        <UiIcon name={dot === 'paused' ? 'circle-pause' : 'skip-forward'} />
      </span>
    );
  return (
    <span className="dot" data-dot={dot}>
      <span className="ink" style={{ '--share': size } as CSSProperties}>
        {text}
      </span>
    </span>
  );
}
