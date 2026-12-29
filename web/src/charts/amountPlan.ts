// The main chart of what adds up, planned with no DOM (docs/specs/design/charts.md, "Amounts that add up"): the
// capsules on an axis from zero, and for a month or a year "So far" over them, on the same days; the goal's line and
// the ideal's, with their words at the right end; under the capsules, their days and what each week comes to.
// AmountChart.tsx draws it at its real pixel width, so its text is never scaled.
import type { AxisWord } from '../stats/amountWords';
import type { Amounts, Capsule, SoFar } from '../stats/amounts';
import type { Stretch } from '../stats/calendar';
import { growPlan, type CapsulePlan, type GrowPlan } from './capsulePlan';
import { amountsPlan } from './columnPlan';
import { NARROW, placeWords, widthOf } from './linePlan';
import { scaleOf, ticksOf, type Scale } from './scale';

export interface AmountInput {
  width: number;
  /** The text size setting: what words take grows with it. */
  text: number;
  capsules: readonly Capsule[];
  soFar: SoFar | null;
  /** Levels: their columns in place of the capsules. */
  parts: Amounts['parts'];
  tick: (v: number) => string;
  /** Every value is a whole number, so its axis has no halves. */
  whole: boolean;
  /** The most there can be: 7 days in a week. */
  most: number | null;
  words: { goal: string; ideal: string; soFar: string; soFarIdeal: string };
  /** The value over each capsule, and what is written under them, in the letters each one's place has room for. */
  over: (room: number) => string[] | null;
  under: (room: number) => AxisWord[];
  /** What each week comes to, or each month: finest first. */
  totals: readonly (readonly Stretch[])[];
}

interface Words {
  y: number;
  text: string;
}

/** A picture with its own height: where it starts and ends, its numbers, and the words beside its lines. */
interface Frame {
  height: number;
  top: number;
  base: number;
  ticks: Words[];
  beside: Words[];
}

/** What a week or a month comes to, under its capsules: as much of it as its width has room for. */
export interface TotalUnder {
  stretch: Stretch;
  x: number;
  width: number;
  says: 'all' | 'text' | 'short';
}

export interface AmountPlan {
  /** Of each picture, and what the box round it takes from the chart on each side. */
  width: number;
  inset: number;
  x0: number;
  x1: number;
  step: number;
  /** There is no room beside the lines for their words, so they go in the titles. */
  titled: boolean;
  sum: (Frame & { grow: GrowPlan }) | null;
  each: Frame & { capsules: CapsulePlan; over: (Words & { x: number })[]; under: { x: number; text: string }[] };
  totals: TotalUnder[];
}

/** The box round each of two charts, its edge too (styles/chart.css). */
export const INSET = 15;
/** The widest a capsule gets, however few there are. */
const WIDEST = 46;
/** How high the two pictures are, and the capsules alone: on a laptop, and where there is less width. */
const HEIGHT = { sum: 130, each: 150, alone: 240 };
const SHORT = { sum: 110, each: 130, alone: 200 };
/** Two numbers of an axis keep this far apart. */
const APART = 26;

/** An axis from zero in round steps, with no more numbers than its height has room for. */
function axisOf(values: readonly number[], height: number, o: Pick<AmountInput, 'whole' | 'most' | 'text'>): Scale {
  let scale = scaleOf(values, { zero: true, min: null, max: o.most });
  if (o.whole && scale.step < 1) scale = { lo: Math.floor(scale.lo), hi: Math.max(1, Math.ceil(scale.hi)), step: 1 };
  const between = (height * scale.step) / (scale.hi - scale.lo);
  const every = [1, 2, 4, 5, 10, 20].find((k) => k * between >= APART * o.text) ?? 40;
  return { ...scale, step: scale.step * every };
}

export function amountPlan(o: AmountInput): AmountPlan {
  const { capsules, soFar, text, words } = o;
  const inset = soFar ? INSET : 0;
  const width = o.width - 2 * inset;
  const high = width < NARROW ? SHORT : HEIGHT;
  const letters = (px: number) => px / (6.7 * text);

  const lines = capsules.flatMap((c) => (c.line ? [c.line] : []));
  const asked = (l: { goal: number; high: number | null; ideal: number | null }) =>
    [l.goal, l.high, l.ideal].filter((v) => v !== null);
  const plotted = soFar ? high.each : high.alone;
  const scale = axisOf([0, ...capsules.map((c) => c.value ?? 0), ...lines.flatMap(asked)], plotted, o);
  const totals = soFar ? soFar.points.map((p) => p.total ?? 0) : [];
  const grown = soFar && axisOf([0, ...totals, ...(soFar.line ? asked(soFar.line) : [])], high.sum, o);
  const ticks = ticksOf(scale).map((v) => ({ v, text: o.tick(v) }));
  const grownTicks = grown ? ticksOf(grown).map((v) => ({ v, text: o.tick(v) })) : [];

  // Both pictures have the same days one over the other, so their edges are the same.
  const x0 = Math.round(Math.max(26, ...[...ticks, ...grownTicks].map((q) => widthOf(q.text, text) + 10)));
  const beside = Math.max(0, ...Object.values(words).map((w) => (w ? widthOf(w, text) + 14 : 0)));
  const titled = width < NARROW || beside > width * 0.3;
  const x1 = Math.round(width - (titled ? 4 : Math.max(beside, 4)));
  const across = x1 - x0;
  const step = across / capsules.length;

  const over = o.over(letters(step) - 0.6);
  const top = Math.round(over ? 10 + 14 * text : 10);
  const drawn = amountsPlan(o, { width: across, height: plotted, widest: WIDEST, scale });
  const last = lines.at(-1);
  const at = (pairs: readonly [string, number | null][], down: number): Words[] =>
    titled ? [] : placeWords(pairs.flatMap(([said, y]) => (said && y !== null ? [{ text: said, y: y + down }] : [])), false, text).map((w) => ({ y: w.at, text: w.text })); // prettier-ignore

  const each: AmountPlan['each'] = {
    top,
    base: top + plotted,
    height: Math.round(top + plotted + 6 + 16 * text),
    ticks: ticks.map((q) => ({ y: top + drawn.y(q.v), text: q.text })),
    beside: at(
      last
        ? [
            [words.goal, last.high === null ? drawn.y(last.goal) : (drawn.y(last.goal) + drawn.y(last.high)) / 2],
            [words.ideal, last.ideal === null ? null : drawn.y(last.ideal)],
          ]
        : [],
      top,
    ),
    capsules: drawn,
    over: (over ?? []).flatMap((said, i) => {
      const m = drawn.marks[i];
      return m && said ? [{ x: x0 + m.x + m.width / 2, y: top + m.y - 6, text: said }] : [];
    }),
    under: o.under(letters(step)).map((w) => {
      const half = widthOf(w.text, text) / 2;
      return { x: Math.max(half, Math.min(width - half, x0 + (w.at + 0.5) * step)), text: w.text };
    }),
  };
  const growing = soFar && grown ? growPlan(soFar, { width: across, height: high.sum, scale: grown }) : null;
  const sum = growing && {
    top: 10,
    base: 10 + high.sum,
    height: high.sum + 14,
    ticks: grownTicks.map((q) => ({ y: 10 + growing.y(q.v), text: q.text })),
    beside: at(
      [
        [words.soFar, growing.goal],
        [words.soFarIdeal, growing.ideal],
      ],
      10,
    ),
    grow: growing,
  };
  return { width, inset, x0, x1, step, titled, sum, each, totals: totalsThatFit(o, x0, step) };
}

/** The sign beside a total, and the longest word after it. */
const SIGN = 20;
const WORD = 112;

/** The weeks' totals where every whole week has room for its own, else the months'; one cut short may have none. */
function totalsThatFit({ totals, text }: AmountInput, x0: number, step: number): TotalUnder[] {
  const needs = (words: string, more = 0) => widthOf(words, text) + (SIGN + more) * text;
  for (const list of totals) {
    const placed = list.map((stretch) => {
      const [x, width] = [x0 + stretch.from * step, (stretch.to - stretch.from) * step];
      const { text: all, short } = stretch.tally;
      const says: TotalUnder['says'] | null =
        width >= needs(all, WORD) ? 'all' : width >= needs(all) ? 'text' : width >= needs(short) ? 'short' : null;
      return { stretch, x, width, says };
    });
    const whole = placed.filter((p) => !p.stretch.cutStart && !p.stretch.cutEnd);
    if (whole.some((p) => !p.says)) continue;
    const seen = placed.flatMap((p): TotalUnder[] => (p.says ? [{ ...p, says: p.says }] : []));
    // The same for all of them: some with their unit and some without would read as two things.
    const least = seen.some((p) => p.says === 'short' && !p.stretch.cutStart && !p.stretch.cutEnd) ? 'short' : null;
    if (seen.length) return least ? seen.map((p) => ({ ...p, says: least })) : seen;
  }
  return [];
}
