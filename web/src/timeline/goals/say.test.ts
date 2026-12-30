// Every sentence of a goal's card, in both languages: its number, how it is going, until when and how it ended
// (docs/specs/design/goals.md). The numbers under them are tested in goals/.
import { afterEach, describe, expect, test } from 'vitest';
import { seeded } from '../../demo/random';
import type { YearGoalDef } from '../../goals/defs';
import { readYearGoal } from '../../goals/reading';
import { waitingFor } from '../../goals/reminders';
import { stateOf } from '../../goals/state';
import { setLanguage } from '../../i18n';
import { addDays } from '../../metrics/calendar';
import type { YearGoalRow } from '../../model/types';
import { randomYearGoal, yearGoal } from '../../testing/yearGoals';
import { amountText } from './amounts';
import {
  activeSaid,
  aheadSaid,
  endSaid,
  feat,
  footSaid,
  goesOnSaid,
  numberSaid,
  percentSaid,
  signed,
  stateSaid,
  takesSaid,
  toGoSaid,
  waitingSaid,
  wentSaid,
} from './say';

afterEach(() => setLanguage('en'));

const JULY = '2027-07-17';
const number = (def: YearGoalDef, today = JULY) => {
  const { big, small } = numberSaid(def, readYearGoal(def, today), today);
  return small ? `${big} | ${small}` : big;
};
const state = (def: YearGoalDef, today = JULY) => {
  const said = stateSaid(def, readYearGoal(def, today), today);
  return said && [said.icon, [said.word, said.more].filter(Boolean).join(' · ')];
};
const foot = (def: YearGoalDef, today = JULY) => footSaid(def, readYearGoal(def, today), today);
const ahead = (def: YearGoalDef, today = JULY) => aheadSaid(def, readYearGoal(def, today), today);
const percent = (def: YearGoalDef, today = JULY) => percentSaid(def, readYearGoal(def, today), today);
const end = (def: YearGoalDef, today = JULY) => endSaid(def, readYearGoal(def, today), today);

const sum = (target: number, done: number, over: Partial<YearGoalRow> = {}, day = '2027-01-02') =>
  yearGoal('sum', { target, ...over }, done ? [[day, done]] : []);
const books = (done: number, over: Partial<YearGoalRow> = {}) => sum(12, done, { unit: 'books', ...over });
const euros = (done: number, over: Partial<YearGoalRow> = {}) => sum(5000, done, { unit: '€', ...over });
const WEIGHT = { target: 75, start_value: 82, direction: 'down', counts: 'end', unit: 'kg', decimals: 1 } as const;
const weight = (written: [string, number][], over: Partial<YearGoalRow> = {}) =>
  yearGoal('value', { ...WEIGHT, ...over }, written);
const course = (results: number[], over: Partial<YearGoalRow> = {}) =>
  yearGoal(
    'average',
    { target: 8, direction: 'up', decimals: 1, ...over },
    results.map((n) => ['2027-02-01', n]),
  );
const list = (all: number, done: number, over: Partial<YearGoalRow> = {}) =>
  yearGoal(
    'checklist',
    over,
    Array.from({ length: all }, (_, i) => [`Item ${i}`, i < done ? '2027-02-01' : null]),
  );

describe('a number', () => {
  const goal = (over: Partial<YearGoalRow>) => yearGoal('sum', { target: 1, ...over }).goal;

  test('with its thousands grouped always, its own decimals and its unit after it, money too', () => {
    expect(amountText(goal({ unit: '€', decimals: 2 }), 2150.5)).toBe('2,150.5 €');
    expect(amountText(goal({ decimals: 3 }), 1_000_000_000.125)).toBe('1,000,000,000.125');
    expect(amountText(goal({ unit: '€' }), -200)).toBe('-200 €');
    setLanguage('es');
    expect(amountText(goal({ unit: '€', decimals: 2 }), 2150.5)).toBe('2.150,5 €');
    expect(amountText(goal({ unit: '€' }), 5000)).toBe('5.000 €');
  });

  test('a time in seconds or in minutes', () => {
    const [ms, hm] = [goal({ time_format: 'ms' }), goal({ time_format: 'hm' })];
    expect([1561, 59, 3750, 0].map((n) => amountText(ms, n))).toEqual(['26:01', '0:59', '1:02:30', '0:00']);
    expect([225, 60, 45, 0, -80].map((n) => amountText(hm, n))).toEqual(['3 h 45 min', '1 h', '45 min', '0 min', '-1 h 20 min']); // prettier-ignore
  });
});

describe('the number of a card', () => {
  test('of a sum, a checklist and done or not', () => {
    expect(number(books(7))).toBe('7 | of 12 books');
    expect(number(euros(2150))).toBe('2,150 € | of 5,000 €');
    expect(number(books(0), '2026-12-30')).toBe('12 | books');
    expect(number(euros(0), '2026-12-30')).toBe('5,000 €');
    expect(number(sum(12, 0), '2026-12-30')).toBe('12');
    expect(number(list(5, 3))).toBe('3 | of 5');
    expect(number(list(8, 3, { target: 5 }))).toBe('3 | of 5');
    expect(number(list(8, 0), '2026-12-30')).toBe('8 | to do');
    expect(number(yearGoal('once'))).toBe('Not yet');
    expect(number(yearGoal('once', { done_on: '2027-02-01' }))).toBe('Done!');
  });

  test('of a value: how far it is, or its number while nothing says where it is', () => {
    expect(number(weight([['2027-07-10', 77.6]]))).toBe('77.6 kg | 2.6 kg to go');
    expect(number(weight([]))).toBe('82 kg | 7 kg to go');
    expect(number(weight([['2027-07-10', 74.5]]))).toBe('74.5 kg | goal 75 kg');
    expect(number(weight([], { start_value: null, counts: 'any' }))).toBe('75 kg | is the goal');
    expect(number(weight([['2027-07-10', 1561]], { target: 1500, start_value: 1710, unit: null, decimals: 0, time_format: 'ms' }))).toBe('26:01 | 1:01 to go'); // prettier-ignore
  });

  test('of an average: never as if it met its number when it doesn’t', () => {
    expect(number(course([8.5, 7.4, 8.2, 8.7]))).toBe('8.2 | on average, 4 results');
    expect(number(course([8, 8, 7.99], { decimals: 2 }))).toBe('7.99 | on average, 3 results');
    expect(number(course([9]))).toBe('9 | on average, 1 result');
    expect(number(course([]))).toBe('8 | is the goal');
  });

  test('in Spanish', () => {
    setLanguage('es');
    expect(number(books(7))).toBe('7 | de 12 books');
    expect(number(weight([['2027-07-10', 77.6]]))).toBe('77,6 kg | faltan 2,6 kg');
    expect(number(weight([['2027-07-10', 76]]))).toBe('76 kg | falta 1 kg');
    expect(number(course([8.5, 7.4, 8.2, 8.7]))).toBe('8,2 | de media, 4 resultados');
    expect(number(yearGoal('once'))).toBe('Todavía no');
    // From a million on, Spanish has a third form of its plurals: the words are still Spanish.
    expect(number(weight([], { target: 9_000_000, start_value: 1, direction: 'up' }))).toBe(
      '1 kg | faltan 8.999.999 kg',
    );
  });
});

describe('how it is going', () => {
  test('going well: what each month or week takes, or what is left and the time', () => {
    expect(state(books(7))).toEqual(['arrow-up', 'Going well · 1 a month']);
    expect(state(euros(2650))).toEqual(['arrow-up', 'Going well · 429 € a month']);
    expect(state(books(9), '2027-05-01')).toEqual(['arrow-up', 'Going well · 3 to go in 8 months']);
    expect(state(sum(20, 15, { last_day: '2027-02-28' }), '2027-02-08')).toEqual(['arrow-up', 'Going well · 2 a week']);
    expect(state(list(5, 3))).toEqual(['arrow-up', 'Going well · 2 to go in 5 and a half months']);
    expect(state(weight([['2027-07-10', 77.6]]))).toEqual(['arrow-up', 'Going well · written on 10 July']);
  });

  test('behind, and far behind', () => {
    expect(state(euros(2150))).toEqual(['arrow-down', 'Behind · by now it would be 2,500 €']);
    expect(state(books(5))).toEqual(['arrow-down', 'Behind · by now it would be 6']);
    expect(state(weight([['2027-07-10', 81]]))).toEqual(['arrow-down', 'Behind · written on 10 July']);
    expect(state(books(5), '2027-10-10')).toEqual(['chevrons-down', 'Far behind · 7 to go in 2 and a half months']);
    expect(state(euros(500), '2027-12-20')).toEqual(['chevrons-down', 'Far behind · 4,500 € to go in 12 days']);
  });

  test('an average, for now', () => {
    expect(state(course([8.5]))).toEqual(['arrow-up', 'On target for now · decided on the last day']);
    expect(state(course([7]))).toEqual(['arrow-down', 'Off target for now · decided on the last day']);
  });

  test('what isn’t judged says why', () => {
    expect(state(books(0), '2027-01-20')).toEqual(['hourglass', 'Just started']);
    expect(state(course([]))).toEqual(['hourglass', 'Nothing written yet']);
    expect(state(books(0), '2026-12-30')).toEqual(['calendar-days', 'Starts on 1 January']);
    expect(state(books(0), '2025-12-30')).toEqual(['calendar-days', 'Starts on 1 January 2027']);
    expect(state(euros(2150, { last_day: null }))).toEqual([null, '43%, at your own pace']);
    expect(state(weight([['2027-07-10', 80]], { start_value: null, counts: 'any' }))).toEqual([
      null,
      'At your own pace',
    ]);
    expect(state(yearGoal('once'))).toBeNull();
  });

  test('reached, abandoned and out of time, with the day', () => {
    expect(state(books(14))).toEqual(['circle-check', 'Reached · on 2 January']);
    expect(state(books(3, { abandoned_on: '2027-03-04' }))).toEqual(['circle-pause', 'Abandoned · on 4 March']);
    expect(state(books(3), '2028-01-05')).toEqual(['hourglass', 'Out of time · ended on 31 December 2027']);
  });

  test('in Spanish, with the words of the pictures', () => {
    setLanguage('es');
    expect(state(books(7))).toEqual(['arrow-up', 'Va bien · 1 al mes']);
    expect(state(books(9), '2027-05-01')).toEqual(['arrow-up', 'Va bien · quedan 3 y 8 meses']);
    expect(state(euros(2150))).toEqual(['arrow-down', 'Atrasada · a este ritmo tocarían 2.500 €']);
    expect(state(books(5), '2027-10-10')).toEqual(['chevrons-down', 'Muy atrasada · quedan 7 y 2 meses y medio']);
    expect(state(books(11), '2027-08-17')).toEqual(['arrow-up', 'Va bien · queda 1 y 4 meses y medio']);
    expect(state(course([8.5]))).toEqual(['arrow-up', 'Cumple por ahora · se decide el último día']);
    expect(state(books(0), '2027-01-20')).toEqual(['hourglass', 'Acaba de empezar']);
    expect(state(books(0), '2026-12-30')).toEqual(['calendar-days', 'Empieza el 1 de enero']);
    expect(state(euros(2150, { last_day: null }))).toEqual([null, '43 %, a tu ritmo']);
    expect(state(sum(12, 12, {}, '2027-10-02'), '2027-10-05')).toEqual(['circle-check', 'Lograda · el 2 de octubre']);
  });
});

describe('the goal, open', () => {
  test('how long there is, and what it takes from now on when its state doesn’t say it', () => {
    expect(ahead(euros(2150))).toBe('5 and a half months to go. With 520 € a month you get there.');
    expect(ahead(books(5))).toBe('5 and a half months to go. With 2 a month you get there.');
    expect(ahead(books(7))).toBe('5 and a half months to go.'); // "Going well · 1 a month"
    expect(ahead(books(5), '2027-10-10')).toBe('2 and a half months to go. With 3 a month you get there.');
    expect(ahead(weight([['2027-07-10', 81]]))).toBe('5 and a half months to go.');
    expect(ahead(course([7]))).toBe('5 and a half months to go.');
    // Fewer than one a month: how many are left, unless the state says it.
    expect(ahead(list(5, 0), '2027-05-20')).toBe('7 and a half months to go. With 5 more you get there.');
    expect(ahead(books(5), '2027-12-31')).toBe('1 day to go.');
  });

  test('and nothing of one with no last day, before it starts, or that isn’t active', () => {
    expect(ahead(books(7, { last_day: null }))).toBeNull();
    expect(ahead(books(0), '2026-12-30')).toBeNull();
    expect([ahead(books(14)), ahead(books(3), '2028-01-05'), ahead(books(3, { abandoned_on: '2027-03-04' }))]).toEqual([
      null,
      null,
      null,
    ]);
  });

  test('its percentage, once: never where the state has it, before it starts, or for a kind with none', () => {
    expect([percent(euros(2150)), percent(books(14)), percent(weight([['2027-07-10', 77.6]]))]).toEqual(['43%', '116%', '62%']); // prettier-ignore
    expect(percent(euros(2150, { last_day: null }))).toBeNull();
    expect([percent(books(0), '2026-12-30'), percent(course([7])), percent(yearGoal('once'))]).toEqual([null, null, null]); // prettier-ignore
  });

  test('what was added or taken away, with its sign', () => {
    const { goal } = euros(0);
    expect([signed(goal, 300), signed(goal, -1000), signed(goal, 0)]).toEqual(['+300 €', '−1,000 €', '0 €']);
    expect(signed(books(0).goal, 1)).toBe('+1');
  });

  test('how many items are left, or how many more there are', () => {
    expect([toGoSaid(9, 9), toGoSaid(2, 5), toGoSaid(0, 3), toGoSaid(0, 0)]).toEqual([
      '9 to go',
      '2 of these 5 to go',
      '3 more, if you like',
      '0 to go',
    ]);
  });

  test('in Spanish', () => {
    setLanguage('es');
    expect(ahead(euros(2150))).toBe('Quedan 5 meses y medio. Con 520 € al mes llegas.');
    expect(ahead(books(5), '2027-12-31')).toBe('Queda 1 día.');
    expect(percent(euros(2150))).toBe('43\u00a0%');
  });
});

test('until when, at the foot', () => {
  expect(foot(books(7))).toBe('Until 31 Dec');
  expect(foot(books(7, { last_day: '2031-12-31' }))).toBe('Until 31 Dec 2031');
  expect(foot(books(7, { last_day: null }))).toBe('Until I reach it');
  expect(foot(books(14))).toBe('You can go on until 31 Dec');
  expect(foot(books(14, { last_day: null }))).toBe('You can go on');
  expect(foot(yearGoal('once', { done_on: '2027-02-01' }))).toBeNull();
  expect(foot(books(0), '2027-01-01')).toBe('Until 31 Dec');
  expect(foot(books(0), '2026-12-30')).toBe('1 Jan to 31 Dec 2027');
  // Its state says when it ended.
  expect([foot(books(3), '2028-01-05'), foot(books(3, { abandoned_on: '2027-03-04' }))]).toEqual([null, null]);
  setLanguage('es');
  expect(foot(books(14))).toBe('Puedes seguir hasta el 31 dic');
  expect(foot(books(7, { last_day: null }))).toBe('Hasta que lo consiga');
});

test('how it ended, with no party and no reproach', () => {
  const [after, given] = ['2028-01-05', { abandoned_on: '2027-03-04' }];
  expect(end(books(8), after)).toBe('Got to 8 of 12 books · ended on 31 December 2027');
  expect(end(list(5, 3), after)).toBe('Got to 3 of 5 · ended on 31 December 2027');
  expect(end(weight([['2027-07-10', 77.6]]), after)).toBe('Got to 77.6 kg · goal 75 kg · ended on 31 December 2027');
  expect(end(course([]), after)).toBe('Nothing written · goal 8 · ended on 31 December 2027');
  expect(end(yearGoal('once'), after)).toBe('Ended on 31 December 2027. Did you do it?');
  expect(end(books(3, given))).toBe('Got to 3 of 12 books · abandoned on 4 March');
  expect(end(yearGoal('once', given))).toBe('Abandoned on 4 March');
  expect(end(sum(300, 340, { unit: 'km' }))).toBe('340 of 300 km');
  expect(end(course([8.1]), after)).toBe('8.1 on average');
  const marathon = { name: 'Run a marathon', done_on: '2027-02-01' };
  expect(end(yearGoal('once', { ...marathon, done_words: 'In Valencia, at last' }))).toBe('In Valencia, at last');
  expect(end(yearGoal('once', { ...marathon, done_words: 'Run a marathon' }))).toBeNull();
  setLanguage('es');
  expect(end(books(8), after)).toBe('Llegó a 8 de 12 books · acabó el 31 de diciembre de 2027');
  expect(end(yearGoal('once'), after)).toBe('Acabó el 31 de diciembre de 2027. ¿La lograste?');
});

test('how a reached one went, for its event: how long it took, and what it has past its number', () => {
  const went = (def: YearGoalDef, today = JULY) => wentSaid(def, readYearGoal(def, today), today);
  const run = (n: number, over: Partial<YearGoalRow> = {}) => sum(300, n, { unit: 'km', ...over }, '2027-05-31');
  expect(went(run(340), '2028-01-05')).toBe('In 5 months. You ended with 340 km.');
  expect(went(run(340))).toBe('In 5 months. You are at 340 km now.');
  expect(went(run(300))).toBe('In 5 months.');
  expect(went(run(340, { last_day: null }))).toBe('In 5 months. You are at 340 km now.');
  // Counted one by one, without its unit, as every sentence with it.
  expect(went(books(14, {}), '2028-01-05')).toBe('In 2 days. You ended with 14.');
  expect(went(list(3, 3, { target: 2 }), '2028-01-05')).toBe('In 1 month. You ended with 3.');
  expect(went(weight([['2027-07-10', 74.5]]), '2028-01-05')).toBe('In 12 months. You ended with 74.5 kg.');
  expect(went(course([8.1]), '2028-01-05')).toBe('In 12 months. You ended with 8.1 on average.');
  expect(went(yearGoal('once', { done_on: '2027-01-01' }))).toBe('In 1 day.');
  // One that isn't reached any more, and kept its event, has nothing to say.
  expect(went(run(200))).toBeNull();
  setLanguage('es');
  expect(went(run(340), '2028-01-05')).toBe('En 5 meses. Terminaste con 340 km.');
  expect(went(run(340))).toBe('En 5 meses. Ya vas por 340 km.');
});

test('one just reached: what was done and how long it took, how long before its day, and until when it can go on', () => {
  const party = (def: YearGoalDef, today = JULY) => {
    const reading = readYearGoal(def, today);
    expect(reading.day).not.toBeNull();
    return [feat(def, reading, today), goesOnSaid(def, reading, today)];
  };
  const on = (day: string, over: Partial<YearGoalRow> = {}) => sum(12, 12, { unit: 'books', ...over }, day);
  const until = 'You can go on adding until 31 December.';
  // The same unit is said once, a different one both times.
  expect(party(on('2027-10-31'), '2027-10-31')).toEqual(['12 books in 10 months, 2 before your day', until]);
  expect(party(on('2027-07-15'))).toEqual([
    '12 books in 6 and a half months, 5 and a half months before your day',
    until,
  ]);
  expect(party(on('2027-01-01'), '2027-01-01')).toEqual(['12 books in 1 day, 12 months before your day', until]);
  // On its last day, with none, and once its term is over.
  expect(party(on('2027-12-31'), '2027-12-31')).toEqual(['12 books in 12 months', until]);
  expect(party(on('2027-05-31', { last_day: null }))).toEqual(['12 books in 5 months', 'You can go on adding.']);
  expect(party(on('2027-10-31'), '2028-01-05')[1]).toBeNull();
  // More than was asked for, a list with some left and one with none, a value on the way, and what its end decides.
  expect(party(sum(300, 340, { unit: 'km' }, '2027-05-31'))[0]).toBe('340 km in 5 months, 7 before your day');
  expect(party(list(5, 3, { target: 3 }))).toEqual([
    '3 of 3 in 1 month, 11 before your day',
    'You can go on until 31 December.',
  ]);
  expect(party(list(3, 3))[1]).toBeNull();
  const down = weight([['2027-05-31', 74.5]], { counts: 'any' });
  expect(party(down)[0]).toBe('74.5 kg in 5 months, 7 before your day');
  expect(party(weight([['2027-05-31', 74.5]]), '2028-01-05')).toEqual(['74.5 kg in 12 months', null]);
  expect(party(course([8.1]), '2028-01-05')).toEqual(['8.1 on average in 12 months', null]);
  // Yes or no: since when it was a goal.
  const done = { done_on: '2027-07-07' };
  expect(party(yearGoal('once', done))).toEqual(['It was your goal since January', null]);
  expect(party(yearGoal('once', { ...done, first_day: '2026-03-02' }))[0]).toBe('It was your goal since March 2026');
  setLanguage('es');
  expect(party(on('2027-10-31'), '2027-10-31')).toEqual([
    '12 books en 10 meses, 2 antes de tu fecha',
    'Puedes seguir sumando hasta el 31 de diciembre.',
  ]);
  expect(party(yearGoal('once', done))[0]).toBe('Era tu meta desde enero');
});

test('one that waits, on the Log: what is asked over its name, and how it is under it', () => {
  const waits = (def: YearGoalDef, today = '2027-07-17') => {
    const { asks, how } = waitingSaid(def, readYearGoal(def, today), waitingFor(def, today)!.why, today);
    return [asks, how];
  };
  const CHECK = { reminders: 'half', checked_on: '2027-01-01' } as const;
  const check = (how: string) => ['Check your goal', how];
  expect(waits(books(7, CHECK))).toEqual(check('7 of 12 books · going well'));
  expect(waits(weight([['2027-07-10', 77.6]], CHECK))).toEqual(check('77.6 kg · going well'));
  expect(waits(weight([], CHECK))).toEqual(check('Nothing written yet'));
  expect(waits(course([8.1], CHECK))).toEqual(check('8.1 on average · on target for now'));
  expect(waits(list(5, 1, CHECK))).toEqual(check('1 of 5 · behind'));
  expect(waits(yearGoal('once', CHECK))).toEqual(check('Not yet · until 31 Dec'));
  const after = '2028-01-05';
  const ended = 'Ended on 31 December 2027';
  expect(waits(books(8), after)).toEqual(['The time is up. Got to 8 of 12 books', ended]);
  expect(waits(yearGoal('once'), after)).toEqual(['The time is up. Did you do it?', ended]);
  expect(waits(weight([['2027-07-10', 77.6]]), after)).toEqual([
    'The time is up. Got to 77.6 kg',
    'Goal 75 kg · ended on 31 December 2027',
  ]);
  expect(waits(course([]), after)).toEqual(['The time is up. Nothing written', 'Goal 8 · ended on 31 December 2027']);
  expect(waits(course([8.1]), after)).toEqual(['The time is up. See how it ended', ended]);
  setLanguage('es');
  expect(waits(books(7, CHECK))).toEqual(['Revisa tu meta', '7 de 12 books · va bien']);
  expect(waits(yearGoal('once'), after)).toEqual([
    'Se acabó el plazo. ¿La lograste?',
    'Terminó el 31 de diciembre de 2027',
  ]);
});

test('a number has no zeros it wasn’t written with, whatever decimals its goal admits', () => {
  expect(number(weight([], { decimals: 3 }))).toBe('82 kg | 7 kg to go');
  expect(number(weight([['2027-07-10', 77.6]], { decimals: 3 }))).toBe('77.6 kg | 2.6 kg to go');
  expect(number(course([8], { decimals: 2 }))).toMatch(/^8 \|/);
  setLanguage('es');
  expect(number(weight([['2027-07-10', 78]], { decimals: 3 }))).toBe('78 kg | faltan 3 kg');
});

test('what one being made will take, from its first day or today, and in all when it is less than one each month', () => {
  expect(takesSaid(books(0), '2027-01-01')).toBe('1 a month');
  expect(takesSaid(books(0), JULY)).toBe('3 a month');
  expect(takesSaid(books(0, { first_day: '2027-12-01' }), JULY)).toBe('3 a week');
  expect(takesSaid(sum(3, 0, { first_day: '2027-01-01', last_day: '2027-08-31' }), '2027-01-01')).toBe('3 in 8 months');
  expect(takesSaid(euros(0), '2027-01-01')).toBe('417 € a month');
  // Nothing to count, or no last day to share it over.
  expect(takesSaid(books(0, { last_day: null }), JULY)).toBeNull();
  expect(takesSaid(yearGoal('once'), JULY)).toBeNull();
  expect(takesSaid(yearGoal('average', { target: 8, direction: 'up' }), JULY)).toBeNull();
  setLanguage('es');
  expect(takesSaid(books(0), '2027-01-01')).toBe('1 al mes');
});

test('the heading counts only what is judged, far behind as behind; on a phone, how many there are', () => {
  const goals = [books(7), euros(2150), weight([['2027-07-10', 77.6]]), course([8.5]), list(5, 3), yearGoal('once')];
  const states = goals.map((g) => stateOf(g, readYearGoal(g, JULY), JULY));
  expect(activeSaid(states, false)).toBe('6 goals · 4 going well, 1 behind');
  expect(activeSaid(states, true)).toBe('6 goals');
  expect(activeSaid(states.slice(5), false)).toBe('1 goal');
  expect(activeSaid([{ is: 'far_behind' }, { is: 'off_target' }], false)).toBe('2 goals · 2 behind');
  setLanguage('es');
  expect(activeSaid(states, false)).toBe('6 metas · 4 van bien, 1 atrasada');
});

test('no goal is ever called failed, whatever it is and in both languages', () => {
  const { next: random } = seeded(2744);
  for (const language of ['en', 'es']) {
    setLanguage(language);
    for (let n = 0; n < 1500; n++) {
      const def = randomYearGoal(random);
      const today = addDays(def.goal.first_day, Math.floor(random() * 900) - 60);
      const all = [number(def, today), JSON.stringify(state(def, today)), foot(def, today) ?? ''];
      if (readYearGoal(def, today).group !== 'active') all.push(end(def, today) ?? '');
      const said = all.join(' ');
      expect(said).not.toMatch(/fail|fracas|yearGoals\.|undefined|NaN|\{\{|null null/i);
      expect(said.length).toBeGreaterThan(3);
    }
  }
});
