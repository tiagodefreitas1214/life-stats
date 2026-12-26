// The creator's and the editor's form, with no DOM: what its screens hold as typed (numbers as text, so "7," can be
// typed on the way to "7,5"), the defaults of each answer (the spec's table), the goals each answer offers, and the
// draft it sends to the Repository. Each answer keeps its own fields, so going back to another answer and returning
// loses nothing. Editing, the form starts from the metric as it is (formOfDraft) and keeps it as `base`; from a
// template, from the template's metric, with no base. Either way what the screens don't show (a time format, what a
// day with nothing logged reads as) goes into the draft as it was, while the answer is of the same kind, and editing,
// a rating's new range proposes the same goal on it. Problems that need no planner (a number that isn't one, a goal without its number) are found here; the
// rest come from the validator, through the planner the repository runs (preview.ts), each at its field.
import { language, t } from '../i18n';
import { automaticControl, controlChoices, controlOf } from '../metrics/control';
import { blankDayOf, blankDays, type BlankRule } from '../metrics/blank';
import { MAX_DECIMALS, MAX_NAME, type Issue } from '../metrics/validate';
import { newId } from '../model/ids';
import type { Better, Day, DaysLimit, LogControl, MetricType, Priority, WhenBlank } from '../model/types';
import { answerWith } from '../repository/edit';
import { onMeasure, type Measure } from '../repository/goals';
import type { NewCategory } from '../repository/categories';
import type { AnswerFields, GoalDraft, GoalFields, MetricDraft } from '../repository/types';
import { templateText } from '../templates/names';
import type { Template } from '../templates/templates';
import { decimalsNeeded, fmtClock, inputNumber, parseNumber } from '../util';

/** The four answers of screen 2, as the model types them. */
export type AnswerKind = MetricType;
export const ANSWERS: readonly AnswerKind[] = ['bool', 'number', 'scale', 'level'];

/** The seven kinds of goal of screen 3 (the spec's "Goals"). */
export type GoalKind = 'reach' | 'under' | 'between' | 'total' | 'average' | 'days' | 'none';
/** Which goals each answer offers, in the spec's order. */
export const GOALS_OF: Record<AnswerKind, readonly GoalKind[]> = {
  bool: ['days', 'none'],
  number: ['reach', 'under', 'between', 'total', 'average', 'days', 'none'],
  scale: ['reach', 'under', 'between', 'average', 'days'],
  level: ['under', 'days', 'none'],
};

/**
 * Which days a daily goal asks for: every day, set weekdays or every N days; or, for a yes/no's "number of days",
 * a number of days a week or month.
 */
export type WhichDays = 'every' | 'weekdays' | 'every_n' | 'count';
export type Limit = DaysLimit;
export type GoalPeriodChoice = 'week' | 'month' | 'year';

export interface LevelForm {
  id: string;
  name: string;
  hint: string;
  /** Not offered any more: a stored level is retired rather than removed, so the days that used it keep it. */
  retired: boolean;
  /** A template's level ('none', 'low'…): its name follows the page's language while it reads as the template's. */
  key: string | null;
}

/** Everything the four screens hold. */
export interface Form {
  /** Editing: the metric as it was when the editor opened. Null for a new metric. */
  base: MetricDraft | null;
  /**
   * The answer the form started from: the metric's own while editing, its template's for a new metric made from one
   * (step 5.13a), else none. What the screens don't show goes into the draft from it while the answer is of its kind.
   */
  answerFrom: AnswerFields | null;
  /**
   * The template it came from (step 5.13a), or none: while the name, the description or a level reads as the
   * template's words in the page's language, it follows the language (ADR 0018).
   */
  templateKey: string | null;
  name: string;
  answer: AnswerKind;
  /** False until an answer is picked on screen 2. */
  answerPicked: boolean;
  // yes / no
  yesLabel: string;
  noLabel: string;
  // amount
  unit: string;
  /** 0 to 3; null: as typed (a metric stored so). */
  decimals: number | null;
  plusOne: boolean;
  increment: string;
  /**
   * How much − and + change a typed amount: blank is 1; for a time ('hm'), as a time ("0:15"). Apart from the rating's
   * `step`, which starts at 0.25.
   */
  amountStep: string;
  min: string;
  max: string;
  /** How an amount between two limits looks on the Log, once chosen; null: the automatic one (metrics/control.ts). */
  amountControl: LogControl | null;
  // rating
  low: string;
  high: string;
  step: string;
  /** How a rating looks on the Log, once chosen; null: the automatic one, by how many values it has. */
  ratingControl: LogControl | null;
  lowLabel: string;
  highLabel: string;
  // levels, in order
  levels: LevelForm[];
  // the goal: null is "No, just observe"
  goal: GoalKind | null;
  /** At least or at most: a total, an average, or a number of days. */
  limit: Limit;
  /** A number of days: what each day must be (an amount, a rating or a level). */
  condition: Limit;
  target: string;
  targetHigh: string;
  ideal: string;
  /** A levels goal's level, and its ideal, by id. */
  level: string | null;
  idealLevel: string | null;
  period: GoalPeriodChoice;
  which: WhichDays;
  daysCount: string;
  /** Monday 1, Tuesday 2, … Sunday 64. */
  weekdays: number;
  everyDays: string;
  strict: boolean;
  // screen 4
  /**
   * What a day with nothing logged is, picked by hand: it stays whatever else changes, and while an answer doesn't offer
   * it, it waits. Null: what the answer and the goal start it at (blankDay).
   */
  blankPicked: BlankRule | null;
  categoryId: string | null;
  /**
   * A category made here ("New category…"), saved with the metric while `categoryId` is its id. Kept when another is
   * picked, so picking it again keeps what was typed.
   */
  newCategory: NewCategory | null;
  /** The icon's name (icons/icons.ts), or none. */
  icon: string | null;
  /** The colour's name (colors.ts), or none: the category's colour. */
  color: string | null;
  /** "Important" (step 5.10): first in its category on the Log and in the days to fill in; its priority 'high'. */
  important: boolean;
  /** The metric it comes after ("After Coffee: Journal", step 5.12), or none. */
  after: string | null;
  better: Better;
  /** True while "which way is good" holds what a goal filled in, or nothing chosen: a goal may fill it in again. */
  betterAuto: boolean;
  /** The way a goal implies that the user chose to keep "which way is good" against (screen 3's question). */
  betterKept: Better | null;
  summary: 'total' | 'average';
  /** True for a new metric whose summary the user hasn't chosen: a goal may fill it in. */
  summaryAuto: boolean;
  /** The summary a goal suggests that the user chose not to take (screen 3's question). */
  summaryKept: 'total' | 'average' | null;
  /** What the goal's numbers (target, upper target, ideal) mean, as they stand: another meaning clears them. */
  numbersMean: string | null;
  firstDay: Day;
  shortName: string;
  hint: string;
}

/** A problem the form finds itself: the field it shows at, and the key of its words. */
export interface Problem {
  field: string;
  key: string;
  values?: Record<string, string | number>;
}

/** A new metric's form, as the spec's table starts each answer: nothing chosen but the name. */
export function newForm(name: string, today: Day): Form {
  return {
    base: null,
    answerFrom: null,
    templateKey: null,
    name,
    answer: 'bool',
    answerPicked: false,
    yesLabel: '',
    noLabel: '',
    unit: '',
    decimals: 0,
    plusOne: false,
    increment: '1',
    amountStep: '1',
    min: '0',
    max: '',
    amountControl: null,
    low: '0',
    high: '10',
    step: '0.25',
    ratingControl: null,
    lowLabel: '',
    highLabel: '',
    levels: ['none', 'low', 'moderate', 'high'].map((key) => ({
      id: newId(),
      name: t('editor.level.' + key),
      hint: '',
      retired: false,
      key: null,
    })),
    goal: null,
    limit: 'at_least',
    condition: 'at_least',
    target: '',
    targetHigh: '',
    ideal: '',
    level: null,
    idealLevel: null,
    period: 'week',
    which: 'every',
    daysCount: '3',
    weekdays: 0,
    everyDays: '7',
    strict: false,
    blankPicked: null,
    categoryId: null,
    newCategory: null,
    icon: null,
    color: null,
    important: false,
    after: null,
    better: 'neither',
    betterAuto: true,
    betterKept: null,
    summary: 'average',
    summaryAuto: true,
    summaryKept: null,
    numbersMean: null,
    firstDay: today,
    shortName: '',
    hint: '',
  };
}

/** A number as the form shows it: as typed in this language ("7,5"); blank for none. */
const shownNumber = (n: number | null | undefined): string => (n === null || n === undefined ? '' : inputNumber(n));

/** An amount's step as the form shows it: "0.5" ("0,5"), or for a time, "0:15". */
const stepText = (n: number, hm: boolean): string => (hm ? fmtClock(n) : inputNumber(n));

/** True when the form's amount is a time ('hm'): a template's or the metric's own, never chosen on a screen. */
export const isTimeAmount = (f: Pick<Form, 'answer' | 'answerFrom'>): boolean =>
  f.answer === 'number' && f.answerFrom?.type === 'number' && f.answerFrom.time_format === 'hm';

/** Which days a goal row asks for, as screen 3 says it. */
function whichOf(g: GoalFields): Pick<Form, 'which' | 'weekdays' | 'everyDays'> {
  if (g.weekdays !== null) return { which: 'weekdays', weekdays: g.weekdays, everyDays: '7' };
  if (g.every_days !== null) return { which: 'every_n', weekdays: 0, everyDays: String(g.every_days) };
  return { which: 'every', weekdays: 0, everyDays: '7' };
}

/** A goal as screen 3 holds it: its kind and its sentence's blanks. */
function goalFormOf(g: GoalDraft | null, type: MetricType): Partial<Form> {
  if (!g) return { goal: null };
  const numbers = {
    target: shownNumber(g.target),
    targetHigh: shownNumber(g.target_high),
    ideal: g.ideal_level ? '' : shownNumber(g.ideal),
    level: g.target_level,
    idealLevel: g.ideal_level,
  };
  if (g.direction === 'none') return { goal: 'none', strict: g.strict === 1 };
  if (g.measure === 'total' || g.measure === 'average') {
    const period = g.period === 'day' ? 'week' : g.period;
    return { ...numbers, goal: g.measure, limit: g.direction === 'at_most' ? 'at_most' : 'at_least', period };
  }
  if (g.days_count !== null) {
    return {
      ...numbers,
      goal: 'days',
      which: type === 'bool' ? 'count' : 'every',
      daysCount: String(g.days_count),
      limit: g.days_limit ?? 'at_least',
      condition: g.direction === 'at_most' ? 'at_most' : 'at_least',
      period: g.period === 'month' ? 'month' : 'week',
    };
  }
  if (type === 'bool') return { ...numbers, ...whichOf(g), goal: 'days' };
  if (g.direction === 'between') return { ...numbers, ...whichOf(g), goal: 'between' };
  return { ...numbers, ...whichOf(g), goal: g.direction === 'at_most' ? 'under' : 'reach' };
}

/** The form of a metric as it is, for the editor: every screen filled in, and the metric kept as `base`. */
export function formOfDraft(d: MetricDraft, today: Day): Form {
  const a = d.answer;
  const key = d.metric.template_key ?? null;
  // A template's words where the metric still follows them, in the page's language; else the metric's own.
  const words = (path: string, follows: boolean | undefined, own: string) =>
    (follows && key ? templateText(language(), key, path) : null) ?? own;
  const start = newForm(words('name', !!d.metric.name_from_template, d.metric.name), today);
  const form: Form = {
    ...start,
    base: d,
    answerFrom: a,
    templateKey: key,
    answer: a.type,
    answerPicked: true,
    yesLabel: a.yes_label ?? '',
    noLabel: a.no_label ?? '',
    unit: a.type === 'number' ? (a.unit ?? '') : '',
    decimals: a.type === 'number' ? a.decimals : 0,
    plusOne: a.type === 'number' && a.input === 'increment',
    increment: a.type === 'number' && a.increment !== null ? shownNumber(a.increment) : start.increment,
    amountStep: a.type === 'number' ? stepText(a.step ?? 1, a.time_format === 'hm') : start.amountStep,
    min: a.type === 'number' ? shownNumber(a.min) : start.min,
    max: a.type === 'number' ? shownNumber(a.max) : start.max,
    amountControl: a.type === 'number' ? a.log_control : null,
    low: a.type === 'scale' ? shownNumber(a.min) : start.low,
    high: a.type === 'scale' ? shownNumber(a.max) : start.high,
    step: a.type === 'scale' ? shownNumber(a.step) : start.step,
    ratingControl: a.type === 'scale' ? a.log_control : null,
    lowLabel: a.min_label ?? '',
    highLabel: a.max_label ?? '',
    levels: d.levels.length
      ? d.levels.map((l) => ({
          id: l.id,
          name: l.key ? words('levels.' + l.key, true, l.name) : l.name,
          hint: l.hint ?? '',
          retired: l.retired,
          key: l.key ?? null,
        }))
      : start.levels,
    ...goalFormOf(d.goal, a.type),
    categoryId: d.metric.category_id,
    newCategory: null,
    icon: d.metric.icon,
    color: d.metric.color,
    important: d.metric.priority === 'high',
    after: d.after ?? null,
    better: d.metric.better,
    // What the metric says is the user's: a goal fills in "which way is good" only where it says "neither".
    betterAuto: d.metric.better === 'neither',
    summary: d.metric.summary === 'total' ? 'total' : 'average',
    summaryAuto: false,
    firstDay: d.firstDay,
    shortName: d.metric.short_name ?? '',
    hint: words('hint', !!d.metric.hint_from_template, d.metric.hint ?? ''),
  };
  return { ...form, numbersMean: meaningOf(form) };
}

/**
 * A new metric's form filled in from a template (step 5.13a): its name, description, answer, unit, levels and icon in
 * the page's language, with no goal and not required; in `category` (its group's, found or made by the caller).
 */
export function formOfTemplate(
  tpl: Template,
  today: Day,
  category: { id: string | null; made: NewCategory | null },
): Form {
  return formOfNew(draftOfTemplate(tpl, today, category.id), today, category.made);
}

/**
 * A new metric's form from a whole draft (a template's): every screen filled in from it, and what the screens don't
 * show kept to go back into the draft, with no base (nothing to edit).
 */
export const formOfNew = (draft: MetricDraft, today: Day, made: NewCategory | null): Form => ({
  ...formOfDraft(draft, today),
  base: null,
  newCategory: made,
});

/** The metric a template makes, as the creator would save it untouched, in the category `categoryId`. */
export function draftOfTemplate(tpl: Template, today: Day, categoryId: string | null): MetricDraft {
  const words = (path: string) => templateText(language(), tpl.key, path) ?? '';
  const hint = words('hint');
  const draft: MetricDraft = {
    metric: {
      ...NEW_METRIC,
      name: words('name'),
      short_name: null,
      hint: hint || null,
      icon: tpl.icon,
      category_id: categoryId,
      better: tpl.better,
      summary: tpl.summary,
      template_key: tpl.key,
      name_from_template: 1,
      hint_from_template: hint ? 1 : 0,
    },
    firstDay: today,
    // The unit is written once, in the page's language, and is the user's from then on (Decision 4).
    answer: answerWith({ ...tpl.answer, unit: tpl.unit ? words('unit') || null : null, required: 0 }),
    levels: (tpl.levels ?? []).map((key) => ({
      id: newId(),
      name: words('levels.' + key),
      hint: null,
      color: null,
      retired: false,
      key,
    })),
    goal: null,
    after: null,
  };
  return draft;
}

/**
 * True while a text reads as its template's words in the page's language: it follows the language. With words this
 * version doesn't know (a template or a level from a later one), while it reads as stored and followed before, an
 * empty one too: left as it was, it changes nothing.
 */
function followsTemplate(f: Form, text: string, path: string, before: { follows: boolean; stored: string | null }) {
  if (!f.templateKey) return false;
  const words = templateText(language(), f.templateKey, path);
  if (words !== null) return !!text.trim() && text.trim() === words.trim();
  return before.follows && text.trim() === (before.stored ?? '').trim();
}

/**
 * What a goal's numbers mean: the answer they are in, and what the target and the ideal count. A value per day for
 * the daily goals and the averages; an amount per period for a total; and for a number of days, the days per period
 * as the ideal. A change of meaning clears them (8 h a week is not 8 h a day); a change that keeps it keeps them.
 */
export function meaningOf(f: Pick<Form, 'answer' | 'goal' | 'period'>): string | null {
  if (f.goal === null || f.goal === 'none') return null;
  const target = f.goal === 'total' ? 'total-' + f.period : 'day';
  const ideal = f.goal === 'days' ? 'days-' + f.period : target;
  return [f.answer, target, ideal].join('|');
}

/** The way a goal says is good, where the user's choice says otherwise and wasn't kept: screen 3 asks. */
export function betterConflict(f: Form): Better | null {
  if (f.goal === null || f.betterAuto || f.better === 'neither') return null;
  const implied = betterOf(f);
  return implied !== 'neither' && implied !== f.better && implied !== f.betterKept ? implied : null;
}

/** The summary a total or an average goal suggests, where the metric sums up the other way: screen 3 asks. */
export function summaryConflict(f: Form): 'total' | 'average' | null {
  if (f.answer !== 'number' || f.summaryAuto || (f.goal !== 'total' && f.goal !== 'average')) return null;
  return f.goal !== f.summary && f.goal !== f.summaryKept ? f.goal : null;
}

/** The levels a goal or a day can pick: the ones not retired. */
export const liveLevels = (f: Pick<Form, 'levels'>): LevelForm[] => f.levels.filter((l) => !l.retired);

/** The unit shown beside a goal's numbers: an amount's own, as typed. */
export const unitOf = (f: Pick<Form, 'answer' | 'unit'>): string => (f.answer === 'number' ? f.unit.trim() : '');

/** What a day with nothing logged can be, in the order screen 4 offers it (a +1 amount has its own). */
export const blankChoices = (f: Pick<Form, 'answer' | 'plusOne' | 'better'>): readonly BlankRule[] =>
  blankDays(f.answer === 'number' && f.plusOne ? 'increment' : f.answer, f.better);

/** True while the form's answer is of the same kind as the one it came with: a metric's or a template's own. */
const sameKind = (f: Form, own: AnswerFields): boolean =>
  own.type === f.answer && (own.type !== 'number' || (own.input === 'increment') === f.plusOne);

/**
 * What the metric being edited has, or a template: an existing one never changes by itself, and one that is required
 * stays so whatever it asks. A template's levels follow which way is good, as any new metric's.
 */
function ownBlankDay(f: Form): BlankRule | null {
  if (!f.answerFrom) return null;
  const own = blankDayOf(f.answerFrom);
  if (f.base && own === 'required') return own;
  return sameKind(f, f.answerFrom) && (f.base || f.answer !== 'level') ? own : null;
}

/** With "none at all" a day must be answered, unless the metric had that goal already and another choice. */
const mustAnswer = (f: Form): boolean => f.goal === 'none' && f.base?.goal?.direction !== 'none';

/** What a day with nothing logged is until the user picks another. */
const blankStart = (f: Form): BlankRule => (mustAnswer(f) ? 'required' : (ownBlankDay(f) ?? blankChoices(f)[0]!));

/** The user's own choice, while the answer offers it. */
const pickedBlankDay = (f: Form): BlankRule | null =>
  f.blankPicked && blankChoices(f).includes(f.blankPicked) ? f.blankPicked : null;

/** The choice that isn't "Required", for a form that stops asking for every day. */
export const optionalDay = (f: Form): BlankRule => {
  const own = ownBlankDay(f);
  return own && own !== 'required' ? own : blankChoices(f)[0]!;
};

/** What a day with nothing logged is, as the form says it. */
export const blankDay = (f: Form): BlankRule => pickedBlankDay(f) ?? blankStart(f);

/** True while "Required" is there only because of "none at all": a line says why, and that it can change. */
export const isBlankDayChosen = (f: Form): boolean =>
  mustAnswer(f) && pickedBlankDay(f) === null && ownBlankDay(f) !== 'required';

/**
 * The choice in the two columns that hold it. A required answer keeps what is under it as it was, except a value kept
 * from other days, which a chart would go on joining.
 */
function blankColumns(f: Form): Pick<AnswerFields, 'required' | 'when_blank'> {
  const day = blankDay(f);
  if (day !== 'required') return { required: 0, when_blank: day };
  const own = f.answerFrom && sameKind(f, f.answerFrom) ? f.answerFrom : null;
  if (own && (own.required || own.when_blank !== 'last')) return { required: 1, when_blank: own.when_blank };
  return { required: 1, when_blank: blankChoices(f)[0] as WhenBlank };
}

/** Which way is good, as a goal says it: more is better, less is better, or neither (a range, or no goal). */
export function betterOf(f: Pick<Form, 'goal' | 'limit' | 'condition' | 'answer'>): Better {
  switch (f.goal) {
    case 'reach':
      return 'higher';
    case 'under':
    case 'none':
      return 'lower';
    case 'total':
    case 'average':
      return f.limit === 'at_least' ? 'higher' : 'lower';
    case 'days': {
      // More days of a yes, or of "at least", is better; more days of "at most" (a level, a coffee) is worse.
      const up = f.answer === 'bool' || f.condition === 'at_least';
      return (f.limit === 'at_least') === up ? 'higher' : 'lower';
    }
    default:
      return 'neither';
  }
}

/**
 * The form with some fields changed, and what follows from them: a goal fills in which way is good and, for an
 * amount, whether it is summed or averaged; an answer that doesn't offer the goal drops it. What a day with nothing
 * logged is follows from the whole form (blankDay).
 */
export function withChange(f: Form, patch: Partial<Form>): Form {
  const next = { ...f, ...patch };
  const told = (key: keyof Form) => key in patch;
  if (next.goal !== null && !GOALS_OF[next.answer].includes(next.goal)) next.goal = null;
  const kindMoved = next.goal !== f.goal || next.answer !== f.answer;
  // A yes/no's "number of days" starts as "3 days a week"; the other answers count days only that way.
  if (kindMoved && next.answer === 'bool' && next.goal === 'days' && !told('which')) next.which = 'count';
  if (next.answer !== 'bool' && next.which === 'count') next.which = 'every';
  // A levels goal names a level that is offered: the second one ("Low") until another is picked.
  const live = liveLevels(next);
  if (next.answer === 'level' && !live.some((l) => l.id === next.level)) next.level = live[1]?.id ?? null;
  if (!live.some((l) => l.id === next.idealLevel)) next.idealLevel = null;
  proposeOnRange(f, next);
  // A new kind starts at the limit "which way is good" says: where less is better, at most.
  if (next.goal !== f.goal) startLimits(next, told);
  clearNumbers(next, told);
  const goalMoved = kindMoved || next.limit !== f.limit || next.condition !== f.condition;
  if (told('better')) next.betterAuto = false;
  // A goal fills in "which way is good" only while nothing the user chose is there; else screen 3 asks.
  else if (goalMoved && (next.betterAuto || next.better === 'neither')) {
    next.better = betterOf(next);
    next.betterAuto = true;
  }
  if (told('summary')) next.summaryAuto = false;
  else if ((next.goal !== f.goal || next.plusOne !== f.plusOne) && next.summaryAuto) {
    next.summary = next.goal === 'total' || next.goal === 'average' ? next.goal : next.plusOne ? 'total' : 'average';
  }
  return next;
}

/** The limits a goal of a new kind starts at, from "which way is good", unless the change names them. */
function startLimits(next: Form, told: (key: keyof Form) => boolean) {
  const at = next.better === 'lower' ? 'at_most' : 'at_least';
  if (next.goal === 'total' || next.goal === 'average') {
    if (!told('limit')) next.limit = at;
  } else if (next.goal === 'days') {
    // A yes/no counts its yes days: at most where less is better. Otherwise each day meets a value, at least N days.
    if (next.answer === 'bool' && !told('limit')) next.limit = at;
    if (next.answer !== 'bool' && !told('condition')) next.condition = at;
  }
}

/** Clears the goal's numbers when what they mean changes, unless the change sets them itself. */
function clearNumbers(next: Form, told: (key: keyof Form) => boolean) {
  const mean = meaningOf(next);
  if (mean === null) return; // no goal, or none at all: the numbers wait, unchanged, for a goal that uses them
  if (next.numbersMean !== null && mean !== next.numbersMean) {
    for (const key of ['target', 'targetHigh', 'ideal'] as const) if (!told(key)) next[key] = '';
  }
  next.numbersMean = mean;
}

/** A rating's range as the form holds it; undefined while its ends aren't numbers. */
function rangeOf(f: Form): Measure | undefined {
  const min = typed(f.low),
    max = typed(f.high);
  if (f.answer !== 'scale' || min === undefined || max === undefined || Number.isNaN(min) || Number.isNaN(max)) return;
  return { type: 'scale', min, max };
}

/**
 * Editing a rating, a new range proposes the goal it had, on the new range by percentage (3 of 5 becomes 6 of 10),
 * as the planner reads a goal left as it was. Each number of the goal the user hasn't typed over follows the range.
 */
function proposeOnRange(f: Form, next: Form) {
  const goal = next.base?.goal;
  const was = next.base?.answer;
  if (!goal || !was || was.type !== 'scale' || next.goal !== f.goal) return;
  const before = rangeOf(f),
    after = rangeOf(next);
  if (!before || !after || (before.min === after.min && before.max === after.max)) return;
  const on = (m: Measure) => onMeasure(goal, was, m);
  const old = on(before),
    now = on(after);
  if (next.target === shownNumber(old.target)) next.target = shownNumber(now.target);
  if (next.targetHigh === shownNumber(old.target_high)) next.targetHigh = shownNumber(now.target_high);
  if (goal.days_count === null && next.ideal === shownNumber(old.ideal)) next.ideal = shownNumber(now.ideal);
}

// ------------------------------------------------------------ numbers as typed

/** A typed number ("7,5" or "7.5"): undefined when blank, NaN when it isn't one. */
export function typed(text: string): number | undefined {
  const raw = text.trim().replace(',', '.');
  if (raw === '') return undefined;
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN;
}

/** The amount's step as typed: blank is 1; a time as the Log reads one ("0:15", "15m"); undefined when not a number. */
export function typedStep(f: Pick<Form, 'amountStep' | 'answer' | 'answerFrom'>): number | undefined {
  const text = f.amountStep.trim();
  if (text === '') return 1;
  if (isTimeAmount(f)) return parseNumber(text, { time_format: 'hm' }) ?? undefined;
  const n = typed(text);
  return n === undefined || Number.isNaN(n) ? undefined : n;
}

/** The answer as typed, for what depends on its range; undefined while its numbers aren't numbers in order. */
function measuredOf(f: Form) {
  const ends = f.answer === 'scale' ? [f.low, f.high] : [f.min, f.max];
  const [min, max] = ends.map(typed);
  const step = f.answer === 'scale' ? typed(f.step) : typedStep(f);
  if (f.answer !== 'scale' && f.answer !== 'number') return;
  if (min === undefined || max === undefined || !(min < max) || Number.isNaN(step) || (step ?? 1) <= 0) return;
  return {
    type: f.answer,
    input: f.plusOne && f.answer === 'number' ? 'increment' : 'value',
    min,
    max,
    step: step ?? null,
  } as const;
}

/**
 * Screen 2's "How it looks on the Log": the ways this answer can choose from and the one picked, which until the user
 * picks another is the automatic one. Null where there is nothing to choose, or while the range isn't one yet.
 */
export function controlQuestion(f: Form): { choices: readonly LogControl[]; picked: LogControl } | null {
  const v = measuredOf(f);
  const choices = v ? controlChoices(v) : [];
  if (!v || !choices.length) return null;
  return { choices, picked: controlOf({ ...v, log_control: chosenControl(f) }) };
}

const chosenControl = (f: Form): LogControl | null => (f.answer === 'scale' ? f.ratingControl : f.amountControl);

/**
 * The form with a way picked. The automatic one is kept as no choice: a rating given more values later then starts as
 * one of that size does.
 */
export function pickControl(f: Form, control: LogControl): Partial<Form> {
  const v = measuredOf(f);
  const chosen = v && automaticControl(v) === control ? null : control;
  return f.answer === 'scale' ? { ratingControl: chosen } : { amountControl: chosen };
}

/**
 * The choice as sent: one the answer still offers. One it doesn't (a limit taken away since) goes, unless it is as
 * stored: then it stays, drawn as the automatic one, so saving something else doesn't change it.
 */
function controlAsSent(f: Form): LogControl | null {
  const chosen = chosenControl(f);
  if (chosen === null || controlQuestion(f)?.choices.includes(chosen)) return chosen;
  return f.answerFrom?.type === f.answer && f.answerFrom.log_control === chosen ? chosen : null;
}

/** The step − and + (or a +1) move an amount by, as typed: undefined while it isn't a number above 0. */
function movedBy(f: Form): number | undefined {
  const n = f.plusOne ? typed(f.increment) : typedStep(f);
  return n !== undefined && n > 0 ? n : undefined;
}

/**
 * Leaving the step or "Each +1 adds": Decimals rises to what the step needs (0.5 with whole numbers: 1 decimal), up to
 * 3, so every value − and + reach can be saved. "As typed" has no limit to raise. Null: nothing to change.
 */
export function decimalsToFit(f: Form): Partial<Form> | null {
  if (f.answer !== 'number' || f.decimals === null) return null;
  const step = movedBy(f);
  if (step === undefined) return null;
  const need = decimalsNeeded(step);
  return need > f.decimals && need <= MAX_DECIMALS ? { decimals: need } : null;
}

/** The form's numbers, each read once, with a problem where one isn't a number or is missing. */
class Numbers {
  readonly problems: Problem[] = [];
  /** An optional number: null when blank. */
  optional(field: keyof Form & string, text: string): number | null {
    const n = typed(text);
    if (n === undefined) return null;
    if (Number.isNaN(n)) {
      this.problems.push({ field, key: 'editor.problem.number' });
      return null;
    }
    return n;
  }
  /** A number the answer or the goal needs. */
  needed(field: keyof Form & string, text: string): number | null {
    if (typed(text) === undefined) {
      this.problems.push({ field, key: 'editor.problem.needed' });
      return null;
    }
    return this.optional(field, text);
  }
  /** A whole number of days. */
  whole(field: keyof Form & string, text: string): number | null {
    const n = this.needed(field, text);
    if (n !== null && !Number.isInteger(n)) {
      this.problems.push({ field, key: 'editor.problem.whole' });
      return null;
    }
    return n;
  }
}

// ------------------------------------------------------------ the draft

/** What the form makes, and what it found wrong on the way (a draft is made only when nothing was). */
export interface Drafted {
  draft: MetricDraft | null;
  problems: Problem[];
}

/** What a new metric has that the screens don't ask. */
const NEW_METRIC = { icon: null, color: null, priority: 'normal', in_records: 1 } as const;

/**
 * The priority the switch gives: 'high' when on; off, 'normal', or 'low' kept as stored (nothing offers it yet, but
 * an edit that didn't touch the switch must not change it).
 */
const priorityOf = (important: boolean, stored: Priority | undefined): Priority =>
  important ? 'high' : stored === 'low' ? 'low' : 'normal';

/** The metric the form describes: for the Repository's createMetric, or editMetric when it has a base. */
export function draftOfForm(f: Form): Drafted {
  const n = new Numbers();
  const parts = answerOfForm(f, n);
  const goal = f.goal === null ? null : goalOfForm(f, n);
  if (!f.name.trim()) n.problems.push({ field: 'name', key: 'issue.nameLength', values: { max: MAX_NAME } });
  if (!f.answerPicked) n.problems.push({ field: 'answer', key: 'editor.problem.answer' });
  // What the screens don't show goes back as it was (the metric's own, or its template's): the same answer keeps its
  // other columns. Another kind of answer starts from the model's defaults.
  const same = f.answerFrom?.type === f.answer ? f.answerFrom : null;
  const answer = same ? { ...same, ...parts } : answerWith(parts);
  if (typeof parts.step === 'number' && answer.type === 'number') answer.step = stepAsStored(parts.step, same);
  n.problems.push(...stepProblems(answer, same));
  if (n.problems.length) return { draft: null, problems: n.problems };
  const base = f.base;
  // Editing, a text that reads as it was stays exactly as stored, spaces around it included: saving changes nothing.
  const text = (s: string, stored?: string | null) =>
    base && stored !== undefined && s.trim() === (stored ?? '').trim() ? stored : s.trim() || null;
  if (same) {
    for (const c of ['unit', 'min_label', 'max_label', 'yes_label', 'no_label'] as const) {
      answer[c] = text(answer[c] ?? '', same[c]);
    }
  }
  const levelOf = (id: string) => base?.levels.find((l) => l.id === id);
  const m = base?.metric;
  const nameFollows = followsTemplate(f, f.name, 'name', { follows: !!m?.name_from_template, stored: m?.name ?? null });
  const hintFollows = followsTemplate(f, f.hint, 'hint', { follows: !!m?.hint_from_template, stored: m?.hint ?? null });
  // Still following, the row keeps the words it has (those of the day it was made): saving in the other language
  // changes nothing.
  const level = (l: LevelForm) => {
    const was = levelOf(l.id);
    const following = !!was?.key && was.key === l.key;
    // A template's level has no description: one typed makes the level the user's. One already stored (from a file,
    // say) and left as it was changes nothing, as any text read as it was.
    const hintAsStored = following && l.hint.trim() === (was.hint ?? '').trim();
    const follows =
      (!l.hint.trim() || hintAsStored) &&
      followsTemplate(f, l.name, 'levels.' + l.key, { follows: following, stored: was?.name ?? null });
    return {
      name: follows && was?.key === l.key ? was.name : (text(l.name, was?.name) ?? ''),
      key: follows ? l.key : null,
    };
  };
  return {
    draft: {
      metric: {
        ...(m ?? NEW_METRIC),
        name: nameFollows && m?.name_from_template ? m.name : (text(f.name, m?.name) ?? ''),
        short_name: text(f.shortName, base?.metric.short_name),
        hint: hintFollows && m?.hint_from_template ? m.hint : text(f.hint, m?.hint),
        template_key: f.templateKey,
        name_from_template: nameFollows ? 1 : 0,
        hint_from_template: hintFollows ? 1 : 0,
        category_id: f.categoryId,
        icon: f.icon,
        color: f.color,
        priority: priorityOf(f.important, base?.metric.priority),
        better: f.better,
        // Only an amount offers the choice (another answer keeps what was stored); a stored amount with no choice is
        // averaged, and stays so while the form says "average".
        summary:
          f.answer !== 'number'
            ? same && base
              ? base.metric.summary
              : null
            : f.summary === 'average' && same && base?.metric.summary === null
              ? null
              : f.summary,
      },
      firstDay: f.firstDay,
      answer,
      levels:
        f.answer === 'level'
          ? f.levels.map((l) => ({
              id: l.id,
              ...level(l),
              hint: text(l.hint, levelOf(l.id)?.hint),
              color: levelOf(l.id)?.color ?? null,
              retired: l.retired,
            }))
          : (base?.levels ?? []),
      goal: base && sameGoalForm(f, base) ? base.goal : goal,
      after: f.after,
      ...(f.newCategory && f.categoryId === f.newCategory.id
        ? { newCategory: { ...f.newCategory, name: f.newCategory.name.trim() } }
        : {}),
    },
    problems: [],
  };
}

/**
 * True when screen 3 still says what the metric's goal says, on the same answer: the goal goes back exactly as
 * stored, whatever columns the form doesn't show.
 */
function sameGoalForm(f: Form, base: MetricDraft): boolean {
  if (f.answer !== base.answer.type) return false;
  const was = formOfDraft(base, f.firstDay);
  const blanks = (x: Form) => (x.goal === null ? null : goalOfForm(x, new Numbers()));
  return (
    JSON.stringify(blanks(f)) === JSON.stringify(blanks(was)) &&
    rangeOf(f)?.max === rangeOf(was)?.max &&
    rangeOf(f)?.min === rangeOf(was)?.min
  );
}

/**
 * A typed step as stored: as it was when it reads the same (blank reads as 1); on a new metric of no template, 1 is
 * none (null), the model's "1".
 */
const stepAsStored = (step: number, same: AnswerFields | null): number | null =>
  same ? (step === (same.step ?? 1) ? same.step : step) : step === 1 ? null : step;

/**
 * An amount's step and decimals agree: the step − and + (or +1) move by has at most 3 decimals, and no more than
 * Decimals allows, or a value they reach couldn't be saved (0.5 with whole numbers). Only the editor's rule: an answer
 * left as it was stored is never held back by it, so nothing already saved becomes invalid.
 */
function stepProblems(answer: AnswerFields, same: AnswerFields | null): Problem[] {
  if (answer.type !== 'number') return [];
  const plusOne = answer.input === 'increment';
  const step = plusOne ? answer.increment : (answer.step ?? 1);
  if (step === null || !(step > 0)) return []; // the validator says so, at its field
  const columns = ['input', 'increment', 'step', 'decimals'] as const;
  if (same && columns.every((c) => same[c] === answer[c])) return [];
  const need = decimalsNeeded(step);
  if (need > MAX_DECIMALS) {
    return [
      { field: plusOne ? 'increment' : 'amountStep', key: 'editor.problem.stepTooFine', values: { max: MAX_DECIMALS } },
    ];
  }
  if (answer.decimals === null || need <= answer.decimals) return [];
  return [{ field: 'decimals', key: 'editor.problem.stepDecimals', values: { count: need } }];
}

/** The version's fields that the answer picked shows: its own details and screen 4's two. */
function answerOfForm(f: Form, n: Numbers): Partial<AnswerFields> & Pick<AnswerFields, 'type'> {
  const text = (s: string) => s.trim() || null;
  const common = blankColumns(f);
  switch (f.answer) {
    case 'bool':
      return { type: 'bool', yes_label: text(f.yesLabel), no_label: text(f.noLabel), ...common };
    case 'number': {
      // Typed, − and + move by the step; with +1, "Each +1 adds" does, and the step (hidden) stays as it was.
      const step = f.plusOne ? undefined : typedStep(f);
      if (!f.plusOne && step === undefined) n.problems.push({ field: 'amountStep', key: 'editor.problem.number' });
      return {
        type: 'number',
        unit: text(f.unit),
        decimals: f.decimals,
        input: f.plusOne ? 'increment' : 'value',
        increment: f.plusOne ? n.needed('increment', f.increment) : null,
        ...(step === undefined ? {} : { step }),
        min: n.optional('min', f.min),
        max: n.optional('max', f.max),
        log_control: controlAsSent(f),
        ...common,
      };
    }
    case 'scale':
      return {
        type: 'scale',
        min: n.needed('low', f.low),
        max: n.needed('high', f.high),
        step: n.optional('step', f.step),
        log_control: controlAsSent(f),
        min_label: text(f.lowLabel),
        max_label: text(f.highLabel),
        ...common,
      };
    case 'level':
      return { type: 'level', ...common };
  }
}

/** A goal row of no kind yet: every column empty, measured each day. */
const BLANK_GOAL: GoalFields = {
  measure: 'day',
  direction: 'at_least',
  target: null,
  target_high: null,
  ideal: null,
  period: 'day',
  days_count: null,
  days_limit: null,
  weekdays: null,
  every_days: null,
  strict: 0,
};

/** The goal as its row's columns, a levels goal naming its levels by id. */
function goalOfForm(f: Form, n: Numbers): GoalDraft {
  const levels = f.answer === 'level';
  const goal: GoalDraft = { ...BLANK_GOAL, target_level: null, ideal_level: null };
  /** The day's condition: a yes, a level (by id), or a number. */
  const condition = (direction: Limit) => {
    goal.direction = direction;
    if (f.answer === 'bool') goal.target = 1;
    else if (levels) {
      if (!f.level) n.problems.push({ field: 'level', key: 'editor.problem.level' });
      goal.target_level = f.level;
    } else goal.target = n.needed('target', f.target);
  };
  /** Every day, set weekdays or every N days. */
  const which = () => {
    if (f.which === 'weekdays') {
      if (!f.weekdays) n.problems.push({ field: 'weekdays', key: 'editor.problem.weekdays' });
      goal.weekdays = f.weekdays || null;
    } else if (f.which === 'every_n') goal.every_days = n.whole('everyDays', f.everyDays);
  };
  switch (f.goal) {
    case 'reach':
    case 'under':
      condition(f.goal === 'reach' ? 'at_least' : 'at_most');
      which();
      if (levels) goal.ideal_level = f.idealLevel;
      else goal.ideal = n.optional('ideal', f.ideal);
      break;
    case 'between':
      goal.direction = 'between';
      goal.target = n.needed('target', f.target);
      goal.target_high = n.needed('targetHigh', f.targetHigh);
      which();
      break;
    case 'total':
    case 'average':
      goal.measure = f.goal;
      goal.direction = f.limit;
      goal.target = n.needed('target', f.target);
      goal.period = f.period;
      goal.ideal = n.optional('ideal', f.ideal);
      break;
    case 'days':
      condition(f.answer === 'bool' ? 'at_least' : f.condition);
      if (f.answer === 'bool' && f.which !== 'count') {
        which();
        break;
      }
      goal.period = f.period === 'year' ? 'week' : f.period;
      goal.days_count = n.whole('daysCount', f.daysCount);
      goal.days_limit = f.limit;
      goal.ideal = n.optional('ideal', f.ideal);
      break;
    case 'none':
      goal.direction = 'none';
      goal.strict = f.strict ? 1 : 0;
      break;
  }
  return goal;
}

// ------------------------------------------------------------ the validator's issues, at their fields

/** Where on the form a validator's issue shows: the field of the screen that sets it. */
export function fieldOfIssue(issue: Issue, f: Pick<Form, 'answer'>): string {
  const scale = f.answer === 'scale';
  switch (issue.table) {
    case 'metric_levels':
      if (issue.field === 'name') return 'level:' + issue.id;
      return issue.field === 'hint' ? 'level:' + issue.id + '-hint' : 'levels';
    case 'metric_versions':
      if (issue.field === 'min') return scale ? 'low' : 'min';
      if (issue.field === 'step' && f.answer === 'number') return 'amountStep';
      if (issue.field === 'when_blank' || issue.field === 'required') return 'blankDay';
      if (issue.field === 'log_control') return 'control';
      return issue.field;
    case 'metric_goals': {
      const fields: Record<string, string> = {
        target: f.answer === 'level' ? 'level' : 'target',
        target_high: 'targetHigh',
        ideal: 'ideal',
        days_count: 'daysCount',
        every_days: 'everyDays',
        weekdays: 'weekdays',
      };
      return fields[issue.field] ?? 'goal';
    }
    default: {
      const fields: Record<string, string> = { first_day: 'firstDay', state: 'save' };
      return fields[issue.field] ?? issue.field;
    }
  }
}

/** The screen each field is on: 1 name, 2 answer, 3 goal, 4 preview and save. */
export function screenOf(field: string): 1 | 2 | 3 | 4 {
  if (field === 'name') return 1;
  if (field.startsWith('level:')) return 2;
  const answer = [
    'answer',
    'unit',
    'decimals',
    'increment',
    'amountStep',
    'step',
    'min',
    'max',
    'low',
    'high',
    'control',
    'levels',
  ];
  if (answer.includes(field)) return 2;
  const goal = ['goal', 'target', 'targetHigh', 'ideal', 'level', 'daysCount', 'everyDays', 'weekdays'];
  if (goal.includes(field)) return 3;
  return 4;
}
