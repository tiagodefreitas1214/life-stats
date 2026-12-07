// Missing data: required values still blank, and the ones skipped on purpose. No DOM: the Missing data tab and the
// Log tab's reminder both draw from here.
import { CONFIG, isSkipped, today, valueOf } from '../data';
import type { Config, Metric } from '../types';
import { addDays, isSet, listDays } from '../util';

/** A day and its required metrics that are blank. */
export interface BlankDay {
  day: string;
  metrics: Metric[];
}

/** Required, already tracked on that day (from `since`, or the start), and nothing logged. */
function isBlankRequired(c: Config, day: string, m: Metric): boolean {
  const from = m.since || c.startDate;
  return !!m.required && from !== undefined && day >= from && !isSet(valueOf(day, m.key));
}

/** Days from `requiredFrom` (or the start) to yesterday whose blank required values `pick` keeps, newest first. */
function blankDays(pick: (day: string, m: Metric) => boolean): BlankDay[] {
  const c = CONFIG;
  const from = c?.requiredFrom || c?.startDate;
  if (!c || !from) return [];
  return listDays(from, addDays(today(), -1))
    .reverse()
    .map((day) => ({ day, metrics: c.metrics.filter((m) => isBlankRequired(c, day, m) && pick(day, m)) }))
    .filter((x) => x.metrics.length);
}

/** Days with required values still blank, newest first. Today isn't included until it's over. */
export const missingDays = (): BlankDay[] => blankDays((day, m) => !isSkipped(day, m));

/** Days with required values left blank on purpose (skipped), newest first. */
export const skippedDays = (): BlankDay[] => blankDays(isSkipped);
