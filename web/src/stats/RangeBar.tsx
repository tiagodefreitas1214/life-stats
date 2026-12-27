// What Stats is on, above everything it rules (docs/specs/design.md, "Stats, part by part"): the range by name, the
// arrows to the one before or after, the dates it covers, which open two dates or two events to go between, and how
// the main chart groups its days.
import { useId, useState, type ReactNode } from 'react';
import { dataStartDay, events, today } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { IconButton } from '../parts/Button';
import { Choice } from '../parts/choices';
import { DateBox } from '../parts/DateField';
import { isDay } from '../parts/readDate';
import { Option, Select } from '../parts/Select';
import type { Gran } from '../stats';
import type { AmountGran } from './amounts';
import { excerpt, shortDate } from '../util';
import { chooseDates, chooseGran, chooseRange, goToRange, pickingDates, stepFrom, type StatsPlace } from './place';
import { RANGES, rangeLabel, type NamedRange, type RangeShown } from './range';

const GRANS: readonly Gran[] = ['day', 'week', 'month'];

interface Props {
  place: StatsPlace;
  shown: RangeShown;
  /** The grouping of the chart now, and those its range has room for. */
  gran: AmountGran;
  offered: readonly Gran[];
}

export function RangeBar({ place, shown, gran, offered }: Props) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const label = rangeLabel(shown, today());
  // Two dates that are a month, or another range with a name, are that range here too.
  const named = pickingDates(place) || shown.range === 'custom' ? null : shown.range;
  const arrow = (by: -1 | 1) => {
    const to = stepFrom(shown, by);
    return (
      <IconButton
        icon={by < 0 ? 'chevron-left' : 'chevron-right'}
        label={t(by < 0 ? 'range.earlier' : 'range.later')}
        className="is-plain"
        disabled={!to}
        onClick={() => to && goToRange(to)}
      />
    );
  };
  return (
    <div className="rangebar">
      <Choice<NamedRange>
        label={t('range.label')}
        options={RANGES.map((value) => ({ value, text: t('range.' + value) }))}
        value={named}
        onChange={chooseRange}
        // Pressed again from an earlier one: back to the one still running.
        onAgain={chooseRange}
      />
      <div className="rangebar-when">
        {arrow(-1)}
        <button
          type="button"
          className="btn rangebar-dates"
          aria-expanded={open}
          aria-controls={panel}
          title={t('range.pick')}
          onClick={() => setOpen(!open)}
        >
          <UiIcon name="calendar-days" />
          <span aria-live="polite">{label}</span>
        </button>
        {arrow(1)}
      </div>
      <Choice<AmountGran>
        label={t('range.groupBy')}
        // By year only where even the months have no room: nobody picks it, but it is what the chart shows.
        options={[...GRANS, ...(gran === 'year' ? [gran] : [])].map((value) => ({
          value,
          text: t('range.by.' + value),
          disabled: value !== gran && !offered.some((g) => g === value),
        }))}
        value={gran}
        onChange={(value) => value !== 'year' && chooseGran(value)}
      />
      <div id={panel} className="rangebar-pick" hidden={!open}>
        {open ? <Dates place={place} shown={shown} /> : null}
      </div>
    </div>
  );
}

/** Two dates, or from one event of the Timeline to another. While one date is empty, the boxes show what was picked. */
function Dates({ place, shown }: { place: StatsPlace; shown: RangeShown }) {
  const picking = pickingDates(place);
  const from = picking ? place.from : shown.from;
  const to = picking ? place.to : shown.to;
  const now = today();
  const start = dataStartDay() ?? now;
  /** What was typed in each box and isn't a day: it stays in its box, and Stats where it was. */
  const [unread, setUnread] = useState<Record<string, string | undefined>>({});
  const date = (id: string, text: string, value: string, change: (v: string) => void): ReactNode => (
    <div className="field">
      <label htmlFor={id} id={id + '-label'}>
        {text}
      </label>
      <DateBox
        id={id}
        labelledBy={id + '-label'}
        value={unread[id] ?? value}
        today={now}
        min={start}
        max={now}
        onChange={(v) => {
          const day = !v || isDay(v);
          setUnread((all) => ({ ...all, [id]: day ? undefined : v }));
          if (day) change(v);
        }}
      />
    </div>
  );
  const days = eventDays(start, now);
  const event = (id: string, text: string, value: string, none: string, change: (v: string) => void) => (
    <label htmlFor={id}>
      {text}
      <Select id={id} value={days.some((d) => d.day === value) ? value : ''} onChange={change}>
        <Option value="" text={none} />
        {days.map((d) => (
          <Option key={d.day} value={d.day} text={d.words} userText />
        ))}
      </Select>
    </label>
  );
  return (
    <>
      {date('r-from', t('range.from'), from, (v) => chooseDates(v, to))}
      {date('r-to', t('range.to'), to, (v) => chooseDates(from, v))}
      {days.length ? (
        <>
          {/* "Since the move": from an event to today, until the other end is picked too. */}
          {event('r-from-event', t('range.fromEvent'), from, t('range.anEvent'), (v) => v && chooseDates(v, now))}
          {event('r-to-event', t('range.toEvent'), to, t('range.today'), (v) => chooseDates(from, v || now))}
        </>
      ) : null}
    </>
  );
}

/** The days with an event, newest first, each with its events' words: two on one day are the same end of a range. */
function eventDays(start: string, now: string): { day: string; words: string }[] {
  const byDay = new Map<string, string[]>();
  for (const e of events) {
    if (e.day < start || e.day > now) continue;
    byDay.set(e.day, [...(byDay.get(e.day) ?? []), excerpt(e.title || e.text)]);
  }
  return [...byDay]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, words]) => ({ day, words: shortDate(day) + ' · ' + words.join(', ') }));
}
