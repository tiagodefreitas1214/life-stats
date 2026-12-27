// A date as someone types it (design.md, "The calendar"), with no DOM: "22 dec 2026", "22/12", "22.12.26", "2026-12-22",
// "today", "yesterday". The day always comes first, in both languages, as everywhere in the app; months and words are
// read in either. What can't be read, doesn't exist or can't be chosen says which of the three it is.
import { t } from '../i18n';
import type { Day } from '../model/types';
import { addDays, fmtDate } from '../util';
import type { Limits } from './month';

export type DateProblem = 'unclear' | 'none' | 'early' | 'late';
export type ReadDate = { day: Day; problem?: undefined } | { day?: undefined; problem: DateProblem };

export interface ReadOptions extends Limits {
  /** The user's today. */
  today: Day;
  /** A date to come: with no year it is the next such day, and not the last one. */
  toCome?: boolean;
}

/** Each month's names in both languages, so three letters or more of any of them are enough. */
const MONTHS: readonly (readonly string[])[] = [
  ['january', 'enero'],
  ['february', 'febrero'],
  ['march', 'marzo'],
  ['april', 'abril'],
  ['may', 'mayo'],
  ['june', 'junio'],
  ['july', 'julio'],
  ['august', 'agosto'],
  ['september', 'septiembre', 'setiembre'],
  ['october', 'octubre'],
  ['november', 'noviembre'],
  ['december', 'diciembre'],
];
const NEAR: Record<string, number> = { today: 0, hoy: 0, yesterday: -1, ayer: -1, tomorrow: 1, manana: 1 };
/** Words that go with a date and add nothing: "22nd of December", "22 de diciembre del 2026", "1º". */
const FILLERS = new Set(['of', 'the', 'st', 'nd', 'rd', 'th', 'de', 'del', 'el', 'o', 'º', 'ª']);

const monthNamed = (word: string): number =>
  word.length < 3 ? 0 : MONTHS.findIndex((names) => names.some((name) => name.startsWith(word))) + 1;

/** The day `text` names, among those that can be chosen, or why it isn't one. */
export function readDate(text: string, options: ReadOptions): ReadDate {
  const { today, min, max, toCome = false } = options;
  const chosen = (day: Day): ReadDate =>
    min && day < min ? { problem: 'early' } : max && day > max ? { problem: 'late' } : { day };

  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  if (/[^\p{L}\d\s./,ºª-]/u.test(plain)) return { problem: 'unclear' };
  const words = (plain.match(/\d+|[\p{L}ºª]+/gu) ?? []).filter((w) => !FILLERS.has(w));

  if (words.length === 1) {
    const near = NEAR[words[0]!];
    return near === undefined ? { problem: 'unclear' } : chosen(addDays(today, near));
  }
  if (words.length < 2 || words.length > 3) return { problem: 'unclear' };

  // 2026-12-22 is the one order that starts with the year.
  const [first, second, third] = /^\d{4}$/.test(words[0]!) && words[2] ? [words[2], words[1]!, words[0]!] : words;
  // "December 22" can't be anything else, so it is read too.
  const [d, m] = /^\p{L}/u.test(first!) ? [second!, first!] : [first!, second!];
  const month = /^\d{1,2}$/.test(m) ? Number(m) : /^\p{L}/u.test(m) ? monthNamed(m) : 0;
  if (!/^\d{1,2}$/.test(d) || (!month && !/^0?0$/.test(m))) return { problem: 'unclear' };
  if (third !== undefined && !/^(\d{2}|\d{4})$/.test(third)) return { problem: 'unclear' };

  if (third?.length === 4) {
    const day = dateOf(Number(third), month, Number(d));
    return day ? chosen(day) : { problem: 'none' };
  }
  if (third) {
    const day = dateOf(2000 + Number(third), month, Number(d));
    if (!day) return { problem: 'none' };
    // "98" is 1998 where 2098 can't be chosen.
    const before = max && day > max ? dateOf(1900 + Number(third), month, Number(d)) : null;
    return chosen(before && (!min || before >= min) ? before : day);
  }
  return withNoYear();

  /** The last such day up to the last one that can be chosen, or the next one from the first that can; 29 February goes
   * to a year that has it. */
  function withNoYear(): ReadDate {
    const from = toCome ? (min ?? today) : (max ?? today);
    for (let i = 0; i <= 8; i++) {
      const day = dateOf(Number(from.slice(0, 4)) + (toCome ? i : -i), month, Number(d));
      if (day && (toCome ? day >= from : day <= from)) return chosen(day);
    }
    return { problem: 'none' };
  }
}

/** The day, or null when the calendar doesn't have it: 31 April, or 29 February of a year without one. */
function dateOf(year: number, month: number, day: number): Day | null {
  const at = new Date(Date.UTC(2000, 0, 1));
  at.setUTCFullYear(year, month - 1, day);
  if (at.getUTCFullYear() !== year || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day) return null;
  return at.toISOString().slice(0, 10);
}

/** What a date box holds is a day, and not something typed that couldn't be read. */
export const isDay = (value: string): boolean => {
  const [y, m, d] = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').map(Number) : [];
  return y !== undefined && dateOf(y, m!, d!) === value;
};

/** A day as a date box writes it: "22 Dec 2026". */
export const writeDate = (day: Day): string => fmtDate(day, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * What is wrong with what a date box holds, as a sentence; null when nothing is, an empty one too: whether a date is
 * needed is the form's to say.
 */
export function dateProblem(value: string, options: ReadOptions): string | null {
  if (!value) return null;
  const problem = isDay(value) ? limitOf(value, options) : (readDate(value, options).problem ?? null);
  if (problem === null) return null;
  if (problem === 'late' && options.max === options.today) return t('date.notToCome');
  if (problem === 'early') return t('date.early', { date: writeDate(options.min!) });
  if (problem === 'late') return t('date.late', { date: writeDate(options.max!) });
  return t('date.' + problem);
}
const limitOf = (day: Day, { min, max }: Limits): DateProblem | null =>
  min && day < min ? 'early' : max && day > max ? 'late' : null;
