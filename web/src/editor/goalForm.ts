// The goal as the Goal step asks for it, with no DOM (session 3b): a card says what the user wants, then how it is
// counted, then one sentence. What is stored doesn't change: a card, a way of counting and a sentence are one of the
// seven kinds of goal of ADR 0015, both ways, and none of them is lost. A goal no card can say (only an imported file
// can bring one) is kept as it came until a card is chosen. Each box of the sentence keeps what was typed in it for each
// thing it can mean, so a number never passes to a goal that reads it otherwise (8 h a week is not 8 h a day), and
// going back finds it.
import type { Better, DaysLimit, MetricType } from '../model/types';
import type { GoalDraft, GoalFields } from '../repository/types';
import type { Form } from './form';
import { Numbers, shownNumber } from './numbers';

/** What the user wants, a card each; "No goal, just observe" is none of them. */
export type GoalCard = 'reach' | 'under' | 'between' | 'none';
/** How it is counted: each day, a period's sum, a period's average, or the days of a period that count. */
export type Counting = 'day' | 'total' | 'average' | 'days';
export type Limit = DaysLimit;
/**
 * Which days a goal of each day asks for: every day, set weekdays or every N days; or, for a yes or no, a number of
 * days a week or month.
 */
export type WhichDays = 'every' | 'weekdays' | 'every_n' | 'count';
export type GoalPeriodChoice = 'week' | 'month' | 'year';

/** The ways of counting each answer allows for each card, in the order they are offered; a card not here isn't drawn. */
const COUNTINGS: Record<MetricType, Partial<Record<GoalCard, readonly Counting[]>>> = {
  bool: { reach: ['days'], under: ['days'], none: ['day'] },
  number: {
    reach: ['day', 'total', 'average', 'days'],
    under: ['day', 'total', 'average', 'days'],
    between: ['day'],
    none: ['day'],
  },
  scale: { reach: ['day', 'average', 'days'], under: ['day', 'average', 'days'], between: ['day'] },
  level: { reach: ['days'], under: ['day', 'days'], none: ['day'] },
};

/** The cards an answer can have. */
export const cardsOf = (answer: MetricType): GoalCard[] => Object.keys(COUNTINGS[answer]) as GoalCard[];

type Wanted = Pick<Form, 'answer' | 'goal' | 'counting'>;

/** The ways its card can be counted: with a single one there is nothing to ask. */
export const countingsOf = (f: Pick<Form, 'answer' | 'goal'>): readonly Counting[] =>
  (f.goal && COUNTINGS[f.answer][f.goal]) || [];

/** How the goal is counted: as chosen, or the first way its card allows while it doesn't allow that one. */
export function countingOf(f: Wanted): Counting {
  const allowed = countingsOf(f);
  return allowed.includes(f.counting) ? f.counting : (allowed[0] ?? 'day');
}

/** True while the sentence asks for a number of days a week or month. */
export const countsDays = (f: Wanted & Pick<Form, 'which'>): boolean =>
  countingOf(f) === 'days' && (f.answer !== 'bool' || f.goal === 'under' || f.which === 'count');

/** A total or an average, as the goal counts it; null for the other goals. */
export function summedAs(f: Wanted): 'total' | 'average' | null {
  const counting = countingOf(f);
  return counting === 'total' || counting === 'average' ? counting : null;
}

/** "At least" or "at most", which the card gives and the sentence only says. */
export const limitOf = (f: Pick<Form, 'goal'>): Limit => (f.goal === 'under' ? 'at_most' : 'at_least');

/** Which way is good, as a goal says it: more is better, less is better, or neither (a range, or no goal). */
export function betterOf(f: Wanted & Pick<Form, 'condition'>): Better {
  if (f.goal === 'none') return 'lower';
  if (f.goal !== 'reach' && f.goal !== 'under') return 'neither';
  // More days of a yes, or of "or more", is better; more days of "or less" (a level, a coffee) is worse.
  const more = countingOf(f) !== 'days' || f.answer === 'bool' || f.condition === 'at_least';
  return (f.goal === 'reach') === more ? 'higher' : 'lower';
}

// ------------------------------------------------------------ what was typed, for each thing it can mean

/** The boxes of the sentence that mean more than one thing; the first two say what the others mean. */
const BOXES = ['period', 'which', 'condition', 'target', 'targetHigh', 'ideal', 'daysCount'] as const;
type Box = (typeof BOXES)[number];

/** What each box holds something for as it stands, and what was typed for each other meaning ("box meaning"). */
export interface Memory {
  meant: Partial<Record<Box, string>>;
  kept: Record<string, string>;
}
export const NO_MEMORY: Memory = { meant: {}, kept: {} };

/**
 * What a box means in the goal as it stands: an amount a day (each day, an average, a day that counts), an amount a
 * week, a number of days a month… Null while the sentence doesn't have it: what is in it waits. The ideal goes with its
 * card too, as it is beyond the goal in its direction.
 */
function meaningOf(f: Form, box: Box): string | null {
  if (f.goal === null || f.goal === 'none') return null;
  const counting = countingOf(f);
  const days = countsDays(f);
  const amounts = f.answer === 'number' || f.answer === 'scale';
  const amount = counting === 'total' ? `${f.answer} a ${f.period}` : `${f.answer} a day`;
  switch (box) {
    case 'period':
      return counting === 'day' ? null : counting;
    case 'which':
      return f.answer === 'bool' ? (f.goal === 'under' ? null : 'yes') : counting === 'day' ? 'day' : null;
    case 'condition':
      return days && f.answer !== 'bool' ? `${f.answer} ${f.goal}` : null;
    case 'target':
      return amounts ? amount : null;
    case 'targetHigh':
      return f.goal === 'between' ? amount : null;
    case 'ideal':
      if (f.goal === 'between') return null;
      return days ? `days a ${f.period} ${f.goal}` : amounts ? `${amount} ${f.goal}` : null;
    case 'daysCount':
      return days ? `days a ${f.period}` : null;
  }
}

/** What a box starts with where nothing was typed for what it means now. */
function startOf(f: Form, box: Box): string {
  switch (box) {
    // The same period as before, where this way of counting has it.
    case 'period':
      return f.period === 'year' && countingOf(f) === 'days' ? 'week' : f.period;
    case 'which':
      return f.answer === 'bool' ? 'count' : 'every';
    case 'condition': {
      // The days that count are the good ones for "Get to" and the bad ones for "Stay under", by what the user said is
      // good; while a goal says it, or neither way is, "or more".
      const good = f.betterAuto || f.better === 'neither' ? null : f.better === 'higher';
      return good === null || (f.goal === 'reach') === good ? 'at_least' : 'at_most';
    }
    case 'daysCount':
      return '3';
    default:
      return '';
  }
}

/** What the goal wants, apart from its numbers: which way is good follows from it. */
export const wantOf = (f: Wanted & Pick<Form, 'condition'>): string =>
  [f.answer, f.goal, countingOf(f), countingOf(f) === 'days' ? f.condition : ''].join(' ');

/** Each box whose meaning changed keeps what it held for the old one, and takes what was typed for the new one. */
export function rememberBoxes(before: Form, next: Form, told: (key: keyof Form) => boolean) {
  for (const box of BOXES) {
    const means = meaningOf(next, box);
    const meant = next.memory.meant[box];
    if (means === null || means === meant) continue;
    const kept = { ...next.memory.kept };
    if (meant !== undefined) kept[`${box} ${meant}`] = before[box];
    if (!told(box)) Object.assign(next, { [box]: kept[`${box} ${means}`] ?? startOf(next, box) });
    next.memory = { meant: { ...next.memory.meant, [box]: means }, kept };
  }
}

/** What each box means in a form just filled in from a goal: what it holds is for that. */
export function memoryOf(f: Form): Memory {
  const meant: Memory['meant'] = {};
  for (const box of BOXES) {
    const means = meaningOf(f, box);
    if (means !== null) meant[box] = means;
  }
  return { meant, kept: {} };
}

// ------------------------------------------------------------ a stored goal, as the step holds it

/** Which days a goal row asks for, as the sentence says it. */
function whichOf(g: GoalFields): Pick<Form, 'which' | 'weekdays' | 'everyDays'> {
  if (g.weekdays !== null) return { which: 'weekdays', weekdays: g.weekdays, everyDays: '7' };
  if (g.every_days !== null) return { which: 'every_n', weekdays: 0, everyDays: String(g.every_days) };
  return { which: 'every', weekdays: 0, everyDays: '7' };
}

/** A goal as the nearest card, way of counting and sentence. */
function sentenceOf(g: GoalDraft, type: MetricType): Partial<Form> & Pick<Form, 'goal'> {
  if (g.direction === 'none') return { goal: 'none', strict: g.strict === 1 };
  const numbers = {
    target: shownNumber(g.target),
    targetHigh: shownNumber(g.target_high),
    ideal: g.ideal_level ? '' : shownNumber(g.ideal),
    level: g.target_level,
    idealLevel: g.ideal_level,
  };
  if (g.direction === 'between') return { ...numbers, ...whichOf(g), goal: 'between' };
  const card = g.direction === 'at_most' ? 'under' : 'reach';
  if (g.measure !== 'day') {
    return { ...numbers, goal: card, counting: g.measure, period: g.period === 'day' ? 'week' : g.period };
  }
  if (g.days_count !== null) {
    return {
      ...numbers,
      goal: g.days_limit === 'at_most' ? 'under' : 'reach',
      counting: 'days',
      which: type === 'bool' ? 'count' : 'every',
      daysCount: String(g.days_count),
      condition: g.direction,
      period: g.period === 'month' ? 'month' : 'week',
    };
  }
  return { ...numbers, ...whichOf(g), goal: card, counting: type === 'bool' ? 'days' : 'day' };
}

/** True when two goals read the same: their numbers as the form shows them, and a level by its id, not its score. */
function readsAs(a: GoalDraft, b: GoalDraft): boolean {
  const read = (g: GoalDraft, column: keyof GoalDraft) => {
    if ((column === 'target' && g.target_level) || (column === 'ideal' && g.ideal_level)) return null;
    const value = g[column];
    return typeof value === 'number' ? shownNumber(value) : value;
  };
  return (Object.keys(BLANK_GOAL) as (keyof GoalDraft)[]).every((column) => read(a, column) === read(b, column));
}

/** A stored goal as the step holds it, in a form that has its answer; one no card can say is kept whole. */
export function goalFormOf(g: GoalDraft | null, form: Form): Partial<Form> {
  if (!g) return { goal: null };
  const said = sentenceOf(g, form.answer);
  return readsAs(goalOfForm({ ...form, ...said }, new Numbers()), g) ? said : { goal: null, unsaid: g };
}

/** The goal no card can say that the metric came with, while no card was chosen and its answer is of the same kind. */
export const unsaidGoal = (f: Pick<Form, 'answer' | 'answerFrom' | 'goal' | 'unsaid'>): GoalDraft | null =>
  f.goal === null && f.answerFrom?.type === f.answer ? f.unsaid : null;

// ------------------------------------------------------------ the sentence, as a goal's columns

/** A goal row of no kind yet: every column empty, measured each day. */
const BLANK_GOAL: GoalDraft = {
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
  target_level: null,
  ideal_level: null,
};

/** The goal as its row's columns, a levels goal naming its levels by id. */
export function goalOfForm(f: Form, n: Numbers): GoalDraft {
  const levels = f.answer === 'level';
  const goal: GoalDraft = { ...BLANK_GOAL };
  /** What a day must be: a yes, a level (by id), or a number. */
  const aDay = (direction: Limit) => {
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
  if (f.goal === 'none') {
    goal.direction = 'none';
    goal.strict = f.strict ? 1 : 0;
    return goal;
  }
  if (f.goal === 'between') {
    goal.direction = 'between';
    goal.target = n.needed('target', f.target);
    goal.target_high = n.needed('targetHigh', f.targetHigh);
    which();
    return goal;
  }
  const counting = countingOf(f);
  if (countsDays(f)) {
    aDay(f.answer === 'bool' ? 'at_least' : f.condition);
    goal.period = f.period;
    goal.days_count = n.whole('daysCount', f.daysCount);
    goal.days_limit = limitOf(f);
    goal.ideal = n.optional('ideal', f.ideal);
  } else if (counting === 'total' || counting === 'average') {
    aDay(limitOf(f));
    goal.measure = counting;
    goal.period = f.period;
    goal.ideal = n.optional('ideal', f.ideal);
  } else {
    aDay(limitOf(f));
    which();
    if (levels) goal.ideal_level = f.idealLevel;
    else if (f.answer !== 'bool') goal.ideal = n.optional('ideal', f.ideal);
  }
  return goal;
}
