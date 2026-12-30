// @vitest-environment jsdom
// Step 5.3's fuzz test. Random definitions, each one the validator accepts, with stored values that fit and values
// that don't (outside the limits, under another metric's version, a level that isn't there, a number that isn't one,
// +1 taps of either), skips and events; then every view draws them: the Log on many days, Stats in every range with
// every metric charted alone and compared, every card turned and the correlations with pairs opened, the
// Timeline with every month's numbers open, the year goals, each one open and celebrated (made up by the thousand,
// testing/yearGoals.ts), and the days to fill in. Nothing may throw, no card's boundary may show and nothing may be logged
// as an error. The seed is fixed, so a failure comes back on every run: change SEED to look at other definitions.
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { chooseLag, pickPair } from './correlations/selection';
import { CardBoundary } from './components/CardBoundary';
import {
  DEFS,
  metricLog,
  setDefinitions,
  setEvents,
  setLog,
  setRepository,
  setSkipped,
  setYearGoals,
  yearGoals,
} from './data';
import { effectsOf } from './editor/effects';
import { draftOfForm, formOfDraft } from './editor/form';
import { goalLook } from './editor/goalLook';
import { lineText } from './log/line';
import { goalLine, previewEdit, statsLine } from './editor/preview';
import { TryRow } from './editor/TryRow';
import { seeded } from './demo/random';
import { goalsByGroup } from './goals/groups';
import { LogView } from './log/LogView';
import { loadDay, setDayUi } from './log/session';
import { addDays } from './metrics/calendar';
import { versionOn } from './metrics/defs';
import type { LoggedTap, LoggedValue } from './metrics/reading';
import { hasWords, validateMetric } from './metrics/validate';
import { ICONS, isIcon } from './icons/icons';
import { COLORS, isColor } from './colors';
import { DaysToFill } from './missing/DaysToFill';
import { setFillOpen } from './missing/panel';
import { makeRows } from './model/rows';
import type { MetricGoalRow, MetricLevelRow, MetricRow, MetricVersionRow } from './model/types';
import { registerNav } from './nav';
import { Metrics } from './settings/Metrics';
import { definitionsOf } from './repository/definitions';
import { draftOf } from './repository/edit';
import type { LoggedDay, Skip, TimelineEvent } from './repository/types';
import { chartedOver, MainChart } from './stats/MainChart';
import { chooseDates, chooseRange, currentRange, goToRange, startStatsPlace, stepFrom } from './stats/place';
import { StatCards } from './stats/StatCards';
import { StatsView } from './stats/StatsView';
import { fakeToday } from './testing/clock';
import { memoryRepository } from './testing/fixtures';
import { TestMetric } from './testing/metric';
import { templateOf, TEMPLATES } from './templates/templates';
import { NOW } from './testing/model';
import { goalRows, randomYearGoal } from './testing/yearGoals';
import { closeNotice } from './shell/notice';
import { pageGoals, pageParty } from './timeline/goals/desk';
import { GoalReached } from './timeline/goals/GoalReached';
import { openedGoal, startGoal } from './timeline/goals/open';
import { OpenGoal } from './timeline/goals/OpenGoal';
import { startTimeline } from './timeline/side';
import { TimelineView } from './timeline/TimelineView';
import { useStore } from './useStore';

const SEED = 503;
const TODAY = '2026-12-08';
const FIRST = '2026-05-01';
const METRICS = 26;

const r = seeded(SEED);
const chance = (p: number) => r.next() < p;
const int = (lo: number, hi: number) => lo + Math.floor(r.next() * (hi - lo + 1));
const DAYS: string[] = [];
for (let d = FIRST; d <= TODAY; d = addDays(d, 1)) DAYS.push(d);
const make = makeRows('fuzz', NOW);

// ------------------------------------------------------------ definitions

// "Other" between them, renamed, with a colour this version doesn't know; one metric in three lands in it (no category).
const CATEGORIES = [
  make.category({ key: 'body', name: 'Body', color: 'teal' }),
  make.otherCategory({ name: 'Misc', color: 'a-colour-from-a-later-version', position: 0.5 }),
  make.category({ key: 'mood', name: 'Mood', position: 1 }),
  make.category({ name: 'A category name of some length 🌱', position: 2 }),
];
const TAGS = [
  make.tag({ key: 'milestone', name: 'Milestone' }),
  make.tag({ name: 'Doctor 🩺', color: 'a-colour-from-a-later-version', position: 1 }),
];
const NAMES = [
  'Sleep',
  'Água 💧',
  'x'.repeat(58),
  '<b>bold</b>',
  '=SUM(A1)',
  'שינה',
  'Steps',
  '  padded  ',
  'A',
  'Café',
];
const UNITS = [null, 'h', 'L', 'ml', 'kg', 'min', 'steps', 'cups', 'km', '€', 'x'.repeat(13)];

/** Only what is set: a key with undefined would wipe a row's default. */
function defined<T extends object>(p: T): Partial<T> {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** A version of any answer, or (with `like`) one that measures the same way and changes its unit, range or rules. */
function randomVersion(like?: Partial<MetricVersionRow>): Partial<MetricVersionRow> {
  const type = like?.type ?? r.pick(['bool', 'number', 'number', 'scale', 'level'] as const);
  const p: Partial<MetricVersionRow> = {
    type,
    required: chance(0.3) ? 1 : 0,
    when_blank: r.pick(['default', 'blank', 'last'] as const),
  };
  if (type === 'bool') p.yes_label = chance(0.5) ? 'Done' : null;
  if (type === 'number') {
    p.input = chance(0.3) ? 'increment' : 'value';
    if (p.input === 'increment') p.increment = r.pick([1, 0.25, 0.5, 250, 0]);
    p.unit = r.pick(UNITS);
    p.decimals = r.pick([null, 0, 1, 2, 3, 4]);
    p.step = r.pick([null, 0.1, 0.5, 1, 0]);
    p.min = r.pick([null, 0, 30, -5]);
    p.max = r.pick([null, 10, 250, 24, 0]);
    p.time_format = p.unit === 'h' && chance(0.5) ? 'hm' : null;
    p.empty_value = chance(0.3) ? r.pick([0, 5]) : null;
  }
  if (type === 'scale') {
    p.min = r.pick([0, 1, 5]);
    p.max = r.pick([5, 10]);
    p.step = r.pick([null, 0.5, 1, 3]);
    p.min_label = chance(0.5) ? 'Awful' : null;
    p.max_label = chance(0.5) ? 'Great' : null;
    p.empty_value = chance(0.2) ? p.min : null;
  }
  return p;
}

/** Any goal at all: the validator refuses most of them, and that is what it is for. */
function anyGoal(): Partial<MetricGoalRow> {
  const direction = r.pick(['at_least', 'at_most', 'between', 'none'] as const);
  return defined<Partial<MetricGoalRow>>({
    direction,
    measure: r.pick(['day', 'total', 'average'] as const),
    target: direction === 'none' ? undefined : r.pick([0, 1, 7, 20]),
    target_high: direction === 'between' ? r.pick([2, 9]) : undefined,
    period: r.pick(['day', 'week', 'month', 'year'] as const),
    weekdays: chance(0.3) ? r.pick([0, 31, 200]) : undefined,
    every_days: chance(0.2) ? r.pick([1, 3]) : undefined,
  });
}

/** Which days a daily goal asks for: every day, some weekdays, a number of days a period, or every N days. */
function whichDays(atMost = false): Partial<MetricGoalRow> {
  return r.pick<Partial<MetricGoalRow>>([
    {},
    { weekdays: r.pick([1 + 4 + 16, 31, 96]) },
    {
      days_count: int(1, 6),
      days_limit: atMost ? 'at_most' : r.pick(['at_least', 'at_most'] as const),
      period: r.pick(['week', 'month'] as const),
    },
    { every_days: r.pick([2, 3, 7]) },
  ]);
}

/** A goal for the version it starts with: mostly one that fits it, now and then any goal at all. */
function goalFor(m: TestMetric, v: Partial<MetricVersionRow>): Partial<MetricGoalRow> {
  if (chance(0.05)) return anyGoal();
  if (v.type === 'bool')
    return chance(0.25) ? { direction: 'none', strict: chance(0.5) ? 1 : 0 } : { target: 1, ...whichDays() };
  if (v.type === 'level') {
    const scores = m.levels.filter((l) => !l.deleted_at).map((l) => l.score);
    if (!scores.length || chance(0.2)) return { direction: 'none' };
    const target = r.pick(scores);
    return r.pick<Partial<MetricGoalRow>>([
      { direction: 'at_most', target },
      { direction: 'at_most', target, ...whichDays(true) },
      { target, days_count: int(1, 5), days_limit: 'at_least', period: 'week' },
    ]);
  }
  const lo = v.min ?? 0;
  const hi = v.max ?? lo + 20;
  const target = lo + Math.round(r.next() * (hi - lo));
  const ideal = (by: number) => (chance(0.4) ? { ideal: target + by } : {});
  const daily = (): Partial<MetricGoalRow> =>
    r.pick<Partial<MetricGoalRow>>([
      { target, ...ideal(1), ...whichDays() },
      { direction: 'at_most', target, ...ideal(-1) },
      { direction: 'between', target: lo, target_high: hi },
      { measure: 'average', target, period: r.pick(['week', 'month'] as const), ...ideal(1) },
    ]);
  if (v.type === 'scale') return daily();
  if (chance(0.25)) return { direction: 'none' };
  if (chance(0.3)) {
    const period = r.pick(['week', 'month', 'year'] as const);
    return { measure: 'total', target: target * 7, period, ...(chance(0.4) ? { ideal: target * 8 } : {}) };
  }
  return daily();
}

function randomMetric(position: number): TestMetric {
  const m = new TestMetric({
    name: r.pick(NAMES) + (chance(0.5) ? ` ${position}` : ''),
    short_name: chance(0.2) ? r.pick(['S', 'Zz', 'x'.repeat(30)]) : null,
    hint: chance(0.3) ? 'How it went' : null,
    // An offered icon, one from a later version (drawn as nothing), or none.
    icon: chance(0.6) ? r.pick(ICONS) : chance(0.2) ? 'an-icon-from-a-later-version' : null,
    color: chance(0.5) ? r.pick(COLORS) : chance(0.2) ? 'a-colour-from-a-later-version' : null,
    category_id: r.pick([null, ...CATEGORIES.filter((c) => c.key !== 'other').map((c) => c.id)]),
    position,
    better: r.pick(['higher', 'lower', 'neither'] as const),
    summary: r.pick([null, 'total', 'average'] as const),
    in_records: chance(0.85) ? 1 : 0,
  } satisfies Partial<MetricRow>);
  let from = r.pick(DAYS.slice(0, 60));
  let previous: Partial<MetricVersionRow> | undefined;
  for (let k = int(1, 3); k > 0; k--) {
    const v = randomVersion(previous && chance(0.5) ? previous : undefined);
    m.version(from, v);
    if (v.type === 'level' && !m.levels.length) addLevels(m);
    // A new version ends the goal it may not fit (the editor will ask), and may bring one of its own.
    if (previous && m.goals.length && chance(0.8)) m.goal(from, {});
    if (chance(0.7)) m.goal(from, goalFor(m, v));
    previous = v;
    from = r.pick(DAYS.filter((d) => d >= from)); // the same day sometimes: it replaces the version
  }
  if (chance(0.15)) {
    const pause = r.pick(DAYS);
    m.pause(pause, chance(0.5) ? r.pick(DAYS.filter((d) => d >= pause)) : null);
  }
  fromTemplate(m, position);
  return m;
}

/**
 * Every fourth metric made from a template (step 5.13a), worked out from its place so the seeded draws stay the same:
 * its name and description following the template or not, its levels with the template's keys, none, or one from a
 * later version; and now and then a template from a later version, whose words the page doesn't have.
 */
function fromTemplate(m: TestMetric, position: number) {
  if (position % 4 !== 1) return;
  const key = position % 12 === 9 ? 'a-template-from-a-later-version' : TEMPLATES[position % TEMPLATES.length]!.key;
  Object.assign(m.metric, {
    template_key: key,
    name_from_template: position % 8 === 1 ? 0 : 1,
    hint_from_template: position % 3 === 0 ? 1 : 0,
  });
  const keys = ['none', 'low', 'moderate', 'high', null, 'a-level-from-a-later-version'];
  m.levels.forEach((l, i) => (l.key = keys[(i + position) % keys.length]!));
}

/** 1 to 8 levels, some retired, deleted or offered from a later day; now and then two of the same score or name. */
function addLevels(m: TestMetric) {
  for (let k = int(1, 8); k > 0; k--) {
    // Now and then a name with no words ("😀"): the validator wants its description, which it mostly has.
    const wordless = chance(0.25);
    m.level(
      wordless
        ? r.pick(['😀', '😐', '😞', '★★', '🔥 ']) + '✨'.repeat(k % 3)
        : r.pick(['None', 'Low', 'Some', 'High', 'Very high', '']) + (chance(0.8) ? ` ${k}` : ''),
      defined<Partial<MetricLevelRow>>({
        score: chance(0.05) ? int(0, 3) : undefined,
        retired_from: chance(0.15) ? r.pick(DAYS) : undefined,
        deleted_at: chance(0.05) ? NOW : undefined,
        from_day: chance(0.1) ? r.pick(DAYS) : undefined,
        hint: chance(wordless ? 0.9 : 0.2) ? 'What it means' : undefined,
      }),
    );
  }
}

/** Random metrics until METRICS of them pass the validator: what the import and the editor would let in. */
const metrics: TestMetric[] = [];
for (let tries = 0; metrics.length < METRICS && tries < 50_000; tries++) {
  const m = randomMetric(metrics.length);
  if (validateMetric(m.def).length === 0) metrics.push(m);
}

// ------------------------------------------------------------ what was stored

const ANOTHER_METRICS_VERSION = new TestMetric().version(FIRST).id;

/** A value that fits the version it is stored under. */
function fitting(m: TestMetric, v: MetricVersionRow): LoggedValue {
  const at = (value: number | null, level_id: string | null = null) => ({ value, level_id, version_id: v.id });
  switch (v.type) {
    case 'bool':
      return at(int(0, 1));
    case 'scale': {
      const lo = v.min ?? 0;
      const step = v.step ?? 1;
      return at(lo + int(0, Math.round(((v.max ?? 10) - lo) / step)) * step);
    }
    case 'level': {
      const live = m.levels.filter((l) => !l.deleted_at);
      const level = live.length ? r.pick(live) : null;
      return at(null, level?.id ?? 'no-level');
    }
    case 'number': {
      const lo = v.min ?? 0;
      const hi = v.max ?? lo + 20;
      const x = lo + r.next() * (hi - lo);
      const k = 10 ** (v.decimals ?? 1);
      return at(Math.round(x * k) / k);
    }
  }
}

/** A value that doesn't fit, as a damaged file or sync could leave it. */
function broken(v: MetricVersionRow): LoggedValue {
  const at = (value: number | null, level_id: string | null = null, version_id = v.id) => ({
    value,
    level_id,
    version_id,
  });
  return r.pick([
    at((v.max ?? 10) + 7),
    at(-3),
    at(1e12),
    at(3, null, ANOTHER_METRICS_VERSION),
    at(null, 'a-level-that-is-not-there'),
    at(NaN),
    at(Infinity),
    at(null),
    at(7), // a yes/no's 7, a level's number
  ]);
}

function tapsOf(v: MetricVersionRow): LoggedTap[] {
  const one = v.increment || 1;
  return Array.from({ length: int(1, 4) }, () =>
    chance(0.9)
      ? { amount: chance(0.85) ? one : -one, version_id: v.id }
      : r.pick([
          { amount: NaN, version_id: v.id },
          { amount: one, version_id: ANOTHER_METRICS_VERSION },
          { amount: 1e9, version_id: v.id },
        ]),
  );
}

const log: LoggedDay[] = [];
const skipped: Skip[] = [];
// From before the data starts to two days after today.
for (let day = addDays(FIRST, -10); day <= addDays(TODAY, 2); day = addDays(day, 1)) {
  const entry: LoggedDay = { day, values: {}, taps: {} };
  for (const m of metrics) {
    const id = m.metric.id;
    if (!chance(0.55)) {
      if (chance(0.04)) skipped.push({ day, metric: id });
      continue;
    }
    const v = chance(0.8) ? (versionOn(m.def, day) ?? m.versions[0]!) : r.pick(m.versions);
    if (v.input === 'increment' && chance(0.7)) entry.taps[id] = tapsOf(v);
    else entry.values[id] = chance(0.92) ? fitting(m, v) : broken(v);
  }
  if (Object.keys(entry.values).length || Object.keys(entry.taps).length) log.push(entry);
}

const events: TimelineEvent[] = Array.from({ length: 14 }, (_, i) => ({
  id: `event-${i}`,
  day: r.pick(DAYS),
  title: r.pick(['Moved', '', '=HYPERLINK("x")', 'A title of some length that goes on and on for a while']),
  text: chance(0.5) ? 'Line one\nline two' : '',
  tags: chance(0.6) ? [r.pick(['milestone', TAGS[1]!.id, 'a-tag-that-is-gone'])] : [],
  kind: r.pick(['note', 'goal_reached'] as const),
  goal: null,
}));

// ------------------------------------------------------------ drawing

let errors: unknown[][];

beforeEach(() => {
  fakeToday(TODAY);
  errors = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void errors.push(args));
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // jsdom has none: less motion
  setRepository(memoryRepository()); // nothing here saves
  setDefinitions(
    definitionsOf({
      categories: CATEGORIES,
      tags: TAGS,
      metrics: metrics.map((m) => m.metric),
      versions: metrics.flatMap((m) => m.versions),
      goals: metrics.flatMap((m) => m.goals),
      levels: metrics.flatMap((m) => m.levels),
      pauses: metrics.flatMap((m) => m.pauses),
      chains: [],
      settings: [make.userSetting('eventMarkersOn', [CATEGORIES[0]!.id, CATEGORIES[3]!.id])],
      lists: [],
      listMetrics: [],
    }),
  );
  setSkipped(skipped);
  setLog(log);
  setEvents(events);
  registerNav({ showView: vi.fn(), saveHash: vi.fn() });
  setDayUi({ present: (apply) => apply() });
});

afterEach(() => {
  const shown = [...document.querySelectorAll('[data-boundary]')].map((b) => b.getAttribute('data-boundary'));
  const logged = errors.map((e) => e.map(String).join(' ').slice(0, 300));
  cleanup(); // before the checks, so a failure doesn't leave its page to the next test
  vi.restoreAllMocks();
  expect(shown, 'cards whose drawing failed').toEqual([]);
  expect(logged, 'errors logged while drawing').toEqual([]);
});

/** The goal that is open, and nothing else of Timeline. */
function Opened() {
  useStore();
  const goal = yearGoals().find((g) => g.goal.id === openedGoal());
  return goal ? <OpenGoal key={goal.goal.id} goal={goal} atDone={false} /> : null;
}

describe(`seed ${SEED}: ${METRICS} random metrics the validator accepts`, () => {
  test('they cover every answer, input and kind of goal, levels in use and retired, versions and pauses', () => {
    expect(metrics).toHaveLength(METRICS);
    const versions = metrics.flatMap((m) => m.versions.filter((v) => !v.deleted_at));
    expect(new Set(versions.map((v) => v.type))).toEqual(new Set(['bool', 'number', 'scale', 'level']));
    expect(versions.some((v) => v.input === 'increment')).toBe(true);
    const goals = metrics.flatMap((m) => m.goals);
    expect(new Set(goals.map((g) => g.direction))).toEqual(new Set(['at_least', 'at_most', 'between', 'none']));
    expect(new Set(goals.map((g) => g.measure))).toEqual(new Set(['day', 'total', 'average']));
    expect(goals.some((g) => g.days_count !== null) && goals.some((g) => g.every_days !== null)).toBe(true);
    expect(metrics.some((m) => m.levels.some((l) => l.retired_from !== null))).toBe(true);
    expect(metrics.some((m) => m.versions.length > 1) && metrics.some((m) => m.pauses.length > 0)).toBe(true);
    expect(
      metrics.some((m) => isIcon(m.metric.icon)) && metrics.some((m) => m.metric.icon && !isIcon(m.metric.icon)),
    ).toBe(true);
    expect(
      metrics.some((m) => isColor(m.metric.color)) && metrics.some((m) => m.metric.color && !isColor(m.metric.color)),
    ).toBe(true);
    const live = metrics.flatMap((m) => (m.versions.at(-1)?.type === 'level' ? m.levels : []));
    expect(live.some((l) => !hasWords(l.name) && l.retired_from === null && !l.deleted_at)).toBe(true);
    // Templates: followed and not, a key from a later version, and level keys.
    const made = metrics.filter((m) => m.metric.template_key);
    expect(made.some((m) => m.metric.name_from_template) && made.some((m) => !m.metric.name_from_template)).toBe(true);
    expect(made.some((m) => !templateOf(m.metric.template_key!))).toBe(true);
    expect(made.some((m) => m.levels.some((l) => l.key && templateOf(m.metric.template_key!)))).toBe(true);
  });

  // The Log on 27 days, in three tests of 9 (every third day of the list each): at a slowed-down processor, with every
  // other file competing for it, the 27 together passed the 20 s a test has.
  const LOG_DAYS = [TODAY, ...DAYS.filter((_, i) => i % 9 === 0), addDays(FIRST, -5)];
  for (const part of [0, 1, 2])
    test(`the Log, on days with values that fit, values that don’t, and nothing (${part + 1} of 3)`, () => {
      render(<LogView />);
      for (const day of LOG_DAYS.filter((_, i) => i % 3 === part)) {
        act(() => loadDay(day));
        expect(document.querySelectorAll('.metric').length).toBeGreaterThan(0);
      }
    });

  // Two tests, not one: together they took 20 s in a full run, with every other file competing for the processor.
  const drawStats = () => {
    startStatsPlace({ view: 'stats' });
    render(
      <>
        <StatsView open={true} />
      </>,
    );
  };

  test('Stats in short and long ranges, and one from before the data starts', () => {
    drawStats();
    act(() => goToRange(stepFrom(currentRange(), -1)!)); // the week before this one
    for (const range of ['month', '3m', 'all'] as const) act(() => chooseRange(range));
    act(() => chooseDates(addDays(FIRST, -30), TODAY));
    expect(document.querySelectorAll('.statcard').length).toBeGreaterThan(0);
  });

  // Twelve pairs, each opened under both lags: one test per lag, the lag changed once with a pair open. A change of lag
  // works out every pair of the grid again, so changing it at every pick (as this did) cost seconds, not coverage.
  for (const [lag, name] of [
    [0, 'same day'],
    [1, 'next day'],
  ] as const) {
    test(`pairs opened, ${name}, over a range from before the data starts`, () => {
      drawStats();
      act(() => chooseDates(addDays(FIRST, -30), TODAY));
      const ids = metrics.map((m) => m.metric.id);
      const pairs = Array.from({ length: 12 }, (_, i) => [ids[(i * 5) % ids.length]!, ids[(i * 7 + 3) % ids.length]!]);
      act(() => pickPair(pairs[0]![0]!, pairs[0]![1]!));
      act(() => chooseLag(lag));
      const grid = document.querySelector<HTMLDetailsElement>('details.allpairs')!;
      grid.open = true;
      act(() => void fireEvent(grid, new Event('toggle')));
      expect(document.querySelector('.corrcell')).not.toBeNull();
      for (const [a, b] of pairs.slice(1)) act(() => pickPair(a!, b!));
      expect(document.querySelectorAll('.statcard').length).toBeGreaterThan(0);
    });
  }

  // The chart alone: drawing the whole tab again for each metric takes a second in jsdom. Every metric's chart in each
  // grouping, split by the time it takes (a day's chart has 30 times a month's points): by day in four tests, by week
  // in two, by month in one, each a share of the metrics. The same drawings as one test, each well inside its 20 s at
  // a slowed-down processor with every other file competing for it. By day, half are on this month alone, where things
  // done on days are one calendar and not a small month beside another.
  const PARTS = { day: 4, week: 2, month: 1 } as const;
  (['day', 'week', 'month'] as const).forEach((gran, g) => {
    for (let part = 0; part < PARTS[gran]; part++)
      test(`every metric’s chart over all its days, alone and compared, by ${gran} (${part + 1} of ${PARTS[gran]})`, () => {
        const defs = DEFS!.metrics;
        let rows = 0;
        defs.forEach((m, i) => {
          if (i % PARTS[gran] !== part) return;
          startStatsPlace({ view: 'stats', range: gran === 'day' && i % 8 < 4 ? 'month' : 'all' });
          const range = currentRange();
          // Alone and compared in turn, so every metric is drawn both ways.
          const m2 = Math.floor(i / 8 + g) % 2 ? defs[(i + 1) % defs.length]! : null;
          const charted = chartedOver(range, m, m2, gran, 'wide');
          render(<MainChart range={range} charted={charted} prev={null} onMonth={() => {}} />);
          // Read from its last place to its first, and its table opened.
          const slider = document.querySelector('[role="slider"]');
          if (slider) for (const key of ['ArrowLeft', 'ArrowLeft', 'Home', 'End']) fireEvent.keyDown(slider, { key });
          const table = document.querySelector<HTMLDetailsElement>('#chart-table');
          if (table) {
            table.open = true;
            fireEvent(table, new Event('toggle')); // jsdom says it later, once this test is over
            rows += table.querySelectorAll('tbody tr').length;
          }
          cleanup();
        });
        expect(rows).toBeGreaterThan(0);
      });
  });

  test('every card turned, with all its records and those of each year', () => {
    startStatsPlace({ view: 'stats', range: 'month' });
    render(<StatCards range={currentRange()} prev={null} room="wide" onChart={() => {}} />);
    const cards = [...document.querySelectorAll<HTMLElement>('.statcard')];
    expect(cards).toHaveLength(metrics.length + 1); // and the days fully logged
    let records = 0;
    for (const card of cards) {
      fireEvent.click(card.querySelector('.sc-front .sc-press')!);
      const all = card.querySelector('.sc-actions [aria-expanded]');
      if (all) fireEvent.click(all);
      records += card.querySelectorAll('.sc-records > div').length;
      for (const year of card.querySelectorAll('.sc-back input[type="radio"]')) fireEvent.click(year);
    }
    expect(records).toBeGreaterThan(metrics.length);
  });

  test('the Timeline, with every month’s numbers open', () => {
    render(<TimelineView open={true} />);
    const months = [...document.querySelectorAll('button.ev-strip')];
    expect(months.length).toBeGreaterThan(0);
    for (const month of months) fireEvent.click(month);
    expect(document.querySelectorAll('.monthsum')).toHaveLength(months.length);
  });

  // Goals of every kind and size, and three days to look at them from: before most begin, in the middle, and years later.
  test('the year goals, on days before, during and after them', () => {
    const next = goalRows('2026-01-01T08:00:00.000Z');
    const goals = Array.from({ length: 240 }, () => {
      const def = randomYearGoal(() => r.next(), next);
      const { goal } = def;
      goal.name = r.pick([...NAMES, 'x'.repeat(60)]);
      goal.icon = r.pick([null, 'book-open', 'an-icon-from-a-later-version']);
      goal.color = r.pick([null, 'teal', 'a-colour-from-a-later-version']);
      return { ...def, tag: r.pick([null, 'reading', TAGS[1]!.id, 'a-tag-that-is-gone']) };
    });
    setYearGoals({ goals, deleted: [] });
    startTimeline({ view: 'timeline', side: 'goals' });
    let cards = 0;
    for (const day of ['2026-05-15', '2027-07-17', '2031-01-01']) {
      fakeToday(day);
      render(<TimelineView open={true} />);
      cards += document.querySelectorAll('.goal').length;
      for (const button of document.querySelectorAll('.goal-more, button.goal-grouphead')) fireEvent.click(button);
      expect(document.querySelectorAll('.goal, .goal-row')).toHaveLength(goals.length);
      cleanup();
    }
    expect(cards).toBeGreaterThan(200);
    startTimeline({ view: 'timeline' });
  });

  // A few of each kind: what a box says of any of them is in timeline/goals/boxSay.test.ts.
  test('the box of a year goal, open, with its number stepped, its day and its note', async () => {
    const next = goalRows('2026-01-01T08:00:00.000Z');
    const DAY = '2028-03-15';
    const made = Array.from({ length: 240 }, () => ({ ...randomYearGoal(() => r.next(), next), tag: null }));
    // Six of each kind that can be written in on that day: every press draws all the others too.
    const { active } = goalsByGroup(made, DAY);
    const goals = (['sum', 'value', 'average', 'once'] as const).flatMap((kind) =>
      active.filter(({ goal }) => goal.kind === kind && goal.first_day <= DAY).slice(0, 6),
    );
    setRepository(memoryRepository(undefined, [], undefined, goals));
    setYearGoals({ goals, deleted: [] });
    startTimeline({ view: 'timeline', side: 'goals' });
    fakeToday(DAY);
    render(<TimelineView open={true} />);
    vi.spyOn(window, 'scrollBy').mockImplementation(() => {}); // jsdom has none
    const opened: Record<string, number> = {};
    let said = 0;
    for (const { goal } of goals) {
      const card = document.getElementById('goal-' + goal.id);
      const opener = [...(card?.querySelectorAll<HTMLElement>('.goal-foot button') ?? [])].find(
        (b) => !b.matches('.tap-add'),
      );
      if (!opener) continue;
      opened[goal.kind] = (opened[goal.kind] ?? 0) + 1;
      await act(async () => fireEvent.click(opener));
      const box = card!.querySelector('.goal-box')!;
      for (const button of box.querySelectorAll('.typed-row button, .quick button, .goal-note, .goal-ways button'))
        await act(async () => fireEvent.click(button));
      expect(box.isConnected, goal.name).toBe(true);
      if (goal.kind !== 'once' && box.querySelector('.goal-will')!.textContent) said++;
    }
    expect(Object.keys(opened).sort()).toEqual(['average', 'once', 'sum', 'value']);
    expect(said, 'boxes that say what will happen').toBeGreaterThan(10);
    startTimeline({ view: 'timeline' });
  });

  // Every one of them drawn open, on a day of each part of its life; and in a few, what was written opened and changed.
  test.each([1, 2, 3, 4])(
    'each year goal, open, with its months, its line, its list and what was written (%i of 4)',
    async () => {
      const next = goalRows('2026-01-01T08:00:00.000Z');
      const goals = Array.from({ length: 250 }, () => ({
        ...randomYearGoal(() => r.next(), next),
        tag: r.pick([null, 'reading', 'a-tag-that-is-gone']),
      }));
      setRepository(memoryRepository(undefined, [], undefined, goals));
      vi.spyOn(window, 'scrollBy').mockImplementation(() => {}); // jsdom has none
      Element.prototype.scrollBy ??= () => {};
      startTimeline({ view: 'timeline' });
      const drawn: Record<string, number> = {};
      let rows = 0;
      for (const [i, { goal }] of goals.entries()) {
        const day = r.pick([goal.first_day, goal.last_day ?? '2028-03-15', '2028-03-15', '2032-01-01']);
        fakeToday(day);
        goal.checked_on = day; // seen already: one that its end met would close, to be celebrated
        setYearGoals({ goals, deleted: [] });
        startGoal({ view: 'timeline', goal: goal.id });
        render(<Opened />); // without the page under it, drawn above and as many times too slow
        const sheet = document.querySelector('dialog[open]')!;
        expect(sheet.querySelector('.goal-number')!.textContent, goal.kind).not.toBe('');
        for (const part of ['.goal-months', '.goal-way', '.goal-line', '.goal-entry', '.goal-check'])
          if (sheet.querySelector(part)) drawn[part] = (drawn[part] ?? 0) + 1;
        if (i % 12 === 0)
          for (const selector of ['button.goal-entry', '.goal-item [data-opens]', '.goal-foot [aria-expanded]']) {
            const opener = sheet.querySelector<HTMLElement>(selector);
            if (!opener) continue;
            await act(async () => fireEvent.click(opener));
            rows++;
            const box = sheet.querySelector('.goal-box')!;
            for (const button of box.querySelectorAll('.typed-row button, .goal-note'))
              await act(async () => fireEvent.click(button));
            expect(box.isConnected, goal.kind).toBe(true);
          }
        cleanup();
        pageGoals.leave();
        closeNotice();
      }
      expect(Object.values(drawn).filter((n) => n > 5)).toHaveLength(5);
      expect(rows).toBeGreaterThan(15);
      startGoal({ view: 'timeline' });
    },
  );

  // Whatever was reached, and whenever it was: its name, how it went and until when it can go on.
  test('the celebration of every year goal that is reached', async () => {
    const next = goalRows('2026-01-01T08:00:00.000Z');
    const goals = Array.from({ length: 1000 }, () => {
      const def = randomYearGoal(() => r.next(), next);
      def.goal.name = r.pick([...NAMES, 'x'.repeat(60)]);
      return { ...def, tag: null };
    });
    render(<GoalReached />);
    const lines = new Set<string>();
    let drawn = 0;
    for (const day of ['2027-07-17', '2031-01-01']) {
      fakeToday(day);
      act(() => setYearGoals({ goals, deleted: [] }));
      for (const { goal } of goalsByGroup(goals, day).reached) {
        await act(async () => pageParty.reached(goal.id, { byTap: false }));
        const party = document.querySelector('.party');
        if (!party) continue; // it had its own on the other day
        drawn++;
        expect(party.querySelector('.party-name')!.textContent).toBe(goal.done_words ?? goal.name);
        lines.add(party.querySelector('.party-line')!.textContent);
        await act(async () => pageParty.close());
      }
    }
    expect(drawn).toBeGreaterThan(200);
    for (const line of lines) expect(line).toMatch(/ in (\d|a )|^It was your goal since /);
    expect([...lines].join()).not.toMatch(/undefined|NaN|null|yearGoals\.|\{\{/);
  });

  test('the creator’s preview of each metric (its card, its Stats line, its goal and how it will look), and Settings → Metrics', () => {
    for (const def of DEFS!.metrics) {
      render(
        <CardBoundary name="preview">
          <TryRow def={def} today={TODAY} />
        </CardBoundary>,
      ).unmount();
      expect(statsLine(def, metricLog(def.metric.id), TODAY)).not.toBe('');
      expect(goalLine(def, TODAY)).not.toBe('');
      const look = goalLook(def, TODAY);
      if (look) expect(lineText(look)).not.toBe('');
    }
    render(<Metrics />);
  });

  test('the editor opens each metric as it is: its form gives the metric back, and saving it would write nothing', () => {
    for (const def of DEFS!.metrics) {
      const base = draftOf(def);
      const draft = draftOfForm(formOfDraft(base, TODAY)).draft;
      expect(draft, def.metric.name).toEqual(base);
      const choices = { from: TODAY };
      const preview = previewEdit(def, draft!, choices, { history: [], hasValues: true }, TODAY);
      expect([preview.issues, preview.changed], def.metric.name).toEqual([[], false]);
      const after = preview.def!;
      const input = { before: def, after, base, draft: draft!, choices, hasValues: true, today: TODAY };
      expect(effectsOf({ ...input, log: metricLog(def.metric.id), categoryName: () => '' })).toEqual([]);
    }
  });

  test('the days to fill in, open', () => {
    setFillOpen(true);
    render(<DaysToFill />);
  });
});
