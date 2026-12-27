// The top of the Log: which day is open, in words and by its date, and how to go to another: the day before or after,
// any past day from the calendar, or back to today. Its menu holds what is done to the whole day now and then: the days
// to fill in and the skipped ones, and deleting everything logged on it.
import { useEffect, useRef } from 'react';
import { activeGroups, loggedDay } from '../data';
import { openCreator } from '../editor/open';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { ListDef } from '../repository/lists';
import { setFillOpen } from '../missing/panel';
import { Button, IconButton } from '../parts/Button';
import { Menu, type MenuItem } from '../parts/Menu';
import { addDays, dayDate, longDate } from '../util';
import { loggedNotShown } from './lists';
import { dayEyebrow } from './model';
import { deleteDay, getDayState, goDay } from './session';

interface DayHeadProps {
  /** The open day and today; null until the data has loaded. */
  day: string | null;
  now: string | null;
  /** The list open, whose name the question before deleting says. */
  list: ListDef | null;
  /** With room for it, "New metric" is here and not under the rows. */
  wide: boolean;
}

export function DayHead({ day, now, list, wide }: DayHeadProps) {
  const past = !!day && !!now && day < now;
  return (
    <div className="dayhead">
      <div className="dayhead-words">
        {/* Where the focus goes when a day opens from the days to fill in. */}
        <h2 id="day-eyebrow" tabIndex={-1}>
          {day && now ? dayEyebrow(day, now) : t('log.today')}
        </h2>
        <p className="hint">
          {day && now ? (
            <time id="day-label" dateTime={day} title={longDate(day)}>
              {dayDate(day, now)}
            </time>
          ) : (
            <span id="day-label">—</span>
          )}
          {past ? (
            <Button kind="text" id="day-today" onClick={() => void goDay(now)}>
              {t('log.backToToday')}
            </Button>
          ) : null}
        </p>
      </div>
      <div className="dayhead-go">
        <IconButton
          id="day-prev"
          icon="chevron-left"
          label={t('log.previousDay')}
          disabled={!day}
          onClick={() => day && void goDay(addDays(day, -1))}
        />
        <IconButton
          id="day-next"
          icon="chevron-right"
          label={t('log.nextDay')}
          disabled={!past}
          onClick={() => day && void goDay(addDays(day, 1))}
        />
        <DayPicker day={day} max={now ?? undefined} />
        {wide && day ? (
          <Button icon="plus" onClick={() => void openCreator()}>
            {t('editor.newMetric')}
          </Button>
        ) : null}
        {day && now ? (
          <Menu
            label={t('log.dayMenu')}
            title={{ name: dayEyebrow(day, now), line: dayDate(day, now) }}
            items={() => itemsOf(day, list)}
          />
        ) : null}
      </div>
    </div>
  );
}

function itemsOf(day: string, list: ListDef | null): MenuItem[] {
  const fill: MenuItem = {
    icon: 'calendar-check',
    text: t('log.toFill'),
    onPick: () => {
      setFillOpen(true);
      document.getElementById('fill-head')?.focus();
    },
  };
  if (!shownLogged(day)) return [fill];
  return [
    fill,
    {
      icon: 'trash',
      text: t(list ? 'log.deleteWholeDay' : 'log.deleteDay'),
      danger: true,
      onPick: () => void deleteDay(list ? { count: loggedNotShown(day, list), list: list.list.name } : undefined),
    },
  ];
}

/** True when a metric the Log asks for has something logged on `day`: what "Delete this day" would delete. */
function shownLogged(day: string): boolean {
  const logged = loggedDay(day);
  return (
    !!logged &&
    activeGroups().some((g) => g.metrics.some((m) => m.metric.id in logged.values || m.metric.id in logged.taps))
  );
}

/**
 * The calendar: the browser's own date picker under an icon. Pressed, it opens; reached with the keyboard, the date
 * itself shows, to type or to open. It listens to the native change event, not React's onChange (which follows every
 * input event); if the day can't change (its changes failed to save and the person keeps them), it shows the open day
 * again. It waits until a day is open: before the data has loaded there is no today to move from.
 */
function DayPicker({ day, max }: { day: string | null; max?: string }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current) input.current.value = day ?? '';
  }, [day]);
  useEffect(() => {
    const node = input.current;
    if (!node) return;
    const onPick = () => {
      if (!node.value) return;
      void goDay(node.value).then((moved) => {
        if (!moved) node.value = getDayState().day ?? '';
      });
    };
    node.addEventListener('change', onPick);
    return () => node.removeEventListener('change', onPick);
  }, []);
  return (
    <span className="daypick btn btn-soft btn-icon">
      <UiIcon name="calendar-days" />
      <input
        type="date"
        id="day-pick"
        aria-label={t('log.pickDay')}
        title={t('log.pickDay')}
        ref={input}
        max={max}
        disabled={!day}
        onMouseDown={(e) => {
          if (document.activeElement !== e.currentTarget) e.preventDefault(); // the calendar, not the typed date
        }}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            e.currentTarget.focus(); // a browser that opens none: the date itself, to type
          }
        }}
      />
    </span>
  );
}
