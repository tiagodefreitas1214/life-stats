// What an edit will do, before it is saved (the spec's "Changing a metric"): one sentence per row of its change table
// that the edit touches, with counts from the metric's log as stored ("12 days are outside 0 to 5"), each at the
// field that causes it. No DOM. The metric as it will be is the planner's (preview.ts), so what is said here is what
// the repository writes; no sentence ever says a logged value changes, because none does.
import { t } from '../i18n';
import { blankDayOf } from '../metrics/blank';
import { liveVersions, sameMeasurement, segmentOf, versionOn, type MetricDef } from '../metrics/defs';
import { readDay, readDays, type MetricLog, type Reading } from '../metrics/reading';
import type { Day, MetricVersionRow } from '../model/types';
import { onMeasure, sameGoal } from '../repository/goals';
import type { AnswerFields, EditChoices, LevelDraft, MetricDraft } from '../repository/types';
import { ANSWER_COLUMNS, inPlace, type AnswerColumn } from '../repository/versions';
import { countsAs } from './blankWords';
import { goalSaid } from './preview';
import type { Values } from './say';

/** One thing an edit does, in words: the field it shows at, its sentence's key and values. */
export interface Effect {
  field: string;
  key: string;
  values?: Values;
  /** It can be avoided by starting today: the editor offers "Start today instead". */
  startToday?: boolean;
}

/** An edit as the editor holds it, and what its sentences count. */
export interface EditInput {
  /** The metric as stored, and as the planner would leave it. */
  before: MetricDef;
  after: MetricDef;
  /** The metric as the editor opened it, and as the form says it now. */
  base: MetricDraft;
  draft: MetricDraft;
  choices: EditChoices;
  /** The metric's days as stored. */
  log: MetricLog;
  hasValues: boolean;
  today: Day;
  /** A category's name, or the "Other" one's. */
  categoryName: (id: string | null) => string;
  /** An undo's: one that takes a measurement back removes its break, rather than starting one. */
  undo?: boolean;
}

/** Where on the form a version's column is set. */
function fieldOf(column: AnswerColumn, type: MetricVersionRow['type']): string {
  const scale = type === 'scale';
  const fields: Partial<Record<AnswerColumn, string>> = {
    type: 'answer',
    input: 'plusOne',
    required: 'blankDay',
    when_blank: 'blankDay',
    empty_value: 'blankDay',
    min: scale ? 'low' : 'min',
    max: scale ? 'high' : 'max',
    min_label: 'lowLabel',
    max_label: 'highLabel',
    yes_label: 'yesLabel',
    no_label: 'noLabel',
    log_control: 'control',
  };
  return fields[column] ?? column;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const unitText = (a: Pick<AnswerFields, 'unit'>) => (a.unit ?? '').trim();

/** Every day with something logged, read with the metric as stored: its value, its own version and its level. */
function loggedDays(def: MetricDef, log: MetricLog, today: Day): Reading[] {
  const out: Reading[] = [];
  for (const [day, entry] of log) {
    const r = readDay(def, day, entry, today, null);
    if (r.kind === 'logged') out.push(r);
  }
  return out.sort((a, b) => (a.day < b.day ? -1 : 1));
}

/** True when the edit changes a measurement: another type, or a unit said to be of another size. */
export function newMeasurement(base: MetricDraft, draft: MetricDraft, choices: EditChoices): boolean {
  const b = base.answer,
    d = draft.answer;
  return d.type !== b.type || (unitText(d) !== unitText(b) && choices.unit === 'size');
}

/** True when the edit's goal is the one the metric has, read on the draft's range (3 of 5 as 6 of 10). */
function goalKept(base: MetricDraft, draft: MetricDraft): boolean {
  if (same(base.goal, draft.goal)) return true;
  const b = base.goal,
    d = draft.goal;
  if (!b || !d || b.target_level !== d.target_level || b.ideal_level !== d.ideal_level) return false;
  return base.answer.type === draft.answer.type && sameGoal(onMeasure(b, base.answer, draft.answer), d);
}

/** The levels that changed: their ids, in their groups. */
function levelChanges(base: readonly LevelDraft[], draft: readonly LevelDraft[]) {
  const was = new Map(base.map((l) => [l.id, l]));
  const listed = new Set(draft.map((l) => l.id));
  const order = (list: readonly LevelDraft[]) =>
    list
      .filter((l) => was.has(l.id))
      .map((l) => l.id)
      .join();
  return {
    added: draft.filter((l) => !was.has(l.id) && !l.retired),
    renamed: draft.filter((l) => {
      const w = was.get(l.id);
      return w && (w.name !== l.name || !same(w.hint, l.hint));
    }),
    retired: [
      ...draft.filter((l) => l.retired && was.get(l.id)?.retired === false),
      ...base.filter((l) => !listed.has(l.id) && !l.retired),
    ],
    back: draft.filter((l) => !l.retired && was.get(l.id)?.retired === true),
    reordered: order(base) !== order(draft.filter((l) => was.has(l.id))),
  };
}

/**
 * True when the edit has parts that start from a day (a version, a goal, a level added or retired): the editor then
 * asks from when. Names, words, the order, a category and the first day apply to every day.
 */
export function isDated(base: MetricDraft, draft: MetricDraft, choices: EditChoices): boolean {
  if (newMeasurement(base, draft, choices) || !goalKept(base, draft)) return true;
  const b = base.answer,
    d = draft.answer;
  if (ANSWER_COLUMNS.some((c) => !same(b[c], d[c]) && !inPlace(c, b.type))) return true;
  if (d.type !== 'level') return false;
  const l = levelChanges(base.levels, draft.levels);
  return l.added.length > 0 || l.retired.length > 0 || l.back.length > 0;
}

/** What the edit will do, in the order of the screens, each sentence once. */
export function effectsOf(i: EditInput): Effect[] {
  const out: Effect[] = [];
  const add = (e: Effect) => {
    if (!out.some((o) => o.field === e.field && o.key === e.key && same(o.values, e.values))) out.push(e);
  };
  const { base, draft, choices, before, after, today } = i;
  const from = choices.from;
  const b = base.answer,
    d = draft.answer;
  const logged = loggedDays(before, i.log, today);
  const fresh = newMeasurement(base, draft, choices);
  const inForce = versionOn(after, from);

  // Screen 1, and what applies to every day.
  if (draft.metric.name !== base.metric.name) add({ field: 'name', key: 'effect.name' });

  // Screen 2: the answer.
  if (fresh && i.undo) {
    // The measurement that was replaced runs on: what was logged its way counts again, what was logged the undone
    // way stops counting (and keeps its value, with a mark).
    const field = d.type !== b.type ? 'answer' : 'unit';
    const counts = (def: MetricDef, r: Reading) => {
      const v = versionOn(def, r.day);
      return !!v && !!r.version && sameMeasurement(r.version, v);
    };
    const since = logged.filter((r) => r.day >= from);
    const again = since.filter((r) => !counts(before, r) && counts(after, r));
    const stops = since.filter((r) => counts(before, r) && !counts(after, r));
    add({ field, key: 'effect.measureBack', values: { day: from } });
    if (again.length) add({ field, key: 'effect.measureAgain', values: { count: again.length, day: from } });
    if (stops.length) add({ field, key: 'effect.measureStops', values: { count: stops.length, day: from } });
    if (stops.some((r) => r.day === today)) add({ field, key: 'effect.todayOld' });
  } else if (fresh) {
    const field = d.type !== b.type ? 'answer' : 'unit';
    add({ field, key: 'effect.measure', values: { day: from } });
    const old = inForce ? logged.filter((r) => r.day >= from && r.version && !sameMeasurement(r.version, inForce)) : [];
    if (old.length) {
      add({ field, key: 'effect.measureLogged', values: { count: old.length, day: from }, startToday: from < today });
    }
    if (old.some((r) => r.day === today)) add({ field, key: 'effect.todayOld' });
  } else {
    if (unitText(d) !== unitText(b)) add({ field: 'unit', key: 'effect.words' });
    for (const c of ['min_label', 'max_label', 'yes_label', 'no_label'] as const) {
      if (!same(b[c], d[c])) add({ field: fieldOf(c, d.type), key: 'effect.words' });
    }
    if (!same(b.log_control, d.log_control)) add({ field: 'control', key: 'effect.control' });
    if (d.input !== b.input) add({ field: 'plusOne', key: 'effect.input.' + d.input, values: { day: from } });
    if (d.type === 'number') narrower(add, b, d, logged, inForce);
    if (d.type === 'scale' && (d.min !== b.min || d.max !== b.max)) {
      add({ field: 'low', key: 'effect.range', values: { day: from, min: d.min ?? 0, max: d.max ?? 0 } });
      const ranges = new Map<string, Reading[]>();
      for (const r of logged) {
        const v = r.version;
        if (r.day < from || !v || v.type !== 'scale' || (v.min === d.min && v.max === d.max)) continue;
        const key = v.min + ':' + v.max;
        ranges.set(key, [...(ranges.get(key) ?? []), r]);
      }
      for (const list of ranges.values()) {
        const v = list[0]!.version!;
        const values = { count: list.length, day: from, min: v.min ?? 0, max: v.max ?? 0 };
        add({ field: 'low', key: 'effect.rangeLogged', values });
      }
    }
  }
  if (d.type === 'level' && b.type === 'level') levelEffects(add, i, logged);

  // Screen 3: the goal; since the start, from the first day measured as it is on `from`.
  const sinceStart = choices.goalFrom === 'start';
  const run = inForce ? segmentOf(after, inForce) : null;
  const goalDay = sinceStart && run ? run.from : from;
  if (fresh || sinceStart || !goalKept(base, draft)) {
    if (draft.goal) {
      const goal = goalSaid(after, goalDay) ?? '';
      if (sinceStart) add({ field: 'goal', key: 'effect.goalSinceStart', values: { day: goalDay, goal } });
      else add({ field: 'goal', key: 'effect.goal', values: { day: from, goal } });
      for (const g of before.goals) {
        if (g.deleted_at !== null || (sinceStart ? g.valid_from < goalDay : g.valid_from <= from)) continue;
        if (after.goals.some((a) => a.id === g.id && a.deleted_at === null)) continue;
        const said = goalSaid(before, g.valid_from);
        if (said) add({ field: 'goal', key: 'effect.goalReplaces', values: { day: g.valid_from, goal: said } });
      }
    } else if (base.goal) add({ field: 'goal', key: 'effect.goalEnds', values: { day: from } });
  } else if (!same(base.goal, draft.goal)) {
    const was = goalSaid(before, today),
      now = goalSaid(after, today);
    if (was && now) add({ field: 'target', key: 'effect.goalConverted', values: { was, now } });
  }

  // Screen 4.
  const [wasDay, isDay] = [blankDayOf(b), blankDayOf(d)];
  if (isDay !== wasDay && isDay === 'required') {
    const missing = readDays(after, from, today, i.log, today).filter((r) => r.kind === 'unanswered' && r.day < today);
    add({ field: 'blankDay', key: 'effect.required', values: { count: missing.length, day: from } });
  } else if (isDay !== wasDay && (!fresh || wasDay === 'required')) {
    // A new way to answer starts with its own choice: said only where a day no longer needs an answer.
    add({ field: 'blankDay', key: 'effect.blankDay.' + isDay, values: { day: from, as: countsAs(after, from) } });
  }
  if (draft.metric.category_id !== base.metric.category_id) {
    add({
      field: 'categoryId',
      key: 'effect.category',
      values: { category: i.categoryName(draft.metric.category_id) },
    });
  }
  // An amount's own choice (none is an average); a new type starting as one has nothing to say.
  const summary = (x: MetricDraft) => (x.answer.type === 'number' ? (x.metric.summary ?? 'average') : null);
  const was = summary(base),
    now = summary(draft);
  if (was && now && was !== now) add({ field: 'summary', key: 'effect.summary.' + now });
  if (draft.firstDay < base.firstDay)
    add({ field: 'firstDay', key: 'effect.firstEarlier', values: { day: draft.firstDay } });
  if (draft.firstDay > base.firstDay) {
    const count = logged.filter((r) => r.day < draft.firstDay).length;
    add({ field: 'firstDay', key: 'effect.firstLater', values: { count, day: draft.firstDay } });
  }
  for (const c of ['short_name', 'hint'] as const) {
    if (!same(base.metric[c], draft.metric[c]))
      add({ field: c === 'hint' ? 'hint' : 'shortName', key: 'effect.words' });
  }
  if (!fresh) laterVersions(add, b, d, after, from);
  return out;
}

/** An amount's narrower limits: the days logged outside them, which keep their value, marked, and still count. */
function narrower(
  add: (e: Effect) => void,
  b: AnswerFields,
  d: AnswerFields,
  logged: readonly Reading[],
  inForce: MetricVersionRow | null,
) {
  const lower = d.min !== null && (b.min === null || d.min > b.min);
  const upper = d.max !== null && (b.max === null || d.max < b.max);
  if (!lower && !upper) return;
  const outside = logged.filter(
    (r) =>
      r.value !== null &&
      r.version &&
      inForce &&
      sameMeasurement(r.version, inForce) &&
      ((d.min !== null && r.value < d.min) || (d.max !== null && r.value > d.max)),
  );
  if (!outside.length) return;
  const field = lower ? 'min' : 'max';
  const count = outside.length;
  if (d.min !== null && d.max !== null)
    add({ field, key: 'effect.outside', values: { count, min: d.min, max: d.max } });
  else if (d.min !== null) add({ field, key: 'effect.below', values: { count, min: d.min } });
  else add({ field, key: 'effect.above', values: { count, max: d.max ?? 0 } });
}

/** Levels renamed, added, put in another order, retired or offered again. Values always stay on their level. */
function levelEffects(add: (e: Effect) => void, i: EditInput, logged: readonly Reading[]) {
  const l = levelChanges(i.base.levels, i.draft.levels);
  if (l.renamed.length || l.added.length) add({ field: 'levels', key: 'effect.levels' });
  if (l.reordered) {
    const ranking = (i.choices.levelOrder ?? (i.hasValues ? 'screen' : 'ranking')) === 'ranking';
    add({ field: 'levels', key: ranking && i.hasValues ? 'effect.ranking' : 'effect.levels' });
  }
  for (const level of l.retired) {
    const count = logged.filter((r) => r.level?.id === level.id).length;
    add({ field: 'level:' + level.id, key: 'effect.retired', values: { count, name: level.name } });
  }
  for (const level of l.back)
    add({ field: 'level:' + level.id, key: 'effect.levelBack', values: { name: level.name } });
}

/**
 * A change from a day reaches the later versions field by field; a later version keeps a field a later change set
 * on it (the Clarifications' "From a day means from that day on"): said for each field it keeps.
 */
function laterVersions(add: (e: Effect) => void, b: AnswerFields, d: AnswerFields, after: MetricDef, from: Day) {
  const dated = ANSWER_COLUMNS.filter((c) => !same(b[c], d[c]) && !inPlace(c, b.type));
  if (!dated.length) return;
  const start = versionOn(after, from);
  for (const v of liveVersions(after)) {
    if (v.valid_from <= from || !start || !sameMeasurement(v, start)) continue;
    // What a day with nothing logged is takes more than one column, and is said once.
    const kept = dated.filter((c) => !same(v[c], d[c]));
    const names = kept.map((c) => (fieldOf(c, d.type) === 'blankDay' ? 'blankDay' : c));
    for (const [i, c] of kept.entries()) {
      if (names.indexOf(names[i]!) !== i) continue;
      const values = { day: v.valid_from, field: t('editor.field.' + names[i]!) };
      add({ field: fieldOf(c, d.type), key: 'effect.laterKeeps', values });
    }
  }
}
