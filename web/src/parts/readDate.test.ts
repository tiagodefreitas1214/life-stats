// A typed date: every way of writing it, in both languages, and what is said of what can't be read or chosen.
import { afterEach, describe, expect, test } from 'vitest';
import { setLanguage } from '../i18n';
import { addDays, listDays } from '../util';
import { dateProblem, isDay, readDate, writeDate, type ReadOptions } from './readDate';

const NOW = '2026-12-27';
const past: ReadOptions = { today: NOW, max: NOW };
const read = (text: string, options: ReadOptions = past) => {
  const r = readDate(text, options);
  return r.day ?? r.problem;
};
afterEach(() => setLanguage('en'));

describe('the ways of writing a day', () => {
  test.each([
    '22 dec 2026',
    '22 Dec 2026',
    '22 December 2026',
    '22 dic 2026',
    '22 dic. 2026',
    '22 de diciembre de 2026',
    '22 de Diciembre del 2026',
    '22nd of December, 2026',
    'December 22, 2026',
    '22/12',
    '22/12/2026',
    '22/12/26',
    '22.12.26',
    '22.12',
    '22-12-2026',
    '22 12 2026',
    '22dec2026',
    '  22 / 12  ',
    '2026-12-22',
    '2026/12/22',
    '2026.12.22',
    '22 decem',
  ])('“%s” is 22 December 2026', (text) => {
    expect(read(text)).toBe('2026-12-22');
  });

  test('the words for near days, in either language', () => {
    expect([read('today'), read('Hoy'), read('yesterday'), read('ayer')]).toEqual([
      NOW,
      NOW,
      '2026-12-26',
      '2026-12-26',
    ]);
    const any: ReadOptions = { today: NOW };
    expect([read('tomorrow', any), read('mañana', any), read('Mañana')]).toEqual(['2026-12-28', '2026-12-28', 'late']);
  });

  test('every month by its name, whole or in three letters, in both languages', () => {
    for (const l of ['en-GB', 'es-ES'])
      for (let m = 0; m < 12; m++) {
        const at = new Date(Date.UTC(2026, m, 5));
        const name = new Intl.DateTimeFormat(l, { month: 'long', timeZone: 'UTC' }).format(at);
        const day = `2026-${String(m + 1).padStart(2, '0')}-05`;
        expect(read(`5 ${name} 2026`)).toBe(day);
        expect(read(`5 ${name.slice(0, 3)} 2026`)).toBe(day);
      }
    expect(read('5 setiembre 2026')).toBe('2026-09-05');
  });

  test('the day comes first, always: 3/4 is 3 April, and 12/22 isn’t a day', () => {
    expect(read('3/4')).toBe('2026-04-03');
    expect(read('12/22')).toBe('none');
    expect(read('12/22/2026')).toBe('none');
  });

  test('a year in two figures is of this century, or of the last one when that can’t be chosen', () => {
    expect(read('22/12/98')).toBe('1998-12-22');
    expect(read('22/12/98', { today: NOW })).toBe('2098-12-22');
    expect(read('5/1/27')).toBe('1927-01-05');
    expect(read('5/1/27', { today: NOW, min: '2020-01-01', max: NOW })).toBe('late');
  });
});

describe('with no year', () => {
  test('the last such day that can be chosen', () => {
    expect([read('27/12'), read('28/12'), read('1/1')]).toEqual(['2026-12-27', '2025-12-28', '2026-01-01']);
    expect(read('5/3', { today: NOW, max: '2024-06-01' })).toBe('2024-03-05');
    expect(read('5/3', { today: NOW, min: '2026-04-01', max: NOW })).toBe('early');
  });

  test('where the date is to come, the next one', () => {
    const toCome: ReadOptions = { today: NOW, min: NOW, toCome: true };
    expect([read('27/12', toCome), read('26/12', toCome), read('3 jan', toCome)]).toEqual([
      '2026-12-27',
      '2027-12-26',
      '2027-01-03',
    ]);
    // From a first day that has gone by, the next one from there: a pause can be over already.
    expect(read('20/12', { today: NOW, min: '2026-12-10', toCome: true })).toBe('2026-12-20');
  });

  test('29 February is the one of a year that has it', () => {
    expect(read('29/2')).toBe('2024-02-29');
    expect(read('29 feb', { today: NOW, min: NOW, toCome: true })).toBe('2028-02-29');
    expect(read('29/2/2026')).toBe('none');
    expect(read('29/2/24')).toBe('2024-02-29');
  });
});

test('what isn’t a date, and a day that doesn’t exist', () => {
  for (const text of ['abc', '22', 'dec', '22 xyz', '22/12/2', '22/12/206', '1 2 3 4', '22:12', '-', '??', '22+12'])
    expect(read(text), text).toBe('unclear');
  for (const text of ['31/4', '31/4/2026', '0/5', '32/1', '30 feb', '5/13', '5/0', '2026-13-01', '2026-02-30'])
    expect(read(text), text).toBe('none');
});

test('each problem in words, in the page’s language', () => {
  const some: ReadOptions = { today: NOW, min: '2026-02-03', max: '2026-12-20' };
  expect(dateProblem('', past)).toBeNull();
  expect(dateProblem('2026-12-22', past)).toBeNull();
  expect(dateProblem('22 xyz', past)).toBe('That isn’t a date yet. Write it like “22 Dec 2026” or “22/12”.');
  expect(dateProblem('31/4', past)).toBe('There is no such day. The day goes first, as in “22/12”.');
  expect(dateProblem('28/12/2026', past)).toBe('Choose today or a day before it.');
  expect(dateProblem('2026-12-28', past)).toBe('Choose today or a day before it.');
  expect(dateProblem('1/2/2026', some)).toBe('The first day you can choose is 3 Feb 2026.');
  expect(dateProblem('2026-12-21', some)).toBe('The last day you can choose is 20 Dec 2026.');
  setLanguage('es');
  expect(dateProblem('1/2/2026', some)).toBe('El primer día que puedes elegir es el 3 feb 2026.');
  expect(writeDate('2026-12-22')).toBe('22 dic 2026');
});

test('only a day the calendar has is a day', () => {
  expect(['2026-12-22', '2024-02-29'].map(isDay)).toEqual([true, true]);
  expect(['', '22/12', '2026-02-29', '2026-13-01', '2026-1-1', 'today'].map(isDay)).toEqual(Array(6).fill(false));
});

test('every day of three years is read back as the box writes it, in both languages', () => {
  for (const l of ['en', 'es'] as const) {
    setLanguage(l);
    for (const day of listDays('2024-01-01', NOW)) {
      expect(read(writeDate(day))).toBe(day);
      const [y, m, d] = day.split('-');
      expect(read(`${d}/${m}/${y}`)).toBe(day);
      if (day > addDays(NOW, -365)) expect(read(`${Number(d)}.${Number(m)}`)).toBe(day);
    }
  }
});
