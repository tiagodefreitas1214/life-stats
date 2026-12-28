// The top of the Log: which day is open, in words and by its date, and how to go to another: the day before or after,
// any past day from the calendar, or back to today. Its menu holds what is done to the whole day now and then: the days
// to fill in and the skipped ones, and deleting everything logged on it.
import { useRef, useState } from 'react';
import { activeGroups, loggedDay } from '../data';
import { openCreator } from '../editor/open';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { ListDef } from '../repository/lists';
import { daysToFill } from '../missing/days';
import { setFillOpen } from '../missing/panel';
import { Button, IconButton } from '../parts/Button';
import { Calendar } from '../parts/Calendar';
import { Menu, type MenuItem } from '../parts/Menu';
import { Popup } from '../parts/Popup';
import { addDays, dayDate, longDate } from '../util';
import { loggedNotShown } from './lists';
import { dayEyebrow } from './model';
import { deleteDay, goDay } from './session';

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
      <div className="dayhead-words" data-about="">
        {/* Where the focus goes when a day opens from the days to fill in. */}
        <h2 id="day-eyebrow" tabIndex={-1} data-name="">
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
        <DayPicker day={day} now={now} />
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
      text: t(list ? 'log.deleteWholeDay' : 'log.deleteThisDay'),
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

/** The calendar: any day up to today, with a dot under those "Days to fill in" lists. It waits until a day is open. */
function DayPicker({ day, now }: { day: string | null; now: string | null }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        id="day-pick"
        className="btn btn-soft btn-icon"
        aria-label={t('log.pickDay')}
        title={t('log.pickDay')}
        aria-expanded={open}
        disabled={!day || !now}
        onClick={() => setOpen(!open)}
      >
        <UiIcon name="calendar-days" />
      </button>
      {open && day && now ? (
        <Popup opener={button} label={t('log.pickDay')} onClose={() => setOpen(false)}>
          <Calendar
            value={day}
            today={now}
            max={now}
            dots={{ on: daysToFill, means: t('calendar.toFill') }}
            onPick={(picked) => {
              setOpen(false);
              void goDay(picked);
            }}
          />
        </Popup>
      ) : null}
    </>
  );
}
