// The words round the capsules of an amount, with no DOM: which day, week or month each is and what it comes to, the
// line's ("goal 20 h", "limit 2 a day"), when it was met or what is left of it, the value over each capsule of a week,
// and what is written under them. The cards and the main chart say the same ones.
import { today } from '../data';
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { goalKind, judgedOver } from '../metrics/goals';
import type { Day } from '../model/types';
import type { GoalLine, Shown } from '../stats';
import {
  addDays,
  capital,
  dateSpan,
  daysInclusive,
  fmt,
  fmtClock,
  fmtDate,
  isHM,
  monthName,
  monthOf,
  numText,
  plural,
  shortDate,
  weekdayIndex,
  weekdayLetter,
  weekStartOf,
} from '../util';
import type { AmountGran, Amounts, Capsule, SoFar, Turn } from './amounts';
import { askedBy, askedOne, bothBeside, figureBeside, hoursBeside, numBeside, type Asked } from './apart';

/** With its year only where it isn't this one. */
const withYear = (day: Day) => (day.slice(0, 4) === today().slice(0, 4) ? {} : ({ year: 'numeric' } as const));

/** "Fri 18 December", "1st week of August", "August 2026", "2026": a week belongs to the month of its Thursday. */
export function placeTitle(gran: AmountGran, first: Day): string {
  if (gran === 'year') return first.slice(0, 4);
  if (gran === 'month') return capital(monthName(monthOf(first)));
  if (gran === 'day')
    return capital(fmtDate(first, { weekday: 'short', day: 'numeric', month: 'long', ...withYear(first) }));
  const thursday = addDays(weekStartOf(first), 3);
  const month = fmtDate(thursday, { month: 'long', ...withYear(thursday) });
  return t('amounts.week.' + Math.ceil(Number(thursday.slice(8)) / 7), { month });
}

/** The dates a week goes from and to: "3 – 9 Aug". */
export const weekDates = (first: Day): string =>
  dateSpan(weekStartOf(first), addDays(weekStartOf(first), 6), { day: 'numeric', month: 'short', ...withYear(first) });

/** What adds up, in words: "20.5 h", "62 times" for an amount with no unit, "4 days" for a yes or no. */
export function amountText(s: Shown, v: number, asked: Asked | null = null): string {
  if (s.summary !== 'total') return plural(v, 'day');
  const { version } = s;
  return isHM(version) || version.unit
    ? numBeside(version, v, asked)
    : t('value.amount', { v: figureBeside(v, asked, 2), unit: t('axis.times') });
}

/** What a capsule is read against: its own line. */
export const askedOnLine = (v: number, line: GoalLine | null | undefined): Asked | null =>
  !line ? null : line.high !== null ? askedBy(v, line.goal, line.high) : askedOne(v, line.goal, line.lower);

/** What a week, a month or a year comes to: "20.5 h", "2 cups a day on average", "4 days", "1 slip". */
export function capsuleValue(s: Shown, { capsules, each }: Amounts, i: number): string {
  const { value, last, line } = capsules[i]!;
  if (value === null) return t('stat.nothingLogged');
  const now = today();
  if (s.summary !== 'total' && goalOn(s.def, last < now ? last : now)?.direction === 'none')
    return value ? t('goal.slips', { count: value }) : t('goal.noSlips');
  const v = amountText(s, value, askedOnLine(value, line));
  return each === 'average' ? t('amounts.aDay', { v }) : v;
}

/** What a column of levels is made of, from its foot: "2 bad · 3 ok · 2 good"; '' with nothing in it. */
export const partsText = ({ parts }: Amounts, i: number): string =>
  !parts
    ? ''
    : parts.levels
        .flatMap(({ name }, at) => (parts.days[i]![at] ? [parts.days[i]![at] + ' ' + name.toLowerCase()] : []))
        .join(' · ');

/** The total up to a place of "So far", of what is asked: "20.5 of 20 h so far"; '' before there is one. */
export function soFarAt(s: Shown, { points, line }: SoFar, last: Day): string {
  const point = points.filter((p) => p.last <= last && p.total !== null).at(-1);
  if (!point) return '';
  if (!line) return t('amounts.soFarAt', { v: numText(s.version, point.total!) });
  const { bare, of } = bothBeside(s.version, point.total!, line.goal, line.lower, null);
  return t('amounts.soFarOf', { v: bare, of });
}

/** What each capsule is: "Each week", or "Average a day, by week". */
export const capsulesTitle = ({ each, gran }: Pick<Amounts, 'each' | 'gran'>): string =>
  t(each === 'average' ? 'amounts.average' : 'amounts.each.' + gran);

/** A number of a line: "20 h", "3 days" for a yes or no. */
const asked = (s: Shown, v: number): string => (s.summary === 'total' ? numText(s.version, v) : plural(v, 'day'));

const lineText = (s: Shown, line: GoalLine, goal: number): string => {
  if (line.high !== null) return t('amounts.between', { low: fmt(line.goal), high: asked(s, line.high) });
  return t(line.lower ? 'amounts.limit' : 'amounts.goal', { v: asked(s, goal) });
};

/** The ideal of a line, which only the main chart draws: "ideal 26 h"; '' without one. */
export const idealWords = (s: Shown, line: GoalLine | null): string =>
  line && line.ideal !== null ? t('series.ideal', { v: asked(s, line.ideal) }) : '';

/** One place's own line, with its ideal: "goal 20 h · ideal 26 h". */
export const lineWords = (s: Shown, line: GoalLine): string =>
  [lineText(s, line, line.goal), idealWords(s, line)].filter(Boolean).join(' · ');

/** What the line across the capsules is: "limit 2 a day", "goal 20 h a month"; '' without one. */
export function capsuleLineWords(s: Shown, { capsules, gran, each }: Amounts, to: Day): string {
  const lines = capsules.flatMap((c) => (c.line && c.first <= to ? [c.line] : []));
  const last = lines.at(-1);
  const goal = goalOn(s.def, to);
  if (!last || !goal) return '';
  const same = lines.every((l) => l.goal === last.goal && l.high === last.high);
  // A daily limit asks more of a longer month: its line steps, and what is said is the user's own number.
  const own = goalKind(goal) === 'days' ? goal.days_count : s.summary === 'total' ? goal.target : null;
  if (!same && (gran === 'month' || gran === 'year') && own !== null)
    return lineText(s, last, own) + ' ' + t('goal.per.' + judgedOver(goal));
  return lineText(s, last, last.goal) + ' ' + t('goal.per.' + (each === 'average' ? 'day' : gran));
}

/** What the line of "So far" is: "goal 20 h", "limit 62 cups"; '' without one. */
export const soFarLineWords = (s: Shown, { line }: SoFar): string => (line ? lineText(s, line, line.goal) : '');

/** "met on 18 Dec", "limit passed in August", "3 left for 7 days", "5 h to go in 7 days"; '' with nothing to say. */
export function turnWords(s: Shown, turn: Turn | null, inWeek: boolean): string {
  if (!turn) return '';
  if (turn.kind !== 'left') {
    const month = turn.first !== turn.last;
    const when = month
      ? fmtDate(turn.first, { month: 'long' })
      : inWeek
        ? fmtDate(turn.first, { weekday: 'long' })
        : shortDate(turn.first);
    return t('amounts.' + turn.kind + (month ? 'In' : 'On'), { when });
  }
  const days = turn.days ? { days: plural(turn.days, 'day') } : null;
  if (turn.limit && turn.value < 1e-9) return days ? t('amounts.noneLeftFor', days) : t('amounts.noneLeft');
  // What is left of a limit is said short, as the page's headline has the unit already.
  // However little it is, it isn't "0".
  const v = numBeside(turn.limit ? { ...s.version, unit: null } : s.version, turn.value, askedOne(turn.value, 0, true));
  if (turn.limit) return days ? t('amounts.leftFor', { v, ...days }) : t('amounts.left', { v });
  return days ? t('amounts.toGoIn', { v, ...days }) : t('amounts.toGo', { v });
}

/**
 * The words beside a chart's title. "met in August" is about the total of the whole range, so it is said only beside
 * "So far", which draws it. A week has no "So far": there only what is left of it is said.
 */
export const turnSaid = (s: Shown, { turn, soFar }: Pick<Amounts, 'turn' | 'soFar'>, inWeek: boolean): string =>
  soFar || (inWeek && turn?.kind === 'left') ? turnWords(s, turn, inWeek) : '';

/** What is over a capsule: its value, and its line where it has one. */
type Over = Pick<Capsule, 'value'> & Partial<Pick<Capsule, 'line'>>;

/** The value over each capsule, short: "1.5", "3:45". Either all of them fit in `room` letters or none is written. */
export function valuesOver(s: Shown, capsules: readonly Over[], room: number): string[] | null {
  const words = capsules.map(({ value, line }) => {
    if (value === null) return '';
    const asked = askedOnLine(value, line);
    return isHM(s.version) ? fmtClock(hoursBeside(value, asked)) : figureBeside(value, asked, 1);
  });
  // A point, a comma and a colon take half a letter.
  return words.every((w) => w.length - (w.match(/[.,:]/g)?.length ?? 0) / 2 <= room) ? words : null;
}

/** A word under a capsule. */
export interface AxisWord {
  at: number;
  text: string;
}

/** In letters: the room for "Mon 21" under a day, and for "Sept" under a month. */
const DATED = 8;
const NAMED = 5.5;

/** What is written under the capsules, `room` letters wide each: the days, the months where they start, the years. */
export function wordsUnder({ gran, capsules }: Pick<Amounts, 'gran' | 'capsules'>, room: number): AxisWord[] {
  const n = capsules.length;
  const first = capsules[0]!.first;
  /** Keeps a word only where the one before it leaves it room. */
  const spaced = (words: AxisWord[]): AxisWord[] => {
    const out: AxisWord[] = [];
    const near = (a: AxisWord, b: AxisWord) => (b.at - a.at) * room < (a.text.length + b.text.length) / 2 + 1;
    // The first is where the chart is cut, not where its month starts: it gives way to the one that does.
    const rest = words.length > 1 && near(words[0]!, words[1]!) ? words.slice(1) : words;
    for (const w of rest) if (!out.length || !near(out.at(-1)!, w)) out.push(w);
    return out;
  };
  if (gran === 'year') return spaced(capsules.map((c, at) => ({ at, text: c.first.slice(0, 4) })));
  if (gran === 'month') {
    if (n <= 14) {
      const month = room >= NAMED ? 'short' : 'narrow';
      return capsules.map((c, at) => ({ at, text: fmtDate(c.first, { month }) }));
    }
    const starts = capsules.flatMap((c, at) =>
      at === 0 || c.first.slice(5, 7) === '01' ? [{ at, text: c.first.slice(0, 4) }] : [],
    );
    return spaced(starts);
  }
  if (gran === 'week') {
    // A week belongs to the month of its Thursday.
    const month = (c: Capsule) => monthOf(addDays(c.first, 3));
    const starts = capsules.flatMap((c, at) =>
      at === 0 || month(c) !== month(capsules[at - 1]!)
        ? [{ at, text: fmtDate(month(c) + '-01', { month: 'short' }) }]
        : [],
    );
    return spaced(starts);
  }
  if (n <= 7)
    return capsules.map((c, at) => ({
      at,
      text:
        room >= DATED ? fmtDate(c.first, { weekday: 'short', day: 'numeric' }) : weekdayLetter(weekdayIndex(c.first)),
    }));
  // The days of a month: 1, 5, 10… and the last; across two months, each one's name where it starts.
  const last = n - 1;
  const every = room * 5 >= 3 ? 5 : 10;
  const crosses = monthOf(first) !== monthOf(capsules[last]!.first);
  const named = (c: Capsule, at: number) => crosses && (at === 0 || c.first.endsWith('-01'));
  const words = capsules.flatMap((c, at): AxisWord[] => {
    const day = Number(c.first.slice(8));
    if (named(c, at)) return [{ at, text: shortDate(c.first) }];
    return at === 0 || at === last || day % every === 0 ? [{ at, text: String(day) }] : [];
  });
  // The last day and the start of a month always stay: the ones too near them go.
  const start = words.find((w) => w.at > 0 && w.text.length > 2);
  const kept = spaced(
    words
      .slice(0, -1)
      .filter((w) => (last - w.at) * room >= 3.5)
      .filter((w) => !start || w === start || Math.abs(start.at - w.at) * room >= start.text.length / 2 + 2),
  );
  return daysInclusive(first, capsules[last]!.first) > 7 ? [...kept, words.at(-1)!] : kept;
}
