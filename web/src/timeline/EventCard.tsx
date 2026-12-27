// One event on the timeline: its date, title, tags and description, with Edit (in place) and Delete.
import { useState } from 'react';
import { events, repository, setEvents, today } from '../data';
import { t } from '../i18n';
import { ask } from '../parts/ask';
import { DateBox } from '../parts/DateField';
import type { TimelineEvent } from '../repository/types';
import { fmtDate } from '../util';
import { byDay, problem } from './events';
import { TagChip, TagPicker, toggled } from './tags';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** `onProblem` shows a message under the add form, where a failed delete is reported. */
export function EventCard({ ev, onProblem }: { ev: TimelineEvent; onProblem: (text: string) => void }) {
  const [editing, setEditing] = useState(false);

  async function remove() {
    const name = ev.title || fmtDate(ev.day, { day: 'numeric', month: 'long', year: 'numeric' });
    const yes = await ask({
      title: t('timeline.deleteTitle'),
      text: t('timeline.deleteText', { name }),
      names: ev.title ? [ev.title] : [],
      action: t('common.delete'),
    });
    if (!yes) return;
    try {
      await repository().deleteEvent(ev.id);
      setEvents(events.filter((x) => x.id !== ev.id));
    } catch (e) {
      onProblem(t('common.notDeleted', { message: message(e) }));
    }
  }

  return (
    <article className="event">
      {editing ? (
        <EventEdit ev={ev} onClose={() => setEditing(false)} />
      ) : (
        <>
          <div
            className="ev-date"
            title={fmtDate(ev.day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          >
            <b>{fmtDate(ev.day, { day: 'numeric' })}</b>
            <span>{fmtDate(ev.day, { weekday: 'short' })}</span>
          </div>
          <div className="ev-body">
            {ev.title ? (
              <h4 className="ev-title" data-user-text>
                {ev.title}
              </h4>
            ) : null}
            {ev.tags.length ? (
              <div className="tags">
                {ev.tags.map((k) => (
                  <TagChip key={k} tag={k} />
                ))}
              </div>
            ) : null}
            {ev.text ? (
              <p className="ev-text" data-user-text>
                {ev.text}
              </p>
            ) : null}
            <div className="ev-actions">
              <button className="textbtn" type="button" onClick={() => setEditing(true)}>
                {t('common.edit')}
              </button>
              <button className="textbtn danger" type="button" onClick={() => void remove()}>
                {t('common.delete')}
              </button>
            </div>
          </div>
        </>
      )}
    </article>
  );
}

/** The event's fields to change in place; Save keeps them, Cancel goes back to the event as it was. */
function EventEdit({ ev, onClose }: { ev: TimelineEvent; onClose: () => void }) {
  const [day, setDay] = useState(ev.day);
  const [title, setTitle] = useState(ev.title);
  const [text, setText] = useState(ev.text);
  const [tags, setTags] = useState(ev.tags);
  const [status, setStatus] = useState('');

  async function save() {
    const draft = { day, title: title.trim(), text: text.trim(), tags };
    const p = problem(draft.day, draft.title, draft.text, today());
    if (p) {
      setStatus(p);
      return;
    }
    setStatus(t('common.saving'));
    try {
      const saved = await repository().updateEvent(ev.id, draft);
      setEvents(events.map((x) => (x.id === ev.id ? saved : x)).sort(byDay));
      onClose();
    } catch (e) {
      setStatus(t('common.notSaved', { message: message(e) }));
    }
  }

  return (
    <div className="ev-edit">
      <div className="formrow">
        <div className="field">
          <DateBox label={t('timeline.date')} value={day} onChange={setDay} today={today()} max={today()} />
        </div>
        <input
          className="text"
          maxLength={120}
          aria-label={t('timeline.title')}
          placeholder={t('timeline.titleOptional')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />
      </div>
      <TagPicker label={t('timeline.tags')} selected={tags} onToggle={(k) => setTags((t) => toggled(t, k))} />
      <textarea
        maxLength={5000}
        aria-label={t('timeline.description')}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="actions">
        <button className="primary" type="button" onClick={() => void save()}>
          {t('common.save')}
        </button>
        <button className="textbtn" type="button" onClick={onClose}>
          {t('common.cancel')}
        </button>
        <span className="savestate" role="status">
          {status}
        </span>
      </div>
    </div>
  );
}
