// The form of a year goal, being made or changed (docs/specs/design/goals.md, "Making a goal" and "Changing a goal, and its
// end"): what was typed, as it was typed, and the goal it says. What the user wrote for one way of measuring stays while they
// look at another. What may be saved is the Repository's to say, on the planner it saves with; here is only what can't be
// read, and what nobody has chosen yet. No DOM.
import { isJudgedAtTheEnd, isNumberKind, live, type NumberKind, type YearGoalDef } from '../../../goals/defs';
import { inAlphabet } from '../../../goals/order';
import { language, t } from '../../../i18n';
import { fittingIcon } from '../../../icons/icons';
import type { Problems } from '../../../editor/fields';
import type { Step } from '../../../editor/steps';
import { issueText } from '../../../editor/say';
import { lastValue } from '../../../goals/box';
import { MAKING } from '../../../goals/numbers';
import { MAX_DECIMALS, type Issue } from '../../../metrics/validate';
import { newId } from '../../../model/ids';
import type { Day, YearGoalReminders, YearGoalRow } from '../../../model/types';
import { dateProblem, isDay } from '../../../parts/readDate';
import type { YearGoal, YearGoalDraft } from '../../../repository/types';
import {
  planCreateYearGoal,
  planEditYearGoal,
  YearGoalRefused,
  type YearGoalWorld,
} from '../../../repository/yearGoals';
import { decimalsNeeded } from '../../../util';
import { amountTyped, readAmount } from '../amounts';
import { tagLabel, tagsThere } from '../../tags';
import { IDEAS, type IdeaKey } from './ideas';

type Way = 'up' | 'down';
export type TimeFormat = YearGoalRow['time_format'];

/** The fields of a kind that is written in numbers, as typed. */
export interface NumberForm {
  target: string;
  unit: string;
  /** Null while the app decides, from what was typed. */
  decimals: number | null;
  /** Those that a goal being changed has: it keeps them, or takes more for what is typed. */
  had?: number | null;
  time: TimeFormat;
}
export interface ValueForm extends NumberForm {
  /** Where it is now. */
  start: string;
  counts: 'end' | 'any';
  /** Asked only with no start to tell it by. */
  way: Way | null;
}
export interface AverageForm extends NumberForm {
  way: Way;
}
export interface ItemForm {
  id: string;
  name: string;
}

export interface GoalForm {
  name: string;
  tag: string | null;
  /** The idea it started from: its icon, while the name is the idea's. */
  idea: IdeaKey | null;
  kind: YearGoalRow['kind'] | null;
  sum: NumberForm;
  value: ValueForm;
  average: AverageForm;
  items: ItemForm[];
  /** Only some of them: how many, as typed. Null asks for all. */
  only: string | null;
  /** A day, or what was typed and isn't one; null for today, whatever day it is made. */
  first: string | null;
  /** A day, or what was typed; '' while nothing is chosen, and null for "until I reach it". */
  last: string | null;
  reminders: YearGoalReminders;
  /** Undefined while the app chooses it by the name. */
  icon: string | null | undefined;
  /** Null for its tag's. */
  color: string | null;
  why: string;
  onTimeline: boolean;
}

const NUMBER: NumberForm = { target: '', unit: '', decimals: null, time: null };
export const newItem = (name = ''): ItemForm => ({ id: newId(), name });

export const newGoalForm = (): GoalForm => ({
  name: '',
  tag: null,
  idea: null,
  kind: null,
  sum: NUMBER,
  value: { ...NUMBER, start: '', counts: 'end', way: null },
  average: { ...NUMBER, way: 'up' },
  items: [newItem()],
  only: null,
  first: null,
  last: '',
  reminders: 'none',
  icon: undefined,
  color: null,
  why: '',
  onTimeline: true,
});

/** The form of a goal there is, as it is now. The items are in the order they are shown in. */
export function formOf({ goal, items, tag }: YearGoal): GoalForm {
  const typed = (n: number | null) => (n === null ? '' : amountTyped(goal, n));
  const number: NumberForm = {
    target: typed(goal.target),
    unit: goal.unit ?? '',
    decimals: null,
    had: goal.decimals,
    time: goal.time_format,
  };
  const { kind, direction: way, counts } = goal;
  return {
    ...newGoalForm(),
    name: goal.name,
    tag,
    kind,
    ...(kind === 'sum' ? { sum: number } : {}),
    ...(kind === 'value' ? { value: { ...number, start: typed(goal.start_value), counts: counts ?? 'end', way } } : {}),
    ...(kind === 'average' ? { average: { ...number, way: way ?? 'up' } } : {}),
    items: inAlphabet(live(items), language()).map(({ id, name }) => ({ id, name })),
    only: kind === 'checklist' && goal.target !== null ? String(goal.target) : null,
    first: goal.first_day,
    last: goal.last_day,
    reminders: goal.reminders,
    icon: goal.icon,
    color: goal.color,
    why: goal.why,
    onTimeline: goal.on_timeline === 1,
  };
}

/**
 * The form of a goal to do again (repository/yearGoalEnds.ts, `draftAgain`): as it was, from today, with its last day still to
 * choose if it had one, and a value from the last one written.
 */
export function formAgain(goal: YearGoal): GoalForm {
  const form = formOf(goal);
  const value = goal.goal.kind === 'value' ? lastValue(goal) : null;
  return {
    ...form,
    first: null,
    last: form.last === null ? null : '',
    value: value === null ? form.value : { ...form.value, start: amountTyped(goal.goal, value) },
  };
}

// ------------------------------------------------------------ changes that bring others

const ideaName = (idea: IdeaKey) => t('goalMaker.idea.' + idea);

/** An idea fills in what it knows. A name the user wrote stays theirs. */
export function withIdea(form: GoalForm, idea: IdeaKey): GoalForm {
  const { kind, tag } = IDEAS[idea];
  const isTheirs = form.name.trim() !== '' && !(form.idea && form.name === ideaName(form.idea));
  return { ...form, idea, kind, tag, name: isTheirs ? form.name : ideaName(idea) };
}

/** The boxes of a kind that hold a number. */
const numbersOf = (form: NumberForm & { start?: string }): string[] =>
  [form.start ?? '', form.target].filter((typed) => typed.trim());

/** A number typed as a time is one: "24:30" of a value is minutes and seconds, "100 h" of a sum is hours. */
export function withNumbers<K extends NumberKind>(form: GoalForm, kind: K, patch: Partial<GoalForm[K]>): GoalForm {
  const next = { ...form[kind], ...patch };
  // A goal there is keeps how it is written.
  if (next.had === undefined && next.time === null && ('target' in patch || 'start' in patch)) {
    const typed = numbersOf(next).join(' ').toLowerCase();
    if (/\d\s*h/.test(typed)) next.time = 'hm';
    else if (/\d:/.test(typed)) next.time = kind === 'sum' ? 'hm' : 'ms';
  }
  return { ...form, [kind]: next };
}

/** The decimals a goal will have: those chosen, or for what is typed (goals/numbers.ts, `MAKING`). A time has none. */
export function decimalsOf(form: GoalForm, kind: NumberKind): number {
  const f = form[kind];
  if (f.time !== null) return 0;
  if (f.decimals !== null) return f.decimals;
  const typed = numbersOf(f).map((text) => decimalsNeeded(readAmount(text, { ...f, time_format: null }) ?? 0));
  const least = f.had ?? (kind === 'value' ? MAKING.valueDecimals : kind === 'average' ? MAKING.averageDecimals : 0);
  return Math.min(MAX_DECIMALS, Math.max(least, ...typed));
}

/**
 * Several lines pasted in an item: each that says something is one, without what marks it as a list. They take the place of
 * an item with nothing in it, or go after it. Null for a single line, which is pasted as any text is.
 */
export function withPasted(items: readonly ItemForm[], id: string, text: string): ItemForm[] | null {
  const lines = text
    .split(/[\r\n]+/)
    .map((line) => line.replace(/^\s*(?:[-*•–·]|\d{1,3}[.)])\s+/, '').trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const pasted = lines.map((name) => newItem(name));
  return items.flatMap((item) => (item.id !== id ? [item] : item.name.trim() ? [item, ...pasted] : pasted));
}

/** The icon it has: the one chosen, the idea's while its name is, or the one that fits the name. */
export function iconOf(form: GoalForm): string | null {
  if (form.icon !== undefined) return form.icon;
  const idea = form.idea && IDEAS[form.idea].icon;
  if (idea && form.name === ideaName(form.idea!)) return idea;
  return fittingIcon(form.name) ?? idea ?? (form.tag === null ? null : fittingIcon(tagLabel(form.tag)));
}

/** Its first day: today until it is changed, and while what was typed isn't a day. */
export const firstOf = ({ first }: GoalForm, today: Day): Day => (first !== null && isDay(first) ? first : today);
/** It has a last day, which reminders need, and it isn't done or not. */
export const canRemind = (form: GoalForm): boolean => !!form.last && isDay(form.last) && form.kind !== 'once';
/** Only its last day says whether it was reached, so it needs one. */
export const needsLast = (form: GoalForm): boolean =>
  form.kind !== null && isJudgedAtTheEnd({ kind: form.kind, counts: form.value.counts });

// ------------------------------------------------------------ the goal it says

export interface MadeGoal {
  draft: YearGoalDraft;
  /** The goal as it would be saved; null while something in it is wrong. */
  goal: YearGoal | null;
  problems: Problems;
}

/** The place of the form that each of a goal's own is written in. */
const FIELDS: Record<string, string> = {
  start_value: 'start',
  direction: 'way',
  decimals: 'more',
  time_format: 'more',
  last_day: 'last',
  first_day: 'first',
};
const fieldOf = ({ field, table, id }: Issue, form: GoalForm): string => {
  if (table === 'goal_items') return 'item-' + id;
  if (field === 'target' && form.kind === 'checklist') return 'only';
  return FIELDS[field] ?? field;
};

/** What a goal is made with and keeps, whatever its numbers say now. */
const kept = ({ kind, direction, counts, time_format }: YearGoalRow) => ({ kind, direction, counts, time_format });

/** The fields of a step that has several, in their order on screen: the first one wrong takes the focus. */
const ORDER = ['start', 'target', 'unit', 'way', 'more', 'items', 'only', 'last', 'first', 'reminders'];

const STEP_OF: Record<string, Step> = {
  name: 1,
  tag: 1,
  last: 3,
  first: 3,
  reminders: 3,
  icon: 4,
  why: 4,
  on_timeline: 4,
};
/** The step a field is on: how it is measured has all the rest. */
export const stepOf = (field: string): Step => STEP_OF[field] ?? 2;

/** `was`: the goal that is being changed, or done `again`, which makes another one like it; none for a new one. */
export function madeOf(form: GoalForm, today: Day, was: YearGoal | null = null, { again = false } = {}): MadeGoal {
  const problems = new Map<string, string[]>();
  const wrong = (field: string, text: string) => {
    if (!problems.has(field)) problems.set(field, [text]);
  };
  const draft = draftOf(form, today, wrong);
  if (was) Object.assign(draft.goal, kept(was.goal));
  let goal: YearGoal | null = null;
  try {
    const changed = again ? null : was;
    const world = worldOf(today, changed);
    const { next } = changed ? planEditYearGoal(changed.goal.id, draft, world) : planCreateYearGoal(draft, world);
    goal = { goal: next.goal, entries: changed?.entries ?? [], items: live(next.items), tag: tagOf(form) };
  } catch (e) {
    if (!(e instanceof YearGoalRefused)) throw e;
    // A new number past where the goal starts is wrong itself, not the start nobody touched.
    const isTarget = (issue: Issue) =>
      !again && issue.code === 'issue.yearGoalStartPast' && draft.goal.start_value === was?.goal.start_value;
    // What the form itself found says it better, and comes first.
    for (const issue of e.issues) wrong(isTarget(issue) ? 'target' : fieldOf(issue, form), issueText(issue));
  }
  const inOrder = [...problems].sort(([a], [b]) => ORDER.indexOf(a) - ORDER.indexOf(b));
  return { draft: { ...draft, tag: tagOf(form) }, goal: problems.size ? null : goal, problems: new Map(inOrder) };
}

/** A log with no other goal than `was`, for the planner that saves them to check one. */
export const worldOf = (today: Day, was: YearGoalDef | null): YearGoalWorld => ({
  goals: was ? [was.goal] : [],
  entries: was?.entries ?? [],
  items: was?.items ?? [],
  changes: [],
  requests: [],
  events: [],
  tags: [],
  links: [],
  today,
  now: new Date().toISOString(),
  profileId: '',
  deviceId: '',
});

/** What the form says, with `wrong` told of what can't be read. The tag is left out: it is one of those there are. */
function draftOf(form: GoalForm, today: Day, wrong: (field: string, text: string) => void): YearGoalDraft {
  const { kind } = form;
  if (!form.name.trim()) wrong('name', t('goalMaker.problem.name'));
  if (kind === null) wrong('kind', t('goalMaker.problem.kind'));
  const { first, last, reminders } = daysOf(form, today, wrong);
  const items = kind === 'checklist' ? form.items.filter((i) => i.name.trim()) : [];
  if (kind === 'checklist' && !items.length) wrong('items', t('goalMaker.problem.items'));
  return {
    goal: {
      name: form.name,
      why: form.why,
      icon: iconOf(form),
      color: form.color,
      kind: kind ?? 'once',
      first_day: first,
      last_day: last,
      reminders,
      on_timeline: form.onTimeline ? 1 : 0,
      start_value: null,
      direction: null,
      counts: null,
      unit: null,
      decimals: null,
      time_format: null,
      target: kind === 'checklist' && form.only !== null ? askedFor(form.only, wrong) : null,
      ...(kind !== null && isNumberKind(kind) ? numbersIn(form, kind, wrong) : {}),
    },
    tag: null,
    items,
  };
}

function askedFor(only: string, wrong: (field: string, text: string) => void): number | null {
  const n = readAmount(only, { time_format: null, decimals: 0, unit: null });
  if (n === null) wrong('only', t('goalMaker.problem.howMany'));
  return n;
}

function numbersIn(form: GoalForm, kind: NumberKind, wrong: (field: string, text: string) => void) {
  const f = form[kind];
  const read = (field: string, text: string) => {
    const n = readAmount(text, { ...f, time_format: f.time });
    if (n === null && text.trim()) wrong(field, t(f.time ? 'goalMaker.problem.time' : 'yearGoals.writeNumber'));
    return n;
  };
  const target = read('target', f.target);
  const said = {
    target,
    unit: f.time === null ? f.unit : null,
    decimals: decimalsOf(form, kind),
    time_format: f.time,
  };
  if (kind === 'sum') return said;
  if (kind === 'average') return { ...said, direction: form.average.way };
  const { counts, way } = form.value;
  const start = read('start', form.value.start);
  // The two numbers say which way is good. With only one it is asked, unless the other is needed anyway.
  const direction =
    start !== null && target !== null ? (target < start ? 'down' : 'up') : counts === 'end' ? 'up' : way;
  return { ...said, start_value: start, counts, direction };
}

function daysOf(form: GoalForm, today: Day, wrong: (field: string, text: string) => void) {
  const first = firstOf(form, today);
  if (form.first !== null && !isDay(form.first))
    wrong('first', dateProblem(form.first, { today }) ?? t('goalMaker.problem.first'));
  const last = form.last !== null && isDay(form.last) ? form.last : null;
  if (form.last !== null && last === null)
    wrong(
      'last',
      dateProblem(form.last, { today }) ??
        t(needsLast(form) ? 'goalMaker.problem.last' : 'goalMaker.problem.lastOrNone'),
    );
  return { first, last, reminders: canRemind(form) ? form.reminders : ('none' as const) };
}

/** The tag of a form, while it is still there. */
export const tagOf = (form: GoalForm): string | null => tagsThere(form.tag === null ? [] : [form.tag])[0] ?? null;
