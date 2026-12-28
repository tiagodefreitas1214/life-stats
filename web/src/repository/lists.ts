// Lists (step 5.9c): the user's own selections of metrics ("Morning", "Gym day"), which filter the Log. What both
// repositories write to create, change, move, delete and restore one, and the checks before. No I/O.
// - A metric can be in several lists, and a list never changes a metric: deleting one touches none.
// - A list's metrics are sent whole, in their order: each a live metric, archived ones too (the Log doesn't show them).
// - A deleted metric keeps its place in its lists, after the same metric when the list is edited meanwhile, so restoring it
//   brings it back where it was; erasing it removes the place (erase.ts, from the model's links).
// - Two live lists can't share a name, case and spaces aside. The order of the lists, and of the metrics in one, is
//   not history.
import { MAX_NAME, type Issue } from '../metrics/validate';
import { inOrder, place } from '../model/positions';
import type { RowMaker } from '../model/rows';
import type { Instant, ListMetricRow, ListRow, MetricRow } from '../model/types';
import { MetricRefused } from './edit';

/** What the page sends to create or change a list: its name, and every metric in it, in its order. */
export interface ListDraft {
  name: string;
  metrics: string[];
}

/** A live list with its metrics in their order: live ones only, archived ones too. */
export interface ListDef {
  list: ListRow;
  metrics: string[];
}

/** A list refused, with every problem at its field ('name', 'metrics', 'restore'): nothing was written. */
export class ListRefused extends MetricRefused {
  constructor(issues: Issue[]) {
    super(issues);
    this.name = 'ListRefused';
  }
}

/** One row to write: a new list or place whole, or some columns of a row already there. */
export type ListWrite =
  | { table: 'lists'; insert: ListRow }
  | { table: 'list_metrics'; insert: ListMetricRow }
  | { table: 'lists' | 'list_metrics'; id: string; set: Record<string, unknown> };

/** What a list's plan reads: every list, every place and every metric, deleted ones too. */
export interface ListWorld {
  lists: readonly ListRow[];
  places: readonly ListMetricRow[];
  metrics: readonly Pick<MetricRow, 'id' | 'deleted_at'>[];
}

const live = (r: { deleted_at: string | null }) => r.deleted_at === null;
const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** The live lists in their order, each with its live metrics in their order. */
export function listDefsOf(w: ListWorld): ListDef[] {
  const gone = new Set(w.metrics.filter((m) => !live(m)).map((m) => m.id));
  const known = new Set(w.metrics.map((m) => m.id));
  return inOrder(w.lists.filter(live)).map((list) => ({
    list,
    metrics: inOrder(w.places.filter((p) => p.list_id === list.id && live(p)))
      .map((p) => p.metric_id)
      .filter((id) => known.has(id) && !gone.has(id)),
  }));
}

/** Every problem with a list as `draft` says. `id` is the list's own, so its own name is no clash. */
export function listIssues(draft: ListDraft, w: ListWorld, id: string): Issue[] {
  const issues: Issue[] = [];
  const said = (field: string, code: string, reason: string, values?: Issue['values']): Issue => ({
    field,
    code,
    reason,
    table: 'lists',
    id,
    ...(values ? { values } : {}),
  });
  const name = draft.name.trim();
  if (!name) issues.push(said('name', 'issue.listName', 'a list needs a name'));
  if (name.length > MAX_NAME)
    issues.push(said('name', 'issue.nameLength', `a name has at most ${MAX_NAME} characters`, { max: MAX_NAME }));
  const twin = name ? w.lists.find((l) => live(l) && l.id !== id && sameName(l.name, name)) : undefined;
  if (twin)
    issues.push(said('name', 'issue.listSameName', `another list is called "${twin.name}"`, { name: twin.name }));
  if (!Array.isArray(draft.metrics)) throw new Error('send the metrics of a list as an array of ids');
  if (new Set(draft.metrics).size !== draft.metrics.length)
    issues.push(said('metrics', 'issue.listTwice', 'a metric is in a list once'));
  const usable = new Set(w.metrics.filter(live).map((m) => m.id));
  if (draft.metrics.some((m) => !usable.has(m)))
    issues.push(said('metrics', 'issue.listMetricGone', 'a metric in the list was deleted, or never existed'));
  return issues;
}

/** A new list, at the end, with its metrics. */
export function planCreateList(draft: ListDraft, w: ListWorld, rows: RowMaker): { row: ListRow; writes: ListWrite[] } {
  const made = rows.list({ name: draft.name.trim() });
  const issues = listIssues(draft, w, made.id);
  if (issues.length) throw new ListRefused(issues);
  const order = inOrder(w.lists.filter(live));
  const placed = place(order, order.length, made.id);
  const row = { ...made, position: placed.find((p) => p.id === made.id)!.position };
  return {
    row,
    writes: [
      { table: 'lists', insert: row },
      ...renumbered(order, placed, row.id, made.created_at),
      ...placesOf(row.id, draft.metrics, w, rows, made.created_at),
    ],
  };
}

/** A list renamed, or its metrics changed: only the rows that change. */
export function planEditList(id: string, draft: ListDraft, w: ListWorld, rows: RowMaker, now: Instant): ListWrite[] {
  const row = w.lists.find((l) => l.id === id && live(l));
  if (!row) throw new Error('no such list');
  const issues = listIssues(draft, w, id);
  if (issues.length) throw new ListRefused(issues);
  const name = draft.name.trim();
  return [
    ...(name !== row.name ? [{ table: 'lists' as const, id, set: { name, updated_at: now } }] : []),
    ...placesOf(id, draft.metrics, w, rows, now),
  ];
}

/** What to write so a list sits just before `before` (null: at the end): one row, or all renumbered. */
export function planMoveList(w: ListWorld, id: string, before: string | null, now: Instant): ListWrite[] {
  if (!w.lists.some((l) => l.id === id && live(l))) throw new Error('no such list');
  const ordered = inOrder(w.lists.filter((l) => live(l) && l.id !== id));
  const index = before === null ? ordered.length : ordered.findIndex((l) => l.id === before);
  if (index < 0) throw new Error('the list to go before is not there');
  return place(ordered, index, id).flatMap(({ id: rowId, position }) =>
    w.lists.find((l) => l.id === rowId)?.position !== position
      ? [{ table: 'lists' as const, id: rowId, set: { position, updated_at: now } }]
      : [],
  );
}

/** A list deleted (its places kept, for Undo) or restored where it was, unless a live list now has its name. */
export function planListDeleted(w: ListWorld, id: string, deleted: boolean, now: Instant): ListWrite[] {
  const row = w.lists.find((l) => l.id === id);
  if (!row) throw new Error('no such list');
  if (live(row) !== deleted) return [];
  if (!deleted) {
    const twin = w.lists.find((l) => live(l) && sameName(l.name, row.name));
    if (twin) {
      throw new ListRefused([
        {
          field: 'restore',
          code: 'issue.listSameName',
          reason: `another list is called "${twin.name}"`,
          table: 'lists',
          id,
          values: { name: twin.name },
        },
      ]);
    }
  }
  return [{ table: 'lists', id, set: { deleted_at: deleted ? now : null, updated_at: now } }];
}

/** The other lists' positions that moved because the gap had no room. */
function renumbered(order: readonly ListRow[], placed: { id: string; position: number }[], own: string, now: Instant) {
  return placed
    .filter((p) => p.id !== own && order.find((l) => l.id === p.id)?.position !== p.position)
    .map((p): ListWrite => ({ table: 'lists', id: p.id, set: { position: p.position, updated_at: now } }));
}

/** `metrics` with the deleted ones that have a place in the list, each after the one it was after, or first. */
function withGone(metrics: readonly string[], places: readonly ListMetricRow[], gone: ReadonlySet<string>): string[] {
  const all = [...metrics];
  places.forEach((p, i) => {
    if (!live(p) || !gone.has(p.metric_id)) return;
    const before = places
      .slice(0, i)
      .reverse()
      .find((q) => all.includes(q.metric_id));
    all.splice(before ? all.indexOf(before.metric_id) + 1 : 0, 0, p.metric_id);
  });
  return all;
}

/**
 * The places of `metrics` in a list, in that order (0, 1, 2…), a deleted metric's among them: new ones made, ones taken out
 * before brought back, ones moved renumbered, ones left out deleted.
 */
function placesOf(listId: string, metrics: readonly string[], w: ListWorld, rows: RowMaker, now: Instant): ListWrite[] {
  const gone = new Set(w.metrics.filter((m) => !live(m)).map((m) => m.id));
  const places = inOrder(w.places.filter((p) => p.list_id === listId));
  const mine = new Map(places.map((p) => [p.metric_id, p]));
  const writes: ListWrite[] = withGone(metrics, places, gone)
    .map((metricId, position): ListWrite[] => {
      const had = mine.get(metricId);
      if (!had) return [{ table: 'list_metrics', insert: rows.listMetric(listId, metricId, { position }) }];
      const set: Record<string, unknown> = {};
      if (had.deleted_at !== null) set.deleted_at = null;
      if (had.position !== position) set.position = position;
      return Object.keys(set).length ? [{ table: 'list_metrics', id: had.id, set: { ...set, updated_at: now } }] : [];
    })
    .flat();
  const kept = new Set(metrics);
  for (const p of mine.values()) {
    if (live(p) && !kept.has(p.metric_id) && !gone.has(p.metric_id))
      writes.push({ table: 'list_metrics', id: p.id, set: { deleted_at: now, updated_at: now } });
  }
  return writes;
}
