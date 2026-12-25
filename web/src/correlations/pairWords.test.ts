// The chosen pair in words: every kind of metric on each side, the same day and the next, in English and in Spanish.
import { afterEach, beforeEach, expect, test } from 'vitest';
import { setLanguage } from '../i18n';
import { seeded } from '../demo/random';
import type { Shown } from '../stats';
import { seedStore } from '../testing/fixtures';
import { KINDS, shownAt } from './fixtures';
import { answersOf, FEW, groupsOf, halvesOf, measureOf } from './groups';
import { confidenceOf, fisherCI, pearson } from './maths';
import type { PairFacts } from './pairs';
import {
  answerSaid,
  axisSaid,
  differenceSaid,
  goesAgainst,
  groupLines,
  groupSaid,
  halfSaid,
  halvesSaid,
  heightSaid,
  howAverage,
  measured,
  sentenceOf,
  sureHead,
  sureLines,
  whatSaid,
  type Said,
} from './pairWords';

beforeEach(() => seedStore({ defs: KINDS }));
afterEach(() => setLanguage('en'));

const KEYS = KINDS.metrics.map((m) => m.key);

function facts(a: Shown, b: Shown, xs: number[], ys: number[], lag = 0): PairFacts {
  const days = xs.map((_, i) => i);
  return { a, b, xs, ys, n: xs.length, r: pearson(xs, ys), lag, ds: days.map(String), ts: days };
}

/** Made-up days of one kind of metric. */
function daysOf(key: string, random: () => number, n: number): number[] {
  const one: Record<string, () => number> = {
    coffee: () => Math.floor(random() * 4),
    sleep: () => 5 + Math.floor(random() * 17) / 4,
    energy: () => Math.floor(random() * 11),
    focus: () => Math.floor(random() * 4),
    stress: () => Math.floor(random() * 3),
    weight: () => 70 + Math.floor(random() * 40) / 10,
  };
  return Array.from({ length: n }, one[key] ?? (() => (random() < 0.5 ? 1 : 0)));
}

/** What the two halves of these days are called. */
function halves(key: string, xs: number[]): [string, string] {
  const s = shownAt(key);
  const f = facts(
    s,
    shownAt('energy'),
    xs,
    xs.map((_, i) => i),
  );
  const said = halvesSaid(s, halvesOf(f, measureOf(f.b, f.ys))!);
  return [said.more.text, said.less.text];
}

test('the two halves are said the way each kind is', () => {
  expect(halves('sleep', [6, 7, 7.5, 8])).toEqual(['Days with 7.5 h or more of Sleep', 'Days with less Sleep']);
  expect(halves('coffee', [0, 0, 0, 2, 3])).toEqual(['Days with Coffee', 'Days without Coffee']);
  expect(halves('coffee', [0, 1, 2, 3])).toEqual(['Days with 2 cups or more of Coffee', 'Days with less Coffee']);
  expect(halves('energy', [4, 6, 7, 8])).toEqual(['Days with Energy at 7 or more', 'Days with Energy below 7']);
  expect(halves('energy', [4, 10, 10, 10])).toEqual(['Days with Energy at 10', 'Days with Energy below 10']);
  expect(halves('weight', [71, 72, 73, 74])).toEqual([
    'Days with Weight at 73 kg or more',
    'Days with Weight below 73 kg',
  ]);
  expect(halves('gym', [0, 1])).toEqual(['Days with Gym', 'Days without Gym']);
  expect(halves('place', [0, 1])).toEqual(['Days with “Office”', 'Days with “Home”']);
  // Only the lowest level is under the second, and nothing is over the highest.
  expect(halves('stress', [0, 0, 1, 2])).toEqual([
    'Days with Stress at “Medium” or above',
    'Days with Stress at “Low”',
  ]);
  expect(halves('stress', [1, 1, 2, 2])).toEqual(['Days with Stress at “High”', 'Days with Stress below “High”']);
});

test('one group is said by its answer, or by about how much', () => {
  const said = (key: string, xs: number[]) => {
    const s = shownAt(key);
    const f = facts(
      s,
      shownAt('energy'),
      xs,
      xs.map((_, i) => i % 9),
    );
    const answers = answersOf(s, xs);
    return groupsOf(f, measureOf(f.b, f.ys), answers).map((g) => groupSaid(s, g, !!answers).text);
  };
  expect(said('gym', [0, 1])).toEqual(['Days without Gym', 'Days with Gym']);
  expect(said('stress', [0, 2])).toEqual(['Days with Stress at “Low”', 'Days with Stress at “High”']);
  expect(said('focus', [1, 3])).toEqual(['Days with Focus at 1', 'Days with Focus at 3']);
  expect(said('coffee', [0, 0, 0, 2, 3])).toEqual(['Days without Coffee', 'Days with about 2.5 cups of Coffee']);
  expect(said('sleep', [6, 7, 8, 8])).toEqual(['Days with about 6.5 h of Sleep', 'Days with 8 h of Sleep']);
  expect(said('weight', [71, 72, 74, 74])).toEqual(['Days with Weight around 71.5 kg', 'Days with Weight at 74 kg']);
  expect(answerSaid(shownAt('gym'), 0)).toEqual({ text: 'Without Gym', user: true });
  expect(answerSaid(shownAt('place'), 1)).toEqual({ text: 'Office', user: true });
  expect(answerSaid(shownAt('stress'), 1)).toEqual({ text: 'Medium', user: true });
  expect(answerSaid(shownAt('focus'), 2)).toEqual({ text: '2', user: false });
});

test('the second metric: an average, a share of the days, or a share at a level; the next day is said', () => {
  const what = (key: string, ys: number[], lag = 0) => {
    const f = facts(
      shownAt('sleep'),
      shownAt(key),
      ys.map((_, i) => i),
      ys,
      lag,
    );
    const m = measureOf(f.b, ys);
    return [measured(f, m, m.kind === 'share' ? 0.454 : 6.788), whatSaid(f, m).text, heightSaid(f, m).text];
  };
  expect(what('energy', [6, 7])).toEqual(['6.79', 'Energy on average', 'Energy, 0 to 10']);
  expect(what('coffee', [1, 2], 1)).toEqual(['6.79 cups', 'Coffee the next day on average', 'Coffee the next day, cups a day']); // prettier-ignore
  expect(what('gym', [0, 1])).toEqual(['45%', 'with Gym', 'Days with Gym']);
  expect(what('place', [0, 1], 1)).toEqual(['45%', 'with “Office” the next day', 'Days with “Office” the next day']);
  expect(what('stress', [0, 1, 2, 0])[1]).toBe('with Stress at “Medium” or above');
  expect(what('stress', [0, 1, 2, 2])[1]).toBe('with Stress at “High”');
  expect(axisSaid(shownAt('stress')).text).toBe('Stress, level');
  expect(axisSaid(shownAt('sleep')).text).toBe('Sleep, hours');
});

test('the difference is the one between the two numbers as they are written', () => {
  const between = (key: string, more: number, less: number) => {
    const f = facts(shownAt('sleep'), shownAt(key), [1, 2], [0, 1]);
    const h = { from: 1, none: false, more: { value: more, n: 9 }, less: { value: less, n: 9 } };
    const { value, way } = differenceSaid(f, measureOf(f.b, f.ys), h);
    return way ? value + ' ' + way : value;
  };
  expect(between('energy', 7.076, 6.561)).toBe('0.52 points more'); // 7.08 and 6.56
  expect(between('energy', 6, 7)).toBe('1 point less');
  expect(between('energy', 6.001, 6.004)).toBe('None');
  expect(between('weight', 73.07, 73.19)).toBe('0.12 kg lower');
  expect(between('coffee', 2.5, 1)).toBe('1.5 cups more');
  expect(between('gym', 0.544, 0.486)).toBe('5 points more often'); // 54% and 49%
  expect(between('gym', 0.1, 0.11)).toBe('1 point less often');
});

test('the sentence: the link, that there is none clear, too few days, or a metric that never changed', () => {
  const say = (xs: number[], ys: number[], lag = 0, a = 'sleep', b = 'energy') => {
    const f = facts(shownAt(a), shownAt(b), xs, ys, lag);
    return sentenceOf(f, f.r === null ? null : confidenceOf(f.r, f.n)).text;
  };
  const up = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  expect(say(up, up)).toBe('More Sleep, more Energy.');
  expect(say(up, [...up].reverse(), 1)).toBe('More Sleep, less Energy the next day.');
  expect(say(up, [5, 1, 4, 2, 5, 1, 4, 2, 5])).toBe('No clear link between Sleep and Energy.');
  expect(say(up, [5, 1, 4, 2, 5, 1, 4, 2, 5], 1, 'gym', 'place')).toBe(
    'No clear link between Gym and “Office” the next day.',
  );
  expect(say([1, 2], [1, 2])).toBe(
    'Only 2 days with both logged in this range. At least 7 are needed before this means anything.',
  );
  expect(
    say(
      up,
      up.map(() => 3),
    ),
  ).toMatch(/^Energy was the same on every one of these days/);
});

test('a link that the two halves go against says that unusual days may be behind it', () => {
  // One day pulls the whole link up; without it, more goes with less.
  const xs = [1, 2, 3, 4, 5, 6, 7, 8, 60];
  const ys = [8, 7, 6, 5, 4, 3, 2, 1, 40];
  const f = facts(shownAt('coffee'), shownAt('coffee'), xs, ys, 1);
  const conf = confidenceOf(f.r, f.n);
  expect(f.r!).toBeGreaterThan(0.9);
  const low = { from: 6, none: false, more: { value: 1, n: 4 }, less: { value: 6, n: 5 } };
  expect(goesAgainst(f, low, conf)).toBe(true);
  expect(goesAgainst(f, { ...low, more: { value: 8, n: 4 } }, conf)).toBe(false);
  expect(goesAgainst(f, low, 'chance')).toBe(false); // no clear link to go against
  expect(sureLines(f, fisherCI(f.r, f.n), conf).at(-1)).toMatch(/one or two unusual days may be driving this/);
});

test('how sure: how strong in plain words, what it could be, and nothing reliable while no link is clear', () => {
  const up = Array.from({ length: 20 }, (_, i) => i);
  const f = facts(
    shownAt('sleep'),
    shownAt('energy'),
    up,
    up.map((v) => v + (v % 3)),
  );
  const conf = confidenceOf(f.r, f.n);
  expect(sureHead(f.r!, conf)).toBe('How sure is this? Fairly consistent.');
  expect(sureHead(0.05, 'chance')).toBe('How sure is this? Nothing reliable yet.');
  expect(sureLines(f, fisherCI(f.r, f.n), conf).slice(0, 2)).toEqual([
    'Based on 20 days with both logged.',
    'A very strong link: +0.99, where 0 is no link, +1 always together and −1 always opposite.',
  ]);
});

test('every pair of kinds, both ways, the same day and the next, with few days and with a year, in both languages', () => {
  const { next: random } = seeded(3);
  const texts = new Set<string>();
  for (const language of ['en', 'es'] as const) {
    setLanguage(language);
    for (const a of KEYS)
      for (const b of KEYS)
        for (const lag of [0, 1])
          for (const n of [7, 30, 365]) {
            const [xs, ys] = [daysOf(a, random, n), daysOf(b, random, n)];
            const f = facts(shownAt(a), shownAt(b), xs, ys, lag);
            const m = measureOf(f.b, ys);
            const answers = answersOf(f.a, xs);
            const groups = groupsOf(f, m, answers);
            const said: Said[] = [sentenceOf(f, f.r === null ? null : confidenceOf(f.r, n)), axisSaid(f.a), heightSaid(f, m), howAverage(f, m, groups, !!answers), ...groups.map((g) => groupSaid(f.a, g, !!answers))]; // prettier-ignore
            const h = halvesOf(f, m);
            if (h) said.push(...Object.values(halvesSaid(f.a, h)), halfSaid(f, m, h.more), halfSaid(f, m, h.less));
            for (const { text, names } of said) {
              expect(text).not.toMatch(/corr\.|undefined|NaN|\{\{/);
              // Each name is where the page marks it as the user's, in the order they are given.
              let from = 0;
              for (const name of names) {
                const at = text.indexOf(name, from);
                expect(at, name + ' in: ' + text).toBeGreaterThanOrEqual(0);
                from = at + name.length;
              }
            }
            for (const g of groups) for (const line of groupLines(f, g, g.n < FEW)) texts.add(line);
            if (h) texts.add(Object.values(differenceSaid(f, m, h)).join(' '));
            if (f.r !== null) sureLines(f, fisherCI(f.r, n), confidenceOf(f.r, n)).forEach((x) => texts.add(x));
          }
  }
  for (const text of texts) expect(text).not.toMatch(/corr\.|undefined|NaN|\{\{/);
});
