// Three weeks of made-up days for the correlation tests: happiness follows sleep exactly, energy goes against it,
// the gym every other day, coffee never changes and screen time is never logged. No vitest import here.
import { groupedDefs } from '../data';
import { shownOf, type Shown } from '../stats';
import { defOf, logged, type Seed } from '../testing/fixtures';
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
