// The form of an event that Timeline holds open, and what each event's "⋯" does: which event it is of, that one form gives
// way to another only once it may, and what is said when the search or the tags hide what was just saved.
import { useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n';
import { showView } from '../nav';
import type { TimelineEvent } from '../repository/types';
import { showNotice } from '../shell/notice';
import { openMonthOf } from '../stats/place';
import { aboutEvent, deleteEventNow, putEvent } from './change';
import { showEvent, type EventActs } from './EventCard';
import { EventForm, type EventFormHandle } from './EventForm';
import { shownEvents } from './events';
import type { Filter } from './useFilter';

/** The form that is open: of an event, or of a new one. Counted, so each one starts anew. */
interface Open {
  count: number;
  event: TimelineEvent | null;
}

export interface EventFormOf {
  isOpen: boolean;
  /** Opens it for a new event. */
  openNew: () => void;
  acts: EventActs;
  /** The form, or nothing; `visible` while the events are on screen. */
  draw: (visible: boolean) => ReactNode;
}

export function useEventForm({ query, tags, showAll }: Filter): EventFormOf {
  const [form, setForm] = useState<Open | null>(null);
  const handle = useRef<EventFormHandle>(null);

  /** Opens the form, once the one that is open may close; the same one again only takes the focus. */
  const openForm = async (event: TimelineEvent | null) => {
    if (form && form.event?.id === event?.id) return handle.current?.focus();
    if (form && !(await handle.current?.mayLeave())) return;
    setForm((was) => ({ count: (was?.count ?? 0) + 1, event }));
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
  const openStats = async () => {
    await showView('stats');
    document.getElementById('chart-panel')?.focus();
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
  return {
    isOpen: form !== null,
    openNew: () => void openForm(null),
    acts,
    draw: (visible) =>
      form ? (
        <EventForm
          key={form.count}
          ref={handle}
          event={form.event}
          visible={visible}
          onClose={() => setForm(null)}
          onSaved={saved}
        />
      ) : null,
  };
}
