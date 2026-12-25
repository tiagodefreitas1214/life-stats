// The Log tab's rules: what each row shows on the open day (a value logged, a touched answer, a default as a hint) and
// what its end says, how each metric is answered, the controls' arithmetic, the counts, and the status words. The line
// under the name is in line.test.ts.
import { beforeEach, describe, expect, test } from 'vitest';
import { DEFS, setLog } from '../data';
import { setLanguage } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { readDays } from '../metrics/reading';
import { makeRows } from '../model/rows';
import type { MetricGoalRow, MetricVersionRow } from '../model/types';
import type { Answer } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { logged, seedMetrics, seedStore, TEST_PROFILE, versionOf } from '../testing/fixtures';
import { TestMetric } from '../testing/metric';
import { levelId, metricId } from '../testing/local';
import { NOW } from '../testing/model';
import {
  answerWords,
  cardOf,
  clamp,
  dayEyebrow,
  digitsOf,
  howAnswered,
  ratingValues,
  readout,
  readoutEnds,
  saidOf,
  saveOutcome,
  shownOf,
  sliderStart,
  snap,
  stepBy,
  stepOf,
  widestAmount,
  wordSigns,
  type Card,
  type Draft,
} from './model';

const DAY = '2026-12-08'; // a Tuesday
const def = (key: string): MetricDef => DEFS!.metrics.find((m) => m.metric.id === metricId(key))!;
const card = (key: string, day = DAY): Card => cardOf(def(key), day)!;
const shown = (key: string, draft: Draft = {}) => shownOf(card(key), draft);
const version = (key: string) => card(key).version;
const n = (value: number): Answer => ({ value });

beforeEach(() => {
  fakeToday(DAY);
  seedStore();
});

test('a new day: nothing is shown as logged; a default is a hint only (coffee’s 0, read’s No, anger’s lowest level)', () => {
  expect(shown('sleep')).toEqual({ value: null, level: null, hint: null }); // required, unanswered
  expect(shown('gym')).toEqual({ value: null, level: null, hint: null });
  expect(shown('read')).toEqual({ value: null, level: null, hint: { value: 0, level: null, from: null } });
  expect(shown('coffee')).toEqual({ value: null, level: null, hint: { value: 0, level: null, from: null } });
  expect(shown('anger')).toMatchObject({ value: null, level: null, hint: { level: levelId('anger', 'None') } });
  expect(card('sleep').reading.kind).toBe('unanswered');
  expect(card('coffee').reading.kind).toBe('default');
});

test('a saved day shows its values, a level by its id; a touched answer wins, a cleared one shows nothing', () => {
  setLog([logged(DAY, { sleep: 7.5, anger: 'Moderate', read: 1 })]);
  expect(shown('sleep')).toEqual({ value: 7.5, level: null, hint: null });
  expect(shown('anger')).toMatchObject({ level: levelId('anger', 'Moderate'), hint: null }); // its value is its score
  expect(shown('read').value).toBe(1);
  expect(shown('gym').value).toBeNull();
  expect(shown('sleep', { [metricId('sleep')]: n(8) }).value).toBe(8);
  expect(shown('sleep', { [metricId('sleep')]: null })).toEqual({ value: null, level: null, hint: null });
  expect(shown('anger', { [metricId('anger')]: { level: levelId('anger', 'High') } }).level).toBe(
    levelId('anger', 'High'),
  );
});

test('a card is drawn with the version in force on its day', () => {
  seedStore({
    define: (rows) => {
      rows.versions.push(
        makeRows(TEST_PROFILE, NOW).version(metricId('sleep'), '2026-12-01', { unit: 'h', min: 0, max: 12 }),
      );
    },
  });
  expect(card('sleep', '2026-11-30').version.max).toBe(24);
  expect(card('sleep', DAY).version.max).toBe(12);
});

test('− and + move one step, blank counts as 0, decimals stay exact, and min and max hold', () => {
  expect(stepBy(version('sleep'), 7.5, 1)).toBe(8);
  expect(stepBy(version('sleep'), null, 1)).toBe(0.5);
  expect(stepBy(version('coffee'), null, -1)).toBe(0);
  expect(stepBy(version('coffee'), 20, 1)).toBe(20);
  const water = makeRows(TEST_PROFILE, NOW).version('water', DAY, { step: 0.1 });
  expect(stepBy(water, 0.2, 1)).toBe(0.3);
  expect(clamp(30, version('sleep'))).toBe(24);
  expect(clamp(-1, version('sleep'))).toBe(0);
  // A +1 metric steps by its own +1 step.
  expect(stepOf({ ...water, input: 'increment', increment: 2 })).toBe(2);
});

test('three presses of a step of 0.125 or 0.001 give exact values; a typed value keeps its own decimals', () => {
  const rows = makeRows(TEST_PROFILE, NOW);
  const press = (step: number, from: number | null, times: number) => {
    const v = rows.version('fine', DAY, { step, decimals: 3 });
    let value = from;
    for (let i = 0; i < times; i++) value = stepBy(v, value, 1);
    return value;
  };
  expect(press(0.125, null, 3)).toBe(0.375);
  expect(press(0.001, null, 3)).toBe(0.003);
  expect(press(0.001, 1.999, 3)).toBe(2.002);
  expect(press(0.5, 7.3, 1)).toBe(7.8);
});

test('a rating with buttons has one per value, in its own step', () => {
  expect(ratingValues({ ...version('happy'), min: 0, max: 3, step: 0.5 })).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3]);
  expect(ratingValues({ ...version('happy'), min: 1, max: 5, step: null })).toEqual([1, 2, 3, 4, 5]);
  expect(ratingValues({ ...version('happy'), min: 0, max: 0.6, step: 0.1 })).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]);
});

test('sliders snap to their steps and wait in the middle', () => {
  const happy = version('happy');
  expect(snap(happy, 5.1)).toBe(5);
  expect(snap(happy, 5.2)).toBe(5.25);
  expect(snap(happy, 11)).toBe(10);
  expect(sliderStart(happy)).toBe(5);
  expect(sliderStart({ ...happy, min: 1 })).toBe(5.5);
});

test('the slider’s readout keeps its step’s decimals, in the page’s language; its box fits both ends', () => {
  const happy = version('happy'); // 0 to 10 in 0.25s
  expect([7, 7.25, 7.5, 10].map((n) => readout(happy, n))).toEqual(['7.00', '7.25', '7.50', '10.00']);
  expect([7, 7.5].map((n) => readout({ ...happy, step: 0.5 }, n))).toEqual(['7.0', '7.5']);
  expect([7, 8].map((n) => readout({ ...happy, step: 1 }, n))).toEqual(['7', '8']);
  expect(readout({ ...happy, step: null }, 7)).toBe('7'); // no step is 1
  expect(readout({ ...happy, min: 0, max: 1, step: 0.125 }, 0.375)).toBe('0.375');
  expect(readoutEnds(happy)).toEqual(['0.00', '10.00']);
  expect(readoutEnds({ ...happy, min: -10, max: 5 })).toEqual(['-10.00', '5.00']);
  setLanguage('es');
  expect([7, 7.25].map((n) => readout(happy, n))).toEqual(['7,00', '7,25']);
  expect(readoutEnds(happy)).toEqual(['0,00', '10,00']);
  // An amount on a bar, between two limits: a time reads as one.
  const screen = { ...version('screen'), min: 0, max: 24, step: 0.25 };
  expect([3.75, 0].map((n) => readout(screen, n))).toEqual(['3 h 45', '0 min']);
});

test('how each row is answered: one tap only where a day without one is a no', () => {
  const how = (key: string, change?: (c: Card) => void) => {
    const c = structuredClone(card(key));
    change?.(c);
    return howAnswered(c);
  };
  expect(['sleep', 'coffee', 'screen', 'happy', 'energy', 'anger'].map((k) => how(k))).toEqual(
    ['typed', 'typed', 'typed', 'bar', 'bar', 'levels'], // Happiness has 41 values and Energy 10
  );
  expect(how('happy', (c) => (c.version.step = 0.2))).toBe('typed'); // 51 values
  expect(how('happy', (c) => (c.version.step = 2))).toBe('values'); // 6 values
  expect(how('sleep', (c) => (c.version.log_control = 'bar'))).toBe('bar');
  expect(how('coffee', (c) => Object.assign(c.version, { input: 'increment', increment: 1 }))).toBe('tap');
  // A yes or no: one tap when it is optional, also with a word of its own for yes.
  expect(how('read')).toBe('tick');
  // Two words when a day must be answered, when both words are the user's, or when the goal is "none at all".
  expect(how('gym')).toBe('words');
  expect(how('gym', (c) => (c.version.required = 0))).toBe('tick');
  expect(how('read', (c) => (c.version.no_label = 'Home'))).toBe('words');
  const none = new TestMetric({ name: 'Drinks' });
  none.version(DAY, { type: 'bool' });
  none.goal(DAY, { direction: 'none', target: null });
  seedMetrics([none], []);
  expect(howAnswered(cardOf(none.def, DAY)!)).toBe('words');
});

test('what the end of a row says: the answer, or a default in its place, never that nothing was answered', () => {
  setLog([logged('2026-12-07', { sleep: 7.5, anger: 'Low', screen: 7.75, happy: 7, gym: 0 })]);
  const said = (key: string, day = '2026-12-07', draft: Draft = {}) =>
    saidOf(card(key, day), shownOf(card(key, day), draft), metricId(key) in draft);
  expect(said('sleep')).toMatchObject({ answer: '7.5 h', shows: null });
  expect(said('screen').answer).toBe('7 h 45');
  expect(said('happy').answer).toBe('7');
  expect(said('gym').answer).toBe('Not done');
  expect(said('anger')).toMatchObject({ answer: 'Low', shows: null });
  // Today, with nothing logged: only what has a default says it.
  expect(['sleep', 'gym', 'happy'].map((k) => said(k, DAY))).toEqual(
    Array(3).fill({ answer: null, shows: null, spoken: undefined }),
  );
  expect(said('coffee', DAY)).toMatchObject({ answer: null, shows: '0 cups' });
  expect(said('anger', DAY)).toMatchObject({ answer: null, shows: 'None' });
  // Touched, it is an answer.
  expect(said('coffee', DAY, { [metricId('coffee')]: n(0) })).toMatchObject({ answer: '0 cups', shows: null });
});

test('a value logged with another measure says itself in its own, until it is changed', () => {
  seedStore({
    define: (rows) => {
      rows.versions.push(
        makeRows(TEST_PROFILE, NOW).version(metricId('sleep'), '2026-12-01', { unit: 'min', min: 0, max: 1440 }),
      );
    },
    log: [logged('2026-12-07', { sleep: 7 })],
  });
  const c = card('sleep', '2026-12-07');
  expect(saidOf(c, shownOf(c, {}), false).answer).toBe('7 h');
  expect(saidOf(c, shownOf(c, { [metricId('sleep')]: n(430) }), true).answer).toBe('430 min');
});

test('a number keeps the room of the widest it can be written with those digits', () => {
  expect(widestAmount(version('sleep'), 2)).toEqual(['88 h']);
  expect(widestAmount({ ...version('sleep'), decimals: 1, min: -20 }, 3, false)).toEqual(['-888.8']);
  expect(widestAmount(version('screen'), 2)).toEqual(['88 h 58']);
  expect([0, 9.9, 10, -120.5].map(digitsOf)).toEqual([1, 1, 2, 3]);
});

test('the yes/no buttons say the metric’s own words, or "Done" and "Not done"', () => {
  expect(answerWords(version('gym'))).toEqual({ yes: 'Done', no: 'Not done', own: { yes: false, no: false } });
  expect(answerWords(version('read'))).toEqual({ yes: 'Read today', no: 'Not done', own: { yes: true, no: false } });
});

test('Today, Yesterday, then days ago', () => {
  expect(dayEyebrow('2026-12-08', '2026-12-08')).toBe('Today');
  expect(dayEyebrow('2026-12-07', '2026-12-08')).toBe('Yesterday');
  expect(dayEyebrow('2026-11-28', '2026-12-08')).toBe('10 days ago');
});

test('a +1 metric’s card shows the day’s taps added up, plus a typed value of the same unit', () => {
  seedStore({
    define: (rows) => Object.assign(versionOf(rows, 'coffee'), { input: 'increment', increment: 1 }),
    log: [logged(DAY, {}, { coffee: 3 })],
  });
  expect(shown('coffee').value).toBe(3);
  expect(stepOf(version('coffee'))).toBe(1);
});

test("the status line's words", () => {
  expect(saveOutcome({ kind: 'none' }).text).toBe('Not logged yet');
  expect(saveOutcome({ kind: 'stored', at: '2026-12-07T10:15:00' }).text).toBe('Saved on 7 Dec at 10:15');
  expect(saveOutcome({ kind: 'saving' }).text).toBe('Saving…');
  expect(saveOutcome({ kind: 'saved', day: '2026-12-06', at: '2026-12-08T09:05:00' }).text).toBe(
    'Saved for 6 Dec at 09:05',
  );
  expect(saveOutcome({ kind: 'failed', message: "can't reach the tracker server" }).text).toBe(
    "Not saved: can't reach the tracker server",
  );
  expect(saveOutcome({ kind: 'deleted' }).text).toBe('Deleted');
  expect(saveOutcome({ kind: 'deleteFailed', message: 'busy' }).text).toBe('Not deleted: busy');
});

describe('the signs of two words', () => {
  /** What a yes or no with these words and this goal has over each word. */
  const signs = (v: Partial<MetricVersionRow>, g: Partial<MetricGoalRow> | null, icon: string | null = 'cigarette') => {
    const m = new TestMetric({ icon });
    m.version('2026-12-01', { type: 'bool', ...v });
    if (g) m.goal('2026-12-01', g);
    const { yes, no } = wordSigns(cardOf(m.def, DAY, readDays(m.def, DAY, DAY, new Map(), DAY)[0])!);
    return [yes, no];
  };
  const OWN = { yes_label: 'Office', no_label: 'Home' };
  const [FULL, EMPTY] = [{ fill: 1 }, { fill: 0 }];

  test('a check for yes and a dash for no; two neutral words with no goal, a full and an empty circle', () => {
    expect(signs({ required: 1 }, null)).toEqual(['check', 'dash']);
    expect(signs({ required: 1, yes_label: 'I went' }, null)).toEqual(['check', 'dash']);
    expect(signs(OWN, null)).toEqual([FULL, EMPTY]);
    expect(signs(OWN, { target: 1, period: 'week', days_count: 3, days_limit: 'at_least' })).toEqual(['check', 'dash']);
  });

  test('a check never celebrates a slip: with "none at all" it is on the no, and the yes has the metric’s icon', () => {
    const none = { direction: 'none', target: null } as const;
    expect(signs({}, none)).toEqual([{ icon: 'cigarette' }, 'check']);
    expect(signs(OWN, none)).toEqual([{ icon: 'cigarette' }, 'check']);
    for (const icon of [null, 'not-offered']) expect(signs({}, none, icon)).toEqual([FULL, 'check']);
    // A limit of days doesn't celebrate them either.
    const limit = { target: 1, period: 'week', days_count: 2, days_limit: 'at_most' } as const;
    expect(signs({ required: 1 }, limit)).toEqual([FULL, EMPTY]);
  });
});
