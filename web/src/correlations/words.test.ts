// A link in words: its strength and direction, its sentence for every kind of metric, and a square of the grid.
import { afterEach, expect, test } from 'vitest';
import { setLanguage } from '../i18n';
import { seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { FROM, KINDS, TO, allShown, corrLog, pairKey } from './fixtures';
import { cellsFor, columnsOf } from './pairs';
import { calledOf, cellTitle, doubtText, linkWords, pairSentence } from './words';

afterEach(() => setLanguage('en'));

// ------------------------------------------------------------ a link in words
// One r for each strength on both sides of zero, in English and in Spanish, where the strength comes after the direction.
const LINKS: [r: number, sentence: string, frase: string][] = [
  [0, 'no clear link', 'ninguna relación clara'],
  [0.05, 'no clear link', 'ninguna relación clara'],
  [-0.05, 'no clear link', 'ninguna relación clara'],
  [0.2, 'a weak positive link', 'una relación positiva débil'],
  [-0.2, 'a weak negative link', 'una relación negativa débil'],
  [0.4, 'a moderate positive link', 'una relación positiva moderada'],
  [-0.4, 'a moderate negative link', 'una relación negativa moderada'],
  [0.6, 'a strong positive link', 'una relación positiva fuerte'],
  [-0.6, 'a strong negative link', 'una relación negativa fuerte'],
  [0.85, 'a very strong positive link', 'una relación positiva muy fuerte'],
  [-0.85, 'a very strong negative link', 'una relación negativa muy fuerte'],
];

test.each(LINKS)('a link of r = %s in words, in English and in Spanish', (r, sentence, frase) => {
  expect(linkWords(r)).toBe(sentence);
  setLanguage('es');
  expect(linkWords(r)).toBe(frase);
});

// ------------------------------------------------------------ a link as a sentence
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

// ------------------------------------------------------------ a square of the grid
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
