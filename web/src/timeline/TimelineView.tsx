// Timeline Events: what was going on in your life, so the numbers can be read in context years later. One continuous
// timeline, newest first, grouped by year and month, with search and tag filters. Each month can show its numbers
// next to the month before.
import { useState } from 'react';
import { CONFIG, events, repository, setEvents, today } from '../data';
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
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string[]>([]);
  // Months whose numbers have been opened: true while open. Their table is drawn from the first opening on.
  const [months, setMonths] = useState<Record<string, boolean>>({});

  // As before: when the tab opens with no date in the form, the date is today.
  const [shownOpen, setShownOpen] = useState(false);
  if (open !== shownOpen) {
    setShownOpen(open);
    if (open && !day && CONFIG) setDay(today());
  }

  async function add() {
    const draft = { day, title: title.trim(), text: text.trim(), tags: newTags };
    const p = problem(draft.day, draft.title, draft.text, today());
    if (p) {
      setStatus(p);
      return;
    }
    setStatus('Saving…');
    try {
      const saved = await repository().createEvent(draft);
      setEvents(events.concat(saved).sort(byDay));
      setTitle('');
      setText('');
      setDay(today());
      setNewTags([]);
      setStatus('✓ Saved');
    } catch (e) {
      setStatus('Not saved: ' + (e instanceof Error ? e.message : String(e)));
    }
  }

  const loaded = CONFIG !== null;
  const shown = shownEvents(events, query, filter);
  return (
    <>
      <div className="viewhead">
        <h2>Timeline Events</h2>
        <span className="hint">What was going on in your life, to read your numbers by later</span>
      </div>
      <div className="journalcard">
        <div className="formrow">
          <label className="fieldlabel">
            Date{' '}
            <input
              type="date"
              id="ev-day"
              max={loaded ? today() : undefined}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          <label className="fieldlabel grow">
            Title{' '}
            <input
              className="text"
              id="ev-title"
              maxLength={120}
              placeholder="Started a new job, moved, got ill…"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
        </div>
        <div className="fieldlabel">
          Tags{' '}
          <TagPicker
            label="Tags for the new event"
            id="ev-tags"
            selected={newTags}
            onToggle={(k) => setNewTags((t) => toggled(t, k))}
          />
        </div>
        <label className="fieldlabel">
          What happened, and how it affected you
          <textarea id="ev-text" maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="actions">
          <button className="primary" id="ev-save" type="button" onClick={() => void add()}>
            Add to the timeline
          </button>
          <span className="savestate" id="ev-status" role="status">
            {status}
          </span>
        </div>
      </div>

      <div className="evtools">
        <input
          type="search"
          id="ev-search"
          placeholder="Search titles and descriptions"
          aria-label="Search events"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <TagPicker
          label="Show events with these tags"
          id="ev-filter"
          selected={filter}
          onToggle={(k) => setFilter((f) => toggled(f, k))}
        />
        <span className="hint" id="ev-count">
          {loaded ? countText(shown.length, events.length) : null}
        </span>
      </div>
      <div className="timeline" id="ev-list">
        {!loaded ? null : !shown.length ? (
          <div className="empty">
            {events.length
              ? 'No events match the search or the tags.'
              : 'Nothing recorded yet. Add the first event above: a new job, a move, an illness, a trip — anything that might explain your numbers later.'}
          </div>
        ) : (
          groupByMonth(shown).map(({ year, months: list }) => (
            <section key={year} className="ev-year" aria-label={year}>
              <h3 className="ev-yearhead">{year}</h3>
              {list.map(({ month, list: monthEvents }) => (
                <section key={month} className="ev-month" aria-label={monthName(month)}>
                  <div className="ev-monthhead">
                    <h4>{fmtDate(month + '-01', { month: 'long' })}</h4>
                    <span className="hint">{plural(monthEvents.length, 'event')}</span>
                  </div>
                  <div className="ev-list">
                    {monthEvents.map((ev) => (
                      <EventCard key={ev.id} ev={ev} onProblem={setStatus} />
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
                    <summary>The month in numbers</summary>
                    {month in months ? <MonthNumbers month={month} /> : null}
                  </details>
                </section>
              ))}
            </section>
          ))
        )}
      </div>
    </>
  );
}
