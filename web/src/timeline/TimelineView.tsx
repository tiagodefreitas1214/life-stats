// The Timeline: what was going on in your life, so the numbers can be read in context years later. The events come first,
// newest first and by month, each month with its numbers under it; the form for a new one or an edit opens when it is
// asked for (EventForm.tsx). Above, a button that opens the search, and one row of tags.
import { useRef, useState } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { DEFS, events } from '../data';
import { t } from '../i18n';
import { showView } from '../nav';
import { Button, IconButton } from '../parts/Button';
import { Empty } from '../parts/surfaces';
import type { TimelineEvent } from '../repository/types';
import { showNotice } from '../shell/notice';
import { openMonthOf } from '../stats/place';
import { useStore } from '../useStore';
import { monthTitle, plural } from '../util';
import { aboutEvent, deleteEventNow, putEvent } from './change';
import { EventCard, showEvent, type EventActs } from './EventCard';
import { EventForm, type EventFormHandle } from './EventForm';
import { countText, groupByMonth, shownEvents } from './events';
import { MonthNumbers } from './MonthNumbers';
import { TagPicker, tagsInUse } from './tags';

/** The form that is open: of an event, or of a new one. Counted, so each one starts anew. */
interface Open {
  count: number;
  event: TimelineEvent | null;
}

export function TimelineView({ open }: { open: boolean }) {
  useStore();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [form, setForm] = useState<Open | null>(null);
  const handle = useRef<EventFormHandle>(null);
  const search = useRef<HTMLButtonElement>(null);

  if (!DEFS) return null;
  const shown = shownEvents(events, query, tags);
  const filtered = shown.length < events.length;
  const used = tagsInUse(events);

  /** Opens the form, once the one that is open may close; the same one again only takes the focus. */
  const openForm = async (event: TimelineEvent | null) => {
    if (form && form.event?.id === event?.id) return handle.current?.focus();
    if (form && !(await handle.current?.mayLeave())) return;
    setForm((was) => ({ count: (was?.count ?? 0) + 1, event }));
  };
  const showAll = () => {
    setQuery('');
    setSearching(false);
    setTags([]);
  };
  const saved = (ev: TimelineEvent) => {
    putEvent(ev);
    setForm(null);
    if (shownEvents([ev], query, tags).length) return showEvent(ev.id);
    const run = async () => {
      showAll();
      showEvent(ev.id);
    };
    showNotice(aboutEvent('timeline.hiddenNow', ev), {
      label: t('timeline.showAll'),
      word: t('timeline.showAll'),
      run,
    });
  };
  const acts: EventActs = {
    onEdit: (ev) => void openForm(ev),
    onStats: (ev) => {
      openMonthOf(ev.day);
      void openStats();
    },
    onDelete: async (ev) => {
      if (form?.event?.id === ev.id) {
        if (!(await handle.current?.mayLeave())) return;
        setForm(null);
      }
      await deleteEventNow(ev, () => showEvent(ev.id));
    },
  };
  const openStats = async () => {
    await showView('stats');
    document.getElementById('chart-panel')?.focus();
  };
  const toggleSearch = () => {
    if (searching) setQuery('');
    setSearching(!searching);
  };

  return (
    <div className={'timeline' + (form ? ' has-form' : '')}>
      <div className="ev-main">
        <div className="ev-top">
          <div className="ev-words">
            <h2>{t('timeline.heading')}</h2>
            <span role="status">{filtered ? countText(shown.length, events.length) : null}</span>
          </div>
          {events.length ? (
            <>
              <IconButton
                ref={search}
                icon={searching ? 'x' : 'search'}
                label={t(searching ? 'timeline.searchClose' : 'timeline.searchOpen')}
                aria-expanded={searching}
                onClick={toggleSearch}
              />
              <Button
                kind="main"
                icon="plus"
                className="ev-new"
                title={t('timeline.new')}
                onClick={() => void openForm(null)}
              >
                <span>{t('timeline.new')}</span>
              </Button>
            </>
          ) : null}
        </div>
        {searching ? (
          <div className="field ev-search">
            <input
              type="search"
              autoFocus
              placeholder={t('timeline.search')}
              aria-label={t('timeline.searchLabel')}
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Escape') return;
                e.preventDefault();
                toggleSearch();
                search.current?.focus();
              }}
            />
          </div>
        ) : null}
        {used.length || tags.length ? (
          <TagPicker label={t('timeline.filter')} tags={used} selected={tags} onChange={setTags} all />
        ) : null}
        {!events.length ? (
          <Empty
            icon="milestone"
            actions={
              <Button kind="main" icon="plus" onClick={() => void openForm(null)}>
                {t('timeline.addFirst')}
              </Button>
            }
          >
            {t('timeline.empty')}
          </Empty>
        ) : !shown.length ? (
          <div className="empty">{t('timeline.noMatch')}</div>
        ) : (
          groupByMonth(shown).map(({ month, list }) => (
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
          ))
        )}
      </div>
      {form ? (
        <EventForm
          key={form.count}
          ref={handle}
          event={form.event}
          visible={open}
          onClose={() => setForm(null)}
          onSaved={saved}
        />
      ) : null}
    </div>
  );
}
