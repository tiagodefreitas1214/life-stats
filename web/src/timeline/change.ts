// What the Timeline does with an event at once: deleting it, said in a message with Undo, which brings it back as it was.
// The store follows each. No DOM.
import { events, repository, setEvents, today } from '../data';
import type { Piece } from '../editor/entries';
import { t } from '../i18n';
import type { TimelineEvent } from '../repository/types';
import { named, showNotice } from '../shell/notice';
import { dayDate } from '../util';
import { byDay } from './events';

export const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** What an event is called: its title or, without one, its day. */
export const nameOf = (ev: TimelineEvent): string => ev.title || dayDate(ev.day, today());

/** A sentence about an event; its title, in it, is the user's words. */
export const aboutEvent = (key: string, ev: TimelineEvent): Piece[] =>
  ev.title ? named(key, ev.title) : [{ text: t(key, { name: nameOf(ev) }) }];

/** An event in the store, new or changed, in its place. */
export const putEvent = (ev: TimelineEvent) => setEvents([...events.filter((e) => e.id !== ev.id), ev].sort(byDay));

/** `afterUndo` runs once it is back. */
export async function deleteEventNow(ev: TimelineEvent, afterUndo: () => void): Promise<void> {
  const failed = (e: unknown) => showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
  try {
    await repository().deleteEvent(ev.id);
    setEvents(events.filter((e) => e.id !== ev.id));
  } catch (e) {
    return failed(e);
  }
  const undo = {
    label: t('timeline.undoLabel', { name: nameOf(ev) }),
    run: async () => {
      try {
        putEvent(await repository().restoreEvent(ev.id));
        showNotice(aboutEvent('timeline.back', ev));
        afterUndo();
      } catch (e) {
        failed(e);
      }
    },
  };
  showNotice(aboutEvent('timeline.did', ev), undo, true);
}
