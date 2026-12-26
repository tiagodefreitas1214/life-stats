// The one check of a metric's definition (the spec's "Checks before saving"): what the import, checkModel, the editor
// and later sync refuse. Each problem names the field that failed and says why, in words a user can act on; the
// table and row say where it is stored. A second active metric with the same name is only a warning. The reasons are
// English only, like the repository's other messages; each problem's code is the key of its words on the page
// (locales/*.json), with the values they fill in, so the editor says the same problem in the page's language.
import type { MetricGoalRow, MetricLevelRow, MetricRow, MetricVersionRow, TableName } from '../model/types';
import type { MetricDef } from './defs';

/** What a problem's words fill in: numbers, days ('YYYY-MM-DD') and names. */
export type IssueValues = Record<string, string | number>;

export interface Issue {
  /** The field that failed, as its row names it: 'name', 'unit', 'levels', 'target', 'which_days'… */
  field: string;
  /** The key of its words on the page ('issue.unitLength'). */
  code: string;
  values?: IssueValues;
  reason: string;
  /** Where it is stored: the row to point at. */
  table: TableName;
  id: string;
}

/** The most metrics that can be active or paused at once; archived and deleted ones don't count. */
export const MAX_METRICS = 200;

export const MAX_NAME = 60;
export const MAX_UNIT = 12;
export const MAX_DECIMALS = 3;
export const LEVELS = { min: 2, max: 10 };

const byStart = <T extends { valid_from: string }>(a: T, b: T) => (a.valid_from < b.valid_from ? -1 : 1);
const isWhole = (n: unknown) => typeof n === 'number' && Number.isInteger(n);
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A problem's own part: where it is, what it says, and the key and values of its words on the page. */
type Said = Omit<Issue, 'table' | 'id'>;
const said = (field: string, code: string, reason: string, values?: IssueValues): Said =>
  values ? { field, code, values, reason } : { field, code, reason };

/** How an icon's or a colour's name is spelled: "moon", "gamepad-2", "blue" (icons/icons.ts, colors.ts). */
/** An icon's or a colour's stored name: lower-case letters, digits and dashes, as the page knows them or a later one. */
export const tokenName = (name: string): boolean => name.length <= 40 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);

/** Every problem with one metric's definition: its row, its live versions, levels and goals. Empty when it is fine. */
export function validateMetric(def: MetricDef): Issue[] {
  const out: Issue[] = [];
  const m = def.metric;
  const onMetric = (s: Said) => out.push({ ...s, table: 'metrics', id: m.id });
  const name = m.name ?? '';
  if (name.trim() === '' || name.length > MAX_NAME) {
    onMetric(
      said('name', 'issue.nameLength', `must be 1 to ${MAX_NAME} characters, not only spaces`, { max: MAX_NAME }),
    );
  }
  // Only the spelling of an icon's or a colour's name: one this version doesn't offer (from a later version) shows no
  // icon, or the category's colour, and is never refused.
  if (m.icon !== null && !tokenName(m.icon)) {
    onMetric(said('icon', 'issue.iconFormat', 'an icon is named in lower-case letters, digits and dashes'));
  }
  if (m.color !== null && !tokenName(m.color)) {
    onMetric(said('color', 'issue.colorFormat', 'a colour is named in lower-case letters, digits and dashes'));
  }
  // A name or a description follows a template's words only on a metric made from one (step 5.13a).
  if ((m.name_from_template || m.hint_from_template) && !m.template_key) {
    onMetric(said('name', 'issue.templateKey', 'it follows a template’s words but came from no template'));
  }
  const versions = def.versions.filter((v) => v.deleted_at === null).sort(byStart);
  if (m.summary !== null && !versions.some((v) => v.type === 'number')) {
    onMetric(said('summary', 'issue.summaryNotAmount', 'only an amount is summed or averaged'));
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
  if (!twin) return [];
  const s = said('name', 'issue.sameName', `another active metric is called "${twin.name}"`, { name: twin.name });
  return [{ ...s, table: 'metrics', id: m.id }];
}

/** The limit of MAX_METRICS active or paused metrics: the first one past it, in their order, is the problem. */
export function limitIssue(metrics: readonly MetricRow[]): Issue | null {
  const counted = metrics
    .filter((m) => m.deleted_at === null && m.state !== 'archived')
    .sort((a, b) => a.position - b.position);
  const over = counted[MAX_METRICS];
  if (!over) return null;
  const reason = `at most ${MAX_METRICS} metrics can be active or paused at once; archive one to add another`;
  return { ...said('state', 'issue.limit', reason, { max: MAX_METRICS }), table: 'metrics', id: over.id };
}

// ------------------------------------------------------------ a version

/** One live version's own fields, by its type, and what an optional one shows on a day with nothing logged. */
function versionIssues(v: MetricVersionRow): Issue[] {
  const out: Issue[] = [];
  const add = (s: Said) => out.push({ ...s, table: 'metric_versions', id: v.id });
  if (v.type === 'number') {
    if (v.unit !== null && v.unit.length > MAX_UNIT) {
      add(said('unit', 'issue.unitLength', `must be at most ${MAX_UNIT} characters`, { max: MAX_UNIT }));
    }
    if (v.decimals !== null && (!isWhole(v.decimals) || v.decimals < 0 || v.decimals > MAX_DECIMALS)) {
      add(said('decimals', 'issue.decimals', `must be 0 to ${MAX_DECIMALS}`, { max: MAX_DECIMALS }));
    }
    if (v.input === 'increment' && !(typeof v.increment === 'number' && v.increment > 0)) {
      add(said('increment', 'issue.incrementAboveZero', 'a +1 step must be above 0'));
    }
    if (v.step !== null && !(v.step > 0)) add(said('step', 'issue.stepAboveZero', 'must be above 0'));
    if (v.min !== null && v.max !== null && !(v.min < v.max)) {
      add(said('min', 'issue.limitsOrder', 'the lower limit must be below the upper one'));
    }
  } else if (v.type === 'scale') {
    if (v.min === null || v.max === null) {
      add(said('min', 'issue.ratingEnds', 'a rating needs its lowest and its highest'));
    } else if (!(v.min < v.max)) add(said('min', 'issue.ratingOrder', 'the lowest rating must be below the highest'));
    else if (v.step !== null && !(v.step > 0 && fitsRange(v.max - v.min, v.step))) {
      add(said('step', 'issue.ratingStep', 'must be above 0 and fit the range a whole number of times'));
    }
  }
  // A +1 amount keeps the choice it had while typed, as it keeps its step: it has nothing to draw with it.
  if (v.log_control !== null && v.type !== 'number' && v.type !== 'scale') {
    add(said('log_control', 'issue.logControl', 'only a rating or an amount has a choice of how it looks on the Log'));
  }
  if (!v.required) {
    const allowed = WHEN_BLANK[v.type === 'number' && v.input === 'increment' ? 'increment' : v.type];
    if (!allowed.values.includes(v.when_blank)) add(said('when_blank', allowed.code, allowed.reason));
  }
  return out;
}

const fitsRange = (span: number, step: number) => Math.abs(span / step - Math.round(span / step)) < 1e-9;

/**
 * What an optional answer of each kind may show on a day with nothing logged (the spec's "When nothing is logged"), in
 * the order the creator offers it (metrics/blank.ts).
 */
export const WHEN_BLANK: Record<
  'bool' | 'increment' | 'number' | 'scale' | 'level',
  { values: MetricVersionRow['when_blank'][]; code: string; reason: string }
> = {
  bool: {
    values: ['default', 'blank'],
    code: 'issue.whenBlankBool',
    reason: 'an optional yes/no counts as No on a day with nothing logged, or stays blank',
  },
  increment: {
    values: ['default'],
    code: 'issue.whenBlankIncrement',
    reason: 'an optional +1 amount shows 0 on a day with nothing logged',
  },
  number: {
    values: ['blank', 'default', 'last'],
    code: 'issue.whenBlankNumber',
    reason: 'an amount shows its default, a blank or its last value',
  },
  scale: {
    values: ['blank'],
    code: 'issue.whenBlankScale',
    reason: 'an optional rating stays blank: 0 can mean the worst possible day',
  },
  level: {
    values: ['default', 'blank'],
    code: 'issue.whenBlankLevel',
    reason: 'optional levels show the first level, or a blank',
  },
};

// ------------------------------------------------------------ levels

/**
 * Levels in use (not retired, not deleted): 2 to 10, each with a name of its own, and a description when the name has
 * no letter or digit. Scores are unique among every live
 * level, retired ones included, since a level goal and the "none" level are read by score.
 */
/** True when a name has a letter or a digit, in any script: it says something when read aloud. "😀" doesn't. */
export const hasWords = (name: string): boolean => /[\p{L}\p{N}]/u.test(name);

function levelIssues(metricId: string, levels: readonly MetricLevelRow[]): Issue[] {
  const out: Issue[] = [];
  const inUse = levels.filter((l) => l.deleted_at === null && l.retired_from === null);
  if (inUse.length < LEVELS.min || inUse.length > LEVELS.max) {
    const reason = `a levels metric has ${LEVELS.min} to ${LEVELS.max} levels in use, not ${inUse.length}`;
    const values = { min: LEVELS.min, max: LEVELS.max, count: inUse.length };
    out.push({ ...said('levels', 'issue.levelsCount', reason, values), table: 'metrics', id: metricId });
  }
  inUse.forEach((l, i) => {
    const add = (s: Said) => out.push({ ...s, table: 'metric_levels', id: l.id });
    const name = l.name.trim();
    if (name === '') add(said('name', 'issue.levelName', 'a level in use needs a name'));
    else if (inUse.slice(0, i).some((o) => sameName(o.name, l.name))) {
      add(said('name', 'issue.levelTwin', `another level in use is called "${name}"`, { name }));
    }
    // A name that is only an emoji or symbols ("😀") says nothing to a screen reader: the description says it.
    if (name !== '' && !hasWords(name) && !(l.hint ?? '').trim()) {
      add(said('hint', 'issue.levelHint', `"${name}" has no letter or digit, so it needs a description`, { name }));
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
      const s = said('score', 'issue.levelScore', 'another live level of its metric has the same score');
      out.push({ ...s, table: 'metric_levels', id: l.id });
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
    const at = (p: GoalProblem): Issue => ({ ...p, table: 'metric_goals', id: goal.id });
    for (const p of goalShapeProblems(goal)) out.push(at(p));
    const until = goals[i + 1]?.valid_from;
    const first = versions.filter((v) => v.valid_from <= goal.valid_from).at(-1) ?? versions[0];
    const later = versions.filter((v) => v.valid_from > goal.valid_from && (!until || v.valid_from < until));
    for (const version of [first, ...later]) {
      if (!version) continue;
      for (const p of goalFitProblems(goal, version, def.levels)) {
        out.push(at({ ...p, reason: `${p.reason} (version from ${version.valid_from})` }));
      }
    }
  });
  return out;
}

/** A goal's problem before it knows its row: the field, the key of its words, and the reason. */
export type GoalProblem = Said;

/** "a total", "an average". */
const anA = (word: string) => (/^[aeiou]/.test(word) ? 'an ' : 'a ') + word;

/** The most days a period has, for "X days a week or month" (a shorter month then needs all its days). */
const PERIOD_DAYS: Record<string, number> = { week: 7, month: 31 };

/** What is wrong with one goal row's own columns, as the seven kinds of ADR 0015 fill them; empty when nothing. */
export function goalShapeProblems(g: MetricGoalRow): GoalProblem[] {
  const out: GoalProblem[] = [];
  const add = (field: string, code: string, reason: string, values?: IssueValues) =>
    out.push(said(field, code, reason, values));
  const set = (c: keyof MetricGoalRow) => g[c] !== null;
  if (![0, 1].includes(g.strict)) add('strict', 'issue.goalStrictValue', 'is 0 or 1');
  if (g.weekdays !== null && (!isWhole(g.weekdays) || g.weekdays < 1 || g.weekdays > 127)) {
    add('weekdays', 'issue.weekdays', 'needs at least one weekday: 1 to 127 (Monday 1 … Sunday 64)');
  }
  if (g.every_days !== null && (!isWhole(g.every_days) || g.every_days < 2 || g.every_days > 365)) {
    add('every_days', 'issue.everyDays', 'must be a whole number of days from 2 to 365', { min: 2, max: 365 });
  }
  if ([set('weekdays'), set('days_count'), set('every_days')].filter(Boolean).length > 1) {
    add(
      'which_days',
      'issue.whichDays',
      'a goal has one rule for which days: weekdays, a number of days or every N days',
    );
  }
  if (set('days_count') !== set('days_limit')) {
    add('days_count', 'issue.daysPair', 'a number of days and its limit go together');
  }
  if (g.direction === 'none') {
    // None at all: every day, no target of any kind.
    for (const c of ['target', 'target_high', 'ideal', 'weekdays', 'days_count', 'every_days'] as const) {
      if (set(c)) add(c, 'issue.noneHasNo', `a "none at all" goal has no ${c}`);
    }
    if (g.measure !== 'day' || g.period !== 'day') {
      add('period', 'issue.nonePeriod', 'a "none at all" goal is measured each day');
    }
    return out;
  }
  if (g.strict) add('strict', 'issue.goalStrictOnlyNone', 'only a "none at all" goal can be strict');
  if (g.target === null) {
    // A row with no target ends the goal from its day: nothing else in it means anything.
    for (const c of ['target_high', 'ideal', 'weekdays', 'days_count', 'every_days'] as const) {
      if (set(c)) add(c, 'issue.endingHasNo', `a row that ends a goal has no ${c}`);
    }
    return out;
  }
  if (g.direction === 'between') {
    if (g.target_high === null || g.target_high <= g.target) {
      add('target_high', 'issue.betweenOrder', '"between" goes from low to high');
    }
    if (set('ideal')) add('ideal', 'issue.betweenNoIdeal', 'a "between" goal has no ideal');
  } else if (set('target_high'))
    add('target_high', 'issue.highOnlyBetween', 'only a "between" goal has an upper target');
  if (g.measure === 'day') {
    if (set('days_count')) {
      const most = PERIOD_DAYS[g.period];
      if (most === undefined) add('period', 'issue.daysPeriod', 'a number of days is counted per week or month');
      else if (!isWhole(g.days_count) || g.days_count! < 1 || g.days_count! > most) {
        const reason = `must be 1 to ${most} days a ${g.period}: no more days than it has`;
        add('days_count', 'issue.daysCount', reason, { max: most });
      }
      if (g.ideal !== null && (g.days_limit === 'at_least' ? g.ideal <= g.days_count! : g.ideal >= g.days_count!)) {
        add('ideal', 'issue.idealDays', "the ideal number of days is beyond the goal, in the goal's direction");
      }
    } else if (g.period !== 'day') {
      add('period', 'issue.dailyPeriod', 'a daily goal without a number of days is measured each day');
    }
  } else {
    if (g.period === 'day') {
      add('period', 'issue.measurePeriod', `${anA(g.measure)} is measured over a week, a month or a year`);
    }
    if (set('weekdays') || set('days_count') || set('every_days')) {
      add('which_days', 'issue.measureWhichDays', `${anA(g.measure)} has no rule for which days`);
    }
  }
  if (
    g.ideal !== null &&
    !set('days_count') &&
    (g.direction === 'at_least' ? g.ideal <= g.target : g.ideal >= g.target)
  ) {
    add('ideal', 'issue.idealBeyond', "the ideal is beyond the target, in the goal's direction");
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
  const add = (field: string, code: string, reason: string, values?: IssueValues) =>
    out.push(said(field, code, reason, values));
  const kind = g.direction === 'none' ? 'none' : g.measure;
  if (v.type === 'bool') {
    if (kind === 'total' || kind === 'average' || g.direction === 'between' || g.direction === 'at_most') {
      add('measure', 'issue.goalBool', 'a yes/no goal counts days with a yes, or is "none at all"');
    } else if (kind === 'day' && g.target !== 1)
      add('target', 'issue.goalBoolTarget', 'a yes/no goal has target 1 (a yes)');
  } else if (v.type === 'scale') {
    if (kind === 'total' || kind === 'none') {
      const reason = `a rating can't have a "${kind === 'none' ? 'none at all' : 'total'}" goal`;
      add('measure', 'issue.goalRating', reason);
    }
  } else if (v.type === 'level') {
    if (kind === 'total' || kind === 'average' || g.direction === 'between') {
      add('measure', 'issue.goalLevels', 'a levels goal is "at most" a level, a number of days, or "none at all"');
    } else if (kind === 'day') {
      if (g.direction === 'at_least' && g.days_count === null) {
        add('days_count', 'issue.goalLevelsAtLeast', 'a levels goal "at least" a level counts days');
      }
      const live = levels.filter((l) => !l.deleted_at);
      if (!live.some((l) => l.score === g.target)) {
        add('target', 'issue.goalLevel', "is not the score of one of the metric's levels");
      }
    }
  }
  if ((v.type === 'scale' || v.type === 'number') && kind !== 'none' && kind !== 'total') {
    for (const [field, n] of [
      ['target', g.target],
      ['target_high', g.target_high],
    ] as const) {
      if (n === null) continue;
      if ((v.min !== null && n < v.min) || (v.max !== null && n > v.max)) {
        const reason = `${n} is outside ${v.min ?? '…'} to ${v.max ?? '…'}`;
        add(
          field,
          v.max === null ? 'issue.goalBelow' : v.min === null ? 'issue.goalAbove' : 'issue.goalOutside',
          reason,
          {
            n,
            min: v.min ?? '',
            max: v.max ?? '',
          },
        );
      }
    }
  }
  return out;
}
