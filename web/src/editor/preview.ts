// What the creator and the editor show of a metric not saved yet, with no DOM: the metric as the planner would create
// or change it (the planner the repository runs, so the two can't disagree: what it refuses are the validator's
// issues), and its line of Stats in words. A metric with nothing logged gets an example line, labelled as one; nothing
// made up is ever stored.
import { DEFS } from '../data';
import { t } from '../i18n';
import { addDays } from '../metrics/calendar';
import { goalOn, levelsOn, noneLevelOn, versionOn, type MetricDef } from '../metrics/defs';
import { goalValue } from '../metrics/goals';
import { readDays, type DayLog } from '../metrics/reading';
import type { Issue } from '../metrics/validate';
import type { Day, MetricVersionRow } from '../model/types';
import { MetricRefused, planCreate, planEdit, type PlanContext } from '../repository/edit';
import { localStamp } from '../repository/rules';
import type { EditChoices, EditContext, MetricDraft } from '../repository/types';
import { goalText, goalWords, shownOf } from '../stats';
import { fmt, numText } from '../util';

/**
 * A draft as it would be saved: the metric, or the issues that refuse it; and the warnings either way. `changed` is
 * false for an edit that changes nothing, which writes nothing.
 */
export interface Preview {
  def: MetricDef | null;
  issues: Issue[];
  warnings: Issue[];
  changed: boolean;
}

/** Every metric the store holds, deleted ones too: a deleted one keeps its chains, and its name. */
const allDefs = () => [...(DEFS?.metrics ?? []), ...(DEFS?.deleted.map((d) => d.def) ?? [])];

/** What the planner needs, as on `today`, among the metrics the store holds. */
export function contextOf(today: Day, context: EditContext): PlanContext {
  return {
    today,
    now: localStamp(),
    profileId: '',
    deviceId: '',
    metrics: allDefs().map((d) => d.metric),
    chains: allDefs().flatMap((d) => d.chains.filter((c) => c.deleted_at === null)),
    ...context,
  };
}

/** The planner's answer as a preview: what it refuses is the validator's issues, said at their fields. */
function run(plan: () => ReturnType<typeof planCreate>): Preview {
  try {
    const p = plan();
    return { def: p.next, issues: [], warnings: p.warnings, changed: p.writes.length > 0 };
  } catch (e) {
    if (e instanceof MetricRefused) return { def: null, issues: e.issues, warnings: [], changed: true };
    throw e;
  }
}

/** A new metric through the planner, as on `today`. */
export function previewOf(draft: MetricDraft, today: Day): Preview {
  return run(() => planCreate(draft, contextOf(today, { history: [], hasValues: false })));
}

/** An edit of `def` through the planner, with its history rows and whether anything is logged. */
export function previewEdit(
  def: MetricDef,
  draft: MetricDraft,
  choices: EditChoices,
  context: EditContext,
  today: Day,
): Preview {
  return run(() => planEdit(def, draft, choices, contextOf(today, context)));
}

// ------------------------------------------------------------ made-up numbers, for examples

/**
 * A number to show an example with, in the answer's own terms: 70% up a rating, the middle of an amount's limits,
 * three +1 steps, or 20 of a unit with no upper limit.
 */
export function sampleOf(v: MetricVersionRow): number {
  if (v.type === 'scale') {
    const lo = v.min ?? 0;
    const hi = v.max ?? 10;
    const step = v.step || 1;
    return Math.round((lo + Math.round(((hi - lo) * 0.7) / step) * step) * 1e6) / 1e6;
  }
  if (v.type !== 'number') return 1;
  if (v.input === 'increment' && v.increment) return 3 * v.increment;
  const lo = v.min ?? 0;
  const n = v.max !== null ? (lo + v.max) / 2 : lo > 0 ? lo * 1.5 : 20;
  const k = 10 ** (v.decimals ?? 0);
  return Math.round(n * k) / k;
}

/** The goal in force on `day`, its words alone ("at least 20 min a day"); null when there is none. */
export function goalSaid(def: MetricDef, day: Day): string | null {
  const shown = shownOf(def, day);
  const goal = goalOn(def, day);
  return shown && goal ? goalWords(shown, goal, versionOn(def, day) ?? shown.version, day) : null;
}

/** The goal in force on `day` in words ("Goal: at least 20 min a day"), or "No goal set". */
export function goalLine(def: MetricDef, day: Day): string {
  const shown = shownOf(def, day);
  const goal = goalOn(def, day);
  if (!shown || !goal) return t('goal.none');
  // A goal's numbers are on the version in force on the day it judges.
  return goalText(shown, goal, versionOn(def, day) ?? shown.version, day);
}

// ------------------------------------------------------------ the line of Stats

/** How many days the preview's Stats line looks back over, today included. */
export const PREVIEW_DAYS = 30;

/**
 * The preview's line of Stats in words, over the last 30 days: "average 7.2 h a day", "done on 12 of 30 days". With
 * nothing counted, an example of the same line, said to be one.
 */
export function statsLine(def: MetricDef, log: ReadonlyMap<Day, DayLog>, today: Day): string {
  const v = versionOn(def, today);
  if (!v) return '';
  const readings = readDays(def, addDays(today, 1 - PREVIEW_DAYS), today, log, today);
  const values = readings
    .map((r) => ({ day: r.day, value: goalValue(r, v) }))
    .filter((x): x is { day: Day; value: number } => x.value !== null);
  if (!values.length) return t('editor.stats.example', { text: lineOf(def, v, today, null) });
  return t('editor.stats.last', { count: PREVIEW_DAYS, text: lineOf(def, v, today, values) });
}

/** The line itself, on the values counted (null: on made-up ones). */
function lineOf(def: MetricDef, v: MetricVersionRow, today: Day, values: { day: Day; value: number }[] | null): string {
  if (v.type === 'bool') {
    const count = values?.length ?? PREVIEW_DAYS;
    const done = values ? values.filter((x) => x.value === 1).length : Math.round(PREVIEW_DAYS * 0.6);
    return t('editor.stats.yesDays', { done, count });
  }
  if (v.type === 'level') {
    const none = noneLevelOn(def, today);
    const name = none?.name ?? levelsOn(def, today)[0]?.name ?? '';
    const count = values?.length ?? PREVIEW_DAYS;
    const above = values
      ? values.filter((x) => x.value > (noneLevelOn(def, x.day)?.score ?? -Infinity)).length
      : Math.round(PREVIEW_DAYS * 0.4);
    return t('editor.stats.aboveDays', { done: above, count, level: name });
  }
  const list = values?.map((x) => x.value) ?? [sampleOf(v)];
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  if (v.type === 'scale') return t('editor.stats.rating', { v: fmt(mean), max: fmt(v.max ?? 0) });
  if (def.metric.summary === 'total') return t('editor.stats.total', { v: numText(v, mean * 7) });
  return t('editor.stats.average', { v: numText(v, mean) });
}
