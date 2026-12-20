// What a repository accepts, with the messages the page shows: the rules lifestats.py keeps (clean_values,
// clean_event, clean_skip and save_settings), in one place for the fake and LocalRepository. contract.test.ts holds
// both to them. A metric is named by its label in a message: its key is an id the user never sees.
import type { Metric, Value, Values } from '../types';
import { isSet } from '../util';
import type { EventDraft, Settings, Skip } from './types';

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

/** A time as the page shows it: local, to the second ('2026-12-07T10:15:00'). */
export function localStamp(when = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `${when.getFullYear()}-${p(when.getMonth() + 1)}-${p(when.getDate())}` +
    `T${p(when.getHours())}:${p(when.getMinutes())}:${p(when.getSeconds())}`
  );
}

/**
 * A day's values must name every metric the page was loaded with, and only those: a page loaded with an older list
 * of metrics could otherwise blank one it doesn't know.
 */
export function checkMetricList(raw: Values, keys: readonly string[]) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error("'values' must be an object");
  const known = new Set(keys);
  const sent = Object.keys(raw);
  if (sent.length !== known.size || !sent.every((k) => known.has(k))) {
    throw new Error(
      'this page was loaded with a different list of metrics; reload it (F5) and make the change again. Nothing was saved',
    );
  }
}

/** One value checked against its metric; a blank one becomes the metric's empty value. */
export function cleanValue(m: Metric, value: Value | undefined): Value {
  if (!isSet(value)) return m.emptyValue ?? null;
  if (m.type === 'bool') {
    if (typeof value !== 'boolean') throw new Error(m.label + ' must be true or false');
    return value;
  }
  if (m.type === 'level') {
    const top = (m.levels ?? []).length - 1;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > top) {
      throw new Error(m.label + ' must be a whole number from 0 to ' + top);
    }
    return value;
  }
  if (typeof value !== 'number') throw new Error(m.label + ' must be a number');
  const lo = m.min ?? 0;
  const hi = m.max ?? 1e9;
  if (value < lo || value > hi) throw new Error(m.label + ' must be between ' + lo + ' and ' + hi);
  if (m.integer && !Number.isInteger(value)) throw new Error(m.label + ' must be a whole number');
  if (m.type === 'scale' && m.step) {
    const k = (value - lo) / m.step;
    if (Math.abs(k - Math.round(k)) > 1e-9) throw new Error(m.label + ' must go in steps of ' + m.step);
  }
  return value;
}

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

/** Settings to change: each one that exists, with a value it accepts. */
export function checkSettings(changes: Settings, options: Record<string, readonly string[]>) {
  const keys = Object.keys(changes);
  if (!keys.length) throw new Error('send the settings to change as an object');
  for (const key of keys) {
    const allowed = options[key];
    if (!allowed) throw new Error('unknown setting: ' + key);
    if (!allowed.includes(changes[key] ?? '')) throw new Error(key + ' must be one of: ' + allowed.join(', '));
  }
}

/** Only required metrics can be skipped, at least one at a time. */
export function checkSkip(metrics: string[], required: ReadonlySet<string>) {
  if (!Array.isArray(metrics) || !metrics.length || !metrics.every((k) => required.has(k))) {
    throw new Error('metrics must list required metrics');
  }
}

/** Skips by day, then metric. */
export function bySkip(a: Skip, b: Skip): number {
  return a.day < b.day ? -1 : a.day > b.day ? 1 : a.metric < b.metric ? -1 : a.metric > b.metric ? 1 : 0;
}
