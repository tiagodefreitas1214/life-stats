// The tags of the Timeline's events and the year goals (docs/specs/year-goals.md): the 28 built in, in six groups, each
// with its colour, and their names in both languages. A built-in tag is known by its key: a log keeps a row for it from the
// first time it is used, and the page shows its name in its own language. The user's own are rows with no key, known by
// their id. No DOM.
import type { ColorName } from '../colors';
import en from '../locales/en.json';
import es from '../locales/es.json';
import { searchable } from '../text';
import type { EventTagRow, TagRow } from './types';

export interface TagGroup {
  key: string;
  color: ColorName;
  tags: readonly string[];
}

/** The groups and their tags, in the order they are offered. */
export const TAG_GROUPS: readonly TagGroup[] = [
  { key: 'body', color: 'green', tags: ['health', 'sport', 'body', 'food', 'rest'] },
  { key: 'mind', color: 'violet', tags: ['wellbeing', 'skills', 'languages', 'reading', 'spirituality'] },
  { key: 'work', color: 'blue', tags: ['work', 'study', 'money', 'projects', 'paperwork'] },
  { key: 'people', color: 'pink', tags: ['family', 'love', 'friends', 'social', 'pets'] },
  { key: 'leisure', color: 'orange', tags: ['travel', 'entertainment', 'music', 'art', 'nature'] },
  { key: 'life', color: 'teal', tags: ['change', 'home', 'celebration'] },
];

/** The built-in tags that can be chosen. */
export const OFFERED_TAGS: readonly string[] = TAG_GROUPS.flatMap((g) => g.tags);

/** One of before that isn't offered any more: an event that has it keeps it, with its name. */
export const MILESTONE = 'milestone';

/** Every built-in tag, in their order: a tag's place here is its row's position. */
export const BUILT_IN_TAGS: readonly string[] = [...OFFERED_TAGS, MILESTONE];

/** A built-in tag's colour: its group's, and for Milestone that of Life. Null for a key that is none. */
export function builtInColor(key: string): ColorName | null {
  if (key === MILESTONE) return 'teal';
  return TAG_GROUPS.find((g) => g.tags.includes(key))?.color ?? null;
}

const WORDS = [en.tags, es.tags] as Record<string, string>[];

/** A built-in tag's names, the English one first. */
export const builtInNames = (key: string): string[] => WORDS.map((words) => words[key] ?? '').filter(Boolean);

/** How an event or a goal names a tag: a built-in one by its key, the user's own by its id. */
export const tagKey = (t: Pick<TagRow, 'id' | 'key'>): string => t.key ?? t.id;

type Row = { deleted_at: string | null };
const live = (r: Row) => r.deleted_at === null;

/** A name that is taken, and by which tag (as `tagKey` names it). */
export interface TakenName {
  tag: string;
  name: string;
}

/**
 * Every name a tag of the user's can't have: the built-in ones in both languages, used or not, and those of their own live
 * tags. Milestone's only while something still carries it.
 */
export function takenNames(
  tags: readonly Pick<TagRow, 'id' | 'key' | 'name' | 'deleted_at'>[],
  links: readonly Pick<EventTagRow, 'tag_id' | 'deleted_at'>[],
): TakenName[] {
  const milestones = new Set(tags.filter((t) => t.key === MILESTONE).map((t) => t.id));
  const kept = links.some((l) => live(l) && milestones.has(l.tag_id));
  return [
    ...(kept ? BUILT_IN_TAGS : OFFERED_TAGS).flatMap((tag) => builtInNames(tag).map((name) => ({ tag, name }))),
    ...tags.filter((t) => t.key === null && live(t)).map((t) => ({ tag: t.id, name: t.name })),
  ];
}

/** The one of `taken` that has this name, accents, capitals and spaces aside; a tag's own name is no clash. */
export const whoHas = (name: string, taken: readonly TakenName[], self: string): TakenName | undefined =>
  taken.find((t) => t.tag !== self && searchable(t.name) === searchable(name));
