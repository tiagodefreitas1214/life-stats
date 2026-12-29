// The one check of a year goal with its entries and its items (docs/specs/year-goals.md): what checkModel and the import
// refuse, what the page's form runs before saving, and later sync. As metrics/validate.ts, each problem names its field
// and its row, says why in English, and has a code: the key of its words on the page (`issue.*`).
//
// It knows no "today": that a day isn't in the future, and what may change in a goal, is the repository's to say.
import { MAX_AMOUNT, MAX_TEXT, MAX_TITLE } from '../model/limits';
import { isRealDay } from '../model/day';
import type { GoalEntryRow, GoalItemRow, TableName, YearGoalRow } from '../model/types';
import { MAX_DECIMALS, MAX_NAME, MAX_UNIT, tokenName, type Issue, type IssueValues } from '../metrics/validate';
import { isJudgedAtTheEnd, isNumberKind, live, meets, type YearGoalDef } from './defs';

/** How many items a checklist can have. */
export const ITEMS = { min: 1, max: 100 };

/** Whether a number is written with no more decimals than the goal's. */
export const fitsDecimals = (n: number, decimals: number): boolean => Number(n.toFixed(decimals)) === n;

type Add = (field: string, code: string, reason: string, values?: IssueValues) => void;

/** Where a row's problems go. */
const adder =
  (out: Issue[], table: TableName, id: string): Add =>
  (field, code, reason, values) =>
    out.push({ field, code, ...(values ? { values } : {}), reason, table, id });

/** Every problem with a year goal and what is written in it, deleted rows aside. Empty when it is fine. */
export function validateYearGoal(def: YearGoalDef): Issue[] {
  const { goal } = def;
  const out: Issue[] = [];
  const add = adder(out, 'year_goals', goal.id);
  const entries = live(def.entries);
  const items = live(def.items);

  checkName(goal.name, add);
  if (lengthOf(goal.why) > MAX_TEXT) add('why', ...tooLong(MAX_TEXT));
  if (goal.icon !== null && !tokenName(goal.icon))
    add('icon', 'issue.iconFormat', 'an icon is named in lower-case letters, digits and dashes');
  if (goal.color !== null && !tokenName(goal.color))
    add('color', 'issue.colorFormat', 'a colour is named in lower-case letters, digits and dashes');
  checkTerm(goal, add);
  if (isNumberKind(goal.kind)) checkNumbers(goal, add);
  else checkNoNumbers(goal, add);
  if (goal.kind !== 'once' && (goal.done_on !== null || goal.done_words !== null))
    add('done_on', ...notForKind('a day of its own', goal));
  if (goal.kind === 'once') checkDone(goal, add);
  if (goal.kind === 'checklist') checkItems(goal, items, add);

  for (const entry of entries) checkEntry(goal, entry, adder(out, 'goal_entries', entry.id));
  for (const item of items) checkItem(goal, item, adder(out, 'goal_items', item.id));
  return out;
}

// ------------------------------------------------------------ what several of them say
type Said = [code: string, reason: string, values?: IssueValues];
/** A file may bring a number where a text goes: it is read as one, never an error of the program. */
const isBlank = (s: unknown) => String(s ?? '').trim() === '';
const lengthOf = (s: unknown) => String(s ?? '').length;
const tooLong = (max: number): Said => ['issue.textLength', `must be at most ${max} characters`, { max }];
const notForKind = (what: string, goal: YearGoalRow): Said => [
  'issue.yearGoalNotForKind',
  `a goal of the kind "${goal.kind}" has no ${what}`,
];

function checkName(name: string, add: Add) {
  if (isBlank(name) || lengthOf(name) > MAX_NAME)
    add('name', 'issue.nameLength', `must be 1 to ${MAX_NAME} characters, not only spaces`, { max: MAX_NAME });
}

/** A day the calendar has; says so when it isn't. */
function checkReal(field: string, day: string, add: Add): boolean {
  if (isRealDay(day)) return true;
  add(field, 'issue.yearGoalDay', `${day} is not a day of the calendar`);
  return false;
}

/** A day something was done on: a real one, within the term, both ends included. */
function checkWithin(goal: YearGoalRow, field: string, day: string, add: Add) {
  if (!checkReal(field, day, add)) return;
  if (day < goal.first_day || (goal.last_day !== null && day > goal.last_day))
    add(field, 'issue.yearGoalOutside', `${day} is outside the goal's term`);
}

/** One number of the goal's: in its limits, with its decimals, and a time never below 0. */
function checkNumber(goal: YearGoalRow, field: string, n: number, add: Add, canTakeAway = false) {
  if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > MAX_AMOUNT)
    return add(field, 'issue.yearGoalLimit', `must be a number up to ${MAX_AMOUNT}`, { max: MAX_AMOUNT });
  const decimals = goal.decimals ?? 0;
  if (goal.time_format !== null && !Number.isInteger(n))
    add(field, 'issue.yearGoalTimeWhole', 'a time is a whole number of its smallest unit');
  else if (decimals >= 0 && decimals <= MAX_DECIMALS && !fitsDecimals(n, decimals))
    add(field, 'issue.yearGoalDecimals', `has more than the goal's ${decimals} decimals`, { max: decimals });
  if (goal.time_format !== null && n < 0 && !canTakeAway)
    add(field, 'issue.yearGoalTimeBelow', 'a time is never below 0');
}

// ------------------------------------------------------------ the goal's own row

/** Its first and last day, its reminders and the days it was checked and abandoned. */
function checkTerm(goal: YearGoalRow, add: Add) {
  const first = checkReal('first_day', goal.first_day, add);
  const last = goal.last_day;
  if (last === null) {
    if (isJudgedAtTheEnd(goal))
      add('last_day', 'issue.yearGoalNeedsEnd', 'an average, or a value that counts at the end, needs a last day');
  } else if (checkReal('last_day', last, add) && first && last < goal.first_day)
    add('last_day', 'issue.yearGoalEndsFirst', 'the last day is before the first one');
  if (goal.reminders !== 'none' && (last === null || goal.kind === 'once'))
    add('reminders', 'issue.yearGoalReminders', 'only a goal with a last day, and never "done or not", has reminders');
  if (goal.reminders_from !== null && checkReal('reminders_from', goal.reminders_from, add))
    if (last === null || goal.reminders_from > last)
      add('reminders_from', 'issue.yearGoalOutside', 'the reminders are spread up to the last day');
  checkReal('checked_on', goal.checked_on, add);
  if (goal.abandoned_on !== null) checkReal('abandoned_on', goal.abandoned_on, add);
}

/** A sum, a value or an average: its number, which way is good, when it counts, where it starts, unit and decimals. */
function checkNumbers(goal: YearGoalRow, add: Add) {
  const { kind, target, start_value: start, decimals } = goal;
  if (decimals === null || !Number.isInteger(decimals) || decimals < 0 || decimals > MAX_DECIMALS)
    add('decimals', 'issue.decimals', `must be 0 to ${MAX_DECIMALS}`, { max: MAX_DECIMALS });
  else if (goal.time_format !== null && decimals !== 0)
    add('decimals', 'issue.yearGoalTimeWhole', 'a time is a whole number of its smallest unit');
  if (goal.unit !== null) {
    if (isBlank(goal.unit) || lengthOf(goal.unit) > MAX_UNIT)
      add('unit', 'issue.unitLength', `must be 1 to ${MAX_UNIT} characters, or none`, { max: MAX_UNIT });
    if (goal.time_format !== null) add('unit', 'issue.yearGoalTimeUnit', 'a time has no unit');
  }
  if (target === null) add('target', 'issue.yearGoalNumber', 'it needs the number to reach');
  else {
    checkNumber(goal, 'target', target, add);
    if (kind === 'sum' && target <= 0) add('target', 'issue.yearGoalAboveZero', 'a sum gets to a number above 0');
  }
  if (kind === 'sum') {
    if (goal.direction !== null) add('direction', ...notForKind('direction: it only goes up', goal));
  } else if (goal.direction === null) add('direction', 'issue.yearGoalWay', 'it needs which way is good, up or down');
  if (kind !== 'value') {
    if (goal.counts !== null) add('counts', ...notForKind('choice of when it counts', goal));
    if (start !== null) add('start_value', ...notForKind('value to start from', goal));
    return;
  }
  if (goal.counts === null) add('counts', 'issue.yearGoalCounts', 'it counts at the end or at some point');
  if (start === null) {
    if (goal.counts === 'end')
      add('start_value', 'issue.yearGoalStart', 'a value that counts at the end needs one to start from');
  } else {
    checkNumber(goal, 'start_value', start, add);
    if (goal.direction !== null && target !== null && meets(goal, start))
      add('start_value', 'issue.yearGoalStartPast', 'it starts at the number to reach, or past it');
  }
}

/** A checklist and "done or not" hold no number but how many items are asked for. */
function checkNoNumbers(goal: YearGoalRow, add: Add) {
  if (goal.kind === 'once' && goal.target !== null) add('target', ...notForKind('number', goal));
  if (goal.direction !== null) add('direction', ...notForKind('direction', goal));
  if (goal.counts !== null) add('counts', ...notForKind('choice of when it counts', goal));
  if (goal.start_value !== null) add('start_value', ...notForKind('value to start from', goal));
  if (goal.unit !== null) add('unit', ...notForKind('unit', goal));
  if (goal.decimals !== null) add('decimals', ...notForKind('decimals', goal));
  if (goal.time_format !== null) add('time_format', ...notForKind('time', goal));
}

/** "I did it": its day is in the term, and its words come with it. */
function checkDone(goal: YearGoalRow, add: Add) {
  if (goal.done_on !== null) checkWithin(goal, 'done_on', goal.done_on, add);
  if (goal.done_words === null) return;
  if (goal.done_on === null) add('done_words', 'issue.yearGoalWords', 'its words come with the day it was done');
  if (isBlank(goal.done_words)) add('done_words', 'issue.yearGoalEmpty', 'write something, or leave no words');
  if (lengthOf(goal.done_words) > MAX_TITLE) add('done_words', ...tooLong(MAX_TITLE));
}

/** How many items a checklist has, and how many it asks for. */
function checkItems(goal: YearGoalRow, items: readonly GoalItemRow[], add: Add) {
  if (items.length < ITEMS.min || items.length > ITEMS.max)
    add('items', 'issue.yearGoalItems', `a checklist has ${ITEMS.min} to ${ITEMS.max} items`, ITEMS);
  const { target } = goal;
  if (target !== null && (!Number.isInteger(target) || target < 1 || target > items.length))
    add('target', 'issue.yearGoalAsked', 'it asks for 1 item at least, and never for more than there are');
}

// ------------------------------------------------------------ what is written in it

function checkEntry(goal: YearGoalRow, entry: GoalEntryRow, add: Add) {
  if (!isNumberKind(goal.kind)) return add('amount', ...notForKind('entries', goal));
  checkWithin(goal, 'day', entry.day, add);
  // Taking time back from a sum of time is an entry below 0, as taking money out is.
  checkNumber(goal, 'amount', entry.amount, add, goal.kind === 'sum');
  if (goal.kind === 'sum' && entry.amount === 0) add('amount', 'issue.yearGoalZero', 'a sum adds or takes something');
  if (lengthOf(entry.note) > MAX_TEXT) add('note', ...tooLong(MAX_TEXT));
}

function checkItem(goal: YearGoalRow, item: GoalItemRow, add: Add) {
  if (goal.kind !== 'checklist') return add('name', ...notForKind('items', goal));
  checkName(item.name, add);
  if (item.done_on !== null) checkWithin(goal, 'done_on', item.done_on, add);
  if (lengthOf(item.note) > MAX_TEXT) add('note', ...tooLong(MAX_TEXT));
}
