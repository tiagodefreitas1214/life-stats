// One pair in words: a link's strength and direction, a square of the grid, and a yes/no habit against a number.
import { afterEach, expect, test } from 'vitest';
import { setLanguage } from '../i18n';
import type { TestDefs } from '../testing/definitions';
import { seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { FROM, TO, allShown, corrLog, pairKey, shownAt } from './fixtures';
import { cellsFor, columnsOf } from './pairs';
import { calledOf, cellTitle, doubtText, groupSentence, linkWords, pairSentence } from './words';

afterEach(() => setLanguage('en'));

// ------------------------------------------------------------ a link in words
// One r for each strength on both sides of zero: the sentence ("a moderate positive link") and the label ("moderate
// positive"), in English and in Spanish, where the strength comes after the direction.
const LINKS: [r: number, sentence: string, label: string, frase: string, etiqueta: string][] = [
  [0, 'no clear link', 'no clear link', 'ninguna relación clara', 'ninguna relación clara'],
  [0.05, 'no clear link', 'no clear link', 'ninguna relación clara', 'ninguna relación clara'],
  [-0.05, 'no clear link', 'no clear link', 'ninguna relación clara', 'ninguna relación clara'],
  [0.2, 'a weak positive link', 'weak positive', 'una relación positiva débil', 'positiva débil'],
  [-0.2, 'a weak negative link', 'weak negative', 'una relación negativa débil', 'negativa débil'],
  [0.4, 'a moderate positive link', 'moderate positive', 'una relación positiva moderada', 'positiva moderada'],
  [-0.4, 'a moderate negative link', 'moderate negative', 'una relación negativa moderada', 'negativa moderada'],
  [0.6, 'a strong positive link', 'strong positive', 'una relación positiva fuerte', 'positiva fuerte'],
  [-0.6, 'a strong negative link', 'strong negative', 'una relación negativa fuerte', 'negativa fuerte'],
  [
    0.85,
    'a very strong positive link',
    'very strong positive',
    'una relación positiva muy fuerte',
    'positiva muy fuerte',
  ],
  [
    -0.85,
    'a very strong negative link',
    'very strong negative',
    'una relación negativa muy fuerte',
    'negativa muy fuerte',
  ],
];

test.each(LINKS)('a link of r = %s in words, in English and in Spanish', (r, sentence, label, frase, etiqueta) => {
  expect(linkWords(r)).toBe(sentence);
  expect(linkWords(r, 'label')).toBe(label);
  setLanguage('es');
  expect(linkWords(r)).toBe(frase);
  expect(linkWords(r, 'label')).toBe(etiqueta);
});

// ------------------------------------------------------------ a link as a sentence
// Every kind of metric, first and second: a total, an average of hours, a rating, levels, a weight, a yes or no, one with
// "none at all", and one with two words of the maker's and no goal.
const LEVELS: [string, null][] = [
  ['Low', null],
  ['Medium', null],
  ['High', null],
];
const KINDS = {
  metrics: [
    { key: 'coffee', metric: { name: 'Coffee', summary: 'total' }, version: { type: 'number', unit: 'cups' } },
    { key: 'sleep', metric: { name: 'Sleep', summary: 'average' }, version: { type: 'number', unit: 'h' } },
    { key: 'energy', metric: { name: 'Energy' }, version: { type: 'scale', min: 0, max: 10, step: 1 } },
    { key: 'stress', metric: { name: 'Stress' }, version: { type: 'level' }, levels: LEVELS },
    { key: 'weight', metric: { name: 'Weight', summary: 'average' }, version: { type: 'number', unit: 'kg' } },
    { key: 'gym', metric: { name: 'Gym' }, version: { type: 'bool' } },
    { key: 'alcohol', metric: { name: 'Alcohol' }, version: { type: 'bool' }, goal: { direction: 'none' } },
    { key: 'place', metric: { name: 'Workplace' }, version: { type: 'bool', yes_label: 'Office', no_label: 'Home' } },
  ],
} satisfies TestDefs;

test('every kind of metric reads well first and second, going up and down', () => {
  seedStore({ defs: KINDS });
  const all = allShown();
  const of = (name: string) => all.find((s) => s.name === name)!;
  const said = (a: string, b: string, r = 0.5, lag = 0) => pairSentence({ a: of(a), b: of(b) }, r, lag);
  expect(said('Sleep', 'Energy')).toBe('More Sleep, more Energy');
  expect(said('Sleep', 'Energy', -0.5)).toBe('More Sleep, less Energy');
  expect(said('Coffee', 'Stress', 0.5, 1)).toBe('More Coffee, more Stress the next day');
  expect(said('Weight', 'Weight', 0.5, 1)).toBe('Higher Weight, higher Weight the next day');
  expect(said('Energy', 'Weight', -0.5)).toBe('More Energy, lower Weight');
  expect(said('Gym', 'Energy')).toBe('Days with Gym: more Energy');
  expect(said('Energy', 'Gym', -0.5)).toBe('More Energy, Gym less often');
  expect(said('Alcohol', 'Gym', -0.5, 1)).toBe('Days with Alcohol: Gym less often the next day');
  expect(said('Workplace', 'Stress')).toBe('Days with “Office”: more Stress');
  expect(said('Stress', 'Workplace')).toBe('More Stress, “Office” more often');
  setLanguage('es');
  for (const a of all)
    for (const b of all)
      for (const r of [0.5, -0.5])
        for (const lag of [0, 1]) {
          const text = pairSentence({ a, b }, r, lag);
          expect(text).not.toMatch(/corr\.|undefined|{{/);
          // Both names are in it, in this order: the page marks them as the user's.
          expect(text.indexOf(calledOf(b), text.indexOf(calledOf(a)) + calledOf(a).length)).toBeGreaterThan(0);
        }
  expect(said('Sleep', 'Weight', -0.5)).toBe('Más Sleep, menos Weight');
  expect(said('Gym', 'Energy', 0.5, 1)).toBe('Días con Gym: más Energy al día siguiente');
});

test('a link that isn’t sure says so, with its days', () => {
  seedStore(corrLog());
  const cell = cellsFor(allShown(), columnsOf(listDays(FROM, TO)), 0).get(pairKey('sleep', 'happy'))!;
  expect(doubtText(cell)).toBe('');
  expect(doubtText({ ...cell, n: 9, conf: 'tentative' })).toBe('Tentative, 9 days');
  expect(doubtText({ ...cell, conf: 'chance' })).toBe('Could easily be chance, 21 days');
});

// ------------------------------------------------------------ a pair in words
test('a square of the grid in words', () => {
  seedStore(corrLog());
  const cells = cellsFor(allShown(), columnsOf(listDays(FROM, TO)), 0);
  expect(cellTitle(cells.get(pairKey('sleep', 'happy'))!, 0)).toBe(
    'Sleep × Happiness: r = +1.00 (a very strong positive link), 21 days — fairly consistent',
  );
  expect(cellTitle(cells.get(pairKey('sleep', 'coffee'))!, 0)).toBe(
    'Sleep × Coffee: one of them never changed in this range',
  );
  expect(cellTitle(cells.get(pairKey('sleep', 'screen'))!, 1)).toBe(
    'Sleep → next day Screen time: only 0 days with both logged',
  );
});

test('a yes/no habit against a number, in words', () => {
  seedStore(corrLog());
  expect(groupSentence(shownAt('gym'), shownAt('sleep'), [1, 1, 0], [8, 6, 7])).toBe(
    'Days with Gym: Sleep averages 7 h (2 days). Days without: 7 h (1 day). A difference of 0 h.',
  );
  expect(groupSentence(shownAt('gym'), shownAt('sleep'), [1], [8])).toBe(
    'Days with Gym: Sleep averages 8 h (1 day). Days without: no days.',
  );
});
