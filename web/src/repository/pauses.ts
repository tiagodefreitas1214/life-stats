// Pausing and resuming metrics (step 5.11a), as rows to write, shared by both repositories. No I/O.
//
// - A pause is a metric_pauses row: its first day (today or a past day) and its last (null: until resumed; it may be
//   a later day). Paused is never a state: the readings work it out from the rows and the day.
// - No value changes. A value logged on a paused day stays logged and counts in averages; goals and streaks neither
//   add nor break on it (metrics/reading.ts, `paused`).
// - Each metric it changes gets one History entry, kind 'pause' or 'resume', through the same finish as an edit, with
//   the field 'pause' before and after ({ from, to }, or null for none).
// - A metric already paused on one of the days asked for is left as it is, and so is one not paused today on a resume:
//   both are listed as `already`, so the message can say how many.
// - Resume ends the pause that covers today: yesterday becomes its last day, or it is taken back whole when it began
//   today. A pause that would begin later (none can be made) is taken back too.
// - The message's Undo puts every row back as it was before, from what the pause or the resume answered.
import { addDays } from '../metrics/calendar';
import type { MetricDef } from '../metrics/defs';
import { newId } from '../model/ids';
import { makeRows } from '../model/rows';
import type { CategoryRow, Day, MetricPauseRow } from '../model/types';
import { isOtherRow } from './categories';
import { finish, type PlanContext } from './edit';
import { RowSet, type RowWrite } from './rowset';
import { checkDay } from './rules';
import type { ChangeKind, PauseResult, PauseRowBefore, PauseScope } from './types';

/** What the pause planners read, as each repository holds it. */
export interface PauseWorld {
  /** Every live metric, active and archived, with every row it ever had. */
  defs: readonly MetricDef[];
  /** Every live category. */
  categories: readonly CategoryRow[];
  ctx: PlanContext;
}

export interface PausePlan {
  writes: RowWrite[];
  result: PauseResult;
}

/** A pause's days as History words them: its first day and its last (null: until resumed); null for no pause. */
export interface PauseSpan {
  from: Day;
  to: Day | null;
}

const isActive = (d: MetricDef) => d.metric.deleted_at === null && d.metric.state !== 'archived';
const END = '9999-12-31';
/** True when two of the live pauses share a day. */
const overlapping = (pauses: readonly MetricPauseRow[]) => {
  const on = pauses.filter((p) => p.deleted_at === null).sort((a, b) => (a.from_day < b.from_day ? -1 : 1));
  return on.slice(1).some((p, i) => (on[i]!.to_day ?? END) >= p.from_day);
};
const spanOf = (p: Pick<MetricPauseRow, 'from_day' | 'to_day' | 'deleted_at'>): PauseSpan | null =>
  p.deleted_at === null ? { from: p.from_day, to: p.to_day } : null;
const live = (def: MetricDef) => def.pauses.filter((p) => p.deleted_at === null);

/**
 * The metrics a scope is for. One metric: it must be live and active. A category: its active metrics ("Other": those
 * with no category or one not live). Everything: every active metric.
 */
function inScope(w: PauseWorld, scope: PauseScope): MetricDef[] {
  if ('metric' in scope) {
    const def = w.defs.find((d) => d.metric.id === scope.metric && d.metric.deleted_at === null);
    if (!def) throw new Error('no such metric');
    if (!isActive(def)) throw new Error('an archived metric can’t be paused or resumed: unarchive it first');
    return [def];
  }
  const active = w.defs.filter(isActive);
  if ('everything' in scope) return active;
  const row = w.categories.find((c) => c.id === scope.category && c.deleted_at === null);
  if (!row) throw new Error('no such category');
  const liveIds = new Set(w.categories.filter((c) => c.deleted_at === null).map((c) => c.id));
  return active.filter((d) =>
    isOtherRow(row)
      ? d.metric.category_id === null || d.metric.category_id === row.id || !liveIds.has(d.metric.category_id)
      : d.metric.category_id === row.id,
  );
}

/** One metric's History entry for the pause rows `set` changed. */
function entry(
  set: RowSet,
  ctx: PlanContext,
  kind: ChangeKind,
  from: Day,
  before: PauseSpan | null,
  after: PauseSpan | null,
) {
  return finish(
    set,
    ctx,
    makeRows(ctx.profileId, ctx.now),
    { id: newId(), kind, from, undoes: null, fields: [{ field: 'pause', before, after }] },
    { before: {}, after: {} },
  );
}

/** Pause the metrics in scope from `from` to `to`; one already paused on any of those days is left as it is. */
export function planPause(w: PauseWorld, scope: PauseScope, from: Day, to: Day | null): PausePlan {
  checkDay(from);
  if (from > w.ctx.today) throw new Error('a pause starts today or on a past day');
  if (to !== null) {
    checkDay(to);
    if (to < from) throw new Error('a pause ends on or after the day it starts');
  }
  const result: PauseResult = { changed: [], already: [], rows: [] };
  const writes: RowWrite[] = [];
  const rows = makeRows(w.ctx.profileId, w.ctx.now);
  for (const def of inScope(w, scope)) {
    const id = def.metric.id;
    if (live(def).some((p) => p.from_day <= (to ?? END) && (p.to_day ?? END) >= from)) {
      result.already.push(id);
      continue;
    }
    const set = new RowSet(def, w.ctx.now);
    const row = set.insert('metric_pauses', rows.pause(id, from, { to_day: to }));
    writes.push(...entry(set, w.ctx, 'pause', from, null, spanOf(row)).writes);
    result.changed.push(id);
    result.rows.push({ id: row.id, metric: id, before: null });
  }
  return { writes, result };
}

/**
 * End the pause of each metric in scope that is paused today, so today is no longer paused: yesterday becomes its last
 * day, or, begun today, it is taken back whole. One not paused today is left as it is.
 */
export function planResume(w: PauseWorld, scope: PauseScope): PausePlan {
  const today = w.ctx.today;
  const result: PauseResult = { changed: [], already: [], rows: [] };
  const writes: RowWrite[] = [];
  for (const def of inScope(w, scope)) {
    const id = def.metric.id;
    const now = live(def).find((p) => p.from_day <= today && (p.to_day === null || p.to_day >= today));
    const later = live(def).filter((p) => p.from_day > today);
    if (!now && !later.length) {
      result.already.push(id);
      continue;
    }
    const set = new RowSet(def, w.ctx.now);
    const touched = now ? [now, ...later] : later;
    const befores = touched.map((p) => spanOf(p));
    for (const p of touched) {
      const row = set.pauses.find((r) => r.id === p.id)!;
      result.rows.push({ id: p.id, metric: id, before: { to_day: p.to_day, deleted_at: p.deleted_at } });
      if (p.from_day >= today) set.remove('metric_pauses', row);
      else set.set('metric_pauses', row, { to_day: addDays(today, -1) });
    }
    const after = now ? set.pauses.find((r) => r.id === now.id)! : null;
    writes.push(...entry(set, w.ctx, 'resume', today, befores[0] ?? null, after && spanOf(after)).writes);
    result.changed.push(id);
  }
  return { writes, result };
}

/** How many days a pause covers, to compare two: an open one counts as longer than any. */
const length = (s: PauseSpan | null): number =>
  s === null ? 0 : s.to === null ? Infinity : Math.round((Date.parse(s.to) - Date.parse(s.from)) / 864e5) + 1;

/**
 * Put back the pause rows of a pause or a resume as they were. A metric since deleted or archived, or a row since
 * changed by something else, is left as it is. Its own answer hands back what it wrote, as any pause does.
 */
export function planUndoPause(w: PauseWorld, done: PauseResult): PausePlan {
  const result: PauseResult = { changed: [], already: [], rows: [] };
  const writes: RowWrite[] = [];
  const byMetric = new Map<string, PauseRowBefore[]>();
  for (const r of done.rows) byMetric.set(r.metric, [...(byMetric.get(r.metric) ?? []), r]);
  for (const [id, back] of byMetric) {
    const def = w.defs.find((d) => d.metric.id === id);
    if (!def || !isActive(def)) {
      result.already.push(id);
      continue;
    }
    const set = new RowSet(def, w.ctx.now);
    const rows: PauseRowBefore[] = [];
    let first: { before: PauseSpan | null; after: PauseSpan | null } | null = null;
    for (const b of back) {
      const row = set.pauses.find((p) => p.id === b.id);
      if (!row) continue;
      const was = spanOf(row);
      rows.push({ id: row.id, metric: id, before: { to_day: row.to_day, deleted_at: row.deleted_at } });
      if (b.before === null) set.remove('metric_pauses', row);
      else set.set('metric_pauses', row, { to_day: b.before.to_day, deleted_at: b.before.deleted_at });
      // History says the first row's change, the one the message named.
      first ??= { before: was, after: spanOf(row) };
    }
    // A pause made since on the same days stays: this one is not put back over it.
    if (!first || overlapping(set.pauses)) {
      result.already.push(id);
      continue;
    }
    const kind: ChangeKind = length(first.after) > length(first.before) ? 'pause' : 'resume';
    const plan = entry(set, w.ctx, kind, w.ctx.today, first.before, first.after);
    if (!plan.writes.length) {
      result.already.push(id);
      continue;
    }
    writes.push(...plan.writes);
    result.changed.push(id);
    result.rows.push(...rows);
  }
  return { writes, result };
}
