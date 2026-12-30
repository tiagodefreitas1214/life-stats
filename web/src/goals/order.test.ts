import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { inAlphabet } from './order';

const ordered = (names: string[], language: string) =>
  inAlphabet(
    names.map((name, i) => ({ id: `${i}`, name })),
    language,
  ).map((i) => i.name);

test('accents and capitals don’t count', () => {
  expect(ordered(['Zamora', 'ávila', 'Oslo', 'Ámsterdam', 'atenas'], 'es')).toEqual([
    'Ámsterdam',
    'atenas',
    'ávila',
    'Oslo',
    'Zamora',
  ]);
  expect(ordered(['Éclair', 'apple pie', 'Flan', 'Eggs'], 'en')).toEqual(['apple pie', 'Éclair', 'Eggs', 'Flan']);
});

test('numbers count as numbers', () => {
  expect(ordered(['Chapter 10', 'Chapter 2', 'chapter 1', '30', '4'], 'en')).toEqual([
    '4',
    '30',
    'chapter 1',
    'Chapter 2',
    'Chapter 10',
  ]);
});

test('each language has its own: "ñ" is a letter in Spanish, and an "n" in English', () => {
  const names = ['Nuez', 'Ñame', 'Nabo'];
  expect(ordered(names, 'es')).toEqual(['Nabo', 'Nuez', 'Ñame']);
  expect(ordered(names, 'en')).toEqual(['Nabo', 'Ñame', 'Nuez']);
});

test('the same items are always in the same order, whatever order they come in, two with one name too', () => {
  const items = ['Café', 'cafe', 'Cafe', 'café', 'café', 'Té 2', 'Té 10', '', 'Zumo'].map((name, i) => ({
    id: `${i}`,
    name,
  }));
  const { next } = seeded(27);
  const one = inAlphabet(items, 'es');
  for (let n = 0; n < 50; n++) {
    const shuffled = [...items].sort(() => next() - 0.5);
    expect(inAlphabet(shuffled, 'es')).toEqual(one);
  }
  expect(items.map((i) => i.id)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8']); // what it was given stays
});
