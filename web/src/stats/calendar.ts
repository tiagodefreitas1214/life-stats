// The main chart of a yes or no and of levels, by day: a calendar with a dot per day, with no DOM. A range of up to six
// weeks is one calendar, a week per row, each with its total and how its goal went; a longer one is a small month beside
// another, each with its own total and sign, and a year is twelve of them, each a way into its month. A day with no
// value has no mark. The same totals go under the capsules of an amount.
import { judgedOf, today } from '../data';
import { t } from '../i18n';
import { addDays, periodOf, weekdayOf } from '../metrics/calendar';
import { firstDay, goalOn, noneLevelOn } from '../metrics/defs';
import { isDue, judgedOver } from '../metrics/goals';
import { isFirstNothing, levelFill } from '../metrics/levels';
import type { Reading } from '../metrics/reading';
import type { Day } from '../model/types';
import { askedWhole, dayValues, goalSummary, type DayValues, type GoalSummary, type Shown } from '../stats';
import { lastOfMonth, monthOf, plural, weekStartOf } from '../util';
import type { Amounts } from './amounts';
import { figureBeside, shortBeside } from './apart';
import { eventsOn, type Mark } from './read';

/**
 * What a day's dot says. 'full': a yes; 'tiny': a no; 'level': a circle that fills like a glass, empty at the first level
 * and full at the last; under "none at all", 'clean': an empty circle, a day without it, and 'slip': one that fills in the
 * colour of a limit passed, whole for a yes. Then a pause, a skip, and a day the goal doesn't ask for; 'none': no value,
 * no mark.
 */
export type DotKind = 'full' | 'tiny' | 'level' | 'clean' | 'slip' | 'paused' | 'skipped' | 'notAsked' | 'none';

export interface Dot {
  dot: DotKind;
  /** How full a level or a slip is, 0 to 1. */
  size: number;
}

export interface DayDot extends Dot {
  day: Day;
  /** Joined to the day before it in its row by a soft band: yes days in a row, or under "none at all" days without. */
  joined: boolean;
  /** Not in the range: a day of its first or last week, drawn fainter, so the week's total still adds up. */
  outside: boolean;
  /** Before the metric's first day, or not here yet: nothing to read. */
  off: boolean;
  event: boolean;
}

/** What a week or a month comes to, and how its goal went. */
export interface Tally {
  /** "4 days", "16 cups". */
  text: string;
  /** Its number alone, for a narrow screen. */
  short: string;
  mark: Mark | null;
}

export interface WeekRow {
  start: Day;
  /** Monday to Sunday; null for a day with no place in it, after the week or month shown. */
  days: (DayDot | null)[];
  tally: Tally | null;
}

export interface MonthBlock {
  /** 'YYYY-MM'. */
  month: string;
  /** None in a month of a year with no day to show: one to come, or before the metric began. */
  rows: (DayDot | null)[][];
  tally: Tally | null;
}

export interface Calendar {
  /** The days that can be read, in order. */
  days: Day[];
  /** One calendar with a week per row, or a small month beside another. */
  weeks: WeekRow[] | null;
  months: MonthBlock[];
  /** Its months are the twelve of one year. */
  year: boolean;
  /** The marks in it, for the legend. */
  kinds: Set<DotKind>;
  events: boolean;
}

/** Up to this many weeks a calendar is one, with a week per row: as many as a month can touch. */
const WEEKS_IN_ONE = 6;

const mark = (dot: DotKind, size = 0): Dot => ({ dot, size });

/** The dot of one day. */
function dotOf(s: Shown, r: Reading, v: number | null): Dot {
  const goal = goalOn(s.def, r.day);
  const asked = !goal || goal.direction === 'none' || isDue(goal, r.day);
  if (v === null) {
    if (r.kind === 'paused' || r.kind === 'skipped') return mark(r.kind);
    const unanswered = r.kind === 'blank' || r.kind === 'unanswered' || r.kind === 'default';
    return mark(unanswered && !asked ? 'notAsked' : 'none');
  }
  const levels = s.summary === 'level';
  // A lower level that was retired since is no slip either, as the slips themselves are counted.
  const isNo = levels ? v <= (noneLevelOn(s.def, r.day)?.score ?? -Infinity) : v === 0;
  const size = levels ? levelFill(s.def, r.day, v) : 1;
  if (goal?.direction === 'none') return isNo ? mark('clean') : mark('slip', size);
  if (isNo && !asked) return mark('notAsked');
  if (levels) return mark('level', size);
  return isNo ? mark('tiny') : mark('full', 1);
}

/** The marks alone, without a calendar round them, for the small drawing of a card. */
export const dotsOf = (s: Shown, dv: DayValues): Dot[] => dv.readings.map((r, i) => dotOf(s, r, dv.v[i]!));

/** What the days of [from, to] add up to: an amount, or the days done, told apart from its goal; null with none that counts. */
function totalOf(s: Shown, from: Day, to: Day, how: GoalSummary | null): Pick<Tally, 'text' | 'short'> | null {
  const dv = dayValues(s, from, to);
  const list = (s.summary === 'total' ? dv.v : dv.yes).filter((x): x is number => x !== null);
  if (!list.length) return null;
  const sum = list.reduce((a, b) => a + b, 0);
  if (s.summary !== 'total') return { text: plural(sum, 'day'), short: String(sum) };
  const asked = askedWhole(s, how, sum);
  return { text: shortBeside(s.version, sum, asked), short: figureBeside(sum, asked, 1) };
}

/** How the goal went, as the cards say it; null while nothing is decided and nothing runs. */
const markOver = (how: GoalSummary | null): Mark | null =>
  how && (how.open || how.status !== 'neutral') ? { status: how.status, open: how.open, side: how.side } : null;

/** A week's total, with its goal's result when it is judged by the week or by its days; a longer goal isn't. */
function weekTally(s: Shown, start: Day, first: Day): Tally | null {
  const now = today();
  const end = addDays(start, 6);
  const last = end < now ? end : now;
  if (start > now || end < first) return null;
  const goal = goalOn(s.def, last);
  if (goal?.direction === 'none') return null; // it isn't added up by the week: the days without are what stands out
  const over = goal && goal.every_days === null ? judgedOver(goal) : null;
  const summary = over === 'day' || over === 'week' ? goalSummary(s, start, end) : null;
  const total = totalOf(s, start < first ? first : start, last, summary);
  if (!total) return null;
  const how = markOver(summary);
  // A week of a daily goal isn't told by its first days; a weekly one can be, once it is met or can't be any more.
  return { ...total, mark: how && over === 'day' && end >= now ? { ...how, open: true } : how };
}

/** A month's total and its goal's result, as Months at a glance has it; the slips of a "none at all" goal. */
function monthTally(s: Shown, month: string, first: Day): Tally | null {
  const { start, end } = periodOf(month + '-01', 'month');
  const now = today();
  const last = end < now ? end : now;
  const summary = goalSummary(s, start, end);
  const total = totalOf(s, start < first ? first : start, last, summary);
  if (!total) return null;
  const how = markOver(summary);
  const done = how?.open ? null : how;
  if (goalOn(s.def, last)?.direction !== 'none') return { ...total, mark: done };
  const slips = (judgedOf(s.def).slips?.slips ?? []).filter((d) => d >= start && d <= last).length;
  return { text: slips ? t('goal.slips', { count: slips }) : t('goal.noSlips'), short: String(slips), mark: done };
}

/** Some capsules in a row, with what their week or their month comes to. */
export interface Stretch {
  /** Its first capsule, and the one after its last. */
  from: number;
  to: number;
  /** It goes on outside the range on that side: its total has those days too. */
  cutStart: boolean;
  cutEnd: boolean;
  tally: Tally;
}

/**
 * What goes under the capsules of an amount: by day, what each week comes to with its sign, and each month where the
 * weeks are too narrow for it; by week, the months of a goal that is judged by them. Finest first.
 */
export function totalsUnder(s: Shown, { gran, capsules }: Amounts): Stretch[][] {
  const now = today();
  const first = firstDay(s.def) ?? capsules[0]!.first;
  const by = (unit: 'week' | 'month'): Stretch[] => {
    const out: Stretch[] = [];
    let open = '';
    capsules.forEach((c, i) => {
      // A week belongs to the month of its Thursday.
      const key = unit === 'week' ? c.first : monthOf(gran === 'week' ? addDays(c.first, 3) : c.first);
      const start = unit === 'week' ? weekStartOf(key) : key + '-01';
      if (start === open) {
        const last = out.at(-1);
        if (last && last.to === i) out[out.length - 1] = { ...last, to: i + 1 };
        return;
      }
      open = start;
      const tally = start > now ? null : unit === 'week' ? weekTally(s, start, first) : monthTally(s, key, first);
      if (!tally) return;
      out.push({ from: i, to: i + 1, cutStart: gran === 'day' && start < c.first, cutEnd: false, tally });
    });
    const last = out.at(-1);
    const end = last && periodOf(capsules[last.to - 1]!.first, unit).end;
    if (last && gran === 'day' && end! > capsules[last.to - 1]!.last) last.cutEnd = true;
    return out;
  };
  if (gran === 'day') return [by('week'), by('month')];
  const goal = goalOn(s.def, capsules.at(-1)!.last < now ? capsules.at(-1)!.last : now);
  const monthly = goal && goal.direction !== 'none' && goal.every_days === null && judgedOver(goal) === 'month';
  return gran === 'week' && monthly ? [by('month')] : [];
}

/**
 * The calendar of [from, to]. `until` is the last day of the week or month the range is: one still running shows the
 * days to come as well. With `year`, [from, until] is one and all its months are there, those to come by name alone; for
 * levels the number of a month is there only where the first one is "nothing", as over a column of theirs.
 */
export function calendarOf(s: Shown, from: Day, to: Day, until: Day, year = false): Calendar {
  const monday = weekStartOf(from);
  const sunday = addDays(weekStartOf(until), 6);
  const first = firstDay(s.def) ?? from;
  const dv = dayValues(s, monday, sunday);
  const inside = (day: Day) => day >= from && day <= until;
  const events = new Set(eventsOn([s], monday, sunday).map((e) => e.day));
  const dots = dv.readings.map((r, i): DayDot => {
    const off = r.kind === 'later' || r.day < first;
    const dot = dotOf(s, r, dv.v[i]!);
    return { ...dot, day: r.day, joined: false, outside: !inside(r.day), off, event: events.has(r.day) };
  });
  dots.forEach((d, i) => {
    const before = i % 7 ? dots[i - 1] : undefined; // a Monday starts its row
    const [one, other] = [d.dot, before?.dot];
    d.joined = !!before && one === other && (one === 'full' || one === 'clean') && !d.outside && !before.outside;
  });

  const kinds = new Set<DotKind>();
  const read: Day[] = [];
  let hasEvents = false;
  const place = (d: DayDot): DayDot => {
    if (!d.off) {
      kinds.add(d.dot);
      read.push(d.day);
      hasEvents ||= d.event;
    }
    return d;
  };
  const rows = dots.length / 7;
  if (rows <= WEEKS_IN_ONE) {
    const weeks = Array.from({ length: rows }, (_, w): WeekRow => {
      const row = dots.slice(w * 7, w * 7 + 7);
      const start = row[0]!.day;
      return { start, days: row.map((d) => (d.outside && d.off ? null : place(d))), tally: weekTally(s, start, first) };
    });
    return { days: read, weeks, months: [], year, kinds, events: hasEvents };
  }
  const months: MonthBlock[] = [];
  const byMonth = new Map<string, DayDot[]>();
  for (const d of dots) {
    if (d.outside || d.off || d.day > to) continue;
    const month = monthOf(d.day);
    const days = byMonth.get(month);
    if (days) days.push(d);
    else byMonth.set(month, [d]);
  }
  const numbered = !year || s.summary !== 'level' || isFirstNothing(s.def, to);
  for (let month = monthOf(from); month <= monthOf(until); month = monthOf(addDays(lastOfMonth(month + '-01'), 1))) {
    if (year && !byMonth.has(month)) {
      months.push({ month, rows: [], tally: null });
      continue;
    }
    const lead = weekdayOf(month + '-01');
    const cells = Array<DayDot | null>(Math.ceil((lead + Number(lastOfMonth(month + '-01').slice(8))) / 7) * 7).fill(
      null,
    );
    for (const d of byMonth.get(month) ?? []) {
      const date = Number(d.day.slice(8));
      // Two months never share a row, so a band never goes from one into the other.
      cells[lead + date - 1] = place({ ...d, joined: d.joined && date > 1 });
    }
    const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
    months.push({ month, rows: weeks, tally: numbered ? monthTally(s, month, first) : null });
  }
  return { days: read, weeks: null, months, year, kinds, events: hasEvents };
}
