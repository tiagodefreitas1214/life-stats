// What a repository accepts, with the messages the page shows, in one place for the fake and LocalRepository (the
// old server's rules, ported in step 4.2: docs/archive/server-checklist.md). contract.test.ts holds both to them. A
// metric is named by its name in a message: its id is a UUID the user never sees. A value's own checks are in
// save.ts, against the version it is stored under.
import { versionOn, type MetricDef } from '../metrics/defs';
import { DAY_START, dayOf } from '../model/day';
import type { CategoryRow, Day, TagRow } from '../model/types';
import type { Answer, EventDraft, Settings, Skip } from './types';

const MAX_TITLE_CHARS = 120;
const MAX_EVENT_CHARS = 5000;
const MAX_TAGS = 12;
const MAX_TAG_CHARS = 40;

/** A day the way it is stored: 'YYYY-MM-DD'. */
export function isDayText(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/** A day written as stored, and a real date (not 30 February). */
export function checkDay(day: string) {
  const ok = isDayText(day) && new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) === day;
  if (!ok) throw new Error('day must be a real date written as YYYY-MM-DD');
}

/** A range of days for getDays; a side left out is open. */
export function checkRange(range: { from?: string; to?: string }) {
  const from = range.from ?? '0000-01-01';
  const to = range.to ?? '9999-12-31';
  if (!isDayText(from) || !isDayText(to)) throw new Error('from/to must be YYYY-MM-DD');
  return { from, to };
}

/**
 * Today as the user counts days: before the hour their day starts (DAY_START, or the `dayStartsAtHour` setting),
 * still the day before, as the page's today() says. What a plan starts from: a pause from today, a resume that ends
 * it yesterday. (The calendar date would be a day ahead of the page between midnight and that hour.)
 */
export function userToday(dayStartsAtHour: unknown, when = new Date()): Day {
  return dayOf(when, typeof dayStartsAtHour === 'number' ? dayStartsAtHour : DAY_START);
}

/** A time as the page shows it: local, to the second ('2026-12-07T10:15:00'). */
export function localStamp(when = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `${when.getFullYear()}-${p(when.getMonth() + 1)}-${p(when.getDate())}` +
    `T${p(when.getHours())}:${p(when.getMinutes())}:${p(when.getSeconds())}`
  );
}

/** A day's answers: an object of metric ids, each a number, a level or null. */
export function checkAnswers(raw: Record<string, Answer>) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error("'answers' must be an object");
  for (const answer of Object.values(raw)) {
    const ok =
      answer === null ||
      (typeof answer === 'object' &&
        (('value' in answer && typeof answer.value === 'number') ||
          ('level' in answer && typeof answer.level === 'string')));
    if (!ok) throw new Error('each answer is a number, a level or null');
  }
}

/** A category's key as the page names it: its built-in key, or else its id. */
export const categoryKey = (c: CategoryRow) => c.key ?? c.id;
/** A tag's key as events carry it: its built-in key, or else its name. */
export const tagKey = (t: TagRow) => t.key ?? t.name;

/** An event: a real date that isn't in the future, a title or a description, up to 12 short tags, each once. */
export function cleanEvent(draft: EventDraft): EventDraft {
  const { day, title = '', text = '', tags = [] } = draft;
  checkDay(day);
  if (day > localStamp().slice(0, 10)) throw new Error("an event can't be dated in the future");
  if (typeof title !== 'string' || typeof text !== 'string')
    throw new Error('the title and the description must be text');
  const t = title.trim();
  const x = text.trim();
  if (!t && !x) throw new Error('write a title or a description first');
  if (t.length > MAX_TITLE_CHARS) throw new Error(`a title can be at most ${MAX_TITLE_CHARS} characters`);
  if (x.length > MAX_EVENT_CHARS) throw new Error(`a description can be at most ${MAX_EVENT_CHARS} characters`);
  const short = (k: unknown) => typeof k === 'string' && k.length > 0 && k.length <= MAX_TAG_CHARS;
  if (!Array.isArray(tags) || tags.length > MAX_TAGS || !tags.every(short)) {
    throw new Error(`tags must be a list of up to ${MAX_TAGS} short names`);
  }
  return { day, title: t, text: x, tags: [...new Set(tags)] };
}

/** The Log's list (step 5.9c): the one setting whose values are not a fixed set, but 'all' or a live list's id. */
export const LOG_LIST = 'logList';
export const ALL_LISTS = 'all';

/** What `logList` reads as: the stored value while it is 'all' or names a live list; else 'all'. */
export function logListOf(stored: unknown, lists: ReadonlySet<string>): string {
  return typeof stored === 'string' && lists.has(stored) ? stored : ALL_LISTS;
}

/** Settings to change: each one that exists, with a value it accepts; `lists`, the live lists' ids. */
export function checkSettings(
  changes: Settings,
  options: Record<string, readonly string[]>,
  lists: ReadonlySet<string> = new Set(),
) {
  const keys = Object.keys(changes);
  if (!keys.length) throw new Error('send the settings to change as an object');
  for (const key of keys) {
    if (key === LOG_LIST) {
      if (changes[key] !== ALL_LISTS && !lists.has(changes[key] ?? ''))
        throw new Error('logList must be "all" or a list that is there');
      continue;
    }
    const allowed = options[key];
    if (!allowed) throw new Error('unknown setting: ' + key);
    if (!allowed.includes(changes[key] ?? '')) throw new Error(key + ' must be one of: ' + allowed.join(', '));
  }
}

/** Only required metrics can be skipped, at least one at a time. */
export function checkSkip(metrics: string[], inUse: ReadonlySet<string>) {
  if (!Array.isArray(metrics) || !metrics.length || !metrics.every((k) => inUse.has(k))) {
    throw new Error('metrics must list metrics in use on that day');
  }
}

/**
 * The metrics a skip of `day` may name: live, not archived, and measured (before its first day a metric reads with
 * its first version, as a value logged then is stored).
 */
export const inUseOn = (metrics: readonly MetricDef[], day: string): Set<string> =>
  new Set(metrics.filter((m) => m.metric.state !== 'archived' && versionOn(m, day)).map((m) => m.metric.id));

/** Whole days to skip: at least one, each a real day, none after today. */
export function checkSkipDays(days: string[], today: string) {
  if (!Array.isArray(days) || !days.length) throw new Error('days must list at least one day');
  for (const day of days) {
    checkDay(day);
    if (day > today) throw new Error("a day still to come can't be skipped");
  }
}

/** Skips by day, then the whole day's first, then metric. */
export function bySkip(a: Skip, b: Skip): number {
  if (a.day !== b.day) return a.day < b.day ? -1 : 1;
  const x = a.metric ?? '';
  const y = b.metric ?? '';
  return x < y ? -1 : x > y ? 1 : 0;
}
