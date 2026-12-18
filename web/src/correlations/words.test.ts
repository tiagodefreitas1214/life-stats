// One pair in words: a link's strength and direction, a square of the grid, and a yes/no habit against a number.
import { afterEach, expect, test } from 'vitest';
import { groupedMetrics } from '../data';
import { setLanguage } from '../i18n';
import { TEST_CONFIG } from '../testing/config';
import { seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { FROM, TO, corrLog } from './fixtures';
import { cellsFor } from './pairs';
import { cellTitle, groupSentence, linkWords } from './words';

const metric = (key: string) => TEST_CONFIG.metrics.find((m) => m.key === key)!;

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

// ------------------------------------------------------------ a pair in words
test('a square of the grid in words', () => {
  seedStore(corrLog());
  const ms = groupedMetrics().flatMap((g) => g.metrics);
  const cells = cellsFor(ms, listDays(FROM, TO), 0);
  expect(cellTitle(cells.get('sleep|happy')!, 0)).toBe(
    'Sleep × Happiness: r = +1.00 (a very strong positive link), 21 days — fairly consistent',
  );
  expect(cellTitle(cells.get('sleep|coffee')!, 0)).toBe('Sleep × Coffee: one of them never changed in this range');
  expect(cellTitle(cells.get('sleep|screen')!, 1)).toBe('Sleep → next day Screen time: only 0 days with both logged');
});

test('a yes/no habit against a number, in words', () => {
  expect(groupSentence(metric('gym'), metric('sleep'), [1, 1, 0], [8, 6, 7])).toBe(
    'Days with Gym ✓: Sleep averages 7 h (2 days). Days without: 7 h (1 day). A difference of 0 h.',
  );
  expect(groupSentence(metric('gym'), metric('sleep'), [1], [8])).toBe(
    'Days with Gym ✓: Sleep averages 8 h (1 day). Days without: no days.',
  );
});
