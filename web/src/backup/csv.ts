// The two spreadsheet exports (step 4.6): the days, a column per metric, and the timeline. They are a view of the log
// for people, built from what the Repository reads; the JSON export is the copy the import reads back (export.ts).
// RFC 4180: comma-separated, cells quoted when they must be, CRLF line ends, UTF-8 with a byte order mark so Excel
// reads accents.
import { t } from '../i18n';
import type { Entry, TimelineEvent } from '../repository/types';
import type { Config, Value } from '../types';

/** A cell: text, a number, or nothing. */
export type Cell = string | number | null;

/**
 * Text a spreadsheet would run as a formula starts with one of these (OWASP's list: = + - @, a tab, a carriage
 * return). Such a cell gets a leading apostrophe, so it shows as written and runs nothing. The JSON export keeps the
 * exact text.
 */
const FORMULA = /^[=+\-@\t\r]/;

/** One cell as CSV text. A number stays a number, so -3 is not escaped; text that names a formula is. */
export function csvCell(value: Cell): string {
  if (value === null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const text = FORMULA.test(value) ? "'" + value : value;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

/** A whole table as a CSV file's text. */
export const csvText = (rows: readonly (readonly Cell[])[]): string =>
  '\uFEFF' + rows.map((row) => row.map(csvCell).join(',') + '\r\n').join('');

const valueCell = (v: Value | undefined): Cell =>
  v === undefined || v === null ? null : typeof v === 'boolean' ? t(v ? 'backup.csv.yes' : 'backup.csv.no') : v;

/**
 * The days: the date, then a column per metric (named as the page names it), then when the day was first saved and
 * last changed. Values of a metric that left the config come after, under its key.
 */
export function daysCsv(config: Config, days: readonly Entry[]): string {
  const known = config.metrics.map((m) => m.key);
  const extra = [...new Set(days.flatMap((d) => Object.keys(d.values)))].filter((k) => !known.includes(k)).sort();
  const keys = [...known, ...extra];
  const label = new Map(config.metrics.map((m) => [m.key, m.label]));
  const head = [
    t('backup.csv.day'),
    ...keys.map((k) => label.get(k) ?? k),
    t('backup.csv.created'),
    t('backup.csv.updated'),
  ];
  const rows = days.map((d) => [
    d.day,
    ...keys.map((k) => valueCell(d.values[k])),
    d.createdAt ?? null,
    d.updatedAt ?? null,
  ]);
  return csvText([head, ...rows]);
}

/** The timeline: one event a line, its tags by name (`tagName`, as the Timeline tab shows them), joined by "; ". */
export function timelineCsv(events: readonly TimelineEvent[], tagName: (key: string) => string): string {
  const head = ['day', 'title', 'tags', 'description', 'created', 'updated'].map((k) => t('backup.csv.' + k));
  const rows = events.map((e) => [
    e.day,
    e.title,
    e.tags.map(tagName).join('; '),
    e.text,
    e.createdAt ?? null,
    e.updatedAt ?? null,
  ]);
  return csvText([head, ...rows]);
}
