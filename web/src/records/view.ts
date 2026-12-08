// What the Records tab shows, worked out from the store with no DOM: the years to pick from, the days that count as
// fully logged, the range a choice covers, and the rows of each card. The record rules themselves are in records.ts.
import { CONFIG, entries, firstLogged, isSkipped, levelOf, valueOf, weekStart } from '../data';
import { t } from '../i18n';
import { bestWhen, metricRecords, nowAndBest, seriesOf, spanText, streaksOf, type RecordRow } from '../records';
import type { Metric } from '../types';
import { plural } from '../util';

/** The years with anything logged, oldest first. */
export const yearsLogged = (): string[] => [...new Set(Object.keys(entries).map((d) => d.slice(0, 4)))].sort();

/** A day counts as fully logged when it was saved and no required value is blank, unless skipped on purpose. */
export function completeOn(day: string): boolean | undefined {
  if (!entries[day] || !CONFIG) return undefined;
  const start = CONFIG.startDate;
  return CONFIG.metrics.every((m) => {
    const since = m.since || start;
    return !m.required || (since !== undefined && day < since) || valueOf(day, m.key) != null || isSkipped(day, m);
  });
}

/** The days a choice covers: all time from the start, or one year; never past today. */
export interface Range {
  /** Undefined only when the config has no start date (then there is nothing to show for all time). */
  from: string | undefined;
  to: string;
  /** The range ends today, so current streaks mean something. */
  now: boolean;
}

export function rangeOf(scope: string, startDate: string | undefined, today: string): Range {
  const from = scope === 'all' ? startDate : scope + '-01-01';
  const to = scope === 'all' || scope + '-12-31' > today ? today : scope + '-12-31';
  return { from, to, now: to === today };
}

/** How consistently the days themselves were logged (from `requiredFrom` when later), or null with no full day. */
export function loggingRow({ from, to, now }: Range, requiredFrom: string | undefined): RecordRow | null {
  if (from === undefined) return null;
  const logFrom = requiredFrom && requiredFrom > from ? requiredFrom : from;
  if (logFrom > to) return null;
  const full = streaksOf(seriesOf(logFrom, to, completeOn), (v) => v === true, now);
  if (!full.longest) return null;
  return {
    label: t('records.fullDays'),
    value: now ? nowAndBest(full.current.len, full.longest.len) : plural(full.longest.len, 'day'),
    when: bestWhen(spanText(full.longest.from, full.longest.to), now),
  };
}

/** A metric's record rows over the range, from its first logged day; a level metric counts in level numbers. */
export function metricRows(m: Metric, { from, to, now }: Range): RecordRow[] {
  const first = firstLogged[m.key];
  if (!first || from === undefined) return [];
  const start = first > from ? first : from;
  if (start > to) return [];
  const get = (d: string) => {
    const v = valueOf(d, m.key);
    return m.type === 'level' && v !== null && v !== undefined ? levelOf(m, v) : v;
  };
  return metricRecords(m, seriesOf(start, to, get), now, weekStart());
}

/** The line under the heading: the range, and how records are counted. */
export const recordsNote = (scope: string, { from, to }: Range): string =>
  t('records.note', {
    scope: scope === 'all' ? t('records.allTime') : scope,
    span: from === undefined ? '' : spanText(from, to),
    weeks: t('records.weeks.' + weekStart()),
  });
