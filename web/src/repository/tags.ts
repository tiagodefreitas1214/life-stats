// The user's own tags, for the Timeline's events and the year goals (docs/specs/year-goals.md): what both repositories write
// to create, change, delete and restore one, and the checks before. No I/O.
// - Two tags can't share a name, accents and capitals aside; the built-in ones have theirs in both languages, used or not.
// - Built-in tags can't be changed: they are not rows the user made (model/tags.ts).
// - Deleting one hides its row and nothing else. Its events and goals keep their link, which reads as none while the tag is
//   deleted, so restoring it brings it back on every one of them.
import { tokenName, type Issue } from '../metrics/validate';
import { MAX_TAG_NAME } from '../model/limits';
import type { RowMaker } from '../model/rows';
import { BUILT_IN_TAGS, builtInNames, OFFERED_TAGS, tagKey, takenNames, whoHas } from '../model/tags';
import type { EventTagRow, Instant, TagRow } from '../model/types';
import { MetricRefused } from './edit';
import type { WriteTo } from './writes';

/** What the page sends to create or change a tag. */
export interface TagDraft {
  name: string;
  /** A colour's name (colors.ts), or null for none: it is drawn in grey. */
  color: string | null;
}

/** A tag refused, with every problem at its field ('name', 'color', 'restore'): nothing was written. */
export class TagRefused extends MetricRefused {
  constructor(issues: Issue[]) {
    super(issues);
    this.name = 'TagRefused';
  }
}

export type TagWrite = WriteTo<'tags'>;

/** What a tag's plan reads: every tag and every event's link to one, deleted ones too. */
export interface TagWorld {
  tags: readonly TagRow[];
  links: readonly EventTagRow[];
}

/** Every problem with a tag as `draft` says. `id` is the tag's own, so its own name is no clash. */
export function tagIssues(draft: TagDraft, w: TagWorld, id: string): Issue[] {
  const issues: Issue[] = [];
  const said = (field: string, code: string, reason: string, values?: Issue['values']) =>
    void issues.push({ field, code, reason, table: 'tags', id, ...(values ? { values } : {}) });
  const name = draft.name.trim();
  if (!name) said('name', 'issue.tagName', 'a tag needs a name');
  if (name.length > MAX_TAG_NAME)
    said('name', 'issue.nameLength', `a name has at most ${MAX_TAG_NAME} characters`, { max: MAX_TAG_NAME });
  const twin = name ? whoHas(name, takenNames(w.tags, w.links), id) : undefined;
  if (twin) said('name', 'issue.tagSameName', `another tag is called "${twin.name}"`, { name: twin.name });
  if (draft.color !== null && !tokenName(draft.color))
    said('color', 'issue.colorFormat', 'a colour is named in lower-case letters, digits and dashes');
  return issues;
}

/** A new tag, after every other one. */
export function planCreateTag(draft: TagDraft, w: TagWorld, rows: RowMaker): { row: TagRow; writes: TagWrite[] } {
  const position = Math.max(BUILT_IN_TAGS.length - 1, ...w.tags.map((t) => t.position)) + 1;
  const row = rows.tag({ name: draft.name.trim(), color: draft.color, position });
  const issues = tagIssues(draft, w, row.id);
  if (issues.length) throw new TagRefused(issues);
  return { row, writes: [{ table: 'tags', insert: row }] };
}

/** A tag renamed or in another colour: nothing to write when it is already so. */
export function planEditTag(id: string, draft: TagDraft, w: TagWorld, now: Instant): TagWrite[] {
  const row = ownTag(w, id);
  if (row.deleted_at !== null) throw new Error('no such tag');
  const issues = tagIssues(draft, w, id);
  if (issues.length) throw new TagRefused(issues);
  const next = { name: draft.name.trim(), color: draft.color };
  if (next.name === row.name && next.color === row.color) return [];
  return [{ table: 'tags', id, set: { ...next, updated_at: now } }];
}

/** A tag deleted: its row alone. */
export function planDeleteTag(id: string, w: TagWorld, now: Instant): TagWrite[] {
  if (ownTag(w, id).deleted_at !== null) return [];
  return [{ table: 'tags', id, set: { deleted_at: now, updated_at: now } }];
}

/** A deleted tag back, on every event and goal that had it; refused when another has its name now. */
export function planRestoreTag(id: string, w: TagWorld, now: Instant): TagWrite[] {
  const row = ownTag(w, id);
  if (row.deleted_at === null) return [];
  const issues = tagIssues({ name: row.name, color: row.color }, w, id);
  if (issues.length) throw new TagRefused(issues.map((i) => ({ ...i, field: 'restore' })));
  return [{ table: 'tags', id, set: { deleted_at: null, updated_at: now } }];
}

/** A tag of the user's own, deleted or not. */
function ownTag(w: TagWorld, id: string): TagRow {
  const row = w.tags.find((t) => t.id === id);
  if (!row) throw new Error('no such tag');
  if (row.key !== null) throw new Error("a built-in tag can't be changed");
  return row;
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
): { row: TagRow; writes: TagWrite[] } {
  const row = tags.find((t) => tagKey(t) === key);
  if (row && (has.has(row.id) || (row.deleted_at === null && (row.key === null || OFFERED_TAGS.includes(row.key)))))
    return { row, writes: [] };
  if (row || !OFFERED_TAGS.includes(key)) throw new Error('no such tag: ' + key);
  const made = rows.tag({ key, name: builtInNames(key)[0] ?? key, position: BUILT_IN_TAGS.indexOf(key) });
  return { row: made, writes: [{ table: 'tags', insert: made }] };
}
