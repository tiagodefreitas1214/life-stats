// The first side of Timeline: the events, newest first and by month, each month with its numbers under it.
import { memo } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { events } from '../data';
import { t } from '../i18n';
import { Button } from '../parts/Button';
import { Empty } from '../parts/surfaces';
import type { TimelineEvent } from '../repository/types';
import { monthTitle, plural } from '../util';
import { EventCard, type EventActs } from './EventCard';
import { groupByMonth } from './events';
import { MonthNumbers } from './MonthNumbers';

interface EventsSideProps {
  /** The events that the search and the tags let through. */
  shown: TimelineEvent[];
  acts: EventActs;
  onNew: () => void;
  /** The year goals are what is on screen: it stays as it was drawn. */
  skip: boolean;
}

export const EventsSide = memo(Events, (_, { skip }) => skip);

function Events({ shown, acts, onNew }: EventsSideProps) {
  if (!events.length)
    return (
      <Empty
        icon="milestone"
        actions={
          <Button kind="main" icon="plus" onClick={onNew}>
            {t('timeline.addFirst')}
          </Button>
        }
      >
        {t('timeline.empty')}
      </Empty>
    );
  if (!shown.length) return <div className="empty">{t('timeline.noMatch')}</div>;
  return groupByMonth(shown).map(({ month, list }) => (
    <CardBoundary key={month} name="month">
      <section className="ev-month" data-moves={'month-' + month} aria-label={monthTitle(month)}>
        <div className="ev-monthhead">
          <h3>{monthTitle(month)}</h3>
          <span className="hint">{plural(list.length, 'event')}</span>
        </div>
        {list.map((ev) => (
          <EventCard key={ev.id} ev={ev} {...acts} />
        ))}
        <MonthNumbers month={month} />
      </section>
    </CardBoundary>
  ));
}
