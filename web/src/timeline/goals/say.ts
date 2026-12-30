// What the page says of a year goal, in words (docs/specs/design/goals.md): its number, how it is going, until when, and how
// it ended. Every number comes from goals/, and here it is only written, in the page's language and with the unit after it.
//
// No sentence depends on what the user wrote: "1 a month", never "one book a month", which changes with the gender of the
// word in Spanish.
import { t } from '../../i18n';
import type { UiIconName } from '../../icons/interface';
import { eachPart, leftOf, timeLeft, type TimeLeft } from '../../goals/ahead';
import { isJudgedAtTheEnd, live, type YearGoalDef } from '../../goals/defs';
import { entriesOf, valueOf } from '../../goals/done';
import { averageShown, isPlusOne } from '../../goals/drawing';
import { pastAsked, percentOf } from '../../goals/progress';
import type { GoalReading } from '../../goals/reading';
import type { Waiting } from '../../goals/reminders';
import { stateOf, type GoalState } from '../../goals/state';
import { addDays, daysFrom } from '../../metrics/calendar';
import type { Day, YearGoalRow } from '../../model/types';
import { capital, fmtDate, plural, uncapital } from '../../util';
import { amountText, grouped } from './amounts';

// ------------------------------------------------------------ numbers in a sentence, and days

/**
 * A number of the goal's in a sentence of the page's. What is counted one by one goes without its unit there: "1 a month",
 * and never "1 books a month".
 */
export const inSentence = (goal: YearGoalRow, n: number): string => amountText(goal, n, { bare: isPlusOne(goal) });

/** What was added to a goal, or taken away, with its sign: "+300 €", "−100 €", "0 €". */
export const signed = (goal: YearGoalRow, n: number): string =>
  (n > 0 ? '+' : n < 0 ? '\u2212' : '') + inSentence(goal, Math.abs(n));

/** A text with a number in it, singular only for exactly 1; `count` alone would ask Spanish for a third form at a million. */
export const counted = (key: string, n: number, words: Record<string, string>): string =>
  t(key, { count: n === 1 ? 1 : 2, ...words });

const sameYear = (day: Day, today: Day) => day.slice(0, 4) === today.slice(0, 4);
/** "31 Dec", with its year when it isn't this one. */
export const shortDay = (day: Day, today: Day): string =>
  fmtDate(day, { day: 'numeric', month: 'short', ...(sameYear(day, today) ? {} : { year: 'numeric' }) });
/** The day a goal starts, still to come: its year is said when it is a year away or more. */
const startDay = (day: Day, today: Day, month: 'long' | 'short'): string =>
  fmtDate(day, { day: 'numeric', month, ...(daysFrom(today, day) < 365 ? {} : { year: 'numeric' }) });
/** "10 July", with its year when it isn't this one. */
export const fullDay = (day: Day, today: Day): string =>
  fmtDate(day, { day: 'numeric', month: 'long', ...(sameYear(day, today) ? {} : { year: 'numeric' }) });

/** "5 and a half months", "3 weeks", "1 day". */
export function durationText({ n, unit }: TimeLeft): string {
  return Number.isInteger(n) ? plural(n, unit) : t('yearGoals.monthsHalf', { count: Math.floor(n), n: Math.floor(n) });
}

// ------------------------------------------------------------ the number of a card

export interface NumberSaid {
  /** Large: "7", "2,150 €", "8.2", "Not yet". */
  big: string;
  /** Beside it: "of 12 books", "2.6 kg to go". */
  small: string | null;
}

export function numberSaid(def: YearGoalDef, reading: GoalReading, today: Day): NumberSaid {
  const { goal } = def;
  const target = goal.target ?? 0;
  const isGoal = { big: amountText(goal, target), small: t('yearGoals.isGoal') };
  const begun = today >= goal.first_day;
  switch (goal.kind) {
    case 'sum': {
      const plus = isPlusOne(goal);
      // Of one that hasn't started, only what it asks for: "12 books".
      if (!begun) return { big: amountText(goal, target, { bare: plus }), small: plus ? goal.unit : null };
      return {
        big: amountText(goal, reading.now ?? 0, { bare: plus }),
        small: t('yearGoals.of', { asked: amountText(goal, target) }),
      };
    }
    case 'checklist':
      if (!begun) return { big: grouped(reading.asked ?? 0, 0), small: t('yearGoals.toDo') };
      return {
        big: grouped(reading.now ?? 0, 0),
        small: t('yearGoals.of', { asked: grouped(reading.asked ?? 0, 0) }),
      };
    case 'value': {
      const left = leftOf(def);
      const now = reading.now ?? goal.start_value;
      if (now === null || left === null) return isGoal;
      return {
        big: amountText(goal, now),
        small:
          left > 0
            ? counted('yearGoals.toGo', left, { n: amountText(goal, left) })
            : t('yearGoals.goalIs', { n: amountText(goal, target) }),
      };
    }
    case 'average': {
      const shown = averageShown(def);
      if (!shown) return isGoal;
      return {
        big: amountText(goal, shown.n, { digits: shown.digits }),
        small: t('yearGoals.average', { count: entriesOf(def).length }),
      };
    }
    case 'once':
      return { big: t(goal.done_on ? 'yearGoals.done' : 'yearGoals.notYet'), small: null };
  }
}

/** What follows it in the goal, open: "43%"; null where the state says it, and for a kind that has none. */
export function percentSaid(def: YearGoalDef, reading: GoalReading, today: Day): string | null {
  const percent = percentOf(def);
  if (percent === null || today < def.goal.first_day || stateOf(def, reading, today).is === 'own_pace') return null;
  return t('yearGoals.percent', { percent });
}

/** How many items are left: "7 to go", "2 of these 5 to go", or once there are enough, "3 more, if you like". */
export const toGoSaid = (left: number, toGo: number): string =>
  left === 0 && toGo > 0
    ? t('yearGoals.items.more', { count: toGo })
    : left === toGo
      ? t('yearGoals.items.toGo', { count: left })
      : t('yearGoals.items.some', { count: left, all: toGo });

// ------------------------------------------------------------ how it is going

export interface StateSaid {
  /** Its sign, in the colour of the state; none for a goal at its own pace. */
  icon: UiIconName | null;
  tone: 'going' | 'behind' | 'far' | 'met' | 'quiet';
  /** The word of the state, in text colour. */
  word: string | null;
  /** The quiet part after it, or all of it. */
  more: string | null;
}

const SIGNS: Record<Exclude<GoalState['is'], 'own_pace' | 'not_yet'>, [UiIconName, StateSaid['tone']]> = {
  well: ['arrow-up', 'going'],
  behind: ['arrow-down', 'behind'],
  far_behind: ['chevrons-down', 'far'],
  on_target: ['arrow-up', 'going'],
  off_target: ['arrow-down', 'behind'],
  just_started: ['hourglass', 'quiet'],
  nothing_written: ['hourglass', 'quiet'],
  not_started: ['calendar-days', 'quiet'],
  reached: ['circle-check', 'met'],
  out_of_time: ['hourglass', 'quiet'],
  abandoned: ['circle-pause', 'quiet'],
};

/** How a goal is going; null for done or not while it isn't, which says so with its number. */
export function stateSaid(def: YearGoalDef, reading: GoalReading, today: Day): StateSaid | null {
  const state = stateOf(def, reading, today);
  if (state.is === 'not_yet') return null;
  if (state.is === 'own_pace') {
    const { percent } = state;
    const more = percent === null ? t('yearGoals.state.ownPaceAlone') : t('yearGoals.state.own_pace', { percent });
    return { icon: null, tone: 'quiet', word: null, more };
  }
  const [icon, tone] = SIGNS[state.is];
  if (state.is === 'not_started')
    return {
      icon,
      tone,
      word: null,
      more: t('yearGoals.state.not_started', { day: startDay(state.day, today, 'long') }),
    };
  const word = t('yearGoals.state.' + state.is);
  if (state.is === 'just_started' || state.is === 'nothing_written') return { icon, tone, word: null, more: word };
  return { icon, tone, word, more: moreOf(def, state, reading, today) };
}

function moreOf(def: YearGoalDef, state: GoalState, reading: GoalReading, today: Day): string | null {
  const { goal } = def;
  switch (state.is) {
    case 'reached':
    case 'abandoned':
      return t('yearGoals.onDay', { day: fullDay(state.day, today) });
    case 'out_of_time':
      return t('yearGoals.endedOn', { day: fullDay(state.day, today) });
    case 'on_target':
    case 'off_target':
      return t('yearGoals.decidedLast');
    case 'behind': {
      const asked = reading.pace?.asked ?? null;
      if (asked === null) return writtenOn(def, today);
      return counted('yearGoals.byNow', asked, { n: inSentence(goal, asked) });
    }
    case 'far_behind':
      return leftIn(def, today);
    case 'well': {
      if (goal.kind === 'value') return writtenOn(def, today);
      const each = eachPart(def, today);
      return each ? t('yearGoals.each.' + each.unit, { n: inSentence(goal, each.amount) }) : leftIn(def, today);
    }
    default:
      return null;
  }
}

/** The day a value was written: the one it is judged on. */
const writtenOn = (def: YearGoalDef, today: Day): string | null => {
  const value = valueOf(def);
  return value && t('yearGoals.writtenOn', { day: fullDay(value.day, today) });
};

/** "7 to go in 3 months". */
function leftIn(def: YearGoalDef, today: Day): string | null {
  const left = leftOf(def);
  if (left === null || def.goal.last_day === null) return null;
  return counted('yearGoals.leftIn', left, {
    n: inSentence(def.goal, left),
    time: durationText(timeLeft(today, def.goal.last_day)),
  });
}

/**
 * How long an active goal has, and what it takes to get there from now on: "5 and a half months to go. With 520 € a month
 * you get there". Null for one with no last day, and where nothing is left to do.
 */
export function aheadSaid(def: YearGoalDef, reading: GoalReading, today: Day): string | null {
  const { goal } = def;
  if (reading.group !== 'active' || goal.last_day === null || today < goal.first_day) return null;
  const left = timeLeft(today, goal.last_day);
  const long = t('yearGoals.timeLeft', { count: Math.floor(left.n), time: durationText(left) });
  // The state says already what it takes of one that is going well, and how much is left of one that is far behind.
  const { is } = stateOf(def, reading, today);
  const each = is === 'well' ? null : eachPart(def, today);
  if (each) return long + ' ' + t('yearGoals.eachGets.' + each.unit, { n: inSentence(goal, each.amount) });
  const more = goal.kind === 'sum' || goal.kind === 'checklist' ? leftOf(def) : null;
  if (!more || is !== 'behind') return long;
  return long + ' ' + t('yearGoals.moreGets', { n: inSentence(goal, more) });
}

/**
 * What a goal being made will take, from its first day or today: "1 a month", or with less than one each, "3 in 8 months".
 * Null with nothing to count, or no last day.
 */
export function takesSaid(def: YearGoalDef, today: Day): string | null {
  const { goal } = def;
  const left = leftOf(def);
  if (goal.last_day === null || !left) return null;
  const each = eachPart(def, today);
  if (each) return t('yearGoals.each.' + each.unit, { n: inSentence(goal, each.amount) });
  const from = goal.first_day > today ? goal.first_day : today;
  return t('yearGoals.inTime', { n: inSentence(goal, left), time: durationText(timeLeft(from, goal.last_day)) });
}

/** Until when, at the foot of a card; null once it ended, which its state says. */
export function footSaid(def: YearGoalDef, reading: GoalReading, today: Day): string | null {
  const { goal } = def;
  if (reading.group === 'out_of_time' || reading.group === 'abandoned') return null;
  const last = goal.last_day && shortDay(goal.last_day, today);
  if (reading.group === 'reached') {
    // What is done once is done, and what its last day decided has nothing more to add.
    if (goal.kind === 'once' || isJudgedAtTheEnd(goal)) return null;
    return last ? t('yearGoals.goOnUntil', { day: last }) : t('yearGoals.goOn');
  }
  if (!last) return t('yearGoals.untilReached');
  if (today < goal.first_day) return t('yearGoals.span', { from: startDay(goal.first_day, today, 'short'), to: last });
  return t('yearGoals.until', { day: last });
}

// ------------------------------------------------------------ how it ended

/** How far a goal got: "8 of 10", "340 of 300 km", "8.1 on average"; null for done or not, or with nothing written. */
export function resultSaid(def: YearGoalDef, reading: GoalReading): string | null {
  const { goal } = def;
  switch (goal.kind) {
    case 'sum': {
      const asked = t('yearGoals.of', { asked: amountText(goal, goal.target ?? 0) });
      return amountText(goal, reading.now ?? 0, { bare: true }) + ' ' + asked;
    }
    case 'checklist':
      return `${grouped(reading.now ?? 0, 0)} ${t('yearGoals.of', { asked: grouped(reading.asked ?? 0, 0) })}`;
    case 'value':
      return reading.now === null ? null : amountText(goal, reading.now);
    case 'average': {
      const shown = averageShown(def);
      return shown && t('yearGoals.averageAlone', { n: amountText(goal, shown.n, { digits: shown.digits }) });
    }
    case 'once':
      return null;
  }
}

/** The line under the name of a goal that isn't active: how far it got, and the day it ended or was abandoned. */
export function endSaid(def: YearGoalDef, reading: GoalReading, today: Day): string | null {
  const { goal } = def;
  const result = resultSaid(def, reading);
  const day = fullDay(reading.day!, today);
  if (reading.group === 'reached') {
    // Of done or not, the words of "I did it", when they aren't its name.
    if (goal.kind === 'once') return goal.done_words && goal.done_words !== goal.name ? goal.done_words : null;
    return result;
  }
  if (reading.group === 'out_of_time' && goal.kind === 'once') return t('yearGoals.didYou', { day });
  const when = t(reading.group === 'abandoned' ? 'yearGoals.abandonedOn' : 'yearGoals.endedOn', { day });
  if (goal.kind === 'once') return capital(when);
  const got = result ? t('yearGoals.gotTo', { n: result }) : t('yearGoals.nothingWritten');
  // A value or an average doesn't say its number by itself.
  const asked = goal.kind === 'value' || goal.kind === 'average';
  const goalIs = asked ? t('yearGoals.goalIs', { n: amountText(goal, goal.target ?? 0) }) : null;
  return [got, goalIs, when].filter(Boolean).join(' · ');
}

/**
 * How a goal that was reached went, for its event on the Timeline: "In 5 months. You ended with 340 km"; while its term goes on,
 * where it is now. Null while it isn't reached.
 */
export function wentSaid(def: YearGoalDef, reading: GoalReading, today: Day): string | null {
  const { goal } = def;
  if (reading.group !== 'reached' || reading.day === null) return null;
  const took = t('yearGoals.went.took', { time: durationText(timeLeft(goal.first_day, reading.day)) });
  if (pastAsked(def) === null) return took;
  // An average says that it is one, with its number.
  const average = goal.kind === 'average' ? resultSaid(def, reading) : null;
  const n = average ?? inSentence(goal, reading.now!);
  const isOver = goal.last_day !== null && today > goal.last_day;
  return took + ' ' + t(isOver ? 'yearGoals.went.ended' : 'yearGoals.went.now', { n });
}

// ------------------------------------------------------------ the ones that wait to be checked

/** A goal on the Log's notice: what is asked of the user, over its name, and how it is, under it. */
export interface WaitingSaid {
  asks: string;
  how: string;
}

export function waitingSaid(def: YearGoalDef, reading: GoalReading, why: Waiting['why'], today: Day): WaitingSaid {
  const { goal } = def;
  const isOnce = goal.kind === 'once';
  const result = resultSaid(def, reading);
  const joined = (...parts: (string | null)[]) =>
    parts
      .filter((x) => x !== null)
      .map((x, i) => (i ? uncapital(x) : capital(x)))
      .join(' · ');
  if (why === 'reminder') {
    const state = stateSaid(def, reading, today);
    const how = isOnce
      ? joined(t('yearGoals.notYet'), footSaid(def, reading, today))
      : joined(result, state && (state.word ?? state.more));
    return { asks: t('yearGoals.waits.check'), how };
  }
  const ended = t('yearGoals.waits.endedOn', { day: fullDay(goal.last_day!, today) });
  if (reading.group === 'reached') return { asks: t('yearGoals.waits.seeHow'), how: ended };
  if (isOnce) return { asks: t('yearGoals.waits.didYou'), how: ended };
  // A value or an average doesn't say its number by itself.
  const asked = goal.kind === 'value' || goal.kind === 'average';
  return {
    asks: result ? t('yearGoals.waits.gotTo', { n: result }) : t('yearGoals.waits.nothing'),
    how: joined(asked ? t('yearGoals.goalIs', { n: amountText(goal, goal.target ?? 0) }) : null, ended),
  };
}

/** What is said of a goal just reached, under its name: "12 books in 10 months, 2 before your day". */
export function feat(def: YearGoalDef, reading: GoalReading, today: Day): string {
  const { goal } = def;
  if (goal.kind === 'once') {
    const isThisYear = sameYear(goal.first_day, today);
    const month = fmtDate(goal.first_day, { month: 'long', ...(isThisYear ? {} : { year: 'numeric' }) });
    return t('yearGoals.party.since', { month });
  }
  const isCount = goal.kind === 'checklist' || goal.kind === 'average';
  const what = (isCount ? resultSaid(def, reading) : null) ?? amountText(goal, reading.now ?? 0);
  const took = timeLeft(goal.first_day, reading.day!);
  const time = durationText(took);
  if (goal.last_day === null || reading.day! >= goal.last_day || isJudgedAtTheEnd(goal))
    return t('yearGoals.party.in', { what, time });
  const early = timeLeft(addDays(reading.day!, 1), goal.last_day);
  // "10 months, 2 before": the same unit isn't said twice.
  const isSame = early.unit === took.unit && Number.isInteger(early.n) && Number.isInteger(took.n);
  return t('yearGoals.party.early', { what, time, early: isSame ? String(early.n) : durationText(early) });
}

/** That what was just reached can still go on: "You can go on adding until 31 December." Null when there is nothing to add. */
export function goesOnSaid(def: YearGoalDef, reading: GoalReading, today: Day): string | null {
  const { goal } = def;
  const isAll = goal.kind === 'checklist' && live(def.items).every((i) => i.done_on !== null);
  if (isAll || footSaid(def, reading, today) === null) return null;
  const isSum = goal.kind === 'sum';
  if (goal.last_day === null) return t(isSum ? 'yearGoals.party.add' : 'yearGoals.party.goOn');
  if (today > goal.last_day) return null;
  const day = fullDay(goal.last_day, today);
  return t(isSum ? 'yearGoals.party.addUntil' : 'yearGoals.party.goOnUntil', { day });
}

/** What a goal that is given more time keeps: "you keep the 8", "you keep 2,150 €"; null with nothing done. */
export function keepsSaid(def: YearGoalDef, { now }: GoalReading): string | null {
  const { goal } = def;
  if (goal.kind === 'value' || goal.kind === 'average')
    return entriesOf(def).length ? t('yearGoals.keeps.wrote') : null;
  if (!now) return null;
  // Counted one by one, it goes without its unit, which would ask for "the" to agree with it in Spanish.
  if (goal.kind === 'checklist' || isPlusOne(goal)) return counted('yearGoals.keeps.the', now, { n: grouped(now, 0) });
  return t('yearGoals.keeps.amount', { n: amountText(goal, now) });
}

// ------------------------------------------------------------ the heading of the active ones

/**
 * How the active goals go: "6 goals · 4 going well, 1 behind". Only what is judged is counted there, an average as it is for
 * now, and far behind as behind; `short`, only how many goals there are.
 */
export function activeSaid(states: readonly GoalState[], short: boolean): string {
  const all = t('yearGoals.count', { count: states.length });
  const many = (...what: GoalState['is'][]) => states.filter((s) => what.includes(s.is)).length;
  const [well, behind] = [many('well', 'on_target'), many('behind', 'far_behind', 'off_target')];
  const said = [
    well ? t('yearGoals.going', { count: well }) : null,
    behind ? t('yearGoals.behind', { count: behind }) : null,
  ].filter(Boolean);
  return short || !said.length ? all : `${all} · ${said.join(', ')}`;
}
