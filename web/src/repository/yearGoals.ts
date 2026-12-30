// Making and changing a year goal (docs/specs/year-goals.md): how its rows read as the page has them, and what both
// repositories write to create and edit one, with its entry in the goal's own History. No I/O.
//
// - A plan starts from a goal as it is and builds the goal as it will be, whole: the rows that differ are what is written, and
//   what History keeps (yearGoalHistory.ts). Before that, the goal as it will be goes through its one validator
//   (goals/validate.ts), and through what may still change in one that is already being written in (`changeIssues`).
// - A change never makes a goal reached, nor stops one from being it: only what is written in it does.
// - A goal has no versions: its number and its term hold for all of it.
import type { Issue } from '../metrics/validate';
import { live, type YearGoalDef } from '../goals/defs';
import { byWhenDone, metOn } from '../goals/done';
import { isOver, reachedOn } from '../goals/groups';
import { validateYearGoal } from '../goals/validate';
import { isUuid } from '../model/ids';
import { makeRows, type RowMaker } from '../model/rows';
import { tagKey } from '../model/tags';
import type {
  Day,
  EraseRequestRow,
  GoalChangeRow,
  GoalEntryRow,
  GoalItemRow,
  Instant,
  TagRow,
  YearGoalRow,
} from '../model/types';
import { MetricRefused } from './edit';
import { askErase, dueAt, isWaiting } from './erase';
import type { EventWorld } from './events';
import { tagNamed } from './tags';
import type { YearGoal, YearGoalChangeKind, YearGoalDraft, YearGoalFields, YearGoals } from './types';
import { changeRow, rowsChanged } from './yearGoalHistory';
import type { WriteTo } from './writes';

/** What the user sets of a goal and can change later. */
const CHANGEABLE = [
  'name',
  'why',
  'icon',
  'color',
  'first_day',
  'last_day',
  'target',
  'start_value',
  'unit',
  'decimals',
  'reminders',
  'on_timeline',
] as const satisfies readonly (keyof YearGoalFields)[];
/** What a goal is made with and keeps. */
const FIXED = ['kind', 'direction', 'counts', 'time_format'] as const satisfies readonly (keyof YearGoalFields)[];

/** A year goal refused, with every problem at its field: nothing was written. */
export class YearGoalRefused extends MetricRefused {
  constructor(issues: Issue[]) {
    super(issues);
    this.name = 'YearGoalRefused';
  }
}

/** Refuses a change of a goal for one reason. */
export function refuseGoal(id: string, field: string, code: string, reason: string, values?: Issue['values']): never {
  throw new YearGoalRefused([{ field, code, reason, table: 'year_goals', id, ...(values ? { values } : {}) }]);
}

/** Refuses when there is any problem, with one at each field, the first: a day too late can leave many entries outside. */
export function refuseFirst(issues: readonly Issue[]) {
  const seen = new Set<string>();
  const first = issues.filter((i) => {
    const at = [i.table, i.id, i.field].join(' ');
    return !seen.has(at) && seen.add(at);
  });
  if (first.length) throw new YearGoalRefused(first);
}

export type GoalWrite = WriteTo<
  'year_goals' | 'goal_entries' | 'goal_items' | 'goal_changes' | 'tags' | 'events' | 'event_tags' | 'erase_requests'
>;

/** What a goal's plan reads: every row there is, deleted ones too, and the moment and the device it is made on. */
export interface YearGoalWorld extends EventWorld {
  goals: readonly YearGoalRow[];
  entries: readonly GoalEntryRow[];
  items: readonly GoalItemRow[];
  changes: readonly GoalChangeRow[];
  requests: readonly EraseRequestRow[];
  today: Day;
  now: Instant;
  profileId: string;
  deviceId: string;
}

/** The rows a plan writes, and the goal as it is after, deleted rows included. */
export interface YearGoalPlan {
  writes: GoalWrite[];
  next: YearGoalDef;
}

// ------------------------------------------------------------------ reading

/** A goal with every row it ever had; else "no such goal". A deleted one only when asked for. */
export function goalIn(w: YearGoalWorld, id: string, deleted = false): YearGoalDef {
  const goal = w.goals.find((g) => g.id === id && (deleted || g.deleted_at === null));
  if (!goal) throw new Error('no such goal');
  return {
    goal,
    entries: w.entries.filter((e) => e.goal_id === id),
    items: w.items.filter((i) => i.goal_id === id).sort(byWhenMade),
  };
}

/** The first made first, then by id: always the same on every device, and never an order to show (goals/order.ts). */
const byWhenMade = (a: GoalItemRow, b: GoalItemRow) =>
  a.created_at < b.created_at || (a.created_at === b.created_at && a.id < b.id) ? -1 : 1;

/** How a goal names its tag, as an event does; null with none, or with one that was deleted. */
const tagOf = (goal: YearGoalRow, tags: readonly TagRow[]): string | null => {
  const tag = tags.find((t) => t.id === goal.tag_id && t.deleted_at === null);
  return tag ? tagKey(tag) : null;
};

/** A goal as the page has it: its live rows, the entries by when each was done. */
export function yearGoalOf(w: YearGoalWorld, id: string, deleted = false): YearGoal {
  const def = goalIn(w, id, deleted);
  return structuredClone({
    goal: def.goal,
    entries: live(def.entries).sort(byWhenDone),
    items: live(def.items),
    tag: tagOf(def.goal, w.tags),
  });
}

/** Every goal, the first made first; and apart, the deleted ones that can still be restored, the latest first. */
export function yearGoalsOf(w: YearGoalWorld): YearGoals {
  const by = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const waiting = new Map(
    w.requests.filter((r) => r.target === 'year_goal' && isWaiting(r)).map((r) => [r.target_id, dueAt(r.requested_at)]),
  );
  return {
    goals: w.goals
      .filter((g) => g.deleted_at === null)
      .sort((a, b) => by(a.created_at, b.created_at) || by(a.id, b.id))
      .map((g) => yearGoalOf(w, g.id)),
    deleted: w.goals
      .filter((g) => g.deleted_at !== null)
      .sort((a, b) => by(b.deleted_at!, a.deleted_at!) || by(a.id, b.id))
      .map((g) => ({
        goal: yearGoalOf(w, g.id, true),
        deletedAt: g.deleted_at!,
        eraseDueAt: waiting.get(g.id) ?? null,
      })),
  };
}

/** A goal as its form opens it. */
export function yearGoalDraftOf({ goal, items, tag }: YearGoal): YearGoalDraft {
  return {
    goal: Object.fromEntries([...FIXED, ...CHANGEABLE].map((c) => [c, goal[c]])) as unknown as YearGoalFields,
    tag,
    items: live(items).map(({ id, name }) => ({ id, name })),
  };
}

// ------------------------------------------------------------------ the goal a draft says

/** A draft with no spaces around its texts; a unit of nothing but spaces is none. */
const clean = ({ goal, tag, items }: YearGoalDraft): YearGoalDraft => ({
  goal: { ...goal, name: goal.name.trim(), why: goal.why.trim(), unit: goal.unit?.trim() || null },
  tag,
  items: items.map(({ id, name }) => ({ id, name: name.trim() })),
});

/**
 * A checklist's items as `draft` lists them, in any order: new ones made with the id the page gave them, those left out
 * deleted. An item taken out before comes back with its id.
 */
function itemsAs(def: YearGoalDef, draft: YearGoalDraft, w: YearGoalWorld, rows: RowMaker): GoalItemRow[] {
  const ids = draft.items.map((i) => i.id);
  if (!ids.every(isUuid)) throw new Error('an item needs an id of its own');
  if (new Set(ids).size !== ids.length) throw new Error('an item is in a list once');
  if (w.items.some((i) => ids.includes(i.id) && i.goal_id !== def.goal.id))
    throw new Error('an item belongs to one goal');
  const kept = draft.items.map(({ id, name }): GoalItemRow => {
    const had = def.items.find((i) => i.id === id);
    return had ? { ...had, name, deleted_at: null } : rows.goalItem(def.goal.id, name, { id });
  });
  const gone = def.items.filter((i) => !ids.includes(i.id));
  return [...kept, ...gone.map((i) => (i.deleted_at === null ? { ...i, deleted_at: w.now } : i))];
}

/**
 * The tag a draft names, and its row when it is a built-in one not used before. One that was deleted reads as none, so a
 * draft that says none leaves it, for the Undo of its delete.
 */
function tagAs(goal: YearGoalRow, key: string | null, w: YearGoalWorld, rows: RowMaker) {
  if (key === null) {
    const had = w.tags.find((t) => t.id === goal.tag_id);
    return { tag_id: had && had.deleted_at !== null ? had.id : null, made: [] };
  }
  const { row, writes } = tagNamed(key, w.tags, new Set(goal.tag_id ? [goal.tag_id] : []), rows);
  return { tag_id: row.id, made: writes };
}

// ------------------------------------------------------------------ create and edit

/** A new goal, with its items: checked whole, and the first entry of its History. */
export function planCreateYearGoal(draft: YearGoalDraft, w: YearGoalWorld): YearGoalPlan {
  const rows = makeRows(w.profileId, w.now);
  const said = clean(draft);
  const { kind, name, first_day } = said.goal;
  const goal = rows.yearGoal(kind, name, first_day, { ...pick(said.goal), checked_on: w.today });
  const { tag_id, made } = tagAs(goal, said.tag, w, rows);
  goal.tag_id = tag_id;
  const next: YearGoalDef = { goal, entries: [], items: [] };
  const items = itemsAs(next, said, w, rows);
  const issues = validateYearGoal({ ...next, items });
  if (goal.last_day !== null && goal.last_day < w.today) issues.unshift(lastPast(goal.id));
  if (issues.length) throw new YearGoalRefused(issues);
  return recorded(null, { ...next, items }, 'create', w, { made });
}

/** A goal as `draft` says, items included: only the rows that change, checked whole, and one entry of its History. */
export function planEditYearGoal(id: string, draft: YearGoalDraft, w: YearGoalWorld): YearGoalPlan {
  const def = goalIn(w, id);
  const rows = makeRows(w.profileId, w.now);
  const said = clean(draft);
  const { tag_id, made } = tagAs(def.goal, said.tag, w, rows);
  const goal: YearGoalRow = { ...def.goal, ...pick(said.goal), tag_id };
  if (goal.last_day !== def.goal.last_day) goal.reminders_from = spreadFrom(goal, w.today);
  checkedAsChanged(def.goal, goal, w.today);
  const next: YearGoalDef = { ...def, goal, items: itemsAs(def, said, w, rows) };
  checkChange(def, next, w.today);
  return recorded(def, next, 'edit', w, { made });
}

/** From when a goal's reminders are spread once its last day is another one: today, while that day isn't past. */
export const spreadFrom = ({ last_day }: YearGoalRow, today: Day): Day | null =>
  last_day !== null && last_day >= today ? today : null;

/** A goal whose days or reminders changed was looked at then: a reminder already over as they were chosen doesn't wait. */
export function checkedAsChanged(was: YearGoalRow, goal: YearGoalRow, today: Day) {
  const changed = (['first_day', 'last_day', 'reminders'] as const).some((c) => goal[c] !== was[c]);
  if (changed && goal.checked_on < today) goal.checked_on = today;
}

const pick = (fields: YearGoalFields): YearGoalFields =>
  Object.fromEntries([...FIXED, ...CHANGEABLE].map((c) => [c, fields[c]])) as unknown as YearGoalFields;

/** The rows that differ between two states of a goal, with its History entry; nothing at all when none does. */
export function recorded(
  before: YearGoalDef | null,
  next: YearGoalDef,
  kind: YearGoalChangeKind,
  w: YearGoalWorld,
  { undoes = null, made = [] }: { undoes?: string | null; made?: readonly WriteTo<'tags'>[] } = {},
): YearGoalPlan {
  const { writes, was, is } = rowsChanged(before, next, w.now);
  if (!writes.length) return { writes: [], next };
  const change = changeRow(makeRows(w.profileId, w.now), w.deviceId, kind, before, next, { was, is, undoes }, [
    ...w.tags,
    ...made.flatMap((m) => ('insert' in m ? [m.insert] : [])),
  ]);
  return { writes: [...made, ...writes, { table: 'goal_changes', insert: change }], next };
}

// ------------------------------------------------------------------ what may still change

/** Refuses a change that breaks a rule, with every problem at its field. */
export function checkChange(def: YearGoalDef, next: YearGoalDef, today: Day, undoing = false) {
  const issues = [
    ...changeIssues(def, next, today, undoing),
    ...validateYearGoal(next).map((i) => aboutWritten(i, next)),
  ];
  refuseFirst(issues);
}

/**
 * What a goal already being written in no longer takes (docs/specs/year-goals.md, "What can change, and what can't").
 * `undoing`: the change goes back to what there was, so its last day may be one already past, and its number any that
 * doesn't make the goal reached.
 */
function changeIssues(def: YearGoalDef, next: YearGoalDef, today: Day, undoing: boolean): Issue[] {
  const issues: Issue[] = [];
  const said = (field: string, code: string, reason: string, values?: Issue['values']) =>
    void issues.push({ field, code, reason, table: 'year_goals', id: def.goal.id, ...(values ? { values } : {}) });
  const changes = (c: keyof YearGoalRow) => def.goal[c] !== next.goal[c];

  for (const c of FIXED) if (changes(c)) said(c, 'issue.yearGoalFixed', "it can't change once the goal is made");

  const reached = reachedOn(def, today);
  if (reached !== null) {
    for (const c of ['target', 'first_day', 'last_day'] as const)
      if (changes(c)) said(c, 'issue.yearGoalReached', 'a goal already reached keeps its number and its days');
  } else {
    if (changes('last_day') && !undoing && next.goal.last_day !== null && next.goal.last_day < today)
      issues.push(lastPast(def.goal.id));
    if (changes('target')) {
      const average = def.goal.kind === 'average';
      if (average && !undoing && isOver(next, today))
        said('target', 'issue.yearGoalJudged', 'its term is over: only more time lets its number change');
      else if ((undoing ? reachedOn(next, today) : average ? null : metOn(next)) !== null)
        said('target', 'issue.yearGoalAlready', 'the number has to stay past what is already done');
    }
  }

  const left = new Set(live(next.items).map((i) => i.id));
  for (const item of live(def.items))
    if (item.done_on !== null && !left.has(item.id))
      said('items', 'issue.yearGoalItemTicked', `"${item.name}" is ticked: untick it first`, { name: item.name });
  if (def.goal.kind === 'checklist' && !changes('target') && !issues.length) {
    const will = reachedOn(next, today);
    if (reached === null && will !== null)
      said('items', 'issue.yearGoalLastItem', 'taking out the last item not ticked would make the goal reached');
    if (reached !== null && will === null)
      said('items', 'issue.yearGoalNoMoreItems', 'every item was ticked: another one would take the goal back');
  }
  return issues;
}

const lastPast = (id: string): Issue => ({
  field: 'last_day',
  code: 'issue.yearGoalLastPast',
  reason: "the last day can't be before today",
  table: 'year_goals',
  id,
});

/**
 * A problem of something already written, said at the field that caused it: an edit never touches what is written, so what
 * no longer fits is the goal's new term or its new decimals.
 */
function aboutWritten(issue: Issue, { goal, entries, items }: YearGoalDef): Issue {
  const day =
    entries.find((e) => e.id === issue.id)?.day ??
    items.find((i) => i.id === issue.id)?.done_on ??
    (issue.field === 'done_on' ? goal.done_on : null);
  if (!day) return issue;
  const at = { table: 'year_goals', id: goal.id } as const;
  if (issue.code === 'issue.yearGoalOutside')
    return {
      ...at,
      field: day < goal.first_day ? 'first_day' : 'last_day',
      code: 'issue.yearGoalWritten',
      reason: 'something was done on a day it leaves out',
    };
  if (issue.code === 'issue.yearGoalDecimals')
    return { ...at, field: 'decimals', code: 'issue.yearGoalDecimalsUsed', reason: 'something written has more' };
  return issue;
}

// ------------------------------------------------------------------ delete

/** A goal deleted: hidden with everything in it, and its erase asked for (erase.ts). */
export function planRemove(def: YearGoalDef, w: YearGoalWorld): YearGoalPlan {
  const next: YearGoalDef = { ...def, goal: { ...def.goal, deleted_at: w.now } };
  const plan = recorded(def, next, 'delete', w);
  const asked = askErase(w.requests, makeRows(w.profileId, w.now), 'year_goal', def.goal.id);
  return { ...plan, writes: [...plan.writes, ...asked] };
}
