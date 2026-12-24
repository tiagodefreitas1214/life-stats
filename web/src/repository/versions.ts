// What each version of a metric owns, and how later versions follow an earlier one (the spec's Clarifications,
// "From a day means from that day on"). A version owns the fields the change that made it set; it takes every other
// field from the version before it. So a range changed from 1 December also reaches a version that starts on
// 10 December, unless a change set that version's own range. No I/O here.
import { liveVersions, type MetricDef } from '../metrics/defs';
import type { RowMaker } from '../model/rows';
import type { Day, MetricVersionRow } from '../model/types';
import type { ParsedChange } from './history';
import { parseKey, rowKey, same, type RowSet } from './rowset';
import type { AnswerFields } from './types';

export const ANSWER_COLUMNS = [
  'type',
  'input',
  'increment',
  'unit',
  'min',
  'max',
  'step',
  'decimals',
  'min_label',
  'max_label',
  'yes_label',
  'no_label',
  'time_format',
  'log_control',
  'required',
  'when_blank',
  'empty_value',
] as const satisfies readonly (keyof AnswerFields)[];

export type AnswerColumn = (typeof ANSWER_COLUMNS)[number];

/** The fields a version owns, each with the change that set it ('' when no change on record did). */
export type Own = Partial<Record<AnswerColumn, string>>;

/** A version's answer columns. */
export const answerOf = (v: AnswerFields): AnswerFields =>
  Object.fromEntries(ANSWER_COLUMNS.map((c) => [c, v[c]])) as unknown as AnswerFields;

/** The presentation columns: changed in place on every version that measures the same way, never from a day. */
const IN_PLACE = new Set<AnswerColumn>([
  'unit',
  'min_label',
  'max_label',
  'yes_label',
  'no_label',
  'decimals',
  'step',
  'increment',
  'time_format',
  'log_control',
]);

/** True when a change of `column` is presentation: an amount's limits are; a rating's range starts a version. */
export const inPlace = (column: AnswerColumn, type: MetricVersionRow['type']) =>
  IN_PLACE.has(column) || ((column === 'min' || column === 'max') && type !== 'scale');

const byStart = (a: MetricVersionRow, b: MetricVersionRow) => (a.valid_from < b.valid_from ? -1 : 1);

/**
 * Each version's own fields: as the history recorded them, the latest entry of a version winning. A version with
 * nothing on record (written before its history, or by an import) owns what differs from the live version before it.
 */
export function ownFields(def: MetricDef, history: readonly ParsedChange[]): Map<string, Own> {
  const out = new Map<string, Own>();
  for (const c of history) {
    for (const [key, own] of Object.entries(c.after.own)) out.set(parseKey(key).id, { ...own });
  }
  const live = liveVersions(def);
  live.forEach((v, i) => {
    if (out.has(v.id)) return;
    const prev = live[i - 1];
    const columns = prev ? ANSWER_COLUMNS.filter((c) => !same(v[c], prev[c])) : ANSWER_COLUMNS;
    out.set(v.id, Object.fromEntries(columns.map((c) => [c, ''])));
  });
  return out;
}

/**
 * The fields `v` has once it follows `prev`: the ones it owns stay. A version that owns its measurement (its type or
 * its unit) starts a measurement of its own: it takes only `required` from before. Any other takes every field it
 * doesn't own, so it measures as the version before it does.
 */
export function following(v: MetricVersionRow, prev: MetricVersionRow, own: Own): AnswerFields {
  const ownsMeasure = own.type !== undefined || own.unit !== undefined;
  const pick = (c: AnswerColumn) => (own[c] !== undefined || (ownsMeasure && c !== 'required') ? v[c] : prev[c]);
  return Object.fromEntries(ANSWER_COLUMNS.map((c) => [c, pick(c)])) as unknown as AnswerFields;
}

/**
 * Every later version made to follow the one before it. A version whose fields change is replaced: soft-deleted and
 * written again under a new id, so the values logged under it keep the range and the type they were logged with.
 * The replacement owns what the old one owned; `recorded` gets its own fields, for the history.
 */
export function normalize(set: RowSet, own: Map<string, Own>, rows: RowMaker, recorded: Record<string, Own>) {
  const live = set.versions.filter((v) => v.deleted_at === null).sort(byStart);
  for (let i = 1; i < live.length; i++) {
    const prev = live[i - 1]!;
    const v = live[i]!;
    const o = own.get(v.id) ?? {};
    const want = following(v, prev, o);
    if (ANSWER_COLUMNS.every((c) => same(want[c], v[c]))) continue;
    live[i] = replaceVersion(set, v, want, o, own, rows, recorded);
  }
}

/** `v` soft-deleted, and a version of the same day with `fields` and `o` as its own fields in its place. */
export function replaceVersion(
  set: RowSet,
  v: MetricVersionRow,
  fields: AnswerFields,
  o: Own,
  own: Map<string, Own>,
  rows: RowMaker,
  recorded: Record<string, Own>,
): MetricVersionRow {
  set.remove('metric_versions', v);
  const next = set.insert('metric_versions', rows.version(v.metric_id, v.valid_from, { ...fields }));
  own.set(next.id, o);
  recorded[rowKey('metric_versions', next.id)] = o;
  return next;
}

/** The live version in force on `day` among `versions` (the first one before its start). */
export function versionAt(versions: readonly MetricVersionRow[], day: Day): MetricVersionRow | undefined {
  const live = versions.filter((v) => v.deleted_at === null).sort(byStart);
  return live.filter((v) => v.valid_from <= day).at(-1) ?? live[0];
}
