// Archiving, deleting and restoring a metric (step 5.6a), as rows to write: the metric row's state, archived_at or
// deleted_at, and one change row in its History, through the same finish as an edit. Nothing else is touched: no
// value, +1 row, version, goal or level changes, so restoring brings every value back as it was. Bringing a metric
// back among the active ones is refused past MAX_METRICS of them. No I/O.
import type { MetricDef } from '../metrics/defs';
import { limitIssue } from '../metrics/validate';
import { newId } from '../model/ids';
import { makeRows } from '../model/rows';
import type { MetricRow } from '../model/types';
import { finish, MetricRefused, type Plan, type PlanContext } from './edit';
import { RowSet } from './rowset';

export type Lifecycle = 'archive' | 'unarchive' | 'delete' | 'restore';

/** A metric's state in words for History: active, archived or deleted. */
const stateOf = (m: MetricRow) => (m.deleted_at !== null ? 'deleted' : m.state === 'archived' ? 'archived' : 'active');

/** The rows that archive, unarchive, delete or restore `def`; no writes when it already is so. */
export function planLifecycle(def: MetricDef, action: Lifecycle, ctx: PlanContext): Plan {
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
  if (now === 'active') {
    // Back among the active ones: the limit counts it in its place.
    const limit = limitIssue(ctx.metrics.map((r) => (r.id === m.id ? m : r)));
    if (limit) throw new MetricRefused([{ ...limit, id: m.id }]);
  }
  const fields = [{ field: 'state', before: was, after: now }];
  return finish(
    set,
    ctx,
    makeRows(ctx.profileId, ctx.now),
    { id: newId(), kind: action, from: null, undoes: null, fields },
    { before: {}, after: {} },
  );
}
