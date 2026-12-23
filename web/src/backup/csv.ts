// The two spreadsheet exports (step 4.6): the days, a column per metric, and the timeline. They are a view of the log
// for people, built from what the Repository reads; the JSON export is the copy the import reads back (export.ts).
// RFC 4180: comma-separated, cells quoted when they must be, CRLF line ends, UTF-8 with a byte order mark so Excel
// reads accents.
import { language, t } from '../i18n';
import { readDay } from '../metrics/reading';
import type { Definitions, LoggedDay, TimelineEvent } from '../repository/types';
import { asShown } from '../templates/names';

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

/**
 * The days: the date, then a column per metric (named as the page shows it, a template's words in the page's language
 * while it follows them: the archived ones among the others, then each deleted one, "Name (deleted)"), then when the
 * day was first saved and last changed. Each cell is what was
 * logged, read with its own version: a yes or a no, a level's name, or the day's number (typed plus +1 taps). Defaults
 * aren't logged, so they stay empty.
 */
export function daysCsv(defs: Definitions, days: readonly LoggedDay[]): string {
  const lng = language();
  const live = defs.metrics.map((d) => asShown(d, lng));
  const deleted = defs.deleted.map((d) => asShown(d.def, lng));
  const all = [...live, ...deleted];
  const head = [
    t('backup.csv.day'),
    ...live.map((m) => m.metric.name),
    ...deleted.map((d) => t('backup.csv.deleted', { name: d.metric.name })),
    t('backup.csv.created'),
    t('backup.csv.updated'),
  ];
  const rows = days.map((d) => [
    d.day,
    ...all.map((def): Cell => {
      const id = def.metric.id;
      if (!d.values[id] && !d.taps[id]) return null;
      const r = readDay(def, d.day, { value: d.values[id], taps: d.taps[id] }, d.day);
      if (r.kind !== 'logged' || r.value === null) return null;
      if (r.version?.type === 'bool') return t(r.value === 1 ? 'backup.csv.yes' : 'backup.csv.no');
      return r.level ? r.level.name : r.value;
    }),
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
