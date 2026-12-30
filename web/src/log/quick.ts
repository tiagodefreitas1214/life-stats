// The quick values of an amount being typed (design/log.md, "Answering on the Log"): the user's own, the ones logged
// most often lately, so a usual answer is one press. A new metric has none, and neither has one always answered alike.
// No DOM.
import { sameMeasurement, versionOn, type MetricDef } from '../metrics/defs';
import type { Reading } from '../metrics/reading';
import { mostUsed, type Written } from '../metrics/usual';
import type { Day } from '../model/types';
import { addDays } from '../util';

/** The app's own numbers: how many are offered, from how many days, and how many different ones there must be. */
export const QUICK = { count: 4, days: 30, different: 3 } as const;

/** The values logged most often in the last days up to `now`, from low to high; the latest wins a tie. */
export function quickValues(def: MetricDef, readings: readonly Reading[], day: Day, now: Day): number[] {
  const ref = versionOn(def, day);
  if (!ref) return [];
  const from = addDays(now, 1 - QUICK.days);
  const written: Written[] = [];
  for (let i = readings.length - 1; i >= 0 && readings[i]!.day >= from; i--) {
    const r = readings[i]!;
    if (r.kind !== 'logged' || r.value === null || !r.version || !sameMeasurement(r.version, ref)) continue;
    written.push({ n: r.value, at: r.day });
  }
  return mostUsed(written, QUICK);
}
