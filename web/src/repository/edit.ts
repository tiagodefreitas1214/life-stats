// Creating and changing a metric, as rows to write: the one plan both repositories carry out (LocalRepository as one
// batch, the fake on its rows), like save.ts for a day's values. The editor sends the metric as it should be (a
// MetricDraft); the planner works out which rows change, by the spec's change table and its Clarifications. No I/O.
//
// - No logged value is ever written: a value keeps its version, its level and its number (ADR 0015).
// - Presentation (the unit's spelling, the words, decimals, the steps, an amount's limits) changes in place on every
//   version that measures the same way. The rest (type, typed or +1, a unit of another size, a rating's range,
//   required, what shows when nothing is logged) starts a version from a day. That day reaches every later version
//   too, field by field, except the fields a later change set itself (versions.ts).
// - A goal set from a day replaces the later goal rows up to the next change of measurement; a rating's goal is
//   written again on each new range, converted by percentage (goals.ts). A change of type or of the unit's size gives
//   the goal the draft says from that day, or ends it.
// - The cue ("After Coffee: Journal", step 5.12) is one row, changed in place; never the metric itself, never a
//   circle (chains.ts).
// - Every create and edit is one change row (history.ts, ADR 0016).
import { cueOf, firstDay, liveVersions, sameMeasurement, segmentOf, type MetricDef } from '../metrics/defs';
import { limitIssue, metricWarnings, validateMetric, type Issue, type IssueValues } from '../metrics/validate';
import { newId } from '../model/ids';
import { inOrder, place } from '../model/positions';
import { inForceOn, isGoal } from '../model/read';
import { makeRows, type RowMaker } from '../model/rows';
import type {
  Day,
  Instant,
  MetricChainRow,
  MetricChangeRow,
  MetricGoalRow,
  MetricLevelRow,
  MetricRow,
  MetricVersionRow,
} from '../model/types';
import {
  ENDING,
  goalFieldsOf,
  intentOn,
  intentsOf,
  isGoalFields,
  onMeasure,
  sameGoal,
  writeGoals,
  type Intent,
  type Measure,
} from './goals';
import { chainIssues, writeCue } from './chains';
import { changeRow, inHistoryOrder, type ParsedChange } from './history';
import { checkDay } from './rules';
import { TEMPLATE_LANGUAGES, templateText } from '../templates/names';
import { RowSet, rowKey, same, type RowWrite } from './rowset';
import type {
  AnswerFields,
  ChangeKind,
  EditChoices,
  FieldChange,
  GoalDraft,
  GoalFields,
  MetricDraft,
  MetricFields,
} from './types';
import {
  ANSWER_COLUMNS,
  answerOf,
  inPlace,
  normalize,
  ownFields,
  replaceVersion,
  versionAt,
  type AnswerColumn,
  type Own,
} from './versions';

export const METRIC_COLUMNS = [
  'name',
  'short_name',
  'icon',
  'color',
  'hint',
  'category_id',
  'priority',
  'better',
  'summary',
  'in_records',
  'template_key',
  'name_from_template',
  'hint_from_template',
] as const satisfies readonly (keyof MetricFields)[];

/** A definition the validator refuses, with every problem at its field: nothing was written. */
export class MetricRefused extends Error {
  constructor(readonly issues: Issue[]) {
    super(issues.map((i) => `${i.field}: ${i.reason}`).join('; '));
    this.name = 'MetricRefused';
  }
}

/** What a plan needs besides the metric and the draft: read by the repository, given by the demo. */
export interface PlanContext {
  today: Day;
  now: Instant;
  profileId: string;
  deviceId: string;
  /** Every metric row, deleted and archived ones included: for the order and the limit of active metrics. */
  metrics: readonly MetricRow[];
  /** Every live chain row, whatever its ends: what a cue may not close a circle with. */
  chains: readonly MetricChainRow[];
  /** The metric's history rows, in any order. */
  history: readonly MetricChangeRow[];
  /** True when anything is logged for the metric: levels put in another order then keep their ranking. */
  hasValues: boolean;
}

/** The rows a create, an edit or an undo writes, and what it leaves. */
export interface Plan {
  /** Every row to write, the change row included: one transaction. Empty when nothing changes. */
  writes: RowWrite[];
  change: MetricChangeRow | null;
  /** The metric as it is after. */
  next: MetricDef;
  /** What doesn't refuse it but is worth saying (another active metric with the same name). */
  warnings: Issue[];
  /** An undo's columns that a later change wrote again: they stay as that change left them ("table/id.column"). */
  kept?: string[];
}

// ------------------------------------------------------------------ the draft of a metric as it is

/** The level with a score, among live ones. */
const levelWithScore = (levels: readonly MetricLevelRow[], score: number | null) =>
  score === null ? null : (levels.find((l) => l.deleted_at === null && l.score === score) ?? null);

/** A goal row as the editor holds it: a levels goal names its levels. */
export function goalDraftOf(
  g: GoalFields,
  type: MetricVersionRow['type'],
  levels: readonly MetricLevelRow[],
): GoalDraft {
  const levelsGoal = type === 'level' && g.direction !== 'none';
  return {
    ...goalFieldsOf(g),
    target_level: levelsGoal ? (levelWithScore(levels, g.target)?.id ?? null) : null,
    ideal_level: levelsGoal && g.days_count === null ? (levelWithScore(levels, g.ideal)?.id ?? null) : null,
  };
}

/** The metric as the editor opens it: its latest version, its goal now, every live level in its order. */
export function draftOf(def: MetricDef): MetricDraft {
  const live = liveVersions(def);
  const v = live.at(-1);
  if (!v) throw new Error(`${def.metric.name} has no version, so it can't be edited.`);
  const levels = def.levels.filter((l) => l.deleted_at === null);
  const g = inForceOn(def.goals, '9999-12-31');
  return {
    metric: Object.fromEntries(METRIC_COLUMNS.map((c) => [c, def.metric[c]])) as unknown as MetricFields,
    firstDay: live[0]!.valid_from,
    answer: answerOf(v),
    levels: levels.map((l) => ({
      id: l.id,
      name: l.name,
      hint: l.hint,
      color: l.color,
      retired: l.retired_from !== null,
      key: l.key,
    })),
    goal: g && isGoal(g) ? goalDraftOf(g, v.type, levels) : null,
    after: cueOf(def),
  };
}

/** A complete answer from some of its fields, with the data model's defaults for the rest (rows.ts). */
export function answerWith(parts: Partial<AnswerFields> & Pick<AnswerFields, 'type'>): AnswerFields {
  return answerOf(makeRows('', '').version('', '', parts));
}

/** The fields that differ between two drafts, in words for History. */
export function fieldsChanged(a: MetricDraft, b: MetricDraft): FieldChange[] {
  const out: FieldChange[] = [];
  for (const c of METRIC_COLUMNS) {
    if (!same(a.metric[c], b.metric[c])) out.push({ field: c, before: a.metric[c], after: b.metric[c] });
  }
  if (a.firstDay !== b.firstDay) out.push({ field: 'first_day', before: a.firstDay, after: b.firstDay });
  for (const c of ANSWER_COLUMNS) {
    if (!same(a.answer[c], b.answer[c])) out.push({ field: c, before: a.answer[c], after: b.answer[c] });
  }
  if (JSON.stringify(a.levels) !== JSON.stringify(b.levels)) {
    out.push({ field: 'levels', before: a.levels, after: b.levels });
  }
  if (JSON.stringify(a.goal) !== JSON.stringify(b.goal)) out.push({ field: 'goal', before: a.goal, after: b.goal });
  if ((a.after ?? null) !== (b.after ?? null))
    out.push({ field: 'after', before: a.after ?? null, after: b.after ?? null });
  return out;
}

// ------------------------------------------------------------------ shared steps

/** A position after every metric: a metric created, or put in another category, goes at its end. */
function nextPosition(metrics: readonly MetricRow[], except?: string): number {
  const live = metrics.filter((m) => m.deleted_at === null && m.id !== except);
  return live.length ? Math.max(...live.map((m) => m.position)) + 1 : 0;
}

/** A goal draft as a row's columns, its levels as their scores. */
export function goalColumns(
  g: GoalDraft,
  type: MetricVersionRow['type'],
  scoreOf: (id: string) => number | null,
): GoalFields {
  const fields = goalFieldsOf(g);
  if (type !== 'level' || g.direction === 'none') return fields;
  return {
    ...fields,
    target: g.target_level ? scoreOf(g.target_level) : fields.target,
    ideal: g.days_count === null && g.ideal_level ? scoreOf(g.ideal_level) : fields.ideal,
  };
}

/** True when the editor's goal is the one in force, read on the draft's measurement (a rating's by percentage). */
function sameGoalDraft(a: GoalDraft | null, b: GoalDraft | null, from: Measure, to: Measure): boolean {
  if (!a || !b) return a === b;
  if (a.target_level !== b.target_level || a.ideal_level !== b.ideal_level) return false;
  return sameGoal(onMeasure(goalFieldsOf(a), from, to), goalFieldsOf(b));
}

/** Two live rows on one day of the same table: what checkModel would report, said before writing. */
function slotIssues(def: MetricDef): Issue[] {
  const out: Issue[] = [];
  for (const [table, rows] of [
    ['metric_versions', def.versions],
    ['metric_goals', def.goals],
  ] as const) {
    const seen = new Set<string>();
    for (const r of rows.filter((x) => x.deleted_at === null)) {
      if (seen.has(r.valid_from)) {
        const reason = `two live rows start on ${r.valid_from}`;
        out.push({
          field: 'valid_from',
          code: 'issue.twoRows',
          values: { day: r.valid_from },
          reason,
          table,
          id: r.id,
        });
      }
      seen.add(r.valid_from);
    }
  }
  return out;
}

/** The plan's end: checked whole, then its change row. Refused with every issue; nothing changed, no change row. */
export function finish(
  set: RowSet,
  ctx: PlanContext,
  rows: RowMaker,
  change: { id: string; kind: ChangeKind; from: Day | null; undoes: string | null; fields: FieldChange[] },
  own: { before: Record<string, Own | null>; after: Record<string, Own> },
): Plan {
  const next = set.def();
  const cueChanged = cueOf(next) !== cueOf(set.start);
  const issues = [...validateMetric(next), ...slotIssues(next), ...chainIssues(next, ctx, cueChanged)];
  if (issues.length) throw new MetricRefused(issues);
  const { writes, before, after } = set.result();
  if (!writes.length) return { writes: [], change: null, next, warnings: [] };
  const row = changeRow(
    rows,
    change.id,
    next.metric.id,
    ctx.deviceId,
    change.kind,
    change.from,
    { rows: before, own: own.before },
    { rows: after, own: own.after, undoes: change.undoes, fields: change.fields },
  );
  return {
    writes: [...writes, { table: 'metric_changes', insert: row }],
    change: row,
    next,
    warnings: metricWarnings(next, ctx.metrics),
  };
}

function refuse(metricId: string, field: string, code: string, reason: string, values?: IssueValues): never {
  throw new MetricRefused([{ field, code, ...(values ? { values } : {}), reason, table: 'metrics', id: metricId }]);
}

/** A day that is real and not in the future. */
function checkPast(metricId: string, field: string, day: Day, today: Day) {
  checkDay(day);
  if (day > today) refuse(metricId, field, 'issue.future', "can't be in the future");
}

// ------------------------------------------------------------------ create

/** A new metric: its row, its first version on its first day, its levels and its goal, and its "created" entry. */
/** A template's text (its name, its hint, a level's) in each language the page has. */
const inEveryLanguage = (key: string, path: string) =>
  TEMPLATE_LANGUAGES.map((lng) => templateText(lng, key, path)).filter((w) => w !== null);

/**
 * What the user writes is never translated (step 5.13a): a name, a description or a level that the draft changes to
 * words that are not its template's, in any language, stops following the template, whatever the draft's flags say.
 * Words left as they were keep following, so a row written in a release whose template words have since changed
 * doesn't lose its flag through an edit of something else. `base` is the metric as it is; none for a new one.
 */
function ownWords(draft: MetricDraft, base?: MetricDraft): MetricDraft {
  const m = draft.metric;
  const key = m.template_key;
  if (!key) return draft;
  /** Words of the user's own: changed (or new) and none of the template's; nothing where the template has nothing. */
  const own = (now: string | null, was: { text: string | null } | null, path: string) => {
    if (was && (now ?? null) === (was.text ?? null)) return false;
    const words = inEveryLanguage(key, path);
    return words.length ? !words.includes(now ?? '') : !!now;
  };
  const metric = { ...m };
  if (metric.name_from_template && own(m.name, base ? { text: base.metric.name } : null, 'name'))
    metric.name_from_template = 0;
  if (metric.hint_from_template && own(m.hint, base ? { text: base.metric.hint } : null, 'hint'))
    metric.hint_from_template = 0;
  const levels = draft.levels.map((l) => {
    if (!l.key) return l;
    const was = base?.levels.find((b) => b.id === l.id);
    const changed =
      own(l.name, was ? { text: was.name } : null, `levels.${l.key}`) ||
      own(l.hint, was ? { text: was.hint } : null, `levels.${l.key}.hint`); // none: a description is the user's
    return changed ? { ...l, key: null } : l;
  });
  return { ...draft, metric, levels };
}

export function planCreate(draft: MetricDraft, ctx: PlanContext): Plan {
  draft = ownWords(draft);
  const rows = makeRows(ctx.profileId, ctx.now);
  const metric = rows.metric({ ...draft.metric, position: nextPosition(ctx.metrics) });
  checkPast(metric.id, 'first_day', draft.firstDay, ctx.today);
  const version = rows.version(metric.id, draft.firstDay, { ...draft.answer });
  const levels =
    draft.answer.type === 'level'
      ? draft.levels.map((l, i) =>
          rows.level(metric.id, i, l.name, {
            id: l.id,
            hint: l.hint,
            color: l.color,
            retired_from: l.retired ? draft.firstDay : null,
            key: l.key ?? null,
          }),
        )
      : [];
  const scoreOf = (id: string) => levels.find((l) => l.id === id)?.score ?? null;
  const goals = draft.goal
    ? [rows.goal(metric.id, draft.firstDay, goalColumns(draft.goal, draft.answer.type, scoreOf))]
    : [];
  const chains = draft.after ? [rows.chain(metric.id, draft.after)] : [];
  const next: MetricDef = { metric, versions: [version], goals, levels, pauses: [], chains };
  const limit = limitIssue([...ctx.metrics, metric]);
  const issues = [
    ...validateMetric(next),
    ...(limit?.id === metric.id ? [limit] : []),
    ...chainIssues(next, ctx, true),
  ];
  if (issues.length) throw new MetricRefused(issues);

  const inserted: RowWrite[] = [
    { table: 'metrics', insert: metric },
    { table: 'metric_versions', insert: version },
    ...levels.map((l): RowWrite => ({ table: 'metric_levels', insert: l })),
    ...goals.map((g): RowWrite => ({ table: 'metric_goals', insert: g })),
    ...chains.map((c): RowWrite => ({ table: 'metric_chains', insert: c })),
  ];
  const keyOf = (w: RowWrite) => rowKey(w.table as 'metrics', 'insert' in w ? w.insert.id : w.id);
  const change = changeRow(
    rows,
    newId(),
    metric.id,
    ctx.deviceId,
    'create',
    draft.firstDay,
    { rows: Object.fromEntries(inserted.map((w) => [keyOf(w), null])), own: {} },
    {
      rows: Object.fromEntries(inserted.map((w) => [keyOf(w), 'insert' in w ? { ...w.insert } : null])),
      own: {},
      undoes: null,
      fields: [],
    },
  );
  return {
    writes: [...inserted, { table: 'metric_changes', insert: change }],
    change,
    next,
    warnings: metricWarnings(next, ctx.metrics),
  };
}

// ------------------------------------------------------------------ edit

/** The metric changed to `draft`: the rows that differ, checked whole, and its history entry. */
export function planEdit(def: MetricDef, draft: MetricDraft, choices: EditChoices, ctx: PlanContext): Plan {
  const id = def.metric.id;
  const from = choices.from;
  checkPast(id, 'from', from, ctx.today);
  checkPast(id, 'first_day', draft.firstDay, ctx.today);
  if (from < draft.firstDay) refuse(id, 'from', 'issue.fromBeforeFirst', 'must be on or after the first day');

  const base = draftOf(def);
  // A draft that doesn't say its cue keeps the one it has.
  if (draft.after === undefined) draft = { ...draft, after: base.after ?? null };
  // A draft that doesn't say which template it came from keeps what the metric has.
  const stored = base.metric;
  draft = {
    ...draft,
    metric: {
      template_key: stored.template_key ?? null,
      name_from_template: stored.name_from_template ?? 0,
      hint_from_template: stored.hint_from_template ?? 0,
      ...draft.metric,
    },
  };
  // A level the draft lists without its key (a draft made before step 5.13a) keeps the one it has.
  if (draft.levels.some((l) => l.key === undefined)) {
    const keyOf = (id: string) => base.levels.find((l) => l.id === id)?.key ?? null;
    draft = { ...draft, levels: draft.levels.map((l) => (l.key === undefined ? { ...l, key: keyOf(l.id) } : l)) };
  }
  draft = ownWords(draft, base);
  const rows = makeRows(ctx.profileId, ctx.now);
  const changeId = newId();
  const set = new RowSet(def, ctx.now);
  const before = structuredClone(def.versions);
  const history: ParsedChange[] = inHistoryOrder(ctx.history);
  const own = ownFields(def, history);
  const recorded: Record<string, Own> = {};

  editMetricRow(set, def, draft, ctx);
  writeCue(set, draft.after ?? null, rows);
  moveFirstDay(set, def, draft.firstDay);

  // The answer.
  const cur = liveVersions(set.def()).at(-1)!;
  const curRow = set.versions.find((v) => v.id === cur.id)!;
  const unitChanged = (draft.answer.unit ?? '').trim() !== (cur.unit ?? '').trim();
  if (unitChanged && draft.answer.type === cur.type && !choices.unit) {
    refuse(
      id,
      'unit',
      'issue.unitQuestion',
      'say whether it is the same unit written differently, or a unit of another size',
    );
  }
  const measureChanged = draft.answer.type !== cur.type || (unitChanged && choices.unit === 'size');
  const differs = ANSWER_COLUMNS.filter((c) => !same(draft.answer[c], cur[c]));
  const runStart = segmentOf(set.def(), cur)?.from ?? draft.firstDay;
  let dated: AnswerColumn[];
  if (measureChanged) {
    dated = [...ANSWER_COLUMNS];
  } else {
    const shown = differs.filter((c) => inPlace(c, cur.type));
    dated = differs.filter((c) => !inPlace(c, cur.type));
    if (shown.length) {
      const reach = set.versions.filter((v) => v.valid_from <= curRow.valid_from && sameMeasurement(v, curRow));
      const columns = Object.fromEntries(shown.map((c) => [c, draft.answer[c]]));
      for (const v of reach) set.set('metric_versions', v, columns);
    }
    if (from < runStart && dated.some((c) => c !== 'required')) {
      refuse(
        id,
        'from',
        'issue.fromBeforeRun',
        `must be on or after ${runStart}: before that day it was measured another way`,
        {
          day: runStart,
        },
      );
    }
  }
  if (dated.length) startVersion(set, draft.answer, dated, measureChanged, from, own, rows, recorded, changeId);
  normalize(set, own, rows, recorded);

  // Levels, then the goals that name them.
  const scoreOf = editLevels(set, def, draft, choices, ctx, from);

  // Goals.
  const draftMeasure: Measure = draft.answer;
  const curMeasure: Measure = cur;
  const goalChanged = measureChanged || !sameGoalDraft(base.goal, draft.goal, curMeasure, draftMeasure);
  let intents = intentsOf(set.goals, before, def.goals);
  intents = firstDayIntents(intents, firstDay(def) ?? draft.firstDay, draft.firstDay);
  const sinceStart = choices.goalFrom === 'start';
  const goalDay = sinceStart ? runStartAt(set.versions, from) : from;
  if (goalChanged || sinceStart) intents = goalFrom(set, intents, goalDay, draft, scoreOf);
  const days = [
    ...new Set([
      ...before.filter((v) => v.deleted_at === null).map((v) => v.valid_from),
      ...set.versions.filter((v) => v.deleted_at === null).map((v) => v.valid_from),
      ...def.goals.filter((g) => g.deleted_at === null).map((g) => g.valid_from),
    ]),
  ].sort();
  writeGoals(set, intents, days, rows);

  return finish(
    set,
    ctx,
    rows,
    // A goal since the start, with nothing else dated: the change applies from that start.
    {
      id: changeId,
      kind: 'edit',
      from: sinceStart && !dated.length ? goalDay : from,
      undoes: null,
      fields: fieldsChanged(base, draft),
    },
    { before: Object.fromEntries(Object.keys(recorded).map((k) => [k, null])), after: recorded },
  );
}

/** The metric's own fields: in place, the same on every day. A new category puts it at that category's end. */
function editMetricRow(set: RowSet, def: MetricDef, draft: MetricDraft, ctx: PlanContext) {
  const columns: Partial<MetricRow> = {};
  for (const c of METRIC_COLUMNS) {
    if (!same(draft.metric[c], def.metric[c])) Object.assign(columns, { [c]: draft.metric[c] });
  }
  if (columns.category_id !== undefined) columns.position = nextPosition(ctx.metrics, def.metric.id);
  if (Object.keys(columns).length) set.set('metrics', set.metric, columns);
}

/**
 * The first day moved: the first version starts on it. It can't go past the next version. Levels that were added on
 * or before it now exist from the start (from_day null).
 */
function moveFirstDay(set: RowSet, def: MetricDef, day: Day) {
  const live = set.versions.filter((v) => v.deleted_at === null).sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1));
  const first = live[0];
  if (!first || first.valid_from === day) return;
  const second = live[1];
  if (second && day >= second.valid_from) {
    refuse(
      def.metric.id,
      'first_day',
      'issue.firstDayPastVersion',
      `must be before ${second.valid_from}, when it was first measured another way`,
      { day: second.valid_from },
    );
  }
  set.set('metric_versions', first, { valid_from: day });
  for (const l of set.levels) {
    if (l.deleted_at === null && l.from_day !== null && l.from_day <= day)
      set.set('metric_levels', l, { from_day: null });
  }
}

/**
 * The version from `from` with the draft's dated fields: the version already starting that day is replaced (values
 * logged under it keep it), any other day gets a new one. It owns the fields this change set. With a new measurement
 * the whole answer is the draft's, and it owns whatever differs from the version before it.
 */
function startVersion(
  set: RowSet,
  answer: AnswerFields,
  dated: readonly AnswerColumn[],
  measureChanged: boolean,
  from: Day,
  own: Map<string, Own>,
  rows: RowMaker,
  recorded: Record<string, Own>,
  changeId: string,
) {
  const base = versionAt(set.versions, from)!;
  const fields: AnswerFields = measureChanged
    ? answerOf(answer)
    : { ...answerOf(base), ...Object.fromEntries(dated.map((c) => [c, answer[c]])) };
  if (ANSWER_COLUMNS.every((c) => same(fields[c], base[c]))) return;
  const replacing = base.valid_from === from;
  const prev = replacing
    ? versionAt(
        set.versions.filter((v) => v.valid_from < from),
        from,
      )
    : base;
  const owned = measureChanged ? ANSWER_COLUMNS.filter((c) => !prev || !same(fields[c], prev[c])) : dated;
  const o: Own = { ...(replacing ? own.get(base.id) : {}) };
  for (const c of owned) o[c] = changeId;
  if (replacing) {
    replaceVersion(set, base, fields, o, own, rows, recorded);
    return;
  }
  const next = set.insert('metric_versions', rows.version(set.metric.id, from, { ...fields }));
  own.set(next.id, o);
  recorded[rowKey('metric_versions', next.id)] = o;
}

/** The first day of the measurement in force on `day`: back through the versions that measure the same way. */
function runStartAt(versions: readonly MetricVersionRow[], day: Day): Day {
  const live = versions.filter((v) => v.deleted_at === null).sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1));
  let at = live.filter((v) => v.valid_from <= day).length - 1;
  if (at < 0) return day;
  while (at > 0 && sameMeasurement(live[at - 1]!, live[at]!)) at--;
  return live[at]!.valid_from;
}

/**
 * The goal intents after the first day moved: the goal that started on it moves with it. Moving it later, the goal
 * in force on the new first day starts on it, and those before it go.
 */
function firstDayIntents(intents: Intent[], old: Day, day: Day): Intent[] {
  if (old === day) return intents;
  if (day < old) return intents.map((i) => (i.from === old ? { ...i, from: day } : i));
  const kept = intentOn(intents, day);
  return intents.filter((i) => i.from > day).concat(kept ? [{ ...kept, from: day }] : []);
}

/**
 * The draft's goal from `from`: it replaces the goals after it up to the next change of measurement, and the goal
 * in force then starts again on that day. No goal in the draft ends the one in force.
 */
function goalFrom(
  set: RowSet,
  intents: Intent[],
  from: Day,
  draft: MetricDraft,
  scoreOf: (id: string) => number | null,
): Intent[] {
  const live = set.versions.filter((v) => v.deleted_at === null).sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1));
  const at = versionAt(set.versions, from)!;
  const next = live.find((v) => v.valid_from > from && !sameMeasurement(v, at))?.valid_from ?? null;
  const out = intents.filter((i) => i.from < from || (next !== null && i.from >= next));
  const resumed = next === null ? undefined : intentOn(intents, next);
  if (next !== null && resumed && resumed.from !== next && !out.some((i) => i.from === next)) {
    out.push({ ...resumed, from: next, source: null });
  }
  if (draft.goal) {
    const fields = goalColumns(draft.goal, draft.answer.type, scoreOf);
    out.push({ from, fields, source: null, meant: () => draft.answer });
  } else {
    const inForce = intentOn(out, from);
    if (inForce && isGoalFields(inForce.fields))
      out.push({ from, fields: ENDING, source: null, meant: () => undefined });
  }
  return out;
}

/**
 * The levels as the draft lists them: renamed, put in order, added from `from` (from the start when that is the
 * first day) and retired from `from`. A level the draft leaves out is retired. Put in another order, their scores
 * follow the screen when nothing is logged or when the user chose the ranking; then every goal row that names a
 * level by its score follows it, deleted rows too. Answers each level's score.
 */
function editLevels(
  set: RowSet,
  def: MetricDef,
  draft: MetricDraft,
  choices: EditChoices,
  ctx: PlanContext,
  from: Day,
): (id: string) => number | null {
  const scoreOf = (id: string) => set.levels.find((l) => l.id === id && l.deleted_at === null)?.score ?? null;
  if (draft.answer.type !== 'level') return scoreOf;
  const metricId = def.metric.id;
  const all = new Map(set.levels.map((l) => [l.id, l]));
  const live = set.levels.filter((l) => l.deleted_at === null).sort((a, b) => a.position - b.position);
  const listed = new Set(draft.levels.map((l) => l.id));
  const order = [
    ...draft.levels,
    ...live
      .filter((l) => !listed.has(l.id))
      .map((l) => ({ id: l.id, name: l.name, hint: l.hint, color: l.color, retired: true, key: l.key })),
  ];
  const reordered =
    live.map((l) => l.id).join() !==
    order
      .filter((l) => all.get(l.id)?.deleted_at === null)
      .map((l) => l.id)
      .join();
  const ranking = reordered && (choices.levelOrder ?? (ctx.hasValues ? 'screen' : 'ranking')) === 'ranking';

  const scores = new Map<string, number>();
  if (ranking) order.forEach((l, i) => scores.set(l.id, i));
  else {
    for (const l of order) {
      const row = all.get(l.id);
      if (row && row.deleted_at === null) scores.set(l.id, row.score);
    }
    const taken = new Set(scores.values());
    order.forEach((l, i) => {
      if (scores.has(l.id)) return;
      const prev = order
        .slice(0, i)
        .reverse()
        .find((o) => scores.has(o.id));
      const nextOne = order.slice(i + 1).find((o) => scores.has(o.id));
      const lo = prev ? scores.get(prev.id)! : null;
      const hi = nextOne ? scores.get(nextOne.id)! : null;
      let score = lo === null && hi === null ? i : lo === null ? hi! - 1 : hi === null ? lo + 1 : (lo + hi) / 2;
      if (lo !== null && hi !== null && lo >= hi) score = lo + 1;
      if (taken.has(score)) score = Math.max(...taken) + 1;
      taken.add(score);
      scores.set(l.id, score);
    });
  }

  const firstDayNow = draft.firstDay;
  const remap = new Map<number, number>();
  const positionOf = positionsOf(order, all);
  order.forEach((l, i) => {
    const row = all.get(l.id);
    const score = scores.get(l.id)!;
    const position = positionOf(l.id, i);
    if (!row) {
      set.insert(
        'metric_levels',
        newLevel(ctx, metricId, position, l, score, from > firstDayNow ? from : null, l.retired ? from : null),
      );
      return;
    }
    const columns: Partial<MetricLevelRow> = {};
    if (row.deleted_at !== null) columns.deleted_at = null;
    if (row.name !== l.name) columns.name = l.name;
    if (!same(row.hint, l.hint)) columns.hint = l.hint;
    if (!same(row.color, l.color)) columns.color = l.color;
    // A level left without its key (the draft's undefined) keeps the one it has.
    if (l.key !== undefined && (row.key ?? null) !== (l.key ?? null)) columns.key = l.key ?? null;
    if (row.position !== position) columns.position = position;
    if (row.score !== score) {
      if (row.deleted_at === null) remap.set(row.score, score);
      columns.score = score;
    }
    if (l.retired && row.retired_from === null) columns.retired_from = from;
    if (!l.retired && row.retired_from !== null) columns.retired_from = null;
    if (Object.keys(columns).length) set.set('metric_levels', row, columns);
  });

  if (remap.size) {
    const moved = (n: number | null) => (n !== null && remap.has(n) ? remap.get(n)! : n);
    for (const g of set.goals) {
      if (g.direction === 'none' || versionAt(set.versions, g.valid_from)?.type !== 'level') continue;
      const columns: Partial<MetricGoalRow> = {};
      for (const c of ['target', 'target_high'] as const) if (moved(g[c]) !== g[c]) columns[c] = moved(g[c]);
      if (g.days_count === null && moved(g.ideal) !== g.ideal) columns.ideal = moved(g.ideal);
      if (Object.keys(columns).length) set.set('metric_goals', g, columns);
    }
  }
  return scoreOf;
}

/**
 * Where each level goes: as stored while the stored ones keep their order and new ones only follow them (an edit that
 * changes nothing writes nothing, gaps left by a level taken away included); otherwise numbered from 0 on screen.
 */
function positionsOf(
  order: readonly { id: string }[],
  rows: ReadonlyMap<string, MetricLevelRow>,
): (id: string, index: number) => number {
  const stored = order.map((l) => rows.get(l.id)?.position);
  const known = stored.filter((p): p is number => p !== undefined);
  const firstNew = stored.indexOf(undefined);
  const kept =
    known.every((p, i) => i === 0 || p > known[i - 1]!) &&
    (firstNew === -1 || stored.slice(firstNew).every((p) => p === undefined));
  if (!kept) return (_id, index) => index;
  const after = known.length ? Math.max(...known) + 1 : 0;
  return (id, index) => rows.get(id)?.position ?? after + index - known.length;
}

/** A new level's row. */
function newLevel(
  ctx: PlanContext,
  metricId: string,
  position: number,
  l: { id: string; name: string; hint: string | null; color: string | null; key?: string | null },
  score: number,
  fromDay: Day | null,
  retiredFrom: Day | null,
): MetricLevelRow {
  return makeRows(ctx.profileId, ctx.now).level(metricId, position, l.name, {
    id: l.id,
    hint: l.hint,
    color: l.color,
    key: l.key ?? null,
    score,
    from_day: fromDay,
    retired_from: retiredFrom,
  });
}

// ------------------------------------------------------------------ order

/**
 * What to write so `id` sits just before `before` among the metrics of its category (null: at its end): one row, or
 * the category renumbered when the gap has no room (positions.ts). Not history: moving back is the undo.
 */
export function planMove(metrics: readonly MetricRow[], id: string, before: string | null, now: Instant): RowWrite[] {
  const metric = metrics.find((m) => m.id === id && m.deleted_at === null);
  if (!metric) throw new Error('no such metric');
  const group = metrics.filter((m) => m.deleted_at === null && m.category_id === metric.category_id && m.id !== id);
  const ordered = inOrder(group);
  const index = before === null ? ordered.length : ordered.findIndex((m) => m.id === before);
  if (index < 0) throw new Error('the metric to go before is not in the same category');
  return place(ordered, index, id).flatMap(({ id: rowId, position }) => {
    const row = metrics.find((m) => m.id === rowId);
    return row && row.position !== position
      ? [{ table: 'metrics' as const, id: rowId, set: { position, updated_at: now } }]
      : [];
  });
}

/**
 * A metric dropped by a drag (step 5.9d) just before `before` (null: at the end) of `category` (null: "Other"). In its
 * own category it is a move, as planMove, and not history. Into another it is also an edit of its category, the same
 * History entry screen 4 makes, with the metric where it was dropped instead of at the category's end.
 */
export function planDrop(def: MetricDef, before: string | null, category: string | null, ctx: PlanContext): Plan {
  const id = def.metric.id;
  if (category === def.metric.category_id) {
    return { writes: planMove(ctx.metrics, id, before, ctx.now), change: null, next: def, warnings: [] };
  }
  const draft = draftOf(def);
  const plan = planEdit(
    def,
    { ...draft, metric: { ...draft.metric, category_id: category } },
    { from: ctx.today },
    ctx,
  );
  // Its old position means nothing in the new category: NaN makes planMove always write the one it lands on.
  const moved = ctx.metrics.map((m) => (m.id === id ? { ...m, category_id: category, position: Number.NaN } : m));
  return { ...plan, writes: [...plan.writes, ...planMove(moved, id, before, ctx.now)] };
}
