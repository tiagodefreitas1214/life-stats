// The one check of a metric's definition (the spec's "Checks before saving"): what the import, checkModel and later
// the editor and sync refuse. Each problem names the field that failed and says why, in words a user can act on; the
// table and row say where it is stored. A second active metric with the same name is only a warning. English only,
// like the repository's other messages.
import type { MetricGoalRow, MetricLevelRow, MetricRow, MetricVersionRow, TableName } from '../model/types';
import type { MetricDef } from './defs';

export interface Issue {
  /** The field that failed, as its row names it: 'name', 'unit', 'levels', 'target', 'which_days'… */
  field: string;
  reason: string;
  /** Where it is stored: the row to point at. */
  table: TableName;
  id: string;
}

/** The most metrics that can be active or paused at once; archived and deleted ones don't count. */
export const MAX_METRICS = 200;

const MAX_NAME = 60;
const MAX_UNIT = 12;
const MAX_DECIMALS = 3;
const LEVELS = { min: 2, max: 10 };

const byStart = <T extends { valid_from: string }>(a: T, b: T) => (a.valid_from < b.valid_from ? -1 : 1);
const isWhole = (n: unknown) => typeof n === 'number' && Number.isInteger(n);
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Every problem with one metric's definition: its row, its live versions, levels and goals. Empty when it is fine. */
export function validateMetric(def: MetricDef): Issue[] {
  const out: Issue[] = [];
  const m = def.metric;
  const onMetric = (field: string, reason: string) => out.push({ field, reason, table: 'metrics', id: m.id });
  const name = m.name ?? '';
  if (name.trim() === '' || name.length > MAX_NAME)
    onMetric('name', `must be 1 to ${MAX_NAME} characters, not only spaces`);
  const versions = def.versions.filter((v) => v.deleted_at === null).sort(byStart);
  if (m.summary !== null && !versions.some((v) => v.type === 'number')) {
    onMetric('summary', 'only an amount is summed or averaged');
  }
  for (const v of versions) out.push(...versionIssues(v));
  const newest = versions.at(-1);
  if (newest?.type === 'level') out.push(...levelIssues(m.id, def.levels));
  else out.push(...scoreIssues(def.levels));
  out.push(...goalIssues(def, versions));
  return out;
}

/** What doesn't refuse a metric but is worth saying: another active metric with the same name. */
export function metricWarnings(def: MetricDef, all: readonly MetricRow[]): Issue[] {
  const m = def.metric;
  const twin = all.find(
    (o) => o.id !== m.id && o.deleted_at === null && o.state === 'active' && sameName(o.name, m.name ?? ''),
  );
  return twin
    ? [{ field: 'name', reason: `another active metric is called "${twin.name}"`, table: 'metrics', id: m.id }]
    : [];
}

/** The limit of MAX_METRICS active or paused metrics: the first one past it, in their order, is the problem. */
export function limitIssue(metrics: readonly MetricRow[]): Issue | null {
  const counted = metrics
    .filter((m) => m.deleted_at === null && m.state !== 'archived')
    .sort((a, b) => a.position - b.position);
  const over = counted[MAX_METRICS];
  if (!over) return null;
  return {
    field: 'state',
    reason: `at most ${MAX_METRICS} metrics can be active or paused at once; archive one to add another`,
    table: 'metrics',
    id: over.id,
  };
}

// ------------------------------------------------------------ a version

/** One live version's own fields, by its type, and what an optional one shows on a day with nothing logged. */
function versionIssues(v: MetricVersionRow): Issue[] {
  const out: Issue[] = [];
  const add = (field: string, reason: string) => out.push({ field, reason, table: 'metric_versions', id: v.id });
  if (v.type === 'number') {
    if (v.unit !== null && v.unit.length > MAX_UNIT) add('unit', `must be at most ${MAX_UNIT} characters`);
    if (v.decimals !== null && (!isWhole(v.decimals) || v.decimals < 0 || v.decimals > MAX_DECIMALS)) {
      add('decimals', `must be 0 to ${MAX_DECIMALS}`);
    }
    if (v.input === 'increment' && !(typeof v.increment === 'number' && v.increment > 0)) {
      add('increment', 'a +1 step must be above 0');
    }
    if (v.step !== null && !(v.step > 0)) add('step', 'must be above 0');
    if (v.min !== null && v.max !== null && !(v.min < v.max)) add('min', 'the lower limit must be below the upper one');
  } else if (v.type === 'scale') {
    if (v.min === null || v.max === null) add('min', 'a rating needs its lowest and its highest');
    else if (!(v.min < v.max)) add('min', 'the lowest rating must be below the highest');
    else if (v.step !== null && !(v.step > 0 && fitsRange(v.max - v.min, v.step))) {
      add('step', 'must be above 0 and fit the range a whole number of times');
    }
  }
  if (!v.required) {
    const allowed = WHEN_BLANK[v.type === 'number' && v.input === 'increment' ? 'increment' : v.type];
    if (!allowed.values.includes(v.when_blank)) add('when_blank', allowed.reason);
  }
  return out;
}

const fitsRange = (span: number, step: number) => Math.abs(span / step - Math.round(span / step)) < 1e-9;

/** What an optional answer of each kind may show on a day with nothing logged (the spec's "When nothing is logged"). */
const WHEN_BLANK: Record<'bool' | 'increment' | 'number' | 'scale' | 'level', { values: string[]; reason: string }> = {
  bool: { values: ['default'], reason: 'an optional yes/no shows No on a day with nothing logged' },
  increment: { values: ['default'], reason: 'an optional +1 amount shows 0 on a day with nothing logged' },
  number: { values: ['default', 'blank', 'last'], reason: 'an amount shows its default, a blank or its last value' },
  scale: { values: ['blank'], reason: 'an optional rating stays blank: 0 can mean the worst possible day' },
  level: { values: ['default', 'blank'], reason: 'optional levels show the first level, or a blank' },
};

// ------------------------------------------------------------ levels

/**
 * Levels in use (not retired, not deleted): 2 to 10, each with a name of its own. Scores are unique among every live
 * level, retired ones included, since a level goal and the "none" level are read by score.
 */
function levelIssues(metricId: string, levels: readonly MetricLevelRow[]): Issue[] {
  const out: Issue[] = [];
  const inUse = levels.filter((l) => l.deleted_at === null && l.retired_from === null);
  if (inUse.length < LEVELS.min || inUse.length > LEVELS.max) {
    out.push({
      field: 'levels',
      reason: `a levels metric has ${LEVELS.min} to ${LEVELS.max} levels in use, not ${inUse.length}`,
      table: 'metrics',
      id: metricId,
    });
  }
  inUse.forEach((l, i) => {
    const add = (reason: string) => out.push({ field: 'name', reason, table: 'metric_levels', id: l.id });
    if (l.name.trim() === '') add('a level in use needs a name');
    else if (inUse.slice(0, i).some((o) => sameName(o.name, l.name))) {
      add(`another level in use is called "${l.name.trim()}"`);
    }
  });
  out.push(...scoreIssues(levels));
  return out;
}

function scoreIssues(levels: readonly MetricLevelRow[]): Issue[] {
  const out: Issue[] = [];
  const seen = new Set<number>();
  for (const l of levels.filter((x) => x.deleted_at === null)) {
    if (seen.has(l.score)) {
      const reason = 'another live level of its metric has the same score';
      out.push({ field: 'score', reason, table: 'metric_levels', id: l.id });
    }
    seen.add(l.score);
  }
  return out;
}

// ------------------------------------------------------------ goals

/**
 * Each live goal's own fields fit its kind, and it fits every version in force while it is: the one on its first day,
 * and any that starts before the next goal row. A goal belongs to the measurement it was made for.
 */
function goalIssues(def: MetricDef, versions: readonly MetricVersionRow[]): Issue[] {
  const out: Issue[] = [];
  const goals = def.goals.filter((g) => g.deleted_at === null).sort(byStart);
  goals.forEach((goal, i) => {
    const at = (field: string, reason: string): Issue => ({ field, reason, table: 'metric_goals', id: goal.id });
    for (const p of goalShapeProblems(goal)) out.push(at(p.field, p.reason));
    const until = goals[i + 1]?.valid_from;
    const first = versions.filter((v) => v.valid_from <= goal.valid_from).at(-1) ?? versions[0];
    const later = versions.filter((v) => v.valid_from > goal.valid_from && (!until || v.valid_from < until));
    for (const version of [first, ...later]) {
      if (!version) continue;
      for (const p of goalFitProblems(goal, version, def.levels)) {
        out.push(at(p.field, `${p.reason} (version from ${version.valid_from})`));
      }
    }
  });
  return out;
}

/** A goal's problem before it knows its row: the field and the reason. */
export interface GoalProblem {
  field: string;
  reason: string;
}

/** "a total", "an average". */
const anA = (word: string) => (/^[aeiou]/.test(word) ? 'an ' : 'a ') + word;

/** The most days a period has, for "X days a week or month" (a shorter month then needs all its days). */
const PERIOD_DAYS: Record<string, number> = { week: 7, month: 31 };

/** What is wrong with one goal row's own columns, as the seven kinds of ADR 0015 fill them; empty when nothing. */
export function goalShapeProblems(g: MetricGoalRow): GoalProblem[] {
  const out: GoalProblem[] = [];
  const add = (field: string, reason: string) => out.push({ field, reason });
  const set = (c: keyof MetricGoalRow) => g[c] !== null;
  if (![0, 1].includes(g.strict)) add('strict', 'is 0 or 1');
  if (g.weekdays !== null && (!isWhole(g.weekdays) || g.weekdays < 1 || g.weekdays > 127)) {
    add('weekdays', 'needs at least one weekday: 1 to 127 (Monday 1 … Sunday 64)');
  }
  if (g.every_days !== null && (!isWhole(g.every_days) || g.every_days < 2 || g.every_days > 365)) {
    add('every_days', 'must be a whole number of days from 2 to 365');
  }
  if ([set('weekdays'), set('days_count'), set('every_days')].filter(Boolean).length > 1) {
    add('which_days', 'a goal has one rule for which days: weekdays, a number of days or every N days');
  }
  if (set('days_count') !== set('days_limit')) add('days_count', 'a number of days and its limit go together');
  if (g.direction === 'none') {
    // None at all: every day, no target of any kind.
    for (const c of ['target', 'target_high', 'ideal', 'weekdays', 'days_count', 'every_days'] as const) {
      if (set(c)) add(c, `a "none at all" goal has no ${c}`);
    }
    if (g.measure !== 'day' || g.period !== 'day') add('period', 'a "none at all" goal is measured each day');
    return out;
  }
  if (g.strict) add('strict', 'only a "none at all" goal can be strict');
  if (g.target === null) {
    // A row with no target ends the goal from its day: nothing else in it means anything.
    for (const c of ['target_high', 'ideal', 'weekdays', 'days_count', 'every_days'] as const) {
      if (set(c)) add(c, `a row that ends a goal has no ${c}`);
    }
    return out;
  }
  if (g.direction === 'between') {
    if (g.target_high === null || g.target_high <= g.target) add('target_high', '"between" goes from low to high');
    if (set('ideal')) add('ideal', 'a "between" goal has no ideal');
  } else if (set('target_high')) add('target_high', 'only a "between" goal has an upper target');
  if (g.measure === 'day') {
    if (set('days_count')) {
      if (!(g.period in PERIOD_DAYS)) add('period', 'a number of days is counted per week or month');
      else if (!isWhole(g.days_count) || g.days_count! < 1 || g.days_count! > PERIOD_DAYS[g.period]!) {
        add('days_count', `must be 1 to ${PERIOD_DAYS[g.period]} days a ${g.period}: no more days than it has`);
      }
      if (g.ideal !== null && (g.days_limit === 'at_least' ? g.ideal <= g.days_count! : g.ideal >= g.days_count!)) {
        add('ideal', "the ideal number of days is beyond the goal, in the goal's direction");
      }
    } else if (g.period !== 'day') add('period', 'a daily goal without a number of days is measured each day');
  } else {
    if (g.period === 'day') add('period', `${anA(g.measure)} is measured over a week, a month or a year`);
    if (set('weekdays') || set('days_count') || set('every_days')) {
      add('which_days', `${anA(g.measure)} has no rule for which days`);
    }
  }
  if (
    g.ideal !== null &&
    !set('days_count') &&
    (g.direction === 'at_least' ? g.ideal <= g.target : g.ideal >= g.target)
  ) {
    add('ideal', "the ideal is beyond the target, in the goal's direction");
  }
  return out;
}

/**
 * What is wrong with a goal on a version of its metric (ADR 0015's goals table: which kinds each answer allows, and
 * a target inside a rating's range or an amount's limits).
 */
export function goalFitProblems(
  g: MetricGoalRow,
  v: MetricVersionRow,
  levels: readonly MetricLevelRow[],
): GoalProblem[] {
  if (g.direction !== 'none' && g.target === null) return [];
  const out: GoalProblem[] = [];
  const add = (field: string, reason: string) => out.push({ field, reason });
  const kind = g.direction === 'none' ? 'none' : g.measure;
  if (v.type === 'bool') {
    if (kind === 'total' || kind === 'average' || g.direction === 'between' || g.direction === 'at_most') {
      add('measure', 'a yes/no goal counts days with a yes, or is "none at all"');
    } else if (kind === 'day' && g.target !== 1) add('target', 'a yes/no goal has target 1 (a yes)');
  } else if (v.type === 'scale') {
    if (kind === 'total' || kind === 'none')
      add('measure', `a rating can't have a "${kind === 'none' ? 'none at all' : 'total'}" goal`);
  } else if (v.type === 'level') {
    if (kind === 'total' || kind === 'average' || g.direction === 'between') {
      add('measure', 'a levels goal is "at most" a level, a number of days, or "none at all"');
    } else if (kind === 'day') {
      if (g.direction === 'at_least' && g.days_count === null)
        add('days_count', 'a levels goal "at least" a level counts days');
      const live = levels.filter((l) => !l.deleted_at);
      if (!live.some((l) => l.score === g.target)) add('target', "is not the score of one of the metric's levels");
    }
  }
  if ((v.type === 'scale' || v.type === 'number') && kind !== 'none' && kind !== 'total') {
    for (const [field, n] of [
      ['target', g.target],
      ['target_high', g.target_high],
    ] as const) {
      if (n === null) continue;
      if ((v.min !== null && n < v.min) || (v.max !== null && n > v.max)) {
        add(field, `${n} is outside ${v.min ?? '…'} to ${v.max ?? '…'}`);
      }
    }
  }
  return out;
}
