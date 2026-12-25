// A Stats card's pieces, with no DOM: the big number, the change against the period before, and the small drawing.
import { t } from '../i18n';
import {
  bucketValue,
  bucketsOf,
  dayValues,
  granFor,
  isAverage,
  startIn,
  statOf,
  type Bucket,
  type Gran,
  type Shown,
  type Stat,
} from '../stats';
import { fmt, isHM, numText, plural } from '../util';
import { firstDay } from '../metrics/defs';
import { amountGran, amountsOf, grouped, type Amounts } from './amounts';
import { capsuleLineWords, soFarLineWords, turnWords, valuesOver, wordsUnder, type AxisWord } from './amountWords';
import { dotsFor, type DotDrawing } from './dots';
import { capsulesIn } from '../charts/capsulePlan';
import type { Previous, RangeShown } from './range';

/** "12 of 31 days" → ["12", "of 31 days"], so the number can be set large. Times stay whole ("3 h 45 min"). */
export function splitMain(s: Shown, text: string): [string, string] {
  const m = !isHM(s.version) && text.match(/^(\S+)\s+(.+)$/);
  return m ? [m[1]!, m[2]!] : [text, ''];
}

/** "+1.5 h" against the period before. The arrow stays neutral: up isn't good for every metric. */
export interface Delta {
  text: string;
  icon: 'trending-up' | 'trending-down' | null;
  /** " vs same days last week" */
  against: string;
}

/** A difference in the card's own words: "1.5 h", "3 days", "0.4". */
function differenceText(s: Shown, d: number): string {
  if (s.summary === 'yes' || s.summary === 'level') return plural(Math.round(d), 'day');
  return s.version.unit ? numText(s.version, d) : fmt(d);
}

/** Null until the period before is one the metric was there for: 12 days against 3 would say nothing. */
export function deltaOf(s: Shown, stat: Stat, prev: Previous | null): Delta | null {
  if (!prev || stat.value === null || (firstDay(s.def) ?? prev.to) > prev.from) return null;
  const p = statOf(s, prev.from, prev.to);
  if (p.value === null) return null;
  // 6,514 is written whole, so its change is too: never "+943.22".
  const whole = Math.abs(stat.value) >= 1000;
  return changeOf(stat.value - p.value, (d) => differenceText(s, whole ? Math.round(d) : d), prev);
}

function changeOf(d: number, words: (d: number) => string, prev: Previous): Delta {
  const same = Math.abs(d) < 0.005;
  const text = same ? t('stats.noChange') : (d > 0 ? '+' : '−') + words(Math.abs(d));
  const icon = same ? null : d > 0 ? 'trending-up' : 'trending-down';
  return { text, icon, against: ' ' + t('stats.vs', { label: prev.label }) };
}

/** A number of days more or fewer, for the Logging card. */
export const daysChange = (d: number, prev: Previous): Delta => changeOf(d, (n) => plural(n, 'day'), prev);

/** What adds up, as its card draws it: the capsules, "So far", and the words round them. */
export interface AmountDrawing {
  amounts: Amounts;
  /** "Each day", and its line's own words: "limit 2 a day". */
  title: string;
  line: string;
  /** "goal 20 h", on the line of "So far". */
  soFar: string;
  /** "met on 18 Dec", "3 left for 7 days". */
  turn: string;
  /** Over each capsule of a week, where they all fit; and under them. */
  over: string[] | null;
  under: AxisWord[];
}

/** How wide a card's drawing is at least, in pixels: how many capsules it has room for comes from it. */
export type CardRoom = 'phone' | 'middle' | 'wide';
export const ROOM: Record<CardRoom, number> = { phone: 134, middle: 196, wide: 270 };
/** What the box round each of two charts takes from it. */
export const BOX = 26;
/** About how wide a letter of the small words is. */
const LETTER = 6.4;

/**
 * The small drawing at the foot of a card: a line for what is averaged, capsules for what adds up, and the same dots in
 * every range for a yes or no and for levels.
 */
export type Spark =
  | { kind: 'line'; values: (number | null)[]; joined: boolean; gran: Gran; places: Bucket[] }
  | { kind: 'amounts'; drawing: AmountDrawing }
  | { kind: 'dots'; drawing: DotDrawing };

export function amountDrawing(s: Shown, range: RangeShown, room: CardRoom): AmountDrawing | null {
  const gran = amountGran(range);
  const all = ROOM[room];
  const amounts = amountsOf(s, range, grouped(range, gran, capsulesIn(all)));
  if (!amounts) return null;
  // Two charts are too narrow to read side by side with another card on a phone: there the main chart has "So far".
  const both = amounts.soFar !== null && room !== 'phone';
  const drawn = both ? amounts : { ...amounts, soFar: null };
  const letters = (both ? all - BOX : all) / amounts.capsules.length / LETTER;
  return {
    amounts: drawn,
    title: t(amounts.each === 'average' ? 'amounts.average' : 'amounts.each.' + amounts.gran),
    line: capsuleLineWords(s, amounts, range.to),
    soFar: both ? soFarLineWords(s, amounts.soFar!) : '',
    turn: turnWords(s, amounts.turn, range.range === 'week'),
    over: amounts.capsules.length <= 7 && amounts.gran === 'day' ? valuesOver(s, amounts.capsules, letters) : null,
    under: wordsUnder(amounts, letters),
  };
}

export function sparkOf(s: Shown, range: RangeShown, room: CardRoom = 'wide'): Spark | null {
  if (s.summary === 'level' || s.summary === 'yes') {
    const drawing = dotsFor(s, range);
    return drawing && { kind: 'dots', drawing };
  }
  if (!isAverage(s)) {
    const drawing = amountDrawing(s, range, room);
    return drawing && { kind: 'amounts', drawing };
  }
  const { from, to } = range;
  const gran = granFor(from, to);
  const start = startIn(s.def, from, to); // it starts where the metric does
  if (start === null) return null;
  const dv = dayValues(s, start, to);
  if (!dv.v.some((v) => v !== null)) return null;
  const places = bucketsOf(start, to, gran);
  const values = places.map((b) => bucketValue(s, dv, b, gran).v);
  // What keeps its last value (a weight) is one line, however far apart it is measured, as in the main chart.
  return { kind: 'line', values, joined: s.version.when_blank === 'last', gran, places };
}
