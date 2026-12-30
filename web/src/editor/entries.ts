// A metric's History in words (ADR 0016): each entry's title and when it was made, and each field it changed, before
// and after, named as the editor names it, the user's own text kept apart so it is never translated. What an undo
// would do comes from the repository's own planner (planUndo), in the sentences an edit uses (effects.ts), with the
// fields that stay because a later change set them again. No DOM.
import { DEFS } from '../data';
import { blankDayOf } from '../metrics/blank';
import { addDays } from '../metrics/calendar';
import { liveVersions, versionOn, type MetricDef } from '../metrics/defs';
import type { MetricLog } from '../metrics/reading';
import { hasWords, type Issue } from '../metrics/validate';
import { makeRows } from '../model/rows';
import type { Day, MetricType, MetricVersionRow, WhenBlank } from '../model/types';
import { writeDate } from '../parts/readDate';
import { t } from '../i18n';
import { colorLabel, isColor } from '../colors';
import { iconLabel, isIcon } from '../icons/icons';
import type { UiIconName } from '../icons/interface';
import { draftOf, fieldsChanged, goalColumns, MetricRefused } from '../repository/edit';
import type { EditChoices, EditContext, FieldChange, GoalDraft, LevelDraft, MetricChange } from '../repository/types';
import { planUndo } from '../repository/undo';
import { goalWords, shownOf } from '../stats';
import { capital, fmt, fmtClock, fmtTime, localDayOf, shortDate } from '../util';
import { blankDayWords } from './blankWords';
import { effectsOf, type Effect } from './effects';
import { contextOf } from './preview';

/** A piece of an entry's words. The user's own text is marked: it is never translated, and carries data-user-text. */
export interface Piece {
  text: string;
  user?: true;
}

/** The app's own words start a line in a capital; a name of the user's stays as it is. */
export const asLine = (said: readonly Piece[]): Piece[] =>
  said.map((p, i) => (i || p.user ? p : { ...p, text: capital(p.text) }));

/** One field an entry changed: its name as the editor shows it, and what it said before and after. */
export interface FieldLine {
  field: string;
  label: string;
  before: Piece[];
  after: Piece[];
}

/** The words of each field's name, most of them the editor's own; min and max read as a range's ends. */
const LABELS: Readonly<Record<string, string>> = {
  name: 'editor.name.label',
  short_name: 'editor.save.shortName',
  hint: 'editor.save.hint',
  category_id: 'editor.save.category',
  better: 'editor.save.betterLabel',
  summary: 'editor.save.summary',
  first_day: 'editor.save.firstDay',
  type: 'history.field.type',
  input: 'editor.answer.input',
  increment: 'editor.answer.increment',
  unit: 'editor.answer.unit',
  min: 'editor.answer.low',
  max: 'editor.answer.high',
  step: 'editor.answer.step',
  decimals: 'editor.answer.decimals',
  yes_label: 'editor.answer.yesLabel',
  no_label: 'editor.answer.noLabel',
  min_label: 'editor.answer.lowLabel',
  max_label: 'editor.answer.highLabel',
  time_format: 'history.field.time_format',
  log_control: 'editor.answer.control',
  blank_day: 'blankDay.label',
  levels: 'history.field.levels',
  goal: 'editor.goal.target',
  icon: 'history.field.icon',
  color: 'history.field.color',
  priority: 'history.field.priority',
  in_records: 'history.field.in_records',
  state: 'history.field.state',
  with: 'history.field.with',
  pause: 'history.field.pause',
  after: 'editor.save.after',
  name_from_template: 'history.field.name_from_template',
  hint_from_template: 'history.field.hint_from_template',
};

/** Fields History never shows: which template a metric came from is not something the user changes. */
const shownField = (f: { field: string }) => f.field !== 'template_key';

/** The columns that say one thing, what a day with nothing logged is: in words they are one field. */
type BlankColumns = Pick<MetricVersionRow, 'required' | 'when_blank' | 'empty_value'>;
const BLANK_COLUMNS: ReadonlySet<string> = new Set([
  'required',
  'when_blank',
  'empty_value',
] satisfies (keyof BlankColumns)[]);

/**
 * The fields with that one said once, where the first of them was, and not at all when it says the same (the choice kept
 * under a required answer). A column that didn't change is read on the metric, on the day before and after.
 */
function oneBlankDay(
  fields: readonly FieldChange[],
  was: MetricVersionRow | null,
  is: MetricVersionRow | null,
): readonly FieldChange[] {
  const own = fields.filter((f) => BLANK_COLUMNS.has(f.field));
  if (!own.length) return fields;
  const read = (side: 'before' | 'after', v: MetricVersionRow | null): BlankColumns => {
    const of = (column: keyof BlankColumns) => {
      const changed = own.find((f) => f.field === column);
      return changed ? changed[side] : v?.[column];
    };
    return {
      required: of('required') ? 1 : 0,
      when_blank: (of('when_blank') ?? 'blank') as WhenBlank,
      empty_value: (of('empty_value') ?? null) as number | null,
    };
  };
  const one = { field: 'blank_day', before: read('before', was), after: read('after', is) };
  const [before, after] = [one.before, one.after].map((v) => {
    const day = blankDayOf(v);
    return day === 'default' ? `${day} ${v.empty_value ?? 0}` : day;
  });
  return fields.flatMap((f) => (f === own[0] ? (before === after ? [] : [one]) : own.includes(f) ? [] : [f]));
}

/** A metric's name, live or deleted; null for one erased since. */
export const metricName = (id: string): string | null =>
  DEFS?.metrics.find((d) => d.metric.id === id)?.metric.name ??
  DEFS?.deleted.find((d) => d.def.metric.id === id)?.def.metric.name ??
  null;

/** A field's name in the page's language; one this version doesn't know (from a later one) as it is stored. */
export function labelOf(field: string): string {
  const key = LABELS[field];
  return key ? t(key) : field;
}

/** When an entry was made, in the page's language: "22 Dec, 14:03". */
export function whenOf(at: string): string {
  return t('history.when', { day: shortDate(localDayOf(at)), time: fmtTime(at) });
}

/** The line under an entry's title: when it was made, with its year, and the day it counts from when that is another. */
export function datesOf({ at, from, kind }: MetricChange): string {
  const made = localDayOf(at);
  const when = t('history.when', { day: writeDate(made), time: fmtTime(at) });
  if (!from || from === made || (kind !== 'create' && kind !== 'edit')) return when;
  return when + ' · ' + t(kind === 'create' ? 'history.starts' : 'history.appliesFrom', { day: writeDate(from) });
}

/** An entry's title: what the edit changed, or how many things; created, archived… or an earlier entry undone. */
export function titleOf(change: MetricChange, all: readonly MetricChange[], lines: readonly FieldLine[]): string {
  if (change.kind !== 'edit' && change.kind !== 'undo') return t('history.kind.' + change.kind);
  if (change.kind === 'undo') {
    const undone = all.find((c) => c.id === change.undoes);
    return undone ? t('history.undid', { when: whenOf(undone.at) }) : t('history.undidAny');
  }
  const [only, more] = lines;
  if (!only) return t('history.changed');
  if (more) return t('history.changes', { count: lines.length });
  if (only.field === 'goal') return goalTitle(change);
  return only.field === 'category_id' ? t('history.moved') : only.label;
}

/** The numbers of a goal that make it higher or lower. */
const AMOUNTS = ['target', 'target_high', 'ideal', 'days_count'] as const;

/** A goal set, removed, higher or lower than it was (all that changed went the same way), or another one. */
function goalTitle(change: MetricChange): string {
  const field = change.fields.find((f) => f.field === 'goal');
  const [before, after] = [field?.before, field?.after] as (GoalDraft | null | undefined)[];
  if (!before || !after) return t('history.goal.' + (after ? 'set' : 'removed'));
  const rest = (g: GoalDraft) => JSON.stringify({ ...g, ...Object.fromEntries(AMOUNTS.map((k) => [k, 0])) });
  const ways = AMOUNTS.filter((k) => before[k] !== after[k]).map((k) => {
    const [was, is] = [before[k], after[k]];
    return was === null || is === null ? 0 : Math.sign(is - was);
  });
  const way = rest(before) === rest(after) && ways.every((w) => w === ways[0]) ? ways[0] : 0;
  return t('history.goal.' + (way ? (way > 0 ? 'higher' : 'lower') : 'changed'));
}

const KIND_ICONS: Readonly<Record<Exclude<MetricChange['kind'], 'edit'>, UiIconName>> = {
  create: 'plus',
  undo: 'undo-2',
  archive: 'archive',
  unarchive: 'archive-arrow-up',
  delete: 'trash',
  restore: 'rotate-ccw',
  pause: 'circle-pause',
  resume: 'circle-play',
};

/** The icon of how a metric is answered, as the creator's cards draw it. */
const ANSWER_ICONS: Readonly<Record<MetricType, UiIconName>> = {
  bool: 'toggle-right',
  number: 'hash',
  scale: 'sliders-horizontal',
  level: 'chart-no-axes-column-increasing',
};
export const answerIcon = (def: MetricDef): UiIconName => ANSWER_ICONS[liveVersions(def).at(-1)?.type ?? 'bool'];

/** What isn't the answer's: the rest of what an edit can change is how the metric is answered. */
const FIELD_ICONS: Readonly<Record<string, UiIconName>> = {
  goal: 'crosshair',
  category_id: 'layout-list',
  icon: 'palette',
  color: 'palette',
  blank_day: 'circle-dashed',
  priority: 'pin',
  after: 'corner-down-right',
  first_day: 'calendar-days',
  name: 'square-pen',
  short_name: 'square-pen',
  hint: 'square-pen',
  name_from_template: 'square-pen',
  hint_from_template: 'square-pen',
  better: 'square-pen',
  summary: 'square-pen',
  in_records: 'square-pen',
};

/** An entry's icon: what was done, and for an edit of one thing, that thing's. */
export function iconOfEntry(change: MetricChange, lines: readonly FieldLine[], def: MetricDef): UiIconName {
  if (change.kind !== 'edit') return KIND_ICONS[change.kind];
  const [only, more] = lines;
  return !only || more ? 'square-pen' : (FIELD_ICONS[only.field] ?? answerIcon(def));
}

/**
 * Archiving, deleting, bringing back, pausing and resuming: each is undone by its opposite (Unarchive, Restore,
 * Resume, Pause), not by Undo.
 */
const LIFECYCLE: ReadonlySet<string> = new Set(['archive', 'unarchive', 'delete', 'restore', 'pause', 'resume']);

/**
 * True for an entry its Undo can be offered on: not the creation (that is Delete), not an archive, delete or restore
 * (their opposite is the undo), and not undone already.
 */
export const canUndo = (change: MetricChange): boolean =>
  change.kind !== 'create' && !LIFECYCLE.has(change.kind) && !change.undoneBy;

/** A pause's days in words (step 5.11a): "1 Dec to 5 Dec", "from 1 Dec, until resumed", or no pause. */
function pauseWords(value: unknown): string {
  const span = value as { from?: unknown; to?: unknown } | null;
  if (!span || typeof span.from !== 'string') return t('history.pause.none');
  if (typeof span.to !== 'string') return t('history.pause.open', { from: shortDate(span.from) });
  return t('history.pause.until', { from: shortDate(span.from), to: shortDate(span.to) });
}

/** What each field of an entry said before and after, in words. */
export function linesOf(change: MetricChange, def: MetricDef, categoryOf: (id: string | null) => Piece): FieldLine[] {
  const from = change.from ?? localDayOf(change.at);
  const then = dayBefore(def, from);
  const fields = oneBlankDay(change.fields.filter(shownField), versionOn(def, then), versionOn(def, from));
  return fields.map((f) => ({
    field: f.field,
    label: labelOf(f.field),
    before: valueOf(f.field, f.before, def, then, categoryOf),
    after: valueOf(f.field, f.after, def, from, categoryOf),
  }));
}

/**
 * Every field that differs between the metric as it is and as the planner would leave it, before and after, in
 * words: what the editor's "What changes" names, as History will record it. Each side reads on its own metric.
 */
export function changedLines(
  before: MetricDef,
  after: MetricDef,
  today: Day,
  categoryOf: (id: string | null) => Piece,
): FieldLine[] {
  const fields = fieldsChanged(draftOf(before), draftOf(after)).filter(shownField);
  const [was, is] = [before, after].map((def) => liveVersions(def).at(-1) ?? null) as [
    MetricVersionRow,
    MetricVersionRow,
  ];
  return oneBlankDay(fields, was, is).map((f) => ({
    field: f.field,
    label: labelOf(f.field),
    before: valueOf(f.field, f.before, before, today, categoryOf),
    after: valueOf(f.field, f.after, after, today, categoryOf),
  }));
}

/** The day before `day`, unless that is before the metric's first day: a goal's words read on a version of then. */
function dayBefore(def: MetricDef, day: Day): Day {
  const first = liveVersions(def)[0]?.valid_from;
  const before = addDays(day, -1);
  return first && before < first ? day : before;
}

const said = (text: string): Piece[] => [{ text }];
const none = (): Piece[] => said(t('history.none'));
const theirs = (text: unknown): Piece[] => (typeof text === 'string' && text.trim() ? [{ text, user: true }] : none());

/** A field's value in words: the user's own text as written, the rest in the page's language. */
function valueOf(
  field: string,
  value: unknown,
  def: MetricDef,
  day: Day,
  categoryOf: (id: string | null) => Piece,
): Piece[] {
  switch (field) {
    case 'name':
    case 'short_name':
    case 'hint':
    case 'unit':
    case 'yes_label':
    case 'no_label':
    case 'min_label':
    case 'max_label':
      return theirs(value);
    case 'color':
      if (typeof value !== 'string' || !value) return said(t('editor.save.categoryColor'));
      return said(isColor(value) ? colorLabel(value) : value);
    case 'icon':
      // Its name in the page's language; one from a later version, as it is stored.
      if (typeof value !== 'string' || !value) return none();
      return said(isIcon(value) ? iconLabel(value) : value);
    case 'category_id':
      return [categoryOf(typeof value === 'string' ? value : null)];
    case 'with':
      // The category a metric was archived or deleted with (step 5.9b); none: on its own.
      return typeof value === 'string' ? [categoryOf(value)] : none();
    case 'pause':
      return said(pauseWords(value));
    case 'after':
      // The metric it comes after (step 5.12), by its name now, a deleted one's too.
      return typeof value === 'string' && metricName(value) ? [{ text: metricName(value)!, user: true }] : none();
    case 'better':
      return said(t('editor.save.better.' + String(value)));
    case 'summary':
      return said(t(value === 'total' ? 'editor.save.summary_total' : 'editor.save.summary_average'));
    case 'first_day':
      return typeof value === 'string' ? said(shortDate(value)) : none();
    case 'type':
      return said(t('editor.answer.' + String(value)));
    case 'input':
      return said(t(value === 'increment' ? 'editor.answer.plusOne' : 'editor.answer.typed'));
    case 'min':
    case 'max':
      return typeof value === 'number' ? said(fmt(value)) : said(t('editor.answer.noLimit'));
    case 'step':
    case 'increment': {
      // How much − and + (or a +1) move a value: a time's as a time ("0:15"), else to its third decimal; no step is 1.
      if (typeof value !== 'number' && (field === 'increment' || value !== null)) return none();
      const n = typeof value === 'number' ? value : 1;
      return said(versionOn(def, day)?.time_format === 'hm' ? fmtClock(n) : fmt(n, 3));
    }
    case 'decimals':
      return typeof value === 'number'
        ? said(t('editor.answer.decimalsN', { count: value }))
        : said(t('editor.answer.decimalsAny'));
    case 'time_format':
      return said(t(value === 'hm' ? 'history.timeFormat.hm' : 'history.timeFormat.decimal'));
    case 'log_control':
      return said(t(value ? 'editor.answer.controls.' + String(value) : 'history.control.auto'));
    case 'in_records':
    case 'name_from_template':
    case 'hint_from_template':
      return said(t(value ? 'history.yes' : 'history.no'));
    case 'blank_day': {
      const v = value as BlankColumns;
      return said(blankDayWords(blankDayOf(v), def, day, v.empty_value));
    }
    case 'state':
      return said(t('history.state.' + String(value)));
    case 'priority':
      return said(t('history.priority.' + String(value)));
    case 'levels':
      return levelsOf(Array.isArray(value) ? (value as LevelDraft[]) : []);
    case 'goal':
      return value ? said(goalOf(value as GoalDraft, def, day)) : said(t('goal.none'));
    default:
      return typeof value === 'number'
        ? said(fmt(value))
        : value === null || value === undefined
          ? none()
          : said(String(value));
  }
}

/** The levels offered, in order, each name the user's own. */
function levelsOf(levels: readonly LevelDraft[]): Piece[] {
  const offered = levels.filter((l) => !l.retired);
  if (!offered.length) return none();
  return offered.flatMap((l, i): Piece[] => {
    // A name with no words ("😀") is said with its description, as its button is.
    const own: Piece[] = [{ text: l.name, user: true }];
    if (!hasWords(l.name) && l.hint?.trim())
      own.push({ text: ' (' }, { text: l.hint.trim(), user: true }, { text: ')' });
    return i ? [{ text: ', ' }, ...own] : own;
  });
}

/**
 * A goal in words as it was set: on the version in force on `day` (its unit, its range, its levels), or on the
 * latest one, never converted to today's range as Stats shows it.
 */
function goalOf(goal: GoalDraft, def: MetricDef, day: Day): string {
  const version: MetricVersionRow | undefined = versionOn(def, day) ?? liveVersions(def).at(-1);
  const base = version ? shownOf(def, version.valid_from) : null;
  if (!base || !version) return t('history.none');
  const shown = { ...base, version };
  const scoreOf = (id: string) => def.levels.find((l) => l.id === id)?.score ?? null;
  const row = makeRows('', '').goal(def.metric.id, day, goalColumns(goal, version.type, scoreOf));
  return goalWords(shown, row, version, day);
}

// ------------------------------------------------------------ an undo, before it is written

/** What an undo would do: the edit's sentences, the fields that stay as a later change set them, or why it can't. */
export interface UndoPreview {
  effects: Effect[];
  /** The fields a later change set again: they stay as they are. */
  kept: string[];
  /** Why the undo is refused: nothing would be written. */
  issues: Issue[];
}

/** An undo through the repository's own planner, as on `today`, with the sentences of an edit that would do the same. */
export function previewUndo(
  def: MetricDef,
  change: MetricChange,
  context: EditContext,
  log: MetricLog,
  today: Day,
  categoryName: (id: string | null) => string,
): UndoPreview {
  let plan;
  try {
    plan = planUndo(def, change.id, contextOf(today, context));
  } catch (e) {
    if (e instanceof MetricRefused) return { effects: [], kept: [], issues: e.issues };
    throw e;
  }
  const after = plan.next;
  const from = change.from && change.from < today ? change.from : today;
  const effects = effectsOf({
    before: def,
    after,
    base: draftOf(def),
    draft: draftOf(after),
    choices: choicesOf(def, after, from),
    log,
    hasValues: context.hasValues,
    today,
    categoryName,
    undo: true,
  });
  return { effects, kept: keptFields(plan.kept ?? []), issues: [] };
}

/**
 * The choices an edit doing what the undo does would have made: a unit of another size when the version in force
 * changes with its unit, the ranking when a level's score moves.
 */
function choicesOf(before: MetricDef, after: MetricDef, from: Day): EditChoices {
  const was = versionOn(before, from);
  const now = versionOn(after, from);
  const unitText = (v: MetricVersionRow | null) => (v?.unit ?? '').trim();
  const size = !!was && !!now && was.id !== now.id && unitText(was) !== unitText(now);
  const scores = new Map(before.levels.map((l) => [l.id, l.score]));
  const reranked = after.levels.some((l) => scores.has(l.id) && scores.get(l.id) !== l.score);
  return { from, unit: size ? 'size' : 'spelling', levelOrder: reranked ? 'ranking' : 'screen' };
}

/** The planner's kept columns ("metric_versions/id.unit") as the fields History names, each once. */
function keptFields(kept: readonly string[]): string[] {
  const out: string[] = [];
  for (const item of kept) {
    const dot = item.lastIndexOf('.');
    const table = item.slice(0, item.indexOf('/'));
    const column = item.slice(dot + 1);
    const own = BLANK_COLUMNS.has(column) ? 'blank_day' : column;
    const field = table === 'metric_levels' ? 'levels' : table === 'metric_goals' ? 'goal' : own;
    if (field in LABELS && !out.includes(field)) out.push(field);
  }
  return out;
}
