// The words round the capsules of an amount, with no DOM: the line's ("goal 20 h", "limit 2 a day"), when it was met or
// what is left of it, the value over each capsule of a week, and what is written under them. The cards and the main
// chart say the same ones.
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import { judgedOver } from '../metrics/goals';
import type { Day } from '../model/types';
import type { GoalLine, Shown } from '../stats';
import {
  addDays,
  daysInclusive,
  fmt,
  fmt1,
  fmtClock,
  fmtDate,
  isHM,
  monthOf,
  numText,
  plural,
  shortDate,
  weekdayIndex,
  weekdayLetter,
} from '../util';
import type { Amounts, Capsule, SoFar, Turn } from './amounts';

const lineText = (s: Shown, line: GoalLine, goal: number): string => {
  if (line.high !== null) return t('amounts.between', { low: fmt(line.goal), high: numText(s.version, line.high) });
  return t(line.lower ? 'amounts.limit' : 'amounts.goal', { v: numText(s.version, goal) });
};

/** What the line across the capsules is: "limit 2 a day", "goal 20 h a month"; '' without one. */
export function capsuleLineWords(s: Shown, { capsules, gran, each }: Amounts, to: Day): string {
  const lines = capsules.flatMap((c) => (c.line && c.first <= to ? [c.line] : []));
  const last = lines.at(-1);
  const goal = goalOn(s.def, to);
  if (!last || !goal) return '';
  const same = lines.every((l) => l.goal === last.goal && l.high === last.high);
  // A daily limit asks more of a longer month: its line steps, and what is said is the user's own number.
  if (!same && (gran === 'month' || gran === 'year') && goal.target !== null)
    return lineText(s, last, goal.target) + ' ' + t('goal.per.' + judgedOver(goal));
  return lineText(s, last, last.goal) + ' ' + t('goal.per.' + (each === 'average' ? 'day' : gran));
}

/** What the line of "So far" is: "goal 20 h", "limit 62 cups"; '' without one. */
export const soFarLineWords = (s: Shown, { line }: SoFar): string => (line ? lineText(s, line, line.goal) : '');

/** "met on 18 Dec", "limit passed in August", "3 left for 7 days", "5 h to go in 7 days"; '' with nothing to say. */
export function turnWords(s: Shown, turn: Turn | null, inWeek: boolean): string {
  if (!turn) return '';
  if (turn.kind !== 'left') {
    const month = turn.first !== turn.last;
    const when = month
      ? fmtDate(turn.first, { month: 'long' })
      : inWeek
        ? fmtDate(turn.first, { weekday: 'long' })
        : shortDate(turn.first);
    return t('amounts.' + turn.kind + (month ? 'In' : 'On'), { when });
  }
  const days = turn.days ? { days: plural(turn.days, 'day') } : null;
  if (turn.limit && turn.value < 1e-9) return days ? t('amounts.noneLeftFor', days) : t('amounts.noneLeft');
  // What is left of a limit is said short, as the page's headline has the unit already.
  const v = numText(turn.limit ? { ...s.version, unit: null } : s.version, Math.round(turn.value * 100) / 100);
  if (turn.limit) return days ? t('amounts.leftFor', { v, ...days }) : t('amounts.left', { v });
  return days ? t('amounts.toGoIn', { v, ...days }) : t('amounts.toGo', { v });
}

/** The value over each capsule, short: "1.5", "3:45". Either all of them fit in `room` letters or none is written. */
export function valuesOver(s: Shown, capsules: readonly Capsule[], room: number): string[] | null {
  const words = capsules.map(({ value }) => (value === null ? '' : isHM(s.version) ? fmtClock(value) : fmt1(value)));
  // A point, a comma and a colon take half a letter.
  return words.every((w) => w.length - (w.match(/[.,:]/g)?.length ?? 0) / 2 <= room) ? words : null;
}

/** A word under a capsule. */
export interface AxisWord {
  at: number;
  text: string;
}

/** What is written under the capsules, `room` letters wide each: the days, the months where they start, the years. */
export function wordsUnder({ gran, capsules }: Pick<Amounts, 'gran' | 'capsules'>, room: number): AxisWord[] {
  const n = capsules.length;
  const first = capsules[0]!.first;
  /** Keeps a word only where the one before it leaves it room. */
  const spaced = (words: AxisWord[]): AxisWord[] => {
    const out: AxisWord[] = [];
    const near = (a: AxisWord, b: AxisWord) => (b.at - a.at) * room < (a.text.length + b.text.length) / 2 + 1;
    // The first is where the chart is cut, not where its month starts: it gives way to the one that does.
    const rest = words.length > 1 && near(words[0]!, words[1]!) ? words.slice(1) : words;
    for (const w of rest) if (!out.length || !near(out.at(-1)!, w)) out.push(w);
    return out;
  };
  if (gran === 'year') return spaced(capsules.map((c, at) => ({ at, text: c.first.slice(0, 4) })));
  if (gran === 'month') {
    if (n <= 14) return capsules.map((c, at) => ({ at, text: fmtDate(c.first, { month: 'narrow' }) }));
    const starts = capsules.flatMap((c, at) =>
      at === 0 || c.first.slice(5, 7) === '01' ? [{ at, text: c.first.slice(0, 4) }] : [],
    );
    return spaced(starts);
  }
  if (gran === 'week') {
    // A week belongs to the month of its Thursday.
    const month = (c: Capsule) => monthOf(addDays(c.first, 3));
    const starts = capsules.flatMap((c, at) =>
      at === 0 || month(c) !== month(capsules[at - 1]!)
        ? [{ at, text: fmtDate(month(c) + '-01', { month: 'short' }) }]
        : [],
    );
    return spaced(starts);
  }
  if (n <= 7) return capsules.map((c, at) => ({ at, text: weekdayLetter(weekdayIndex(c.first)) }));
  // The days of a month: 1, 5, 10… and the last; across two months, each one's name where it starts.
  const last = n - 1;
  const every = room * 5 >= 3 ? 5 : 10;
  const crosses = monthOf(first) !== monthOf(capsules[last]!.first);
  const named = (c: Capsule, at: number) => crosses && (at === 0 || c.first.endsWith('-01'));
  const words = capsules.flatMap((c, at): AxisWord[] => {
    const day = Number(c.first.slice(8));
    if (named(c, at)) return [{ at, text: shortDate(c.first) }];
    return at === 0 || at === last || day % every === 0 ? [{ at, text: String(day) }] : [];
  });
  // The last day and the start of a month always stay: the ones too near them go.
  const start = words.find((w) => w.at > 0 && w.text.length > 2);
  const kept = spaced(
    words
      .slice(0, -1)
      .filter((w) => (last - w.at) * room >= 3.5)
      .filter((w) => !start || w === start || Math.abs(start.at - w.at) * room >= start.text.length / 2 + 2),
  );
  return daysInclusive(first, capsules[last]!.first) > 7 ? [...kept, words.at(-1)!] : kept;
}
