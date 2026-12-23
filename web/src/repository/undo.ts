// Taking a change back, as a change of its own (ADR 0016): an undo plans its rows like an edit, and is checked the
// same way. No I/O here.
//
// - Each column the change wrote goes back, if it still holds what the change wrote. A column a later change wrote
//   again stays as that change left it.
// - A version the change made is removed; one it replaced comes back. A later version that only followed it takes
//   its fields from the version before it again, so it keeps only what a change set on it (the spec's addition b).
// - Goal rows and levels the change added are removed, and those it removed come back.
// - The result goes through the one validator. If it doesn't fit, nothing is written, and the message names the
//   later change to undo first.
// - Undoing an undo puts the first change back. The "created" entry has no undo: removing a metric is Delete.
import type { MetricDef } from '../metrics/defs';
import type { Issue } from '../metrics/validate';
import { newId } from '../model/ids';
import { makeRows } from '../model/rows';
import type { MetricVersionRow } from '../model/types';
import { finish, MetricRefused, type Plan, type PlanContext } from './edit';
import { intentsOf, writeGoals } from './goals';
import { inHistoryOrder, undoneBy, type ParsedChange } from './history';
import { parseKey, rowKey, same, RowSet } from './rowset';
import { ANSWER_COLUMNS, answerOf, normalize, ownFields, replaceVersion, versionAt, type Own } from './versions';
import { dayOf } from '../model/day';

function refuse(def: MetricDef, field: string, code: string, reason: string): never {
  throw new MetricRefused([{ field, code, reason, table: 'metrics', id: def.metric.id }]);
}

/**
 * Entries with no Undo of their own: the creation (Delete), and archiving, deleting, bringing back, pausing and
 * resuming (their opposite).
 */
const UNDONE_ELSEWHERE: ReadonlySet<string> = new Set([
  'create',
  'archive',
  'unarchive',
  'delete',
  'restore',
  'pause',
  'resume',
]);

/** The undo of change `changeId` of `def`: its rows, checked whole, and its own history entry. */
export function planUndo(def: MetricDef, changeId: string, ctx: PlanContext): Plan {
  const history = inHistoryOrder(ctx.history);
  const target = history.find((c) => c.row.id === changeId);
  if (!target) throw new Error('no such change');
  if (target.kind === 'create')
    refuse(def, 'history', 'issue.undoCreate', "a metric's creation can't be undone: delete the metric instead");
  if (UNDONE_ELSEWHERE.has(target.kind))
    refuse(
      def,
      'history',
      'issue.undoState',
      'archiving, deleting, bringing a metric back, pausing or resuming is undone by its opposite: unarchive, restore, archive, delete, resume or pause it',
    );
  if (undoneBy(history).get(changeId)) refuse(def, 'history', 'issue.undoTwice', 'this change was already undone');

  const cid = target.row.id;
  const rows = makeRows(ctx.profileId, ctx.now);
  const set = new RowSet(def, ctx.now);
  const own = ownFields(def, history);
  const recorded: Record<string, Own> = {};
  const ownBefore: Record<string, Own | null> = {};
  const before = target.before.rows;
  const after = target.after.rows;
  const kept: string[] = [];

  /** A version's own fields changed with nothing else: recorded so a later undo can put them back. */
  const setOwn = (v: MetricVersionRow, o: Own) => {
    const key = rowKey('metric_versions', v.id);
    if (!(key in ownBefore)) ownBefore[key] = own.get(v.id) ?? {};
    own.set(v.id, o);
    recorded[key] = o;
  };

  // 1. Every column it changed in place goes back, while it holds what the change wrote.
  for (const [key, was] of Object.entries(before)) {
    if (!was) continue;
    const row = set.find(key) as unknown as Record<string, unknown> | undefined;
    if (!row) continue;
    const columns: Record<string, unknown> = {};
    for (const [column, value] of Object.entries(was)) {
      if (column === 'deleted_at') continue;
      if (same(row[column], after[key]?.[column])) columns[column] = value;
      else kept.push(`${key}.${column}`);
    }
    if (Object.keys(columns).length) set.set(parseKey(key).table, row as never, columns as never);
  }

  // 2. Versions, by the day they start on.
  const inserted = (key: string) => before[key] === null && key in after;
  const removedBy = (key: string) => before[key]?.deleted_at === null && after[key]?.deleted_at != null;
  const restoredBy = (key: string) =>
    before[key] != null && before[key].deleted_at != null && after[key]?.deleted_at === null;
  const versionKeys = Object.keys(after).filter((k) => parseKey(k).table === 'metric_versions');
  const dayOf = (key: string) =>
    String(after[key]?.valid_from ?? (set.find(key) as MetricVersionRow | undefined)?.valid_from ?? '');
  const handled = new Set<string>();
  for (const day of new Set(versionKeys.filter(inserted).map(dayOf))) {
    const made = versionKeys.filter((k) => inserted(k) && dayOf(k) === day);
    const replaced = versionKeys.find((k) => removedBy(k) && dayOf(k) === day);
    const x = replaced ? (set.find(replaced) as MetricVersionRow) : undefined;
    const z = set.versions.find((v) => v.deleted_at === null && v.valid_from === day);
    for (const k of [...made, ...(replaced ? [replaced] : [])]) handled.add(k);
    if (z && made.includes(rowKey('metric_versions', z.id))) {
      set.remove('metric_versions', z);
      if (x) set.restore('metric_versions', x);
      continue;
    }
    if (!z) {
      if (x) set.restore('metric_versions', x);
      continue;
    }
    // A later change replaced the version this one made: it loses what this change set, and gets back what the
    // version before it owned.
    const oz: Own = { ...own.get(z.id) };
    const ox: Own = x ? (own.get(x.id) ?? {}) : {};
    const fields = answerOf(z);
    let touched = false;
    for (const c of ANSWER_COLUMNS) {
      if (oz[c] !== cid) continue;
      touched = true;
      if (x && ox[c] !== undefined) {
        oz[c] = ox[c];
        Object.assign(fields, { [c]: x[c] });
      } else delete oz[c];
    }
    if (!touched) continue;
    if (!x && Object.keys(oz).length === 0) set.remove('metric_versions', z);
    else if (ANSWER_COLUMNS.some((c) => !same(fields[c], z[c]))) {
      const next = replaceVersion(set, z, fields, oz, own, rows, recorded);
      ownBefore[rowKey('metric_versions', next.id)] = null;
    } else setOwn(z, oz);
  }

  // 3. Every other row it added or removed: removals first, so a day it freed is free again.
  for (const key of Object.keys(after)) {
    if (handled.has(key)) continue;
    const row = set.find(key);
    if (row && (inserted(key) || restoredBy(key)) && row.deleted_at === null) set.remove(parseKey(key).table, row);
  }
  for (const key of Object.keys(after)) {
    if (handled.has(key) || !removedBy(key)) continue;
    const row = set.find(key);
    if (!row || row.deleted_at === null || !same(row.deleted_at, after[key]?.deleted_at)) continue;
    const { table } = parseKey(key);
    const taken =
      (table === 'metric_versions' || table === 'metric_goals') &&
      (table === 'metric_versions' ? set.versions : set.goals).some(
        (r) => r.deleted_at === null && r.valid_from === (row as MetricVersionRow).valid_from,
      );
    if (taken) kept.push(`${key}.deleted_at`);
    else set.restore(table, row);
  }

  // 4. Own fields: what it changed goes back field by field, and nothing is owned by it any more.
  for (const [key, was] of Object.entries(target.before.own)) {
    if (!was) continue;
    const v = set.find(key) as MetricVersionRow | undefined;
    const now = target.after.own[key] ?? {};
    if (!v) continue;
    const o: Own = { ...own.get(v.id) };
    for (const c of ANSWER_COLUMNS) {
      if (o[c] !== now[c]) continue;
      if (was[c] === undefined) delete o[c];
      else o[c] = was[c];
    }
    setOwn(v, o);
  }
  for (const v of set.versions.filter((x) => x.deleted_at === null)) {
    const o = own.get(v.id) ?? {};
    if (!Object.values(o).includes(cid)) continue;
    setOwn(v, Object.fromEntries(Object.entries(o).filter(([, by]) => by !== cid)));
  }

  // 5. Later versions follow again, and goals keep their meaning on them.
  const settled = structuredClone(set.versions);
  const replaced: Record<string, Own> = {};
  normalize(set, own, rows, replaced);
  for (const key of Object.keys(replaced)) ownBefore[key] = null;
  Object.assign(recorded, replaced);
  const touchedRows = new Set([...Object.keys(before), ...Object.keys(after)]);
  const intents = intentsOf(set.goals, settled, set.goals).map((i) =>
    i.source && touchedRows.has(rowKey('metric_goals', i.source.id))
      ? { ...i, meant: (day: string) => versionAt(set.versions, day) }
      : i,
  );
  const days = [...new Set([...settled, ...set.versions].filter((v) => !v.deleted_at).map((v) => v.valid_from))].sort();
  writeGoals(set, intents, days, rows);

  const fields = target.after.fields.map((f) => ({ field: f.field, before: f.after, after: f.before }));
  try {
    return {
      ...finish(
        set,
        ctx,
        rows,
        { id: newId(), kind: 'undo', from: target.row.valid_from, undoes: cid, fields },
        { before: ownBefore, after: recorded },
      ),
      kept,
    };
  } catch (e) {
    if (!(e instanceof MetricRefused)) throw e;
    throw new MetricRefused([...e.issues, ...laterChange(history, target)]);
  }
}

/** The newest later change still standing: the one to undo first when the undo doesn't fit. */
function laterChange(history: readonly ParsedChange[], target: ParsedChange): Issue[] {
  const undone = undoneBy(history);
  const last = history
    .slice(history.indexOf(target) + 1)
    .filter((c) => !UNDONE_ELSEWHERE.has(c.kind) && !undone.get(c.row.id))
    .at(-1);
  if (!last) return [];
  const day = dayOf(new Date(last.row.created_at), 0); // on this device's calendar, as History shows it
  return [
    {
      field: 'history',
      code: 'issue.undoLater',
      values: { day },
      reason: `a later change (${day}) changed this metric again: undo it first`,
      table: 'metric_changes',
      id: last.row.id,
    },
  ];
}
