// The Timeline's events: how their rows read as the page has them, and what both repositories write to create, change,
// delete and restore one. No I/O.
// - An event names a tag by `tagKey`: a built-in one by its key, whose row is made the first time it is used, and the
//   user's own by its id. A tag that isn't there is refused; one that isn't offered any more stays on an event that has it.
// - A link to a deleted tag reads as none and is left alone, so restoring the tag brings it back.
import { inOrder } from '../model/positions';
import type { RowMaker } from '../model/rows';
import { BUILT_IN_TAGS, builtInNames, OFFERED_TAGS, tagKey } from '../model/tags';
import type { EventRow, Instant, TagRow } from '../model/types';
import { cleanEvent, localStamp } from './rules';
import type { TagWorld } from './tags';
import type { EventDraft, TimelineEvent } from './types';
import type { WriteTo } from './writes';

export type EventWrite = WriteTo<'events' | 'event_tags' | 'tags'>;

/** What an event's plan reads: every event, tag and link, deleted ones too. */
export interface EventWorld extends TagWorld {
  events: readonly EventRow[];
}

const live = (r: { deleted_at: string | null }) => r.deleted_at === null;
const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The live events, oldest first and in the order they were added in one day, each with its live tags in theirs. */
export function timelineOf(w: EventWorld): TimelineEvent[] {
  const tags = new Map(w.tags.filter(live).map((t) => [t.id, t]));
  const tagged = new Map<string, TagRow[]>();
  for (const link of w.links) {
    const tag = live(link) ? tags.get(link.tag_id) : undefined;
    if (tag) tagged.set(link.event_id, [...(tagged.get(link.event_id) ?? []), tag]);
  }
  return w.events
    .filter(live)
    .sort((a, b) => order(a.day, b.day) || order(a.created_at, b.created_at) || order(a.id, b.id))
    .map((e) => ({
      id: e.id,
      day: e.day,
      title: e.title,
      text: e.text,
      tags: inOrder(tagged.get(e.id) ?? []).map(tagKey),
      createdAt: localStamp(new Date(e.created_at)),
      updatedAt: localStamp(new Date(e.updated_at)),
    }));
}

/** A live event, or "no such event". */
export function eventOf(w: EventWorld, id: string): TimelineEvent {
  const event = timelineOf({ ...w, events: w.events.filter((e) => e.id === id) })[0];
  if (!event) throw new Error('no such event');
  return event;
}

/** A new event, with its tags. */
export function planCreateEvent(
  draft: EventDraft,
  w: EventWorld,
  rows: RowMaker,
  now: Instant,
): { id: string; writes: EventWrite[] } {
  const { tags, ...said } = cleanEvent(draft);
  const row = rows.event(said.day, { title: said.title, text: said.text });
  return { id: row.id, writes: [{ table: 'events', insert: row }, ...tagWrites(row.id, tags, w, rows, now)] };
}

/** An event as `draft` says, its tags included. */
export function planEditEvent(
  id: string,
  draft: EventDraft,
  w: EventWorld,
  rows: RowMaker,
  now: Instant,
): EventWrite[] {
  eventOf(w, id);
  const { tags, ...said } = cleanEvent(draft);
  return [{ table: 'events', id, set: { ...said, updated_at: now } }, ...tagWrites(id, tags, w, rows, now)];
}

export function planDeleteEvent(id: string, w: EventWorld, now: Instant): EventWrite[] {
  eventOf(w, id);
  return [{ table: 'events', id, set: { deleted_at: now, updated_at: now } }];
}

/** A deleted event back as it was; nothing to write for one that is there. */
export function planRestoreEvent(id: string, w: EventWorld, now: Instant): EventWrite[] {
  if (w.events.some((e) => e.id === id && !live(e)))
    return [{ table: 'events', id, set: { deleted_at: null, updated_at: now } }];
  eventOf(w, id);
  return [];
}

/** What to write so an event has exactly the tags of `keys`: links made, brought back and taken off. */
function tagWrites(eventId: string, keys: readonly string[], w: EventWorld, rows: RowMaker, now: Instant) {
  const links = w.links.filter((l) => l.event_id === eventId);
  const byId = new Map(w.tags.map((t) => [t.id, t]));
  const has = new Set(links.filter(live).map((l) => l.tag_id));
  const writes: EventWrite[] = [];
  const wanted = new Set<string>();
  for (const key of keys) {
    const { row, writes: made } = tagNamed(key, w.tags, has, rows);
    writes.push(...made);
    wanted.add(row.id);
    const link = links.find((l) => l.tag_id === row.id);
    if (!link) writes.push({ table: 'event_tags', insert: rows.eventTag(eventId, row.id) });
    else if (!live(link)) writes.push({ table: 'event_tags', id: link.id, set: { deleted_at: null, updated_at: now } });
  }
  for (const link of links) {
    const tag = byId.get(link.tag_id);
    if (live(link) && !wanted.has(link.tag_id) && tag && live(tag))
      writes.push({ table: 'event_tags', id: link.id, set: { deleted_at: now, updated_at: now } });
  }
  return writes;
}

/**
 * The tag `key` names, and its row to write when it is a built-in one not used before. Its id comes from its key, so two
 * devices make the same row. `has`, the ids of the tags its event already has: it keeps them, offered still or not.
 */
export function tagNamed(
  key: string,
  tags: readonly TagRow[],
  has: ReadonlySet<string>,
  rows: RowMaker,
): { row: TagRow; writes: WriteTo<'tags'>[] } {
  const row = tags.find((t) => tagKey(t) === key);
  if (row && (has.has(row.id) || (live(row) && (row.key === null || OFFERED_TAGS.includes(row.key)))))
    return { row, writes: [] };
  if (row || !OFFERED_TAGS.includes(key)) throw new Error('no such tag: ' + key);
  const made = rows.tag({ key, name: builtInNames(key)[0] ?? key, position: BUILT_IN_TAGS.indexOf(key) });
  return { row: made, writes: [{ table: 'tags', insert: made }] };
}
