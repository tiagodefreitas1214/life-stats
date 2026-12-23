// Missing data: required values still blank, and the ones skipped on purpose, from each metric's readings
// (metrics/reading.ts). Each version's `required` is the only rule: the "Required from" setting is gone, and a day
// before a metric's first day, or paused, is never asked for. No DOM: the Missing data tab and the Log tab's
// reminder both draw from here.
import { DEFS, isArchived, readingsOf, today } from '../data';
import { importantFirst, isImportant } from '../metrics/defs';

/** A metric as Missing data names it. */
export interface BlankMetric {
  /** Its id. */
  key: string;
  label: string;
  /** "Important" (step 5.10): listed first in its day, and marked. */
  important: boolean;
}

/** A day and its required metrics that are blank. */
export interface BlankDay {
  day: string;
  metrics: BlankMetric[];
}

/** Days before today with a required metric read as `kind`, newest first; its metrics in their order, the important
 * ones first (nothing is hidden). */
function blankDays(kind: 'unanswered' | 'skipped'): BlankDay[] {
  if (!DEFS) return [];
  const now = today();
  const byDay = new Map<string, BlankMetric[]>();
  for (const def of DEFS.metrics) {
    if (isArchived(def)) continue; // no longer asked for: its blank days aren't missing
    for (const r of readingsOf(def)) {
      if (r.day >= now) break;
      if (r.kind !== kind || !r.version?.required) continue;
      const list = byDay.get(r.day) ?? [];
      list.push({ key: def.metric.id, label: def.metric.name, important: isImportant(def) });
      byDay.set(r.day, list);
    }
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([day, metrics]) => ({ day, metrics: importantFirst(metrics, (m) => m.important) }));
}

/** Days with required values still blank, newest first. Today isn't included until it's over. */
export const missingDays = (): BlankDay[] => blankDays('unanswered');

/** Days with required values left blank on purpose (skipped), newest first. */
export const skippedDays = (): BlankDay[] => blankDays('skipped');
