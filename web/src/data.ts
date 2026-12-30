/* The loaded data every view shares (what describes the metrics, what was logged, timeline events, skipped values,
   the day weeks start on), the lookups on it, and the repository the views save through. Changes go through the
   setters, which tell subscribers: the views read the store with useSyncExternalStore(subscribe, storeVersion),
   through useStore.ts. Each metric's readings (metrics/reading.ts) and its goal judged on them (metrics/goals.ts
   and slips.ts) are worked out when first asked for and kept: a save, a skip or a metric created or changed drops
   only that metric, a new week start only the judgements, a new day or a new start everything. What a year goal says
   (goals/reading.ts) is kept the same way, until that goal changes or a day begins. */
import { COLORS, colorVar, isColor, type ColorName } from './colors';
import { standingOf } from './goals/groups';
import { readYearGoal, type GoalReading } from './goals/reading';
import { language, onLanguageChanged, t } from './i18n';
import { addDays, daysFrom } from './metrics/calendar';
import type { MetricDef } from './metrics/defs';
import { judgeGoal, type Judged } from './metrics/goals';
import { readDays, type DayLog, type Reading } from './metrics/reading';
import { judgeSlips, type Slips } from './metrics/slips';
import { DAY_START, dayOf } from './model/day';
import { OTHER_KEY } from './model/schema';
import type { CategoryRow, Day, Origin } from './model/types';
import type { ListDef } from './repository/lists';
import { ALL_LISTS, categoryKey } from './repository/rules';
import type {
  DeletedMetric,
  Definitions,
  LoggedDay,
  Repository,
  Skip,
  TimelineEvent,
  YearGoal,
  YearGoals,
} from './repository/types';
import { asShown } from './templates/names';
import { isTemplateGroup } from './templates/templates';

/** A category as the page draws it: its key (built-in, or its id), its name, and its colour. */
export interface CategoryWithSlot {
  /** Its row's id; null for an "Other" the definitions don't hold (a test's). */
  id: string | null;
  key: string;
  label: string;
  /** True when the label is the user's own words (data-user-text), false for the page's word ("Other"). */
  own: boolean;
  /** 1–5: which category colour it uses by its place; 0 for "Other". */
  slot: number;
  /** Its own colour (colors.ts), which wins over its place; null when it has none. */
  color: string | null;
}

/** Built-in categories' words, by key: shown while the row has no name of its own. */
const BUILT_IN: Record<string, string> = { [OTHER_KEY]: 'common.other' };

/**
 * A category's name as the page shows it: the user's own words, else its key's words in the page's language ("Other",
 * or a template's group, step 5.13a).
 */
export function categoryLabel(c: Pick<CategoryRow, 'key' | 'name' | 'id'>): string {
  if (c.name.trim()) return c.name;
  const words = c.key
    ? (BUILT_IN[c.key] ?? (isTemplateGroup(c.key) ? 'templates.group.' + c.key : undefined))
    : undefined;
  return words ? t(words) : categoryKey(c as CategoryRow);
}
/** True when the category's name is the user's own words. */
export const ownLabel = (c: Pick<CategoryRow, 'name'>) => c.name.trim() !== '';
/** True for the built-in "Other": never deleted or archived, and the home of a metric with no category. */
export const isOther = (c: Pick<CategoryRow, 'key'>) => c.key === OTHER_KEY;

/**
 * What describes the metrics as the page shows them; null until loaded (setDefinitions). A metric made from a template
 * shows its template's words in the page's language where it still follows them (templates/names.ts): RAW holds the
 * rows as stored, which the editor starts from, and DEFS is drawn from it again when the language changes.
 */
export let DEFS: Definitions | null = null;
let RAW: Definitions | null = null;
/** Every logged day, as stored, by day. */
let LOG = new Map<Day, LoggedDay>();
/** Metric id → what was logged for it, by day, skips included: what its readings are read from. */
let BY_METRIC = new Map<string, Map<Day, DayLog>>();

/** A metric's goal judged over its kept readings, once. */
export interface Judgements {
  /** Each day or period its goals judged, oldest first (judgeGoal): every kind of goal but "none at all". */
  results: readonly Judged[];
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

/** Timeline events, oldest first. */
export let events: TimelineEvent[] = [];
let skipped = new Set<string>(); // 'YYYY-MM-DD|metric' left out of the days to fill in on purpose
let skippedWhole = new Set<Day>(); // whole days skipped (step 5.11b): every metric with nothing logged reads skipped

/** The days on which something was logged that same day: what the logging streak counts (ADR 0021). */
let SAME_DAY: Set<Day> = new Set();
export const sameDayLogs = (): ReadonlySet<Day> => SAME_DAY;
export function setSameDayLogs(days: readonly Day[]) {
  SAME_DAY = new Set(days);
  changed();
}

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

let drawMoving = (draw: () => void) => draw();
/** How a change is drawn that can add rows, take them away or move them: App gives the page's own way (motion.ts). */
export const setDrawMoving = (way: typeof drawMoving) => {
  drawMoving = way;
};
/** The metrics, the categories, the lists or the events changed. */
const rowsChanged = () => drawMoving(changed);

// ------------------------------------------------------------ definitions and the log

/** The definitions as stored, and DEFS from them, in the page's language. */
function setRaw(raw: Definitions) {
  RAW = raw;
  const lng = language();
  DEFS = {
    ...raw,
    metrics: raw.metrics.map((d) => asShown(d, lng)),
    deleted: raw.deleted.map((d) => (asShown(d.def, lng) === d.def ? d : { ...d, def: asShown(d.def, lng) })),
  };
}

let listening = false;
/** A template's words follow the language: every metric reads again in the new one (its levels' names too). */
function listenToLanguage() {
  if (listening) return;
  listening = true;
  onLanguageChanged(() => {
    if (!RAW) return;
    setRaw(RAW);
    regroup();
    forgetAll();
    changed();
  });
}

/**
 * Whose data the page shows (step 5.13b): 'new' draws the welcome screen in place of the tabs, 'demo' a line on every
 * tab saying so. The first metric put in a 'new' one makes it the user's, as the repository did in the same
 * transaction.
 */
let ORIGIN: Origin = 'user';
export const origin = (): Origin => ORIGIN;
export function setOrigin(value: Origin) {
  ORIGIN = value;
  changed();
}

/** What describes the metrics, as loaded. */
export function setDefinitions(defs: Definitions) {
  listenToLanguage();
  setRaw(defs);
  regroup();
  forgetAll();
  rowsChanged();
}

/** A metric as stored, live or deleted, by id: what the editor starts from (a template's words as the row has them). */
export function rawDefOf(id: string): MetricDef | undefined {
  return (
    RAW?.metrics.find((d) => d.metric.id === id) ?? RAW?.deleted.find((d) => d.def.metric.id === id)?.def ?? undefined
  );
}

/** The live categories as just read: no reading changes, only the groups, their names, colours and order. */
export function putCategories(categories: Definitions['categories']) {
  if (!RAW) return;
  setRaw({ ...RAW, categories });
  regroup();
  rowsChanged();
}

/** The tags as just read: the events and the goals that name one are drawn again, and nothing else is worked out. */
export function putTags(tags: Definitions['tags']) {
  if (!RAW) return;
  setRaw({ ...RAW, tags });
  rowsChanged();
}

/** The groups, all and active, and each metric's category, from DEFS. */
function regroup() {
  CAT_BY_ID = DEFS ? categoriesById(DEFS) : new Map();
  OTHER = [...CAT_BY_ID.values()].find((c) => c.key === OTHER_KEY) ?? OTHER_FALLBACK;
  GROUPS = DEFS ? buildGroups(DEFS, CAT_BY_ID) : [];
  ACTIVE = GROUPS.map((g) => ({ cat: g.cat, metrics: g.metrics.filter((d) => !isArchived(d)) })).filter(
    (g) => g.metrics.length,
  );
}

/**
 * One metric as just created, changed, archived, deleted or restored: a live one takes its place among the others
 * (by position), a deleted one goes to the deleted list, and only its readings are read again, unless it moves
 * where the data starts.
 */
export function putMetric(def: MetricDef) {
  if (!RAW) return;
  if (ORIGIN === 'new') ORIGIN = 'user';
  const id = def.metric.id;
  const startBefore = dataStartDay();
  const others = RAW.metrics.filter((d) => d.metric.id !== id);
  const gone = RAW.deleted.filter((d) => d.def.metric.id !== id);
  const at = others.findIndex((d) => d.metric.position > def.metric.position);
  const live = def.metric.deleted_at === null;
  const metrics = !live ? others : at < 0 ? [...others, def] : [...others.slice(0, at), def, ...others.slice(at)];
  const deleted = live ? gone : [{ def, deletedAt: def.metric.deleted_at!, eraseDueAt: null }, ...gone];
  setRaw({ ...RAW, metrics, deleted });
  regroup();
  START = undefined;
  if (dataStartDay() !== startBefore) KEPT.clear();
  else KEPT.delete(def.metric.id);
  rowsChanged();
}

/** A deleted metric as the repository just gave it, with when its erase is due (or none). */
export function putDeleted(gone: DeletedMetric) {
  putMetric(gone.def);
  if (!RAW) return;
  setRaw({ ...RAW, deleted: RAW.deleted.map((d) => (d.def.metric.id === gone.def.metric.id ? gone : d)) });
  changed();
}

/** Replace every logged day, as loaded from the repository. */
export function setLog(days: readonly LoggedDay[]) {
  LOG = new Map(days.map((d) => [d.day, d]));
  BY_METRIC = new Map();
  for (const d of days)
    for (const id of metricsOf(d))
      entryOf(id).set(d.day, skippedOn(d.day, id) ? { ...dayLogOf(d, id), skipped: true } : dayLogOf(d, id));
  for (const key of skipped) {
    const [day, id] = key.split('|') as [Day, string];
    entryOf(id).set(day, { ...entryOf(id).get(day), skipped: true });
  }
  forgetAll();
  changed();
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
  // As the repository keeps it (planSameDay): today counts while something is logged on it, and no other day changes.
  if (day === today()) {
    if (saved) SAME_DAY.add(day);
    else SAME_DAY.delete(day);
  }
  START = undefined;
  if (dataStartDay() !== startBefore) KEPT.clear();
  const touched = new Set([...(before ? metricsOf(before) : []), ...(saved ? metricsOf(saved) : [])]);
  for (const id of touched) {
    const byDay = entryOf(id);
    const next = saved ? dayLogOf(saved, id) : {};
    if (skippedOn(day, id)) next.skipped = true;
    if (before && saved && JSON.stringify(byDay.get(day) ?? {}) === JSON.stringify(next)) continue;
    if (next.value || next.taps || next.skipped) byDay.set(day, next);
    else byDay.delete(day);
    KEPT.delete(id);
  }
  changed();
}

/** What a stored day holds for one metric. */
function dayLogOf(d: LoggedDay, id: string): DayLog {
  const out: DayLog = {};
  if (d.values[id]) out.value = d.values[id];
  if (d.taps[id]) out.taps = d.taps[id];
  return out;
}
const metricsOf = (d: LoggedDay) => new Set([...Object.keys(d.values), ...Object.keys(d.taps)]);
/** A metric's log by day, made with the whole days skipped in it the first time it is asked for. */
function entryOf(id: string): Map<Day, DayLog> {
  let byDay = BY_METRIC.get(id);
  if (!byDay) {
    BY_METRIC.set(id, (byDay = new Map()));
    for (const day of skippedWhole) byDay.set(day, { skipped: true });
  }
  return byDay;
}
/** True when the metric's day is skipped: on its own, or with the whole day. */
const skippedOn = (day: Day, id: string) => skipped.has(day + '|' + id) || skippedWhole.has(day);

/** A logged day as stored, or undefined. */
export const loggedDay = (day: Day): LoggedDay | undefined => LOG.get(day);
/** Every logged day, in no particular order. */
export const loggedDays = (): Day[] => [...LOG.keys()];

/** What was logged for a metric, by day, and its skips: what readDay and readDays read. */
export const metricLog = (id: string): ReadonlyMap<Day, DayLog> => entryOf(id);

/**
 * True when anything at all was logged on `day`: a value or a +1 of any metric (Clarification 10; skips and events
 * don't count). The correlations leave the other days out, and Stats and the days to fill in count them.
 */
export const loggedAtAll = (day: Day): boolean => LOG.has(day);
/** True when a metric has something logged, on any day or before `before`: a value or a +1, not a skip. */
export function everLogged(id: string, before?: Day): boolean {
  for (const [day, { value, taps }] of metricLog(id))
    if ((before === undefined || day < before) && (value || taps?.length)) return true;
  return false;
}
/** True once any metric still here, archived ones too, has something logged: before that there is nothing to show. */
export const loggedYet = (): boolean => !!DEFS?.metrics.some((d) => everLogged(d.metric.id));
/** True when the whole day was skipped (step 5.11b). */
export const isDaySkipped = (day: Day): boolean => skippedWhole.has(day);
/** True when the metric's own skip covers the day (not only the whole day's). */
export const isSkippedAlone = (day: Day, id: string): boolean => skipped.has(day + '|' + id);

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
  kept.judged ??= judgementsOf(def, kept.readings, today());
  return kept.judged;
}

/** A metric's goal judged over readings from its start to today: the store's, or a preview's own. */
export function judgementsOf(def: MetricDef, readings: readonly Reading[], now: Day): Judgements {
  const results = judgeGoal(def, readings, now);
  const quits = def.goals.some((g) => g.deleted_at === null && g.direction === 'none');
  return { results, slips: quits ? judgeSlips(def, readings, now) : null };
}

// ------------------------------------------------------------ the Log's list (step 5.9c)
let LOG_LIST: string = ALL_LISTS;

/** The live lists in their order, each with its metrics in their order. */
export const listsOf = (): ListDef[] => DEFS?.lists ?? [];
/** The list the Log shows, or null for every metric: the setting, unless its list was deleted since. */
export const shownList = (): ListDef | null => listsOf().find((l) => l.list.id === LOG_LIST) ?? null;
/** Show a list on the Log ('all': every metric), from the setting or a chip; the Log redraws. */
export function setLogList(value: string | null | undefined) {
  LOG_LIST = value || ALL_LISTS;
  changed();
}
/** The lists as just read: no reading changes. */
export function putLists(lists: ListDef[]) {
  if (!RAW) return;
  setRaw({ ...RAW, lists });
  rowsChanged();
}

export function setEvents(list: TimelineEvent[]) {
  events = list;
  rowsChanged();
}

// ------------------------------------------------------------ the year goals
let YEAR_GOALS: YearGoals = { goals: [], deleted: [] };
/** What each goal says on a day. A goal that changes is another object, so nothing has to be dropped here. */
const GOAL_SAYS = new WeakMap<YearGoal, { day: Day; reading: GoalReading }>();

/** Every goal, the first made first. */
export const yearGoals = (): readonly YearGoal[] => YEAR_GOALS.goals;
/** The deleted ones that can still be restored, the latest first. */
export const deletedYearGoals = (): YearGoals['deleted'] => YEAR_GOALS.deleted;

/** Every goal as just read: as the page starts, and after what can change many at once (a day, a tag, an event). */
export function setYearGoals(all: YearGoals) {
  YEAR_GOALS = all;
  rowsChanged();
}

/**
 * One goal as just made, changed or restored. What stands around it moves only when it changes of group, and a checklist
 * shows other items.
 */
export function putYearGoal(goal: YearGoal) {
  const { goals, deleted } = YEAR_GOALS;
  const { id } = goal.goal;
  const was = goals.find((g) => g.goal.id === id);
  YEAR_GOALS = {
    goals: was ? goals.map((g) => (g === was ? goal : g)) : [...goals, goal].sort(byMade),
    deleted: deleted.filter((d) => d.goal.goal.id !== id),
  };
  const moves =
    !was || goal.goal.kind === 'checklist' || standingOf(was, today()).group !== standingOf(goal, today()).group;
  if (moves) rowsChanged();
  else changed();
}
const byMade = (a: YearGoal, b: YearGoal) => {
  const [x, y] = [a.goal.created_at + a.goal.id, b.goal.created_at + b.goal.id];
  return x < y ? -1 : x > y ? 1 : 0;
};

/** All that a goal says today, worked out once; or on a made-up day, for one that is only tried. */
export function goalReading(goal: YearGoal, day = today()): GoalReading {
  let kept = GOAL_SAYS.get(goal);
  if (kept?.day !== day) GOAL_SAYS.set(goal, (kept = { day, reading: readYearGoal(goal, day) }));
  return kept!.reading;
}

export function setSkipped(list: Skip[]) {
  const next = new Set(list.filter((s) => s.metric !== null).map((s) => s.day + '|' + s.metric));
  const nextWhole = new Set(list.filter((s) => s.metric === null).map((s) => s.day));
  /** Each metric's day whose skip may have changed. */
  const touched = new Set<string>();
  for (const key of new Set([...skipped, ...next])) if (skipped.has(key) !== next.has(key)) touched.add(key);
  for (const day of new Set([...skippedWhole, ...nextWhole])) {
    if (skippedWhole.has(day) === nextWhole.has(day)) continue;
    for (const id of BY_METRIC.keys()) touched.add(day + '|' + id);
  }
  skipped = next;
  skippedWhole = nextWhole;
  // Only the metrics whose skips changed read again.
  for (const key of touched) {
    const [day, id] = key.split('|') as [Day, string];
    const byDay = entryOf(id);
    const entry = { ...byDay.get(day) };
    if (skippedOn(day, id)) entry.skipped = true;
    else delete entry.skipped;
    if (entry.value || entry.taps || entry.skipped) byDay.set(day, entry);
    else byDay.delete(day);
    KEPT.delete(id);
  }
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

/** True when `id` names a metric in the definitions: what an address may point to. */
export const isMetric = (id: string) => DEFS?.metrics.some((d) => d.metric.id === id) ?? false;

/** The day you are logging. Before the hour the day starts (4:00, or dayStartsAtHour) it still counts as yesterday. */
export function today(): string {
  const hour = DEFS?.settings.dayStartsAtHour;
  return dayOf(new Date(), typeof hour === 'number' ? hour : DAY_START);
}

// ------------------------------------------------------------ the metrics, grouped
// Built once per set of definitions instead of on every lookup: catOf() runs for every metric on every render.
let GROUPS: { cat: CategoryWithSlot; metrics: MetricDef[] }[] = [];
let ACTIVE: { cat: CategoryWithSlot; metrics: MetricDef[] }[] = [];
let CAT_BY_ID = new Map<string, CategoryWithSlot>();
// "Other" when the definitions hold no row for it (a test's). Its name is read each time, so it follows the language.
const OTHER_FALLBACK: CategoryWithSlot = {
  id: null,
  key: OTHER_KEY,
  own: false,
  slot: 0,
  color: null,
  get label() {
    return t('common.other');
  },
};
let OTHER: CategoryWithSlot = OTHER_FALLBACK;

/**
 * Every category by its id, with its colour's place among the categories of the user's own (1 to 5, again from the
 * sixth); "Other" has none. Its label is read each time, so a built-in one follows the page's language.
 */
function categoriesById(defs: Definitions): Map<string, CategoryWithSlot> {
  let place = 0;
  return new Map(
    defs.categories.map((c) => {
      const slot = isOther(c) ? 0 : (place++ % 5) + 1;
      const cat: CategoryWithSlot = {
        id: c.id,
        key: categoryKey(c),
        own: ownLabel(c),
        slot,
        color: c.color,
        get label() {
          return categoryLabel(c);
        },
      };
      return [c.id, cat];
    }),
  );
}

/**
 * The metrics by category, in the categories' order, "Other" where it was put; a metric with no category, or one not
 * among the live categories, lands in "Other".
 */
function buildGroups(defs: Definitions, byId: Map<string, CategoryWithSlot>) {
  const groups = defs.categories.map((c) => ({ id: c.id, cat: byId.get(c.id)!, metrics: [] as MetricDef[] }));
  let other = groups.find((g) => g.cat.key === OTHER_KEY && g.cat.id !== null);
  if (!other) groups.push((other = { id: '', cat: OTHER_FALLBACK, metrics: [] }));
  for (const def of defs.metrics) (groups.find((g) => g.id === def.metric.category_id) ?? other).metrics.push(def);
  return groups.filter((g) => g.metrics.length).map(({ cat, metrics }) => ({ cat, metrics }));
}

/**
 * Every live category in use as the page draws it, "Other" included, in their order: what Settings lists, and screen 4
 * offers. An archived one (step 5.9b) is left out: it is listed apart, with its archived metrics.
 */
export const categoryList = (): CategoryWithSlot[] =>
  DEFS
    ? DEFS.categories
        .filter((c) => c.archived_at === null)
        .map((c) => CAT_BY_ID.get(c.id)!)
        .filter(Boolean)
    : [];
/** The archived categories, in their order. */
export const archivedCategories = (): CategoryRow[] => DEFS?.categories.filter((c) => c.archived_at !== null) ?? [];

/** Every live metric, archived ones too, grouped by category in its order: what Stats, Records and the Timeline list. */
export const groupedDefs = (): { cat: CategoryWithSlot; metrics: MetricDef[] }[] => GROUPS;
/** The metrics still in use, grouped the same way: what the Log asks for. */
export const activeGroups = (): { cat: CategoryWithSlot; metrics: MetricDef[] }[] => ACTIVE;
/** True for an archived metric: kept, shown in Stats, Records and the Timeline, but no longer asked for. */
export const isArchived = (def: MetricDef) => def.metric.state === 'archived';

/**
 * A category's colour: its own, else the colour of its place in the list; "Other" is muted unless given one. A name
 * this version doesn't know (from a later one) counts as none.
 */
const catColor = (c: CategoryWithSlot) =>
  isColor(c.color) ? colorVar(c.color) : c.slot ? 'var(--cat-' + c.slot + ')' : 'var(--quiet)';
/** A category's colour as a React style: { '--cat': … }. */
export const catVars = (c: CategoryWithSlot) => ({ '--cat': catColor(c) });
/**
 * The category a metric belongs to (with its colour slot), by its `category_id`: so a metric not saved yet (the
 * creator's preview) has its category's colour too. An unknown or missing one is "Other".
 */
export const catOf = (def: MetricDef) => CAT_BY_ID.get(def.metric.category_id ?? '') ?? OTHER;
/** The category with this id as the page draws it: "Other" for none, or one not among the live categories. */
export const categoryOfId = (id: string | null): CategoryWithSlot => CAT_BY_ID.get(id ?? '') ?? OTHER;
/**
 * The colour a new category would get first: the first of the set no live category shows, its own or by its place;
 * when every one is shown, the next in turn.
 */
export function nextCategoryColor(): ColorName {
  const shown = new Set(
    [...CAT_BY_ID.values()].map((c) => (isColor(c.color) ? c.color : c.slot ? COLORS[c.slot - 1] : null)),
  );
  return COLORS.find((c) => !shown.has(c)) ?? COLORS[CAT_BY_ID.size % COLORS.length]!;
}
/** The colour by its place a new category would show with no colour of its own, as CSS: it goes before "Other". */
export const nextSlotColor = () =>
  'var(--cat-' + (([...CAT_BY_ID.values()].filter((c) => c.slot).length % 5) + 1) + ')';
/** The colour of the category with this id ("Other" for none or an unknown one), as CSS. */
export const categoryColor = (id: string | null) => catColor(CAT_BY_ID.get(id ?? '') ?? OTHER);
/** A metric's colour: its own, else its category's. */
export const colorOf = (def: MetricDef) =>
  isColor(def.metric.color) ? colorVar(def.metric.color) : catColor(catOf(def));
/** A metric's colour as a React style, for its card's edge and its icon: { '--cat': … }. */
export const metricVars = (def: MetricDef) => ({ '--cat': colorOf(def) });
/** A metric's short name, or its name: what tight places show. */
export const shortName = (def: MetricDef) => def.metric.short_name || def.metric.name;

/**
 * True when a metric's Stats charts mark timeline events: its category is one of the eventMarkersOn setting's
 * (stored as category ids), or, while that was never set, the built-in Mood.
 */
export function marksEvents(def: MetricDef): boolean {
  const ids = DEFS?.settings.eventMarkersOn;
  if (Array.isArray(ids)) return def.metric.category_id !== null && ids.includes(def.metric.category_id);
  return DEFS?.categories.some((c) => c.id === def.metric.category_id && c.key === 'mood') ?? false;
}
