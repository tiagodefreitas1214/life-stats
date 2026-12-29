// A metric's history (ADR 0016): one metric_changes row per create, edit, undo, archive, delete, restore, pause or
// resume, never deleted. Its JSON holds every
// row the change touched, column by column, before and after, so an undo can take exactly that back; which fields
// each new version owns (see versions.ts); and the fields in words for History. No I/O here.
import type { RowMaker } from '../model/rows';
import type { Day, MetricChangeRow } from '../model/types';
import type { RowDiff } from './rowset';
import type { ChangeKind, FieldChange, MetricChange } from './types';
import type { Own } from './versions';

/** What a change row's `before` holds. */
export interface Before {
  rows: RowDiff;
  /** The own fields of each version whose own fields changed, as they were (null: a version it inserted). */
  own: Record<string, Own | null>;
}

/** What a change row's `after` holds. */
export interface After {
  rows: RowDiff;
  /** The own fields of each version it inserted or whose own fields it changed, by "metric_versions/id". */
  own: Record<string, Own>;
  /** The change an undo takes back. */
  undoes: string | null;
  /** The fields in words, for History. */
  fields: FieldChange[];
}

export interface ParsedChange {
  row: MetricChangeRow;
  kind: ChangeKind;
  before: Before;
  after: After;
}

const KINDS: readonly ChangeKind[] = [
  'create',
  'edit',
  'undo',
  'archive',
  'unarchive',
  'delete',
  'restore',
  'pause',
  'resume',
];

/** A change row read back. A row this version can't read (made by a later one) is kept, and reads as no change. */
export function parseChange(row: MetricChangeRow): ParsedChange {
  const read = <T>(text: string | null, empty: T): T => {
    try {
      return text ? { ...empty, ...(JSON.parse(text) as T) } : empty;
    } catch {
      return empty;
    }
  };
  return {
    row,
    kind: KINDS.includes(row.field as ChangeKind) ? (row.field as ChangeKind) : 'edit',
    before: read<Before>(row.before, { rows: {}, own: {} }),
    after: read<After>(row.after, { rows: {}, own: {}, undoes: null, fields: [] }),
  };
}

/** Oldest first: by when they were made, then by id, so every device replays them in the same order. */
export function inHistoryOrder(rows: readonly MetricChangeRow[]): ParsedChange[] {
  return [...rows]
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1))
    .map(parseChange);
}

/**
 * Which change undoes each one, while it stands. An undo takes back the change it names; if that was an undo, the
 * change it had taken back stands again, and if that was an undo too, the one before is taken back again by it: down
 * the chain, to any length. A year goal's History uses it too (yearGoalHistory.ts).
 */
export function undoneBy(
  changes: readonly { row: { id: string }; kind: string; after: { undoes: string | null } }[],
): Map<string, string | null> {
  const out = new Map<string, string | null>();
  const undoes = new Map(changes.map((c) => [c.row.id, c.kind === 'undo' ? c.after.undoes : null]));
  for (const c of changes) {
    out.set(c.row.id, out.get(c.row.id) ?? null);
    let by = c.row.id;
    let target = undoes.get(by) ?? null;
    for (let taken = true; target; taken = !taken) {
      out.set(target, taken ? by : null);
      by = target;
      target = undoes.get(by) ?? null;
    }
  }
  return out;
}

/** The history as the page lists it, newest first. */
export function historyOf(rows: readonly MetricChangeRow[]): MetricChange[] {
  const changes = inHistoryOrder(rows);
  const undone = undoneBy(changes);
  return changes
    .map((c) => ({
      id: c.row.id,
      at: c.row.created_at,
      kind: c.kind,
      from: c.row.valid_from,
      fields: c.after.fields,
      undoes: c.after.undoes,
      undoneBy: undone.get(c.row.id) ?? null,
    }))
    .reverse();
}

/** The change row of one create, edit or undo. Its id is made first: the versions it makes name it as their owner. */
export function changeRow(
  rows: RowMaker,
  id: string,
  metricId: string,
  deviceId: string,
  kind: ChangeKind,
  from: Day | null,
  before: Before,
  after: After,
): MetricChangeRow {
  return rows.change(metricId, deviceId, kind, {
    id,
    before: JSON.stringify(before),
    after: JSON.stringify(after),
    valid_from: from,
  });
}
