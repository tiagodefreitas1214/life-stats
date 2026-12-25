// Three weeks of made-up days for the correlation tests: happiness follows sleep exactly, energy goes against it,
// the gym every other day, coffee never changes and screen time is never logged. No vitest import here.
import { groupedDefs } from '../data';
import { shownOf, type Shown } from '../stats';
import { defOf, logged, type Seed } from '../testing/fixtures';
import type { TestDefs } from '../testing/definitions';
import { metricId } from '../testing/local';
import { listDays } from '../util';

export const FROM = '2026-11-02';
export const TO = '2026-11-22';

/** The log for seedStore: these days, nothing else. */
export const corrLog = (): Seed => ({
  log: listDays(FROM, TO).map((day, i) => {
    const sleep = 6 + (i % 3);
    return logged(day, { sleep, gym: i % 2 === 0 ? 1 : 0, coffee: 2, happy: sleep, energy: 10 - sleep });
  }),
});

/** A test metric as the correlations show it at the end of the range. */
export const shownAt = (key: string): Shown => shownOf(defOf(key), TO)!;
/** Every metric, by category, as the panel lists them. */
export const allShown = (): Shown[] =>
  groupedDefs()
    .flatMap((g) => g.metrics)
    .map((def) => shownOf(def, TO))
    .filter((s): s is Shown => s !== null);
/** A pair's key in a map of cells: "<id>|<id>". */
export const pairKey = (a: string, b: string) => metricId(a) + '|' + metricId(b);

// Every kind of metric, for the words and the drawings of a pair: a total, an average of hours, a rating, one of few
// values, levels, a weight, a yes or no, one with "none at all", and one with two words of the maker's and no goal.
const LEVELS: [string, null][] = [
  ['Low', null],
  ['Medium', null],
  ['High', null],
];
export const KINDS = {
  metrics: [
    { key: 'coffee', metric: { name: 'Coffee', summary: 'total' }, version: { type: 'number', unit: 'cups' } },
    { key: 'sleep', metric: { name: 'Sleep', summary: 'average' }, version: { type: 'number', unit: 'h' } },
    { key: 'energy', metric: { name: 'Energy' }, version: { type: 'scale', min: 0, max: 10, step: 1 } },
    { key: 'focus', metric: { name: 'Focus' }, version: { type: 'scale', min: 0, max: 3, step: 1 } },
    { key: 'stress', metric: { name: 'Stress' }, version: { type: 'level' }, levels: LEVELS },
    { key: 'weight', metric: { name: 'Weight', summary: 'average' }, version: { type: 'number', unit: 'kg' } },
    { key: 'gym', metric: { name: 'Gym' }, version: { type: 'bool' } },
    { key: 'alcohol', metric: { name: 'Alcohol' }, version: { type: 'bool' }, goal: { direction: 'none' } },
    { key: 'place', metric: { name: 'Workplace' }, version: { type: 'bool', yes_label: 'Office', no_label: 'Home' } },
  ],
} satisfies TestDefs;
