// A number beside its goal, with no DOM (docs/specs/design/judging.md, "A period that is over, in Stats"): rounded,
// 2.03 cups read as "2" under a limit of 2, with the sign of a limit that was passed. Where rounding makes a number
// read as the other result, it is written with the decimals that tell them apart. A time has no decimals: it goes to
// the minute on its own side of the goal.
import { fmt, fmt1, fmtTo, isHM, numShort, numText, type Spelling } from '../util';

/** What a number is read against: from `low` to `high`, either of them open, and whether it is said to be met. */
export interface Asked {
  low: number | null;
  high: number | null;
  met: boolean;
}

const EPSILON = 1e-9;
/** Past these no number of the app's own is any different: it is how a computer adds. */
const MOST = 6;

/** Whether a number, as it is read, is where the goal asks. */
export const readsMet = ({ low, high }: Pick<Asked, 'low' | 'high'>, n: number): boolean =>
  (low === null || n >= low - EPSILON) && (high === null || n <= high + EPSILON);

/** The result as the numbers themselves have it, where nothing else says it: a total still growing. */
export const askedBy = (n: number, low: number | null, high: number | null): Asked => ({
  low,
  high,
  met: readsMet({ low, high }, n),
});

/** One side of a goal: a limit to stay under, or something to reach. */
export const askedOne = (n: number, goal: number, limit: boolean): Asked =>
  limit ? askedBy(n, null, goal) : askedBy(n, goal, null);

const rounded = (n: number, digits: number): number => {
  const k = 10 ** digits;
  return Math.round(n * k) / k;
};

/** As `fmt` reads it: whole from 1,000 on. */
const asRead = (n: number, digits: number): number => {
  const r = rounded(n, digits);
  return Math.abs(r) >= 1000 ? Math.round(r) : r;
};

/** The goal with as many decimals as the number has, so that both are what is read; never fewer than its own two. */
const goalsRead = (asked: Asked, digits: number) => ({
  low: asked.low === null ? null : rounded(asked.low, Math.max(2, digits)),
  high: asked.high === null ? null : rounded(asked.high, Math.max(2, digits)),
});

/**
 * How many decimals `n` needs so that it doesn't read as the other result; null when it reads right as it always is
 * written, with `digits`, or when no number of them would help: another rule decided.
 */
export function digitsApart(n: number, asked: Asked | null, digits: number): number | null {
  if (!asked || readsMet(goalsRead(asked, digits), asRead(n, digits)) === asked.met) return null;
  for (let d = Math.abs(n) >= 1000 ? 0 : digits; d <= MOST; d++)
    if (readsMet(goalsRead(asked, d), rounded(n, d)) === asked.met) return d;
  return null;
}

/** Hours to the minute on their own side of the goal, where the nearest minute reads as the other result. */
function minutesApart(n: number, asked: Asked | null): number {
  const read = (x: number | null) => (x === null ? null : Math.round(x * 60));
  const at = Math.round(n * 60);
  if (!asked) return n;
  const goal = { low: read(asked.low), high: read(asked.high) };
  if (readsMet(goal, at) === asked.met) return n;
  const other = [at - 1, at + 1].find((m) => readsMet(goal, m) === asked.met && Math.abs(m - n * 60) < 1);
  return other === undefined ? n : other / 60;
}

/** An amount with its unit, as `numText`: "2.03 cups"; with `digits`, one decimal unless it needs more. */
export function numBeside(v: Spelling, n: number, asked: Asked | null, digits?: 1): string {
  if (isHM(v)) return numText(v, minutesApart(n, asked));
  const more = digitsApart(n, asked, digits ?? (v.decimals === 3 ? 3 : 2));
  if (more === null) return numText(v, digits ? Math.round(n * 10) / 10 : n);
  return fmtTo(n, more) + (v.unit ? ' ' + v.unit : '');
}

/** The same with a time as "7 h 45". */
export const shortBeside = (v: Spelling, n: number, asked: Asked | null): string =>
  isHM(v) ? numShort(v, minutesApart(n, asked)) : numBeside(v, n, asked);

/**
 * A number and what is asked of it, each with the decimals that tell them apart: "1.996" of "2 L", "12.856" of
 * "12.857 h". `met` is null where nothing says how it went but the numbers themselves.
 */
export function bothBeside(v: Spelling, n: number, goal: number, limit: boolean, met: boolean | null) {
  const own = askedOne(n, goal, limit);
  const asked = { ...own, met: met ?? own.met };
  const digits = isHM(v) ? null : digitsApart(n, asked, v.decimals === 3 ? 3 : 2);
  return {
    bare: numBeside({ ...v, unit: null }, n, asked),
    full: numBeside(v, n, asked),
    of: digits === null || digits <= 2 ? numText(v, goal) : fmtTo(goal, digits) + (v.unit ? ' ' + v.unit : ''),
  };
}

/** A number alone, with one decimal or two as `fmt1` and `fmt` have it. */
export function figureBeside(n: number, asked: Asked | null, digits: 1 | 2): string {
  const more = digitsApart(n, asked, digits);
  return more === null ? (digits === 1 ? fmt1(n) : fmt(n)) : fmtTo(n, more);
}

/** A time's hours for whoever writes them another way ("3:45"), on their own side of the goal. */
export const hoursBeside = minutesApart;
