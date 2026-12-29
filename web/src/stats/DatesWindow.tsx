// Two dates for Stats, on one calendar (design/stats.md, "Two dates in Stats"): pressed on it, typed in their boxes, or
// from an event of the Timeline. Stats stays as it is until "See 16 days"; closed in any other way, nothing has
// changed. What each press and each date gives is in twoDates.ts.
import { useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Steady } from '../components/Steady';
import { useTwoMonths } from '../components/useWide';
import { dataStartDay, events, today } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { Day } from '../model/types';
import { Button } from '../parts/Button';
import { Calendar } from '../parts/Calendar';
import { Chip } from '../parts/choices';
import { DateBox } from '../parts/DateField';
import { Popup } from '../parts/Popup';
import { isDay, writeDate } from '../parts/readDate';
import { daysInclusive, excerpt } from '../util';
import { chooseDates } from './place';
import type { RangeShown } from './range';
import {
  bandOf,
  daysPicked,
  pressed,
  pressedEvent,
  spanOf,
  startWith,
  typed,
  waitingFor,
  type TwoDates,
} from './twoDates';

/** The events in view before "More": the last ones. */
const EVENTS_IN_VIEW = 3;

interface Props {
  /** The button it opened from. */
  opener: RefObject<HTMLElement | null>;
  /** What Stats is on now. */
  shown: RangeShown;
  onClose: () => void;
}

export function DatesWindow({ opener, shown, onClose }: Props) {
  /** Two months, with the button beside the boxes; without the room, one month and the button at the foot. */
  const roomy = useTwoMonths();
  const now = today();
  const start = dataStartDay() ?? now;
  const [at, setAt] = useState(() => startWith(shown));
  const [pointed, setPointed] = useState<Day | null>(null);
  /** Every event, in the calendar's place. */
  const [listing, setListing] = useState(false);
  const days = useRef<HTMLDivElement>(null);
  const fromList = useRef(false);
  // An event picked from the list takes it away: the focus goes to its day.
  useLayoutEffect(() => {
    if (listing || !fromList.current) return;
    fromList.current = false;
    days.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }, [listing]);

  const span = spanOf(at);
  const [from, to] = [isDay(at.from) ? at.from : null, isDay(at.to) ? at.to : null];
  const see = (e: FormEvent) => {
    e.preventDefault();
    if (!span) return;
    if (span.from !== shown.from || span.to !== shown.to) chooseDates(span.from, span.to);
    onClose();
  };
  const box = (side: 'from' | 'to') => (
    <div className={'field' + (at.next === side ? ' is-next' : '')}>
      <label htmlFor={'r-' + side} id={`r-${side}-label`}>
        {t('range.' + side)}
      </label>
      <DateBox
        id={'r-' + side}
        labelledBy={`r-${side}-label`}
        alone
        value={at[side]}
        today={now}
        min={side === 'to' && from ? from : start}
        max={now}
        onChange={(value) => setAt((was) => typed(was, side, value, { today: now, min: start, max: now }))}
        onFocus={() => setAt((was) => waitingFor(was, side))}
      />
    </div>
  );
  const button = (
    <Button kind="main" type="submit" disabled={!span}>
      <Steady widest={[t('range.see', { count: daysInclusive(start, now) })]}>
        {span ? t('range.see', { count: daysPicked(at) }) : t('range.seeNone')}
      </Steady>
    </Button>
  );
  const pickEvent = (day: Day) => {
    setAt((was) => pressedEvent(was, day, now));
    fromList.current = listing;
    setListing(false);
  };

  return (
    <Popup opener={opener} label={t('range.pick')} onClose={onClose}>
      <form className={'twodates' + (roomy ? ' is-roomy' : '')} onSubmit={see}>
        <div className="twodates-boxes">
          {box('from')}
          {box('to')}
          {roomy ? button : null}
        </div>
        <div className="twodates-days" ref={days}>
          <div inert={listing}>
            <Calendar
              // The one just given: its month is on screen for the next.
              value={at.next === 'to' ? from : (to ?? from)}
              today={now}
              min={start}
              max={now}
              wide={roomy}
              onPick={(day) => setAt((was) => pressed(was, day))}
              two={{
                from,
                to,
                band: bandOf(at, pointed),
                says: { from: t('range.from'), to: t('range.to') },
                onPoint: setPointed,
              }}
            />
          </div>
          {listing ? <EventList start={start} now={now} at={at} onPick={pickEvent} /> : null}
        </div>
        <Events
          start={start}
          now={now}
          at={at}
          onPick={pickEvent}
          listing={listing}
          onList={() => setListing(!listing)}
        />
        {roomy ? null : <div className="twodates-see">{button}</div>}
      </form>
    </Popup>
  );
}

interface EventsProps {
  start: Day;
  now: Day;
  at: TwoDates;
  onPick: (day: Day) => void;
}

/** The last events, and the way to all of them. After the "From", another one is the "To". */
function Events({ start, now, at, onPick, listing, onList }: EventsProps & { listing: boolean; onList: () => void }) {
  const days = eventDays(start, now);
  if (!days.length) return null;
  return (
    <div className="twodates-events" role="group" aria-labelledby="r-events">
      <span id="r-events">{t(at.next === 'to' ? 'range.toEvent' : 'range.fromEvent')}</span>
      {days.slice(0, EVENTS_IN_VIEW).map(({ day, words }) => (
        <Chip key={day} on={day === at.from || day === at.to} onClick={() => onPick(day)}>
          <UiIcon name="milestone" />
          <span className="cut" data-user-text title={writeDate(day)}>
            {words}
          </span>
        </Chip>
      ))}
      {days.length > EVENTS_IN_VIEW ? (
        <Button kind="text" aria-expanded={listing} onClick={onList}>
          {t(listing ? 'range.fewerEvents' : 'range.moreEvents')}
        </Button>
      ) : null}
    </div>
  );
}

function EventList({ start, now, at, onPick }: EventsProps) {
  return (
    <ul className="twodates-list">
      {eventDays(start, now).map(({ day, words }, i) => (
        <li key={day}>
          <button
            type="button"
            aria-pressed={day === at.from || day === at.to}
            autoFocus={i === 0}
            onClick={() => onPick(day)}
          >
            <span data-user-text>{words}</span>
            <time dateTime={day}>{writeDate(day)}</time>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The days with an event, newest first, each with its events' words: two on one day are the same end of a range. */
function eventDays(start: Day, now: Day): { day: Day; words: string }[] {
  const byDay = new Map<Day, string[]>();
  for (const e of events) {
    if (e.day < start || e.day > now) continue;
    byDay.set(e.day, [...(byDay.get(e.day) ?? []), excerpt(e.title || e.text)]);
  }
  return [...byDay].sort(([a], [b]) => (a < b ? 1 : -1)).map(([day, words]) => ({ day, words: words.join(', ') }));
}
