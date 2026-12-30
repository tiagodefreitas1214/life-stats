// A year goal's own History (ADR 0026): one goal_changes row for each time it was made, edited, given more time, abandoned,
// taken up, deleted, restored or undone, never deleted itself. As a metric's (history.ts), but simpler, because a goal has no
// versions: each row keeps every column the change wrote, before and after, so an Undo can take exactly that back, and the
// fields in words. What is written in a goal (its entries, its ticks) is not in it. No I/O.
import { live, type YearGoalDef } from '../goals/defs';
import type { RowMaker } from '../model/rows';
import { tagKey } from '../model/tags';
import type { GoalChangeRow, GoalEntryRow, GoalItemRow, Instant, TagRow, YearGoalRow } from '../model/types';
import { undoneBy } from './history';
import { same, type RowDiff } from './rowset';
import type { FieldChange, YearGoalChange, YearGoalChangeKind } from './types';
import type { WriteTo } from './writes';

type GoalTable = 'year_goals' | 'goal_items' | 'goal_entries';
type GoalRow = YearGoalRow | GoalItemRow | GoalEntryRow;

/** What a change row's `before` and `after` hold, as JSON. */
interface Kept {
  rows: RowDiff;
}
interface KeptAfter extends Kept {
  /** The change an undo takes back. */
  undoes: string | null;
  /** The fields in words, for History. */
  fields: FieldChange[];
}

export interface ParsedGoalChange {
  row: GoalChangeRow;
  kind: YearGoalChangeKind;
  before: Kept;
  after: KeptAfter;
}

const KINDS: readonly YearGoalChangeKind[] = [
  'create',
  'edit',
  'undo',
  'more_time',
  'abandon',
  'take_up',
  'delete',
  'restore',
];

/** Columns no change is about: the same on every row, when it was written, or when the goal was last looked at. */
const NOT_KEPT = new Set(['id', 'user_id', 'goal_id', 'created_at', 'updated_at', 'checked_on']);

const rowsOf = (def: YearGoalDef): [GoalTable, GoalRow][] => [
  ['year_goals', def.goal],
  ...def.items.map((i): [GoalTable, GoalRow] => ['goal_items', i]),
  ...def.entries.map((e): [GoalTable, GoalRow] => ['goal_entries', e]),
];
const keyOf = (table: GoalTable, id: string) => `${table}/${id}`;

/** A row of a goal by its key in a change; undefined when it is no longer there. */
export const rowIn = (def: YearGoalDef, key: string): GoalRow | undefined =>
  rowsOf(def).find(([table, row]) => keyOf(table, row.id) === key)?.[1];

/**
 * What to write to go from one state of a goal to another, and each touched row's columns before and after, by
 * "table/id": null before for a row that wasn't there. What is written in a goal is written, and not kept.
 */
export function rowsChanged(
  before: YearGoalDef | null,
  next: YearGoalDef,
  now: Instant,
): { writes: WriteTo<GoalTable>[]; was: RowDiff; is: RowDiff } {
  const old = new Map(before ? rowsOf(before).map(([table, row]) => [keyOf(table, row.id), row]) : []);
  const writes: WriteTo<GoalTable>[] = [];
  const was: RowDiff = {};
  const is: RowDiff = {};
  const kept = (columns: [string, unknown][]) => Object.fromEntries(columns.filter(([c]) => !NOT_KEPT.has(c)));
  for (const [table, row] of rowsOf(next)) {
    const key = keyOf(table, row.id);
    const from = old.get(key) as unknown as Record<string, unknown> | undefined;
    if (!from) {
      writes.push({ table, insert: row } as WriteTo<GoalTable>);
      if (table === 'goal_entries') continue;
      was[key] = null;
      is[key] = kept(Object.entries(row));
      continue;
    }
    const columns = Object.entries(row).filter(([c, v]) => c !== 'updated_at' && !same(v, from[c]));
    if (!columns.length) continue;
    writes.push({ table, id: row.id, set: { ...Object.fromEntries(columns), updated_at: now } } as WriteTo<GoalTable>);
    const said = kept(columns);
    if (table === 'goal_entries' || !Object.keys(said).length) continue;
    was[key] = Object.fromEntries(Object.keys(said).map((c) => [c, from[c]]));
    is[key] = said;
  }
  return { writes, was, is };
}

/** Columns with no line of their own in History: the kind of the change says them, or the last day does. */
const UNSAID = new Set(['tag_id', 'reminders_from', 'abandoned_on', 'deleted_at']);

/** What changed from one state to another in words: the goal's columns, its tag, and a checklist's items as a list. */
export function goalFields(before: YearGoalDef, next: YearGoalDef, tags: readonly TagRow[]): FieldChange[] {
  const fields: FieldChange[] = [];
  const say = (field: string, a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b) ? undefined : void fields.push({ field, before: a, after: b });
  for (const c of Object.keys(next.goal) as (keyof YearGoalRow)[])
    if (!NOT_KEPT.has(c) && !UNSAID.has(c)) say(c, before.goal[c], next.goal[c]);
  const tag = (goal: YearGoalRow) => {
    const row = tags.find((t) => t.id === goal.tag_id);
    return row ? tagKey(row) : null;
  };
  say('tag', tag(before.goal), tag(next.goal));
  // As a set, so the same names in another order are no change: the page puts them in its own.
  const items = (def: YearGoalDef) =>
    live(def.items)
      .map((i) => i.name)
      .sort();
  say('items', items(before), items(next));
  return fields;
}

/** The change row of one step of a goal. */
export function changeRow(
  rows: RowMaker,
  deviceId: string,
  kind: YearGoalChangeKind,
  before: YearGoalDef | null,
  next: YearGoalDef,
  { was, is, undoes }: { was: RowDiff; is: RowDiff; undoes: string | null },
  tags: readonly TagRow[],
): GoalChangeRow {
  const after: KeptAfter = { rows: is, undoes, fields: before ? goalFields(before, next, tags) : [] };
  return rows.goalChange(next.goal.id, deviceId, kind, {
    before: JSON.stringify({ rows: was } satisfies Kept),
    after: JSON.stringify(after),
  });
}

/** A change row read back. One this version can't read (made by a later one) is kept, and reads as no change. */
function parse(row: GoalChangeRow): ParsedGoalChange {
  const read = <T>(text: string | null, empty: T): T => {
    try {
      return text ? { ...empty, ...(JSON.parse(text) as T) } : empty;
    } catch {
      return empty;
    }
  };
  return {
    row,
    kind: KINDS.includes(row.field as YearGoalChangeKind) ? (row.field as YearGoalChangeKind) : 'edit',
    before: read<Kept>(row.before, { rows: {} }),
    after: read<KeptAfter>(row.after, { rows: {}, undoes: null, fields: [] }),
  };
}

/** A goal's changes, oldest first: by when they were made, then by id, the same on every device. */
export const goalChangesOf = (changes: readonly GoalChangeRow[], goalId: string): ParsedGoalChange[] =>
  changes
    .filter((c) => c.goal_id === goalId)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1))
    .map(parse);

/** A goal's History as the page lists it, newest first. */
export function yearGoalHistoryOf(changes: readonly GoalChangeRow[], goalId: string): YearGoalChange[] {
  const own = goalChangesOf(changes, goalId);
  const undone = undoneBy(own);
  return own
    .map((c) => ({
      id: c.row.id,
      at: c.row.created_at,
      kind: c.kind,
      fields: c.after.fields,
      undoes: c.after.undoes,
      undoneBy: undone.get(c.row.id) ?? null,
    }))
    .reverse();
}
