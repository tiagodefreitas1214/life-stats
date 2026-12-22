// The creator's form, with no DOM: what its screens hold as typed (numbers as text, so "7," can be typed on the way
// to "7,5"), the defaults of each answer (the spec's table), the goals each answer offers, and the draft it sends to
// the Repository. Each answer keeps its own fields, so going back to another answer and returning loses nothing.
// Problems that need no planner (a number that isn't one, a goal without its number) are found here; the rest come
// from the validator, through the planner the repository runs (preview.ts), each at its field (fieldOfIssue).
import { t } from '../i18n';
import { MAX_NAME, WHEN_BLANK, type Issue } from '../metrics/validate';
import { newId } from '../model/ids';
import type { Better, Day, DaysLimit, MetricType, WhenBlank } from '../model/types';
import { answerWith } from '../repository/edit';
import type { AnswerFields, GoalDraft, GoalFields, MetricDraft } from '../repository/types';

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
}

/** Everything the four screens hold. */
export interface Form {
  name: string;
  answer: AnswerKind;
  /** False until an answer is picked on screen 2. */
  answerPicked: boolean;
  // yes / no
  yesLabel: string;
  noLabel: string;
  // amount
  unit: string;
  decimals: number;
  plusOne: boolean;
  increment: string;
  min: string;
  max: string;
  // rating
  low: string;
  high: string;
  step: string;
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
  required: boolean;
  whenBlank: WhenBlank;
  categoryId: string | null;
  better: Better;
  summary: 'total' | 'average';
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
    name,
    answer: 'bool',
    answerPicked: false,
    yesLabel: '',
    noLabel: '',
    unit: '',
    decimals: 0,
    plusOne: false,
    increment: '1',
    min: '0',
    max: '',
    low: '0',
    high: '10',
    step: '0.25',
    lowLabel: '',
    highLabel: '',
    levels: ['none', 'low', 'moderate', 'high'].map((key) => ({
      id: newId(),
      name: t('editor.level.' + key),
      hint: '',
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
    required: false,
    whenBlank: 'default',
    categoryId: null,
    better: 'neither',
    summary: 'average',
    firstDay: today,
    shortName: '',
    hint: '',
  };
}

/** The unit shown beside a goal's numbers: an amount's own, as typed. */
export const unitOf = (f: Pick<Form, 'answer' | 'unit'>): string => (f.answer === 'number' ? f.unit.trim() : '');

/** Which of WHEN_BLANK's choices an answer offers when it isn't required (a +1 amount has its own). */
export const blankChoices = (f: Pick<Form, 'answer' | 'plusOne'>): readonly WhenBlank[] =>
  WHEN_BLANK[f.answer === 'number' && f.plusOne ? 'increment' : f.answer].values;

/** What an optional day with nothing logged starts by showing: No, 0, the first level; a blank for typed amounts and ratings. */
export const blankStart = (f: Pick<Form, 'answer' | 'plusOne'>): WhenBlank =>
  f.answer === 'scale' || (f.answer === 'number' && !f.plusOne) ? 'blank' : 'default';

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
 * amount, whether it is summed or averaged; "none at all" turns "required" on (it stays changeable); an answer that
 * doesn't offer the goal drops it; what an optional day shows stays one the answer offers.
 */
export function withChange(f: Form, patch: Partial<Form>): Form {
  const next = { ...f, ...patch };
  const told = (key: keyof Form) => key in patch;
  if (next.goal !== null && !GOALS_OF[next.answer].includes(next.goal)) next.goal = null;
  const kindMoved = next.goal !== f.goal || next.answer !== f.answer;
  // A yes/no's "number of days" starts as "3 days a week"; the other answers count days only that way.
  if (kindMoved && next.answer === 'bool' && next.goal === 'days' && !told('which')) next.which = 'count';
  if (next.answer !== 'bool' && next.which === 'count') next.which = 'every';
  // A levels goal names a level that exists: the second one ("Low") until another is picked.
  if (next.answer === 'level' && !next.levels.some((l) => l.id === next.level)) next.level = next.levels[1]?.id ?? null;
  if (!next.levels.some((l) => l.id === next.idealLevel)) next.idealLevel = null;
  const goalMoved = kindMoved || next.limit !== f.limit || next.condition !== f.condition;
  if (goalMoved && !told('better')) next.better = betterOf(next);
  if (next.goal === 'none' && f.goal !== 'none' && !told('required')) next.required = true;
  if ((next.goal !== f.goal || next.plusOne !== f.plusOne) && !told('summary')) {
    next.summary = next.goal === 'total' || next.goal === 'average' ? next.goal : next.plusOne ? 'total' : 'average';
  }
  // Each answer starts with what the spec's "When nothing is logged" gives it; the user can pick another.
  if ((next.answer !== f.answer || next.plusOne !== f.plusOne) && !told('whenBlank')) next.whenBlank = blankStart(next);
  if (!blankChoices(next).includes(next.whenBlank)) next.whenBlank = blankStart(next);
  return next;
}

// ------------------------------------------------------------ numbers as typed

/** A typed number ("7,5" or "7.5"): undefined when blank, NaN when it isn't one. */
export function typed(text: string): number | undefined {
  const raw = text.trim().replace(',', '.');
  if (raw === '') return undefined;
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN;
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

/** The metric the form describes, for the Repository's createMetric. */
export function draftOfForm(f: Form): Drafted {
  const n = new Numbers();
  const answer = answerOfForm(f, n);
  const goal = f.goal === null ? null : goalOfForm(f, n);
  if (!f.name.trim()) n.problems.push({ field: 'name', key: 'issue.nameLength', values: { max: MAX_NAME } });
  if (!f.answerPicked) n.problems.push({ field: 'answer', key: 'editor.problem.answer' });
  if (n.problems.length) return { draft: null, problems: n.problems };
  const text = (s: string) => s.trim() || null;
  return {
    draft: {
      metric: {
        name: f.name.trim(),
        short_name: text(f.shortName),
        icon: null,
        color: null,
        hint: text(f.hint),
        category_id: f.categoryId,
        priority: 'normal',
        better: f.better,
        summary: f.answer === 'number' ? f.summary : null,
        in_records: 1,
      },
      firstDay: f.firstDay,
      answer,
      levels:
        f.answer === 'level'
          ? f.levels.map((l) => ({ id: l.id, name: l.name.trim(), hint: text(l.hint), color: null, retired: false }))
          : [],
      goal,
    },
    problems: [],
  };
}

/** The version's fields of the answer picked: only its own details, the rest as the data model starts them. */
function answerOfForm(f: Form, n: Numbers): AnswerFields {
  const text = (s: string) => s.trim() || null;
  const common = { required: f.required ? 1 : 0, when_blank: f.whenBlank } as const;
  switch (f.answer) {
    case 'bool':
      return answerWith({ type: 'bool', yes_label: text(f.yesLabel), no_label: text(f.noLabel), ...common });
    case 'number':
      return answerWith({
        type: 'number',
        unit: text(f.unit),
        decimals: f.decimals,
        input: f.plusOne ? 'increment' : 'value',
        increment: f.plusOne ? n.needed('increment', f.increment) : null,
        min: n.optional('min', f.min),
        max: n.optional('max', f.max),
        ...common,
      });
    case 'scale':
      return answerWith({
        type: 'scale',
        min: n.needed('low', f.low),
        max: n.needed('high', f.high),
        step: n.optional('step', f.step),
        min_label: text(f.lowLabel),
        max_label: text(f.highLabel),
        ...common,
      });
    case 'level':
      return answerWith({ type: 'level', ...common });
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
      return issue.field === 'name' ? 'level:' + issue.id : 'levels';
    case 'metric_versions':
      if (issue.field === 'min') return scale ? 'low' : 'min';
      if (issue.field === 'when_blank') return 'whenBlank';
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
  const answer = ['answer', 'unit', 'decimals', 'increment', 'step', 'min', 'max', 'low', 'high', 'levels'];
  if (answer.includes(field)) return 2;
  const goal = ['goal', 'target', 'targetHigh', 'ideal', 'level', 'daysCount', 'everyDays', 'weekdays'];
  if (goal.includes(field)) return 3;
  return 4;
}
