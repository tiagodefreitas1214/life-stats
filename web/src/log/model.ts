// The Log tab's rules, with no DOM: the values a day starts with, how the controls change a value, the "This week"
// line under each card, the category counts, what a save sends, and the status line's words.
import { levelOf, valueOf } from '../data';
import type { Entry } from '../repository/types';
import { computeStat, goalText, withUnit, type Stat } from '../stats';
import type { Metric, Value, Values } from '../types';
import { addDays, daysInclusive, fmt, fmtTime, isSet, mondayOf, numText, shortDate } from '../util';

/** The values shown for the open day, by metric key: what the controls show before they are saved. */
export type Draft = Record<string, Value>;

/** Where the open day's saving stands: what the status line under the cards says. */
export type SaveState =
  | { kind: 'none' } // the day was never saved
  | { kind: 'stored'; at?: string } // saved before, at `at`
  | { kind: 'saving' }
  | { kind: 'saved'; day: string; at?: string } // saved just now
  | { kind: 'failed'; message: string }
  | { kind: 'deleted' }
  | { kind: 'deleteFailed'; message: string };

/** What a metric holds when nothing was logged: its emptyValue (0 coffees, the first level), otherwise blank. */
export const emptyOf = (m: Metric): Value => (m.emptyValue !== undefined ? m.emptyValue : null);

/**
 * The values a day starts with. A level reads as its number (a yes/no stored before it became a level too). On a day
 * already saved, a yes/no with no value stays unanswered instead of becoming "no"; on a new day it starts as "no".
 */
export function draftFor(metrics: Metric[], entry: Entry | undefined): Draft {
  const draft: Draft = {};
  for (const m of metrics) {
    const v = entry?.values?.[m.key];
    if (isSet(v)) draft[m.key] = m.type === 'level' ? levelOf(m, v) : v;
    else draft[m.key] = m.type === 'bool' ? (entry ? null : false) : emptyOf(m);
  }
  return draft;
}

/** A value kept inside the metric's min and max (0 and a billion when the config gives none). */
export const clamp = (v: number, m: Metric): number => Math.max(m.min ?? 0, Math.min(m.max ?? 1e9, v));

/** The value one step up or down from `current` (blank counts as 0), rounded to two decimals so 0.1 steps stay exact. */
export const stepBy = (m: Metric, current: Value, dir: 1 | -1): number => {
  const from = typeof current === 'number' ? current : 0;
  return clamp(Math.round((from + dir * (m.step || 1)) * 100) / 100, m);
};

/** A fine-grained rating (0–10 in 0.25 steps) moved onto its nearest step. */
export const snap = (m: Metric, x: number): number => {
  const lo = m.min ?? 0;
  const step = m.step || 1;
  return clamp(lo + Math.round((x - lo) / step) * step, m);
};

/** Where an unrated slider's thumb waits: the middle step. Nothing is stored until it is touched. */
export const sliderStart = (m: Metric): number => snap(m, ((m.min ?? 0) + (m.max ?? 10)) / 2);

/** A slider is the control of a rating with steps under 1; a rating in whole steps gets one button per number. */
export const isSlider = (m: Metric): boolean => m.type === 'scale' && !!m.step && m.step < 1;

/** The yes/no button's words: the config's own, or the default ones. */
export const toggleText = (m: Metric, v: Value): string =>
  v === true ? m.yesLabel || '✓ Done' : m.noLabel || 'Not done — tap if you did';

/** "Today", "Yesterday", "3 days ago": above the open day's date. */
export function dayEyebrow(day: string, todayDay: string): string {
  const ago = daysInclusive(day, todayDay) - 1;
  return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : ago + ' days ago';
}

/**
 * The "This week" line under a card and the stat behind its goal bar, counting the unsaved draft for the open day.
 * Weeks run Monday to Sunday.
 */
export function weekLine(m: Metric, day: string, draft: Draft): { text: string; stat: Stat } {
  const mon = mondayOf(day);
  const get = (d: string, key: string) => (d === day ? draft[key] : valueOf(d, key));
  const s = computeStat(m, mon, addDays(mon, 6), get);
  let text: string;
  if (m.stat === 'avg') {
    const none = m.type === 'scale' ? 'no ratings yet' : 'nothing logged yet';
    text = 'This week: ' + (s.value === null ? none : 'average ' + (m.unit ? numText(m, s.value) : fmt(s.value)));
  } else if (m.stat === 'sum') text = 'This week: ' + s.main;
  else text = 'This week: ' + withUnit(s.value ?? 0, s.unitWord);
  if (s.goal) text += ' · ' + goalText(m, s.goal, m.stat === 'sum' ? (m.unit ?? '') : s.unitWord).toLowerCase();
  return { text, stat: s };
}

/** "3 / 5 done" for a category: yes/no habits count when done, the rest when filled in. Some opt out (countsAsDone). */
export function doneCount(metrics: Metric[], draft: Draft): { done: number; total: number } {
  const counted = metrics.filter((m) => m.countsAsDone !== false);
  const done = counted.filter((m) => (m.type === 'bool' ? draft[m.key] === true : isSet(draft[m.key]))).length;
  return { done, total: counted.length };
}

/**
 * What a save sends: every metric of the config the page loaded, blank as null. The server saves only when that list
 * is its own, so a page left open while a metric was removed or renamed can't blank it (clean_values in lifestats.py).
 */
export function valuesToSave(metrics: Metric[], draft: Draft): Values {
  const values: Values = {};
  for (const m of metrics) values[m.key] = isSet(draft[m.key]) ? draft[m.key] : null;
  return values;
}

/** The status line's words. */
export function saveStateText(s: SaveState): string {
  const at = (iso: string | undefined) => (iso ? ' at ' + fmtTime(iso) : '');
  switch (s.kind) {
    case 'none':
      return 'Not logged yet';
    case 'stored':
      return '✓ Saved' + (s.at ? ' on ' + shortDate(s.at.slice(0, 10)) : '') + at(s.at);
    case 'saving':
      return 'Saving…';
    case 'saved':
      return '✓ Saved for ' + shortDate(s.day) + at(s.at);
    case 'failed':
      return 'Not saved: ' + s.message;
    case 'deleted':
      return 'Deleted';
    case 'deleteFailed':
      return 'Not deleted: ' + s.message;
  }
}
