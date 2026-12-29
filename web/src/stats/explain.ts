// What the "i" of a part of Stats explains (docs/specs/design/stats.md, "How to read a chart"), with no DOM: the kind
// of each drawing on screen, and the sentences that are true of it. Nothing is said of what isn't drawn: no line of a
// goal where the goal has none, no gap in a line that never breaks. It reads which drawing it is, never the days in it.
// The words are in the locales (explain.*), the same as in docs/specs/design/session-3/explanations.md; the made-up
// examples are in ExplainExample.tsx, and what a pair of metrics says in correlations/explain.ts.
import { t } from '../i18n';
import { goalOn } from '../metrics/defs';
import type { Day } from '../model/types';
import { isAverage, type Shown } from '../stats';
import type { Amounts } from './amounts';
import { isYear, type RangeShown } from './range';
import type { LineSeries, MainSeries } from './series';

/** Each kind of drawing, with the key of its name (explain.title.*). */
const TITLES = {
  /** The average of the last 7 days over each day; a few days alone; each week or month with its band. */
  line: 'line',
  fewDays: 'line',
  weeks: 'line',
  capsules: 'capsules',
  soFar: 'soFar',
  dots: 'dots',
  without: 'without',
  levels: 'levels',
  columns: 'columns',
  months: 'months',
  water: 'water',
  weekdays: 'weekdays',
  /** Of two metrics: both over time; a dot for each day, along numbers or packed by answers; their groups. */
  two: 'two',
  days: 'days',
  blocks: 'days',
  groups: 'groups',
  sides: 'sides',
  compared: 'compared',
  pairs: 'pairs',
} as const;

export type Kind = keyof typeof TITLES;
export const KINDS = Object.keys(TITLES) as readonly Kind[];

/** One drawing explained: its kind, and the keys of its sentences (explain.say.*), in order. */
export interface Explained {
  kind: Kind;
  says: readonly string[];
}

export const titleOf = (kind: Kind): string => t('explain.title.' + TITLES[kind]);

/** A sentence in its two parts: its first words, in bold, and the rest. In the locales as "**The band** joins…". */
export function sentenceOf(say: string): { lead: string; rest: string } {
  const [, lead, rest] = /^\*\*(.+?)\*\*(.*)$/.exec(t('explain.say.' + say))!;
  return { lead: lead!, rest: rest! };
}

/** Whether two metrics are compared in it: then there is more to say about how (COMPARED). */
export const isPair = ({ kind }: Explained): boolean => ['two', 'days', 'blocks', 'groups', 'sides'].includes(kind);

/** How two metrics are compared when they are measured differently. */
export const COMPARED: Explained = { kind: 'compared', says: ['usual', 'here', 'levelsOrder', 'notCause'] };

export const TWO: Explained = { kind: 'two', says: ['notTheSame', 'scales', 'together', 'ways'] };

export const WEEKDAYS_EXPLAINED: Explained = { kind: 'weekdays', says: ['weekday', 'anyDay', 'habit'] };

/** The sentences that hold, of a list where some are false for this drawing. */
const only = (...says: (string | false)[]): string[] => says.filter((s) => s !== false);

const isNoneAtAll = (s: Shown, day: Day): boolean => goalOn(s.def, day)?.direction === 'none';

/** What the main chart draws: with "So far", both of its pictures, in their order. */
export function explainMain(main: MainSeries, range: RangeShown): Explained[] {
  if (main.shown.length > 1) return [TWO];
  const s = main.shown[0]!;
  if (main.kind === 'amounts') return main.amounts ? explainAmounts(main.amounts, s, range) : [];
  if (main.kind === 'line') return [explainLine(main)];
  if (isNoneAtAll(s, range.to)) return [{ kind: 'without', says: ['emptyRing', 'colouredRing', 'ringBand'] }];
  return [
    isAverage(s) || s.summary !== 'level'
      ? { kind: 'dots', says: ['largeDot', 'smallDot', 'noDot'] }
      : { kind: 'levels', says: ['glass', 'noCircle'] },
  ];
}

function explainLine({ list }: LineSeries): Explained {
  const { s, gran, average, goals } = list[0]!;
  const between = goals.some((g) => g !== null && g.high !== null) && 'between';
  // One that keeps its last value until the next goes on through the days without one.
  const breaks = s.version.when_blank !== 'last';
  if (gran !== 'day') return { kind: 'weeks', says: only('weekLine', 'weekBand', breaks && 'timeGap', between) };
  if (average) return { kind: 'line', says: only('thickLine', 'shade', breaks && 'dayGap', between) };
  return { kind: 'fewDays', says: only('dayLine', breaks && 'dayGap', between) };
}

function explainAmounts({ capsules, soFar, parts, gran }: Amounts, s: Shown, range: RangeShown): Explained[] {
  const byYear = gran === 'year';
  if (parts) {
    const empty = parts.levels[0]?.tone === null && 'emptyPart';
    return [{ kind: 'columns', says: only(byYear ? 'yearColumn' : 'column', 'columnHeight', 'tone', empty) }];
  }
  const line = capsules.flatMap((c) => (c.line ? [c.line] : [])).at(-1);
  const says = isNoneAtAll(s, range.to)
    ? ['timeItHappened', 'height', 'floorDot']
    : only(
        byYear ? 'yearCapsule' : 'capsule',
        line && line.high === null ? 'heightAndGoal' : 'height',
        !line ? 'floorDot' : line.high === null ? 'goalLine' : 'between',
      );
  const each: Explained = { kind: 'capsules', says };
  if (!soFar) return [each];
  const asks = range.range === 'month' || isYear(range) ? 'asksWhole' : 'asksDays';
  return [{ kind: 'soFar', says: only('adds', !!soFar.line && asks, !!soFar.line && 'crossing') }, each];
}

/** Months at a glance: its two groups of rows, those there are. */
export const explainMonths = (goals: boolean, others: boolean): Explained[] => [
  ...(goals ? [{ kind: 'months', says: ['colourAndSign', 'number', 'stripes'] } as const] : []),
  ...(others ? [{ kind: 'water', says: ['water', 'wave', 'noJudging'] } as const] : []),
];
