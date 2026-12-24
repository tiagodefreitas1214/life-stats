// The Log tab's rules: what each card shows on the open day (a value logged, a touched answer, a default as a hint),
// the controls' arithmetic, the "This week" line judged by the goal in force, the counts, and the status words.
import { beforeEach, expect, test } from 'vitest';
import { DEFS, setLog, setWeekStart } from '../data';
import { setLanguage } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { makeRows } from '../model/rows';
import type { Answer } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { logged, seedMetrics, seedStore, TEST_PROFILE, versionOf } from '../testing/fixtures';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { levelId, metricId } from '../testing/local';
import { NOW } from '../testing/model';
import {
  answerWords,
  cardOf,
  clamp,
  dayEyebrow,
  doneCount,
  isSlider,
  pendingWidest,
  ratingValues,
  readout,
  readoutEnds,
  saveStateText,
  shownOf,
  sliderStart,
  snap,
  stepBy,
  stepOf,
  type Card,
  type Draft,
} from './model';
import { weekLine } from './week';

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

test.each([
  [1, 5, null, false],
  [1, 5, 1, false],
  [0, 6, 1, false],
  [0, 7, 1, true],
  [0, 10, 1, true],
  [1, 10, null, true],
  [0, 10, 0.25, true],
  [0, 3, 0.5, false],
  [0, 4, 0.5, true],
])('a rating from %s to %s in steps of %s: a slider is %s (up to 7 values get buttons)', (min, max, step, slider) => {
  expect(isSlider({ ...version('happy'), min, max, step })).toBe(slider);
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
});

test('a +1’s count of taps still being saved has room for 99 of them, whatever the step', () => {
  expect(pendingWidest(1)).toBe('+99…');
  expect(pendingWidest(0.25)).toBe('+24.75…');
  expect(pendingWidest(0.125)).toBe('+12.375…');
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

test('the This week line counts the saved days of the week and the open day’s draft, judged by its goal', () => {
  setLog([
    logged('2026-12-06', { sleep: 4, gym: 1, coffee: 9 }), // the Sunday before: another week
    logged('2026-12-07', { sleep: 7, gym: 1, coffee: 3 }),
  ]);
  const line = (key: string, answer?: Answer) => weekLine(def(key), DAY, answer);
  expect(line('sleep', n(9)).text).toBe('This week: average 8 h · goal 8 h or more');
  expect(line('gym', n(1)).text).toBe('This week: 2 of 2 days · ideal 3 days');
  expect(line('gym', n(1)).meter?.status).toBe('ok'); // the goal of 2 days met; the ideal of 3 not yet
  expect(line('gym').text).toBe('This week: 1 of 2 days · ideal 3 days');
  expect(line('coffee', n(2)).text).toBe('This week: 5 cups · goal at most 14 cups');
  expect(line('happy').text).toBe('This week: no ratings yet');
  expect(line('screen', n(3.75)).text).toBe('This week: average 3 h 45 min');
  expect(line('anger').text).toBe('This week: 0 days');
});

test('a goal whose unit changed during the week: the line counts only what its goal counts', () => {
  fakeToday('2026-12-11'); // a Friday
  const walk = new TestMetric({ name: 'Walk' });
  const v = walk.version('2026-11-30', { type: 'bool', when_blank: 'default', empty_value: 0 });
  walk.goal('2026-11-30', { target: 1, every_days: 3 });
  walk.goal('2026-12-09', { target: 1 }); // every day from Wednesday
  seedMetrics(
    [walk],
    ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].map((d) => loggedOn(d, [walk, typed(v, 1)])),
  );
  // Monday and Tuesday were times of "every 3 days": Wednesday and Thursday are the days of "every day".
  expect(weekLine(walk.def, '2026-12-11', undefined).text).toBe('This week: 2 of 2 days');
});

test('a yes/no goal judged by the day: the line keeps the days, with no "goal 1 or more", in both languages', () => {
  const walk = new TestMetric({ name: 'Walk' });
  const v = walk.version('2026-11-30', { type: 'bool', when_blank: 'default', empty_value: 0 });
  walk.goal('2026-11-30', { target: 1 }); // every day
  seedMetrics([walk], [loggedOn('2026-12-07', [walk, typed(v, 0)])]);
  expect(weekLine(walk.def, DAY, undefined).text).toBe('This week: 0 of 1 day');
  try {
    setLanguage('es');
    expect(weekLine(walk.def, DAY, undefined).text).toBe('Esta semana: 0 de 1 día');
  } finally {
    setLanguage('en');
  }
});

test('on its first day a daily goal says it starts today, with its goal; an open week later says nothing is judged yet', () => {
  const walk = new TestMetric({ name: 'Walk' });
  walk.version(DAY, { type: 'number', unit: 'km' });
  walk.goal(DAY, { target: 5 }); // 5 km or more, every day
  seedMetrics([walk], []);
  expect(weekLine(walk.def, DAY, undefined).text).toBe('Starts today · Goal: 5 km or more a day');
  try {
    setLanguage('es');
    expect(weekLine(walk.def, DAY, undefined).text).toBe('Empieza hoy · Objetivo: 5 km o más al día');
  } finally {
    setLanguage('en');
  }
  // Met today: the week counts it.
  expect(weekLine(walk.def, DAY, n(6)).text).toBe('This week: 1 of 1 day · goal 5 km or more');
  // The Monday after, still open: no "0 of 0 days".
  fakeToday('2026-12-14');
  expect(weekLine(walk.def, '2026-12-14', undefined).text).toBe('This week: no day judged yet · goal 5 km or more');
});

test('with weeks starting on Sunday, the This week line counts from the Sunday', () => {
  setWeekStart('sunday');
  setLog([
    logged('2026-12-06', { sleep: 4, gym: 1, coffee: 9 }), // Sunday: now this week
    logged('2026-12-07', { sleep: 7, gym: 1, coffee: 3 }),
  ]);
  expect(weekLine(def('sleep'), DAY, n(10)).text).toBe('This week: average 7 h · goal 8 h or more');
  expect(weekLine(def('gym'), DAY, n(1)).text).toBe('This week: 3 of 2 days · ideal 3 days');
  expect(weekLine(def('coffee'), DAY, n(2)).text).toBe('This week: 14 cups · goal at most 14 cups');
});

test('a category counts its yes answers and its answered values; a habit to cut down on is left out', () => {
  const cards = (category: string) =>
    DEFS!.metrics.filter((m) => DEFS!.categories.find((c) => c.id === m.metric.category_id)?.name === category);
  const draft: Draft = { [metricId('gym')]: n(1), [metricId('read')]: n(1) };
  // Reading is "lower is better", so not a "done"; anger's default is only a hint.
  expect(
    doneCount(
      cards('Mood').map((d) => cardOf(d, DAY)!),
      draft,
    ),
  ).toEqual({ done: 0, total: 3 });
  expect(
    doneCount(
      cards('Body').map((d) => cardOf(d, DAY)!),
      draft,
    ),
  ).toEqual({ done: 1, total: 4 });
  const answered: Draft = { ...draft, [metricId('anger')]: { level: levelId('anger', 'None') } };
  expect(
    doneCount(
      cards('Mood').map((d) => cardOf(d, DAY)!),
      answered,
    ),
  ).toEqual({ done: 1, total: 3 });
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
  expect(saveStateText({ kind: 'none' })).toBe('Not logged yet');
  expect(saveStateText({ kind: 'stored', at: '2026-12-07T10:15:00' })).toBe('✓ Saved on 7 Dec at 10:15');
  expect(saveStateText({ kind: 'saving' })).toBe('Saving…');
  expect(saveStateText({ kind: 'saved', day: '2026-12-06', at: '2026-12-08T09:05:00' })).toBe(
    '✓ Saved for 6 Dec at 09:05',
  );
  expect(saveStateText({ kind: 'failed', message: "can't reach the tracker server" })).toBe(
    "Not saved: can't reach the tracker server",
  );
  expect(saveStateText({ kind: 'deleted' })).toBe('Deleted');
  expect(saveStateText({ kind: 'deleteFailed', message: 'busy' })).toBe('Not deleted: busy');
});
