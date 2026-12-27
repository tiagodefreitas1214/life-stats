// Timeline Events: what was going on in your life, so the numbers can be read in context years later. One continuous
// timeline, newest first, grouped by year and month, with search and tag filters. Each month can show its numbers
// next to the month before.
import { useEffect, useRef, useState } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { DEFS, events, repository, setEvents, today } from '../data';
import { StatusLine, said, wentThrough } from '../components/StatusLine';
import { Summary } from '../components/Summary';
import { t } from '../i18n';
import { Button } from '../parts/Button';
import { DateBox } from '../parts/DateField';
import { Empty } from '../parts/surfaces';
import { useStore } from '../useStore';
import { fmtDate, monthName, plural } from '../util';
import { EventCard } from './EventCard';
import { byDay, countText, groupByMonth, problem, shownEvents } from './events';
import { MonthNumbers } from './MonthNumbers';
import { TagPicker, toggled } from './tags';

export function TimelineView({ open }: { open: boolean }) {
  useStore();
  const [day, setDay] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [newTags, setNewTags] = useState<string[]>([]);
  const [status, setStatus] = useState(said(''));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string[]>([]);
  // Months whose numbers have been opened: true while open. Their table is drawn from the first opening on.
  const [months, setMonths] = useState<Record<string, boolean>>({});

  // With no event yet, the form waits behind "Add the first event", which gives it the focus.
  const [adding, setAdding] = useState(false);
  const titleBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (adding) titleBox.current?.focus();
  }, [adding]);

  // When the tab opens with no date in the form, the date is today.
  const [shownOpen, setShownOpen] = useState(false);
  if (open !== shownOpen) {
    setShownOpen(open);
    if (open && !day && DEFS) setDay(today());
  }

  async function add() {
    const draft = { day, title: title.trim(), text: text.trim(), tags: newTags };
    const p = problem(draft.day, draft.title, draft.text, today());
    if (p) {
      setStatus(said(p));
      return;
    }
    setStatus(said(t('common.saving')));
    try {
      const saved = await repository().createEvent(draft);
      setEvents(events.concat(saved).sort(byDay));
      setTitle('');
      setText('');
      setDay(today());
      setNewTags([]);
      setStatus(wentThrough(t('common.saved')));
    } catch (e) {
      setStatus(said(t('common.notSaved', { message: e instanceof Error ? e.message : String(e) })));
    }
  }

  const loaded = DEFS !== null;
  const shown = shownEvents(events, query, filter);
  const head = (
    <div className="viewhead">
      <h2>{t('timeline.heading')}</h2>
      <span className="hint">{t('timeline.hint')}</span>
    </div>
  );
  if (loaded && !events.length && !adding)
    return (
      <>
        {head}
        <Empty
          icon="milestone"
          actions={
            <Button kind="main" icon="plus" onClick={() => setAdding(true)}>
              {t('timeline.addFirst')}
            </Button>
          }
        >
          {t('timeline.empty')}
        </Empty>
      </>
    );
  return (
    <>
      {head}
      <div className="journalcard">
        <div className="formrow">
          <div className="fieldlabel">
            <label htmlFor="ev-day" id="ev-day-label">
              {t('timeline.date')}
            </label>
            <div className="field">
              <DateBox
                id="ev-day"
                labelledBy="ev-day-label"
                value={day}
                onChange={setDay}
                today={today()}
                max={today()}
              />
            </div>
          </div>
          <label className="fieldlabel grow">
            {t('timeline.title')}{' '}
            <input
              className="text"
              id="ev-title"
              ref={titleBox}
              maxLength={120}
              placeholder={t('timeline.titlePlaceholder')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        </div>
        <div className="fieldlabel">
          {t('timeline.tags')}{' '}
          <TagPicker
            label={t('timeline.newTags')}
            id="ev-tags"
            selected={newTags}
            onToggle={(k) => setNewTags((t) => toggled(t, k))}
          />
        </div>
        <label className="fieldlabel">
          {t('timeline.what')}
          <textarea id="ev-text" maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="actions">
          <button className="primary" id="ev-save" type="button" onClick={() => void add()}>
            {t('timeline.add')}
          </button>
          <StatusLine id="ev-status" outcome={status} />
        </div>
      </div>

      {/* Nothing to search until there is an event. */}
      <div className="evtools" hidden={loaded && !events.length}>
        <input
          type="search"
          id="ev-search"
          placeholder={t('timeline.search')}
          aria-label={t('timeline.searchLabel')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <TagPicker
          label={t('timeline.filter')}
          id="ev-filter"
          selected={filter}
          onToggle={(k) => setFilter((f) => toggled(f, k))}
        />
        <span className="hint" id="ev-count">
          {loaded ? countText(shown.length, events.length) : null}
        </span>
      </div>
      <div className="timeline" id="ev-list">
        {!loaded || !events.length ? null : !shown.length ? (
          <div className="empty">{t('timeline.noMatch')}</div>
        ) : (
          groupByMonth(shown).map(({ year, months: list }) => (
            <section key={year} className="ev-year" aria-label={year}>
              <h3 className="ev-yearhead">{year}</h3>
              {list.map(({ month, list: monthEvents }) => (
                <CardBoundary key={month} name="month">
                  <section className="ev-month" aria-label={monthName(month)}>
                    <div className="ev-monthhead">
                      <h4>{fmtDate(month + '-01', { month: 'long' })}</h4>
                      <span className="hint">{plural(monthEvents.length, 'event')}</span>
                    </div>
                    <div className="ev-list">
                      {monthEvents.map((ev) => (
                        <EventCard key={ev.id} ev={ev} onProblem={(text) => setStatus(said(text))} />
                      ))}
                    </div>
                    <details
                      className="ev-numbers"
                      open={months[month] ?? false}
                      onToggle={(e) => {
                        const isOpen = e.currentTarget.open;
                        setMonths((m) => ({ ...m, [month]: isOpen }));
                      }}
                    >
                      <Summary>{t('timeline.inNumbers')}</Summary>
                      {month in months ? (
                        <CardBoundary name="month-numbers">
                          <MonthNumbers month={month} />
                        </CardBoundary>
                      ) : null}
                    </details>
                  </section>
                </CardBoundary>
              ))}
            </section>
          ))
        )}
      </div>
    </>
  );
}
