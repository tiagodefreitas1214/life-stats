// How a goal's numbers are written on the page, and read back when they are typed: grouped, with the unit after them, and a
// time as "24:30" or "3 h 45 min". What a number means is goals/'s. No DOM.
import type { YearGoalRow } from '../../model/types';
import { inputNumber, numberFormat } from '../../util';

type Spelt = Pick<YearGoalRow, 'time_format' | 'decimals' | 'unit'>;

/** A number with its thousands grouped always, as the pictures have it, and at most `digits` decimals. */
export const grouped = (n: number, digits: number): string =>
  numberFormat('goal ' + digits, { maximumFractionDigits: digits, useGrouping: true }).format(n + 0); // -0 is 0

/** A time: seconds as "24:30" or "1:02:30", minutes as "3 h 45 min". */
function clockText(n: number, format: 'ms' | 'hm'): string {
  const all = Math.abs(Math.round(n));
  const two = (x: number) => String(x).padStart(2, '0');
  const sign = n < 0 ? '-' : '';
  const [high, low] = [Math.floor(all / 60), all % 60];
  if (format === 'hm') return sign + (high ? `${grouped(high, 0)} h${low ? ` ${low} min` : ''}` : `${low} min`);
  if (high < 60) return `${sign}${high}:${two(low)}`;
  return `${sign}${Math.floor(high / 60)}:${two(high % 60)}:${two(low)}`;
}

/** A number of a goal's, with its unit after it unless `bare`. */
export function amountText(goal: Spelt, n: number, { bare = false, digits = goal.decimals ?? 0 } = {}): string {
  if (goal.time_format) return clockText(n, goal.time_format);
  return grouped(n, digits) + (goal.unit && !bare ? ' ' + goal.unit : '');
}

/** The same in a box to type in: with no unit, and nothing between its thousands, which would move as it is typed. */
export const amountTyped = (goal: Spelt, n: number): string =>
  goal.time_format ? clockText(n, goal.time_format) : inputNumber(n);

/**
 * What was typed, as a number of the goal's; null for nothing, or for what isn't one. More decimals than the goal has are
 * left as they are, to be refused with a reason.
 */
export function readAmount(typed: string, goal: Spelt): number | null {
  const text = typed.trim().toLowerCase();
  if (!text) return null;
  return goal.time_format ? readTime(text, goal.time_format) : readNumber(text);
}

/**
 * "2350.5", "2350,5", and with its thousands as the page's language writes them: in Spanish "2.350" is 2350, as every card
 * of a goal says it, and never 2.35.
 */
function readNumber(text: string): number | null {
  const bare = text.replace(/[\s\u00a0\u202f']/g, '').replace('\u2212', '-');
  const group = numberFormat('goal 0', { maximumFractionDigits: 0, useGrouping: true }).format(1000).replace(/\d/g, '');
  const isGrouped = group === '.' ? /^-?\d{1,3}(\.\d{3})+(,\d*)?$/ : /^-?\d{1,3}(,\d{3})+(\.\d*)?$/;
  let plain = isGrouped.test(bare) ? bare.replaceAll(group, '') : bare;
  // With both signs, the last one is the decimal's, whatever the language.
  const [dot, comma] = [plain.lastIndexOf('.'), plain.lastIndexOf(',')];
  if (dot >= 0 && comma >= 0) plain = plain.replaceAll(dot > comma ? ',' : '.', '');
  const n = Number(plain.replace(',', '.'));
  return /\d/.test(plain) && Number.isFinite(n) ? n : null;
}

/** The parts of a time in words: "3 h 45 min", "3h45", "25 min 30 s". */
const PARTS =
  /^(?:(\d+(?:[.,]\d+)?)\s*h(?:oras?|ours?)?)?\s*(?:(\d+(?:[.,]\d+)?)(?!\d)\s*(?:m(?:in)?)?)?\s*(?:(\d+)\s*s(?:eg|ec)?)?\.?$/;

/** A time in its smallest unit: seconds for 'ms', minutes for 'hm'. A number alone is of the largest: 25 is 25:00, or 25 h. */
function readTime(text: string, format: 'ms' | 'hm'): number | null {
  const num = (part: string | undefined) => Number((part ?? '0').replace(',', '.'));
  const whole = (n: number) => (Number.isFinite(n) ? Math.round(n) : null);
  if (/^\d+(:\d{1,2}){1,2}$/.test(text)) {
    const parts = text.split(':').map(Number);
    const [a = 0, b = 0, c = 0] = parts;
    if (format === 'hm') return parts.length === 2 ? a * 60 + b : null;
    return parts.length === 2 ? a * 60 + b : a * 3600 + b * 60 + c;
  }
  if (/^\d+([.,]\d+)?$/.test(text)) return whole(num(text) * 60);
  const found = PARTS.exec(text.replace(/\s+/g, ' '));
  if (!found) return null;
  const [, h, min, s] = found;
  if (h === undefined && min === undefined && s === undefined) return null;
  const minutes = num(h) * 60 + num(min);
  return whole(format === 'hm' ? minutes + num(s) / 60 : minutes * 60 + num(s));
}
