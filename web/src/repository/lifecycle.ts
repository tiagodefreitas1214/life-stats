// Archiving, deleting and restoring a metric or a whole category (steps 5.6a and 5.9b, ADR 0019), as rows to write,
// shared by both repositories. No I/O.
//
// - A metric: its row's state, archived_at or deleted_at, and one change row in its History, through the same finish
//   as an edit. No value, +1 row, version, goal or level changes, so restoring brings every value back as it was.
// - Deleting asks for the erase in the same transaction, and restoring cancels it. When anything was ever logged for
//   it (deleted values and taps included), the delete needs the name typed as shown; with nothing logged it needs none.
// - A category takes its metrics with it, each with its own History entry and a note of the category it went with
//   (archived_with, deleted_with), so bringing the category back returns exactly those, not one archived or deleted on
//   its own before. "Other" is never archived or deleted.
// - A metric back in use alone: from an archived category it brings the category back with only itself (the others
//   stay archived, each on its own); restored from a deleted category it comes back in "Other", and the rest still goes.
// - Bringing metrics back among the active ones is refused past MAX_METRICS of them.
import type { MetricDef } from '../metrics/defs';
import { limitIssue, type Issue } from '../metrics/validate';
import { newId } from '../model/ids';
import { makeRows, type RowMaker } from '../model/rows';
import type { CategoryRow, EraseRequestRow, EraseTarget, Instant, MetricRow } from '../model/types';
import { CategoryRefused, isOtherRow, type CategoryWrite } from './categories';
import { finish, MetricRefused, type Plan, type PlanContext } from './edit';
import { isWaiting } from './erase';
import { RowSet, type RowWrite } from './rowset';
import type { DeleteSummary, FieldChange } from './types';
import { groupText, namesOf, TEMPLATE_LANGUAGES } from '../templates/names';

export type Lifecycle = 'archive' | 'unarchive' | 'delete' | 'restore';

/** One row to write: a metric's, a change row, a category's or an erase request. */
export type LifeWrite = RowWrite | CategoryWrite;

/** What the planners read, as each repository holds it. */
export interface World {
  /** Every metric, deleted ones too, with every row it ever had. */
  defs: readonly MetricDef[];
  /** Every category row, deleted ones too. */
  categories: readonly CategoryRow[];
  requests: readonly EraseRequestRow[];
  /** The metrics with anything ever logged: a value or a +1 row, deleted ones included. */
  logged: ReadonlySet<string>;
  /** The time, the profile and every metric row; a lifecycle change needs no history. */
  ctx: PlanContext;
}

/** A metric's state in words for History: active, archived or deleted. */
const stateOf = (m: MetricRow) => (m.deleted_at !== null ? 'deleted' : m.state === 'archived' ? 'archived' : 'active');
const isLive = (c: CategoryRow | undefined): boolean => !!c && c.deleted_at === null;
/** A name as the page shows it: several spaces in it are one there, and an accent is part of its letter. */
const shown = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ');
/** True when what was typed is the name as shown, with its capitals and its accents. */
export const isNameTyped = (typed: string, name: string) => shown(name) !== '' && shown(typed) === shown(name);
/**
 * True when the typed name is one of the names shown: the row's own, or while it follows a template, the template's
 * in either language (Decision 8), as the page may speak either.
 */
const sameName = (typed: string | undefined, names: readonly string[]) =>
  typed !== undefined && names.some((name) => isNameTyped(typed, name));
/** A category's names as shown: its own, or with none, its group's words in either language (a template's group). */
const categoryNames = (row: CategoryRow): string[] =>
  row.name.trim() || !row.key
    ? [row.name]
    : TEMPLATE_LANGUAGES.map((lng) => groupText(lng, row.key!) ?? '').filter(Boolean);

function refuseMetric(id: string, field: string, code: string, reason: string): never {
  throw new MetricRefused([{ field, code, reason, table: 'metrics', id }]);
}
function refuseCategory(id: string, field: string, code: string, reason: string): never {
  throw new CategoryRefused([{ field, code, reason, table: 'categories', id }]);
}

function defIn(w: World, id: string, deleted: boolean): MetricDef {
  const def = w.defs.find((d) => d.metric.id === id && (deleted || d.metric.deleted_at === null));
  if (!def) throw new Error('no such metric');
  return def;
}
function categoryIn(w: World, id: string, deleted: boolean): CategoryRow {
  const row = w.categories.find((c) => c.id === id && (deleted || c.deleted_at === null));
  if (!row) throw new Error('no such category');
  return row;
}

/**
 * The rows of one metric's archive, unarchive, delete or restore, with `also` its other columns set at the same time
 * and `extra` said in its History entry; none when it already is so.
 */
function step(
  def: MetricDef,
  action: Lifecycle,
  ctx: PlanContext,
  also: Partial<MetricRow> = {},
  extra: FieldChange[] = [],
): Plan {
  const set = new RowSet(def, ctx.now);
  const m = set.metric;
  const was = stateOf(m);
  if (action === 'archive' && m.state !== 'archived')
    set.set('metrics', m, { state: 'archived', archived_at: ctx.now });
  if (action === 'unarchive' && m.state === 'archived') set.set('metrics', m, { state: 'active', archived_at: null });
  if (action === 'delete') set.remove('metrics', m);
  if (action === 'restore') set.restore('metrics', m);
  const now = stateOf(m);
  if (now === was) return { writes: [], change: null, next: set.def(), warnings: [] };
  const changed = (Object.keys(also) as (keyof MetricRow)[]).filter((k) => m[k] !== also[k]);
  if (changed.length) set.set('metrics', m, Object.fromEntries(changed.map((k) => [k, also[k]])) as Partial<MetricRow>);
  const fields = [{ field: 'state', before: was, after: now }, ...extra];
  return finish(
    set,
    ctx,
    makeRows(ctx.profileId, ctx.now),
    { id: newId(), kind: action, from: null, undoes: null, fields },
    { before: {}, after: {} },
  );
}

/** Refused when `plans` would leave more than MAX_METRICS metrics in use. */
function checkLimit(ctx: PlanContext, plans: readonly Plan[]) {
  const next = new Map(plans.map((p) => [p.next.metric.id, p.next.metric]));
  const limit = limitIssue(ctx.metrics.map((r) => next.get(r.id) ?? r));
  if (limit && plans.some((p) => p.next.metric.id === limit.id || stateOf(p.next.metric) === 'active'))
    throw new MetricRefused([limit]);
}

const writesOf = (plans: readonly Plan[]): LifeWrite[] => plans.flatMap((p) => p.writes);

/** An erase request for the target, unless one already waits. */
function requesting(w: World, rows: RowMaker, target: EraseTarget, id: string): LifeWrite[] {
  if (w.requests.some((r) => r.target === target && r.target_id === id && isWaiting(r))) return [];
  return [{ table: 'erase_requests', insert: rows.eraseRequest(target, id) }];
}

/** Every erase request of the target still waiting, cancelled. */
function cancelling(w: World, target: EraseTarget, id: string, now: Instant): LifeWrite[] {
  return w.requests
    .filter((r) => r.target === target && r.target_id === id && isWaiting(r))
    .map((r) => ({ table: 'erase_requests', id: r.id, set: { cancelled_at: now, updated_at: now } }));
}

/**
 * A metric back in use in an archived category brings the category back, with only that metric: the others archived
 * with it stay archived, each on its own.
 */
function waking(w: World, categoryId: string | null, except: string, now: Instant): LifeWrite[] {
  const cat = w.categories.find((c) => c.id === categoryId);
  if (!cat || !isLive(cat) || cat.archived_at === null) return [];
  return [
    { table: 'categories', id: cat.id, set: { archived_at: null, updated_at: now } },
    ...w.defs
      .filter((d) => d.metric.id !== except && d.metric.archived_with === cat.id)
      .map((d): LifeWrite => ({ table: 'metrics', id: d.metric.id, set: { archived_with: null, updated_at: now } })),
  ];
}

/** The note "with its category …" in a History entry. */
const withField = (before: string | null, after: string | null): FieldChange => ({ field: 'with', before, after });

// ------------------------------------------------------------------ a metric

/** Archive a metric, or bring it back among the active ones (its archived category with it). */
export function planArchive(w: World, id: string, archived: boolean): LifeWrite[] {
  const def = defIn(w, id, false);
  const m = def.metric;
  if (archived) return step(def, 'archive', w.ctx).writes;
  const plan = step(def, 'unarchive', w.ctx, { archived_with: null });
  if (!plan.writes.length) return [];
  checkLimit(w.ctx, [plan]);
  return [...plan.writes, ...waking(w, m.category_id, id, w.ctx.now)];
}

/**
 * Delete a metric and ask for its erase, in one transaction. With anything ever logged for it, `typedName` must be its
 * name as shown; with nothing logged, none is needed. Nothing when it is deleted already.
 */
export function planDeleteMetric(w: World, id: string, typedName?: string): LifeWrite[] {
  const def = defIn(w, id, true);
  if (def.metric.deleted_at !== null) return [];
  if (w.logged.has(id) && !sameName(typedName, namesOf(def.metric)))
    refuseMetric(id, 'delete', 'issue.deleteName', 'something is logged for it: type its name as shown to delete it');
  const rows = makeRows(w.ctx.profileId, w.ctx.now);
  // Deleted on its own: no longer one of those archived with its category.
  return [...step(def, 'delete', w.ctx, { archived_with: null }).writes, ...requesting(w, rows, 'metric', id)];
}

/**
 * Restore a deleted metric with every value, and cancel its erase. Deleted with its category, or from a category not
 * live any more, it comes back in "Other"; in use again in an archived category, it brings the category back.
 */
export function planRestoreMetric(w: World, id: string): LifeWrite[] {
  const def = defIn(w, id, true);
  const m = def.metric;
  if (m.deleted_at === null) return [];
  const cat = w.categories.find((c) => c.id === m.category_id);
  const home = m.category_id !== null && !isLive(cat) ? null : m.category_id;
  const extra: FieldChange[] = [];
  if (home !== m.category_id) extra.push({ field: 'category_id', before: m.category_id, after: home });
  if (m.deleted_with !== null) extra.push(withField(m.deleted_with, null));
  const plan = step(def, 'restore', w.ctx, { deleted_with: null, category_id: home }, extra);
  checkLimit(w.ctx, [plan]);
  const wakes = m.state === 'active' ? waking(w, home, id, w.ctx.now) : [];
  return [...plan.writes, ...wakes, ...cancelling(w, 'metric', id, w.ctx.now)];
}

// ------------------------------------------------------------------ a category

/** The live metrics a category holds, active and archived. */
const heldBy = (w: World, id: string) =>
  w.defs.filter((d) => d.metric.deleted_at === null && d.metric.category_id === id);

/**
 * Archive a category with every active metric in it (each noting it went with it), or bring it back with exactly
 * those. "Other" is never archived.
 */
export function planArchiveCategory(w: World, id: string, archived: boolean): LifeWrite[] {
  const row = categoryIn(w, id, false);
  const now = w.ctx.now;
  if (isOtherRow(row)) refuseCategory(id, 'archive', 'issue.otherArchive', '"Other" can\'t be archived');
  if (archived) {
    if (row.archived_at !== null) return [];
    const plans = heldBy(w, id)
      .filter((d) => d.metric.state !== 'archived')
      .map((d) => step(d, 'archive', w.ctx, { archived_with: id }, [withField(null, id)]));
    return [{ table: 'categories', id, set: { archived_at: now, updated_at: now } }, ...writesOf(plans)];
  }
  if (row.archived_at === null) return [];
  const plans = heldBy(w, id)
    .filter((d) => d.metric.archived_with === id)
    .map((d) => step(d, 'unarchive', w.ctx, { archived_with: null }, [withField(id, null)]));
  checkLimit(w.ctx, plans);
  return [{ table: 'categories', id, set: { archived_at: null, updated_at: now } }, ...writesOf(plans)];
}

/**
 * Delete a category with every live metric in it, archived ones included, and ask for the erase of each, in one
 * transaction. With anything ever logged for one of them, `typedName` must be the category's name as shown.
 * "Other" is never deleted. Nothing when it is deleted already.
 */
export function planDeleteCategory(w: World, id: string, typedName?: string): LifeWrite[] {
  const row = categoryIn(w, id, true);
  if (!isLive(row)) return [];
  if (isOtherRow(row)) refuseCategory(id, 'delete', 'issue.otherDelete', '"Other" can\'t be deleted');
  const held = heldBy(w, id);
  if (held.some((d) => w.logged.has(d.metric.id)) && !sameName(typedName, categoryNames(row)))
    refuseCategory(id, 'delete', 'issue.deleteName', 'something is logged in it: type its name as shown to delete it');
  const rows = makeRows(w.ctx.profileId, w.ctx.now);
  const now = w.ctx.now;
  return [
    { table: 'categories', id, set: { deleted_at: now, updated_at: now } },
    ...requesting(w, rows, 'category', id),
    ...held.flatMap((d) => [
      ...step(d, 'delete', w.ctx, { deleted_with: id }, [withField(null, id)]).writes,
      ...requesting(w, rows, 'metric', d.metric.id),
    ]),
  ];
}

/**
 * Restore a deleted category where it was, with exactly the metrics deleted with it, and cancel every erase that
 * waits for them. Refused when a live category took its name since.
 */
export function planRestoreCategory(w: World, id: string): LifeWrite[] {
  const row = categoryIn(w, id, true);
  if (isLive(row)) return [];
  const name = row.name.trim().toLocaleLowerCase();
  const twin = w.categories.find(
    (c) => isLive(c) && c.id !== id && name !== '' && c.name.trim().toLocaleLowerCase() === name,
  );
  if (twin) {
    throw new CategoryRefused([
      {
        field: 'name',
        code: 'issue.categorySameName',
        reason: `another category is called "${twin.name}"`,
        table: 'categories',
        id,
        values: { name: twin.name },
      } satisfies Issue,
    ]);
  }
  const now = w.ctx.now;
  const plans = w.defs
    .filter((d) => d.metric.deleted_at !== null && d.metric.deleted_with === id)
    .map((d) => step(d, 'restore', w.ctx, { deleted_with: null }, [withField(id, null)]));
  checkLimit(w.ctx, plans);
  return [
    { table: 'categories', id, set: { deleted_at: null, updated_at: now } },
    ...cancelling(w, 'category', id, now),
    ...writesOf(plans),
    ...plans.flatMap((p) => cancelling(w, 'metric', p.next.metric.id, now)),
  ];
}

/**
 * A metric's category, as a create or an edit sends it, checked: a live category (or none: "Other", or the one made
 * with it), and not an archived one for a metric in use.
 */
export function checkMetricCategory(
  metricId: string,
  categoryId: string | null,
  active: boolean,
  categories: readonly CategoryRow[],
  made: string | null,
) {
  if (categoryId === null || categoryId === made) return;
  const cat = categories.find((c) => c.id === categoryId);
  if (!isLive(cat)) refuseMetric(metricId, 'category_id', 'issue.categoryGone', 'that category is not there any more');
  if (active && cat!.archived_at !== null)
    refuseMetric(metricId, 'category_id', 'issue.categoryArchived', 'that category is archived: unarchive it first');
}

/** The metrics deleting the target would take, in their order: the metric, or every live one in the category. */
export function goingWith(w: World, target: { metric: string } | { category: string }): MetricDef[] {
  if ('metric' in target) return [defIn(w, target.metric, false)];
  categoryIn(w, target.category, false);
  return heldBy(w, target.category).sort((a, b) => a.metric.position - b.metric.position);
}

/** What deleting a category that holds no metric takes. */
export const EMPTY_SUMMARY: DeleteSummary = {
  metrics: 0,
  names: [],
  values: 0,
  taps: 0,
  days: 0,
  lists: 0,
  chains: 0,
  nothingLogged: true,
};
