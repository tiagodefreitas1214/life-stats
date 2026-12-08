/* The loaded data every view shares (config, logged days, timeline events, skipped values, the day weeks start on),
   the lookups on it, and the repository the views save through. Changes go through the setters, which tell subscribers: the React views of plan
   step 3.5 on read the store with useSyncExternalStore(subscribe, storeVersion). */
import { t } from './i18n';
import { asWeekStart, isSet, type WeekStart } from './util';
import type { Category, Config, Metric, Value } from './types';
import type { Entry, Repository, Skip, TimelineEvent } from './repository/types';

export type { Entry, TimelineEvent } from './repository/types';

export interface CategoryWithSlot extends Category {
  /** 1–5: which category colour it uses; 0 for "Other". */
  slot: number;
}

/** The config the page loaded; null until it has (setConfig). */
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

/** The config, once loaded. Everything that needs it runs after main.js has loaded it. */
function config(): Config {
  if (!CONFIG) throw new Error('the config is not loaded yet');
  return CONFIG;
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
  skipped = new Set(list.map((s) => s.day + '|' + s.metric));
  changed();
}

// ------------------------------------------------------------ the repository
let repo: Repository | null = null;

/** Set once at start (main.js): every view saves through it. */
export function setRepository(r: Repository) {
  repo = r;
}
export function repository(): Repository {
  if (!repo) throw new Error('the repository is not set up yet');
  return repo;
}

/** Load every logged day again (Stats and Records read saved data). */
export async function reloadEntries() {
  setEntries(await repository().getDays());
}

export const isMetric = (key: string) => config().metrics.some((m) => m.key === key);

/** The day you are logging. Before `dayStartsAtHour` (default 4 am) it still counts as yesterday. */
export function today(): string {
  const n = new Date();
  if (n.getHours() < (config().dayStartsAtHour || 0)) n.setDate(n.getDate() - 1);
  return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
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
