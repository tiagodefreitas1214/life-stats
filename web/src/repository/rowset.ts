// A working copy of one metric's rows that an edit or an undo changes in memory, recording every row it touches: what
// to write, and each touched row's columns before and after, keyed "table/id". That record is the history entry
// (ADR 0016), and what an undo reads to take the change back. No I/O here.
import type { MetricDef } from '../metrics/defs';
import type {
  Instant,
  MetricChainRow,
  MetricGoalRow,
  MetricLevelRow,
  MetricPauseRow,
  MetricRow,
  MetricVersionRow,
  Rows,
} from '../model/types';

/** The tables a metric's definition is written in, its pauses (step 5.11a) and its cue (step 5.12) included. */
export type DefTable =
  'metrics' | 'metric_versions' | 'metric_goals' | 'metric_levels' | 'metric_pauses' | 'metric_chains';

/** One row to write: a new row whole, or some columns of a row already there. */
export type RowWrite =
  | { [K in DefTable | 'metric_changes']: { table: K; insert: Rows[K] } }[DefTable | 'metric_changes']
  | { table: DefTable; id: string; set: Record<string, unknown> };

/** Columns before and after, by "table/id": null before for a row the change inserted. */
export type RowDiff = Record<string, Record<string, unknown> | null>;

type AnyRow = MetricRow | MetricVersionRow | MetricGoalRow | MetricLevelRow | MetricPauseRow | MetricChainRow;

/** Columns that are not part of what a row says: written on every change, never recorded or taken back. */
const BOOKKEEPING = new Set(['updated_at']);
/** What a new row's record leaves out: the same on every row of a profile, or the time it was written. */
const UNRECORDED = new Set(['user_id', 'created_at', 'updated_at']);

export const rowKey = (table: DefTable, id: string) => `${table}/${id}`;

export function parseKey(key: string): { table: DefTable; id: string } {
  const at = key.indexOf('/');
  return { table: key.slice(0, at) as DefTable, id: key.slice(at + 1) };
}

/** True when two column values are the same: numbers, text, null. */
export const same = (a: unknown, b: unknown) => a === b || (a == null && b == null);

export class RowSet {
  metric: MetricRow;
  readonly versions: MetricVersionRow[];
  readonly goals: MetricGoalRow[];
  readonly levels: MetricLevelRow[];
  readonly pauses: MetricPauseRow[];
  readonly chains: MetricChainRow[];
  /** Each touched row's columns as they were, by key: only rows that were there before. */
  private readonly originals = new Map<string, Record<string, unknown>>();
  /** Keys of the rows this set inserted, in order. */
  private readonly inserted: string[] = [];
  /** Keys in the order they were first touched, so the writes keep it. */
  private readonly order: string[] = [];

  /** The metric as it was when the set was made. */
  readonly start: MetricDef;

  constructor(
    def: MetricDef,
    private readonly now: Instant,
  ) {
    this.start = def;
    const copy = structuredClone(def);
    this.metric = copy.metric;
    this.versions = [...copy.versions];
    this.goals = [...copy.goals];
    this.levels = [...copy.levels];
    this.pauses = [...copy.pauses];
    this.chains = [...copy.chains];
  }

  /** The metric as it now stands. */
  def(): MetricDef {
    return structuredClone({
      metric: this.metric,
      versions: this.versions,
      goals: this.goals,
      levels: [...this.levels].sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1)),
      pauses: this.pauses,
      chains: this.chains,
    });
  }

  /** A row by its key, whatever its table; undefined when the metric has none. */
  find(key: string): AnyRow | undefined {
    const { table, id } = parseKey(key);
    return this.list(table).find((r) => r.id === id);
  }

  insert<K extends Exclude<DefTable, 'metrics'>>(table: K, row: Rows[K]): Rows[K] {
    (this.list(table) as Rows[K][]).push(row);
    const key = rowKey(table, row.id);
    this.inserted.push(key);
    this.order.push(key);
    return row;
  }

  /** Change some columns of a row; the first change of a row keeps what it was. */
  set<R extends AnyRow>(table: DefTable, row: R, columns: Partial<R>) {
    const key = rowKey(table, row.id);
    if (!this.inserted.includes(key) && !this.originals.has(key)) {
      this.originals.set(key, { ...row });
      this.order.push(key);
    }
    Object.assign(row, columns, { updated_at: this.now });
  }

  /** Hide a row (deleted_at): it stays, and values that point to it still read. */
  remove(table: DefTable, row: AnyRow) {
    if (row.deleted_at === null) this.set(table, row, { deleted_at: this.now });
  }

  restore(table: DefTable, row: AnyRow) {
    if (row.deleted_at !== null) this.set(table, row, { deleted_at: null });
  }

  /** True when this set inserted the row. */
  isNew(key: string): boolean {
    return this.inserted.includes(key);
  }

  /**
   * What to write, and the touched rows' columns before and after. A row changed and changed back writes nothing,
   * and is not recorded.
   */
  result(): { writes: RowWrite[]; before: RowDiff; after: RowDiff } {
    const writes: RowWrite[] = [];
    const before: RowDiff = {};
    const after: RowDiff = {};
    for (const key of this.order) {
      const { table, id } = parseKey(key);
      const row = this.find(key) as unknown as Record<string, unknown>;
      if (this.inserted.includes(key)) {
        writes.push({ table, insert: { ...row } } as unknown as RowWrite);
        before[key] = null;
        after[key] = Object.fromEntries(Object.entries(row).filter(([c]) => !UNRECORDED.has(c)));
        continue;
      }
      const original = this.originals.get(key)!;
      const changed = Object.keys(row).filter((c) => !BOOKKEEPING.has(c) && !same(row[c], original[c]));
      if (!changed.length) continue;
      const set: Record<string, unknown> = {};
      for (const c of changed) set[c] = row[c];
      writes.push({ table, id, set: { ...set, updated_at: row.updated_at } });
      before[key] = Object.fromEntries(changed.map((c) => [c, original[c]]));
      after[key] = set;
    }
    return { writes, before, after };
  }

  private list(table: DefTable): AnyRow[] {
    if (table === 'metrics') return [this.metric];
    if (table === 'metric_versions') return this.versions;
    if (table === 'metric_goals') return this.goals;
    if (table === 'metric_pauses') return this.pauses;
    if (table === 'metric_chains') return this.chains;
    return this.levels;
  }
}
