import { afterEach, expect, test } from 'vitest';
import { linkWords, signedStrength } from '../correlate';
import { setLanguage } from '../i18n';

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
  expect(signedStrength(r)).toBe(label);
  setLanguage('es');
  expect(linkWords(r)).toBe(frase);
  expect(signedStrength(r)).toBe(etiqueta);
});
