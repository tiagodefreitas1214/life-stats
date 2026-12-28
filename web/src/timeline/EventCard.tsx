// One event on the timeline: its day, its title, what it says, and its tags as dots with words. Its "⋯" has all that can be
// done with it, and says whose it is.
import { dataStartDay, today } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { focusMenu, Menu, type MenuItem } from '../parts/Menu';
import type { TimelineEvent } from '../repository/types';
import { dayDate, fmtDate, lastOfMonth, longDate, scrollToView } from '../util';
import { nameOf } from './change';
import { TagWords } from './tags';

export interface EventActs {
  onEdit: (ev: TimelineEvent) => void;
  onStats: (ev: TimelineEvent) => void;
  onDelete: (ev: TimelineEvent) => void;
}

const cardId = (id: string) => 'event-' + id;

/** Brings an event into view, with the focus on its menu: once it is drawn. */
export function showEvent(id: string) {
  requestAnimationFrame(() => {
    const card = document.getElementById(cardId(id));
    if (!card) return;
    focusMenu(card);
    scrollToView(card, 'center');
  });
}

export function EventCard({ ev, onEdit, onStats, onDelete }: { ev: TimelineEvent } & EventActs) {
  const start = dataStartDay();
  const items = (): MenuItem[] => [
    { icon: 'square-pen', text: t('common.edit'), onPick: () => onEdit(ev) },
    // Not of a month that ended before anything was logged: Stats has nothing of it.
    ...(start && lastOfMonth(ev.day) >= start
      ? [{ icon: 'chart-line' as const, text: t('timeline.toStats'), onPick: () => onStats(ev) }]
      : []),
    { icon: 'trash', text: t('common.delete'), danger: true, onPick: () => onDelete(ev) },
  ];
  const name = nameOf(ev);
  return (
    <article className="event surface" id={cardId(ev.id)} data-moves={cardId(ev.id)}>
      <div className="ev-date" title={longDate(ev.day)}>
        <b>{fmtDate(ev.day, { day: 'numeric' })}</b>
        <span>{fmtDate(ev.day, { weekday: 'short' })}</span>
      </div>
      <div className="ev-body">
        {ev.title ? (
          <h4 className="ev-title" data-user-text data-about="">
            {ev.title}
          </h4>
        ) : null}
        {ev.text ? (
          <p className="ev-text" data-user-text data-about={ev.title ? undefined : ''}>
            {ev.text}
          </p>
        ) : null}
        {ev.tags.length ? <TagWords tags={ev.tags} /> : null}
      </div>
      <Menu
        label={t('timeline.options', { name })}
        title={{
          mark: <UiIcon name="milestone" />,
          name,
          own: !!ev.title,
          line: ev.title ? dayDate(ev.day, today()) : null,
        }}
        items={items}
      />
    </article>
  );
}
