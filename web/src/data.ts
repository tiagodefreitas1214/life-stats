/* The loaded data every view shares (what describes the metrics, what was logged, timeline events, skipped values,
   the day weeks start on), the lookups on it, and the repository the views save through. Changes go through the
   setters, which tell subscribers: the views read the store with useSyncExternalStore(subscribe, storeVersion),
   through useStore.ts. Each metric's readings (metrics/reading.ts) and its goal judged on them (metrics/goals.ts,
   streaks.ts, slips.ts) are worked out when first asked for and kept: a save or a skip drops only the metric it
   changed, a new week start only the judgements, a new day or a new start everything. */
import { configOf, entriesOf, type Entry } from './bridge';
import { t } from './i18n';
import { addDays, daysFrom } from './metrics/calendar';
import type { MetricDef } from './metrics/defs';
import { judgeGoal, type Judged } from './metrics/goals';
import { readDays, type DayLog, type Reading } from './metrics/reading';
import { judgeSlips, type Slips } from './metrics/slips';
import { streaksOf, type Streaks } from './metrics/streaks';
import { dayOf } from './model/day';
import type { Day } from './model/types';
import { categoryKey } from './repository/rules';
import type { Definitions, LoggedDay, Repository, Skip, TimelineEvent } from './repository/types';
import { asWeekStart, isSet, type WeekStart } from './util';
import type { Category, Config, Metric, Value } from './types';

export interface CategoryWithSlot extends Category {
  /** 1–5: which category colour it uses; 0 for "Other". */
  slot: number;
}

/** What describes the metrics; null until loaded (setDefinitions). */
export let DEFS: Definitions | null = null;
/** Every logged day, as stored, by day. */
let LOG = new Map<Day, LoggedDay>();
/** Metric id → what was logged for it, by day, skips included: what its readings are read from. */
let BY_METRIC = new Map<string, Map<Day, DayLog>>();

/** A metric's goal judged over its kept readings, once. */
export interface Judgements {
  /** Each day or period its goals judged, oldest first (judgeGoal): every kind of goal but "none at all". */
  results: readonly Judged[];
  /** The streaks of those results, in the goal's own period: days, weeks, months, years or times. */
  streaks: Streaks;
  /** Its "none at all" slips and streaks; null when it never had that goal. */
  slips: Slips | null;
}
/** What the store keeps of one metric: its readings from the start to today, one per day, and its judgements. */
interface Kept {
  readings: Reading[];
  judged?: Judgements;
}
/** Metric id → what is kept of it, once asked for. */
const KEPT = new Map<string, Kept>();
/** The day the kept readings run to: a new day reads them again. */
let KEPT_TO: Day | null = null;
/** Where the data starts, once worked out (undefined: not yet); see dataStartDay. */
let START: Day | null | undefined;

/** The config the old views read (bridge.ts, TEMPORARY until 5.2d); null until it is made. */
export let CONFIG: Config | null = null;
/** 'YYYY-MM-DD' → the day as stored. */
export let entries: Record<string, Entry> = {};
/** Metric key → the earliest day it has a value; charts and stats start there. */
export let firstLogged: Record<string, string | undefined> = {};
/** Timeline events, oldest first. */
export let events: TimelineEvent[] = [];
let skipped = new Set<string>(); // 'YYYY-MM-DD|metric' left out of Missing data on purpose
let WEEK_START: WeekStart = 'monday';

// ------------------------------------------------------------ changes
const listeners = new Set<() => void>();
let version = 0;

/** Be told after every change to the store. Returns how to stop. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** A number that changes with every change to the store (useSyncExternalStore's snapshot). */
export const storeVersion = () => version;
function changed() {
  version++;
  for (const listener of listeners) listener();
}

/** The config, once loaded. Everything that needs it runs after App has loaded it. */
function config(): Config {
  if (!CONFIG) throw new Error('the config is not loaded yet');
  return CONFIG;
}

// ------------------------------------------------------------ definitions and the log

/** What describes the metrics, as loaded. */
export function setDefinitions(defs: Definitions) {
  DEFS = defs;
  forgetAll();
  bridge();
}

/** Replace every logged day, as loaded from the repository. */
export function setLog(days: readonly LoggedDay[]) {
  LOG = new Map(days.map((d) => [d.day, d]));
  BY_METRIC = new Map();
  for (const d of days) for (const id of metricsOf(d)) entryOf(id).set(d.day, dayLogOf(d, id));
  for (const key of skipped) {
    const [day, id] = key.split('|') as [Day, string];
    entryOf(id).set(day, { ...entryOf(id).get(day), skipped: true });
  }
  forgetAll();
  bridge();
}

/** Drop every metric's readings and judgements, and the start: what the definitions or the whole log changes. */
function forgetAll() {
  KEPT.clear();
  START = undefined;
}

/**
 * One day as just saved (null: it holds nothing now). Only the metrics whose day changed read again, unless the day
 * moves where the data starts: then every metric's readings begin elsewhere, and all are read again.
 */
export function putLogDay(day: Day, saved: LoggedDay | null) {
  const before = LOG.get(day);
  const startBefore = dataStartDay();
  if (saved) LOG.set(day, saved);
  else LOG.delete(day);
  START = undefined;
  if (dataStartDay() !== startBefore) KEPT.clear();
  const touched = new Set([...(before ? metricsOf(before) : []), ...(saved ? metricsOf(saved) : [])]);
  for (const id of touched) {
    const byDay = entryOf(id);
    const next = saved ? dayLogOf(saved, id) : {};
    if (skipped.has(day + '|' + id)) next.skipped = true;
    if (before && saved && JSON.stringify(byDay.get(day) ?? {}) === JSON.stringify(next)) continue;
    if (next.value || next.taps || next.skipped) byDay.set(day, next);
    else byDay.delete(day);
    KEPT.delete(id);
  }
  // TEMPORARY (5.2c → 5.2d): the old views' days.
  if (DEFS && saved) putEntry(entriesOf(DEFS, [saved], today())[0]!);
  else if (DEFS) removeEntry(day);
  else changed();
}

/** What a stored day holds for one metric. */
function dayLogOf(d: LoggedDay, id: string): DayLog {
  const out: DayLog = {};
  if (d.values[id]) out.value = d.values[id];
  if (d.taps[id]) out.taps = d.taps[id];
  return out;
}
const metricsOf = (d: LoggedDay) => new Set([...Object.keys(d.values), ...Object.keys(d.taps)]);
function entryOf(id: string): Map<Day, DayLog> {
  let byDay = BY_METRIC.get(id);
  if (!byDay) BY_METRIC.set(id, (byDay = new Map()));
  return byDay;
}

/** A logged day as stored, or undefined. */
export const loggedDay = (day: Day): LoggedDay | undefined => LOG.get(day);
/** Every logged day, in no particular order. */
export const loggedDays = (): Day[] => [...LOG.keys()];

/** What was logged for a metric, by day: what readDay and readDays read. */
export const metricLog = (id: string): ReadonlyMap<Day, DayLog> => BY_METRIC.get(id) ?? new Map();

/**
 * Where the data starts, derived (the "Start date" setting is gone): the earliest first day of any metric, or the
 * earliest logged day when that is earlier. Null with no metric and nothing logged. Worked out once, and again after
 * a change of the definitions or the log.
 */
export function dataStartDay(): Day | null {
  if (START !== undefined) return START;
  let start: Day | null = null;
  for (const def of DEFS?.metrics ?? []) {
    for (const v of def.versions)
      if (v.deleted_at === null && (start === null || v.valid_from < start)) start = v.valid_from;
  }
  for (const day of LOG.keys()) if (start === null || day < start) start = day;
  return (START = start);
}

/** What is kept of a metric, read now if it isn't yet; a new day drops everything first. */
function keptOf(def: MetricDef): Kept {
  const now = today();
  if (KEPT_TO !== now) {
    KEPT.clear();
    KEPT_TO = now;
  }
  let kept = KEPT.get(def.metric.id);
  if (!kept) {
    const start = dataStartDay();
    const readings = start === null ? [] : readDays(def, start < now ? start : now, now, metricLog(def.metric.id), now);
    KEPT.set(def.metric.id, (kept = { readings }));
  }
  return kept;
}

/** A metric's readings, one per day from where the data starts to today: kept until something it reads changes. */
export const readingsOf = (def: MetricDef): readonly Reading[] => keptOf(def).readings;

/** The kept reading of `day`, found by its day (never by its place alone); null outside them or before they exist. */
function keptAt(kept: readonly Reading[], day: Day): Reading | null {
  const first = kept[0];
  if (!first) return null;
  const r = kept[daysFrom(first.day, day)];
  return r?.day === day ? r : null;
}

/**
 * A metric's readings from `from` to `to`, one per day: the kept ones where they reach, read afresh before the start
 * or after today. With `keep` false and nothing kept yet, the days are read without keeping five years for a week.
 */
export function readingsIn(def: MetricDef, from: Day, to: Day, keep = true): Reading[] {
  if (from > to) return [];
  const now = today();
  const log = metricLog(def.metric.id);
  const kept = keep || KEPT.has(def.metric.id) ? readingsOf(def) : [];
  const first = kept[0]?.day;
  const last = kept.at(-1)?.day;
  if (first === undefined || last === undefined || to < first || from > last) return readDays(def, from, to, log, now);
  const out = from < first ? readDays(def, from, addDays(first, -1), log, now) : [];
  const a = keptAt(kept, from < first ? first : from);
  const b = keptAt(kept, to > last ? last : to);
  if (!a || !b) return readDays(def, from, to, log, now); // never: the kept readings run day by day
  out.push(...kept.slice(daysFrom(first, a.day), daysFrom(first, b.day) + 1));
  if (to > last) out.push(...readDays(def, addDays(last, 1), to, log, now));
  return out;
}

/** What a metric says on one day, the open one on the Log included: the kept reading when there is one. */
export function readingOn(def: MetricDef, day: Day): Reading {
  const kept = KEPT.has(def.metric.id) ? keptAt(readingsOf(def), day) : null;
  return kept ?? readDays(def, day, day, metricLog(def.metric.id), today())[0]!;
}

/**
 * A metric's goal judged over its kept readings: worked out once, so every card and row that needs it reads the same
 * results (judging all 23 demo metrics on five years takes about 0.3 s).
 */
export function judgedOf(def: MetricDef): Judgements {
  const kept = keptOf(def);
  if (!kept.judged) {
    const now = today();
    const results = judgeGoal(def, kept.readings, now, WEEK_START);
    const quits = def.goals.some((g) => g.deleted_at === null && g.direction === 'none');
    kept.judged = {
      results,
      streaks: streaksOf(results),
      slips: quits ? judgeSlips(def, kept.readings, now) : null,
    };
  }
  return kept.judged;
}

/** TEMPORARY (5.2c → 5.2d): the old views' config and days, made from the model by bridge.ts. */
function bridge() {
  if (!DEFS) return;
  const now = today();
  setConfig(configOf(DEFS, now, dataStartDay()));
  setEntries(entriesOf(DEFS, [...LOG.values()], now));
}

export function setConfig(c: Config) {
  CONFIG = c;
  GROUPS = buildGroups(c);
  CAT_OF = new Map(GROUPS.flatMap((g) => g.metrics.map((m) => [m.key, g.cat] as const)));
  changed();
}
/** The day calendar weeks start on (the weekStart setting): records' weeks, This/Last week, week bars, weekday order. */
export const weekStart = (): WeekStart => WEEK_START;
/** Set it from the setting's value; everything that counts weeks redraws. */
export function setWeekStart(value: string | null) {
  WEEK_START = asWeekStart(value);
  for (const kept of KEPT.values()) delete kept.judged; // weeks are judged anew; the readings stay
  changed();
}
/** Replace every logged day, as loaded from the repository. */
export function setEntries(list: Entry[]) {
  entries = {};
  for (const e of list) entries[e.day] = e;
  indexFirstLogged();
  changed();
}
/** One day as just saved. */
export function putEntry(e: Entry) {
  entries = { ...entries, [e.day]: e };
  indexFirstLogged();
  changed();
}
/** A day just deleted. */
export function removeEntry(day: string) {
  const rest = { ...entries };
  delete rest[day];
  entries = rest;
  indexFirstLogged();
  changed();
}
export function setEvents(list: TimelineEvent[]) {
  events = list;
  changed();
}
export function setSkipped(list: Skip[]) {
  const next = new Set(list.map((s) => s.day + '|' + s.metric));
  // Only the metrics whose skips changed read again.
  for (const key of new Set([...skipped, ...next])) {
    if (skipped.has(key) === next.has(key)) continue;
    const [day, id] = key.split('|') as [Day, string];
    const byDay = entryOf(id);
    const entry = { ...byDay.get(day) };
    if (next.has(key)) entry.skipped = true;
    else delete entry.skipped;
    if (entry.value || entry.taps || entry.skipped) byDay.set(day, entry);
    else byDay.delete(day);
    KEPT.delete(id);
  }
  skipped = next;
  changed();
}

// ------------------------------------------------------------ the repository
let repo: Repository | null = null;

/** Set once at start (main.tsx): every view saves through it. */
export function setRepository(r: Repository) {
  repo = r;
}
export function repository(): Repository {
  if (!repo) throw new Error('the repository is not set up yet');
  return repo;
}

/** Load every logged day again (Stats and Records read saved data). */
export async function reloadLog() {
  setLog(await repository().getLog());
}

export const isMetric = (key: string) => config().metrics.some((m) => m.key === key);

/** The day you are logging. Before the day start (the dayStartsAtHour setting) it still counts as yesterday. */
export function today(): string {
  const hour = DEFS ? DEFS.settings.dayStartsAtHour : config().dayStartsAtHour;
  return dayOf(new Date(), typeof hour === 'number' ? hour : 0);
}

// ------------------------------------------------------------ the metrics, grouped
/** A category of the model as the page draws it. */
const categoryOf = (key: string, label: string, i: number): CategoryWithSlot => ({ key, label, slot: (i % 5) + 1 });

/** The metrics the Log shows, grouped by category in its order; unknown or missing ones land in "Other". */
export function groupedDefs(): { cat: CategoryWithSlot; metrics: MetricDef[] }[] {
  if (!DEFS) return [];
  const groups = DEFS.categories.map((c, i) => ({
    id: c.id,
    cat: categoryOf(categoryKey(c), c.name || categoryKey(c), i),
    metrics: [] as MetricDef[],
  }));
  const other = { id: '', cat: OTHER, metrics: [] as MetricDef[] };
  for (const def of DEFS.metrics) (groups.find((g) => g.id === def.metric.category_id) ?? other).metrics.push(def);
  return [...groups, other].filter((g) => g.metrics.length).map(({ cat, metrics }) => ({ cat, metrics }));
}

// ------------------------------------------------------------ categories
// Built once per config instead of on every lookup: catOf() runs for every metric on every render.
let GROUPS: { cat: CategoryWithSlot; metrics: Metric[] }[] = [];
let CAT_OF = new Map<string, CategoryWithSlot>();
// Its name is read each time, so it follows the page's language.
const OTHER: CategoryWithSlot = {
  key: 'other',
  slot: 0,
  get label() {
    return t('common.other');
  },
};

/** Metrics grouped by config.categories, in that order. Unknown or missing categories land in "Other". */
function buildGroups(c: Config) {
  const groups = (c.categories || []).map((cat, i) => ({
    cat: { slot: (i % 5) + 1, ...cat },
    metrics: [] as Metric[],
  }));
  const byKey = new Map(groups.map((g) => [g.cat.key, g]));
  const other = { cat: OTHER, metrics: [] as Metric[] };
  for (const m of c.metrics) (byKey.get(m.category ?? '') || other).metrics.push(m);
  return groups.concat(other).filter((g) => g.metrics.length);
}
export const groupedMetrics = () => GROUPS;

const catColor = (c: CategoryWithSlot) => (c.slot ? 'var(--cat-' + c.slot + ')' : 'var(--muted)');
/** A category's colour as a React style: { '--cat': … }. */
export const catVars = (c: CategoryWithSlot) => ({ '--cat': catColor(c) });
/** The category a metric belongs to (with its colour slot). */
export const catOf = (m: Metric) => CAT_OF.get(m.key) || OTHER;
export const colorOf = (m: Metric) => catColor(catOf(m));

export const nameOf = (m: Pick<Metric, 'short' | 'label'>) => m.short || m.label;

/** Remember the first day each metric was recorded. Metrics added later start there, not at startDate. */
function indexFirstLogged() {
  firstLogged = {};
  for (const [day, e] of Object.entries(entries)) {
    for (const [key, v] of Object.entries(e.values || {})) {
      const first = firstLogged[key];
      if (isSet(v) && (!first || day < first)) firstLogged[key] = day;
    }
  }
}

/** Where a chart of these metrics should start: the first entry of the earliest one, never before `from`. */
export function dataStart(metrics: Metric[], from: string): string | null {
  let first: string | null = null;
  for (const m of metrics) {
    const f = firstLogged[m.key];
    if (f && (first === null || f < first)) first = f;
  }
  return first === null ? null : first > from ? first : from;
}

// ------------------------------------------------------------ values
export const valueOf = (day: string, key: string): Value | undefined => entries[day]?.values?.[key];

/** A level (None / Low / …) as a number. A yes/no stored before the metric became a level reads as the server
    converts it on its next start: no is 0, yes is "fromYes". */
export const levelOf = (m: Metric, v: number | boolean): number =>
  v === true ? (m.fromYes != null ? m.fromYes : 1) : v === false ? 0 : v;

/** A metric's value as a number: yes/no becomes 1/0, a level its number, not logged stays undefined. */
export function numOf(day: string, m: Metric): number | undefined {
  const v = valueOf(day, m.key);
  if (m.type === 'bool') return v === true ? 1 : v === false ? 0 : undefined;
  if (m.type === 'level') return isSet(v) ? levelOf(m, v) : undefined;
  return isSet(v) ? (v as number) : undefined; // the server only stores numbers for these types
}

/** Whether a value counts as a "yes" day: a yes/no answered yes, or any level above the first (None). */
export const isYes = (m: Metric, v: Value | undefined) =>
  m.type === 'level' ? isSet(v) && levelOf(m, v) > 0 : v === true;

/** "Moderate" for a level metric's value. */
export const levelName = (m: Metric, v: number | boolean) => (m.levels || [])[levelOf(m, v)] || String(v);

/** How many days had each level above None: "1 low · 2 moderate · 0 high". */
export function levelBreakdown(m: Metric, vals: Value[]) {
  const names = (m.levels || []).slice(1);
  return names
    .map((n, i) => vals.filter((v) => isSet(v) && levelOf(m, v) === i + 1).length + ' ' + n.toLowerCase())
    .join(' · ');
}

export const isSkipped = (day: string, m: Metric) => skipped.has(day + '|' + m.key);
