// A metric's cue (step 5.12, "After Coffee: Journal"), as rows to write and as the rule both repositories check
// before writing: one cue per metric (its row's id is derived from the metric), never itself, never a circle. A chain
// whose other end is deleted or archived stays as it is, only hidden (the Log works that out from both metrics), so
// restoring brings it back; erasing either end removes it (erase.ts, from the model's links). No I/O.
import type { MetricDef } from '../metrics/defs';
import type { Issue } from '../metrics/validate';
import type { RowMaker } from '../model/rows';
import type { MetricChainRow, MetricRow } from '../model/types';
import type { RowSet } from './rowset';

/** The metric's cue as the draft says it: its row added, changed, brought back or removed. */
export function writeCue(set: RowSet, after: string | null, rows: RowMaker) {
  const row = set.chains[0];
  if (after === null) {
    if (row) set.remove('metric_chains', row);
    return;
  }
  if (!row) {
    set.insert('metric_chains', rows.chain(set.metric.id, after));
    return;
  }
  const columns: Partial<MetricChainRow> = {};
  if (row.after_metric_id !== after) columns.after_metric_id = after;
  if (row.deleted_at !== null) columns.deleted_at = null;
  if (Object.keys(columns).length) set.set('metric_chains', row, columns);
}

/**
 * What refuses the metric's cue: itself, a metric that isn't there (only when the cue is new: one deleted since keeps
 * its chain, hidden), or a circle through the cues every other metric has now, with the metrics on it named.
 */
export function chainIssues(
  next: MetricDef,
  ctx: { chains: readonly MetricChainRow[]; metrics: readonly MetricRow[] },
  changed: boolean,
): Issue[] {
  const id = next.metric.id;
  const mine = next.chains.find((c) => c.deleted_at === null);
  if (!mine) return [];
  const at = (code: string, reason: string, values?: Issue['values']): Issue[] => [
    { field: 'after', code, ...(values ? { values } : {}), reason, table: 'metric_chains', id: mine.id },
  ];
  const cueId = mine.after_metric_id;
  if (cueId === id) return at('issue.afterSelf', "a metric can't come after itself");
  const nameOf = (m: string) => ctx.metrics.find((r) => r.id === m)?.name ?? '';
  if (changed && !ctx.metrics.some((r) => r.id === cueId && r.deleted_at === null)) {
    return at('issue.afterGone', 'the metric it comes after is no longer there: choose another');
  }
  const cue = new Map(
    ctx.chains.filter((c) => c.deleted_at === null && c.metric_id !== id).map((c) => [c.metric_id, c.after_metric_id]),
  );
  // From the cue back along each metric's own cue: reaching this metric closes a circle.
  const path: string[] = [];
  for (let m: string | undefined = cueId; m !== undefined && !path.includes(m); m = cue.get(m)) {
    if (m === id) {
      const name = next.metric.name;
      const first = nameOf(cueId);
      const via = path.slice(1).map(nameOf).join(', ');
      const reason = `${first} already comes after ${name}${via ? `, through ${via}` : ''}, so ${name} can't come after ${first}`;
      return via
        ? at('issue.afterCircleVia', reason, { cue: first, name, via })
        : at('issue.afterCircle', reason, { cue: first, name });
    }
    path.push(m);
  }
  return [];
}
