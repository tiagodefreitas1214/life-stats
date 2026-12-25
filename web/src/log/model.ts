// The Log tab's rules, with no DOM: each card as measured on the open day, what its control shows, how the controls
// change a value, the category counts, and the status line's words. The draft holds only what was touched, so a
// save sends nothing else: no default is ever stored, and a value no one touched keeps its own version.
import type { Outcome } from '../components/StatusLine';
import { loggedDay, readingOn } from '../data';
import { t } from '../i18n';
import { iconShapes } from '../icons/icons';
import { controlOf, MAX_BUTTONS, ratingCount } from '../metrics/control';
import { goalOn, levelsOn, versionOn, type MetricDef } from '../metrics/defs';
import { hasWords } from '../metrics/validate';
import type { Reading } from '../metrics/reading';
import type { Day, MetricLevelRow, MetricVersionRow } from '../model/types';
import type { Answer } from '../repository/types';
import type { Widest } from '../parts/RowButton';
import type { TileSign } from '../parts/Tile';
import { tidy } from '../repository/save';
import { daysInclusive, decimalsNeeded, fmtFixed, fmtTime, isHM, numShort, shortDate } from '../util';

/** The open day's changes, by metric id: only the metrics touched since it was loaded or saved. */
export type Draft = Record<string, Answer>;

/** Where the open day's saving stands: what the status line under the cards says. */
export type SaveState =
  | { kind: 'none' } // the day was never saved
  | { kind: 'stored'; at?: string } // saved before, at `at`
  | { kind: 'saving' }
  | { kind: 'saved'; day: string; at?: string } // saved just now
  | { kind: 'failed'; message: string }
  | { kind: 'deleted' }
  | { kind: 'deleteFailed'; message: string };

/** A card: the metric as measured on the open day, what it says that day, and the levels it offers. */
export interface Card {
  def: MetricDef;
  version: MetricVersionRow;
  reading: Reading;
  /** The levels in use that day, and a retired one the day was logged with, in their order. */
  levels: MetricLevelRow[];
  /** The id of that retired level, shown with a mark. */
  retired: string | null;
  /** A +1 metric's taps made since the day's last hand correction, as stored: what Undo +1 can take back. */
  plusOnes: number;
}

/**
 * The card of `def` on `day`, or null for a metric with no version. It reads the day from the store, unless given
 * the reading (a preview's, for a metric the store doesn't hold).
 */
export function cardOf(def: MetricDef, day: Day, given?: Reading): Card | null {
  const version = versionOn(def, day);
  if (!version) return null;
  const reading = given ?? readingOn(def, day);
  const inUse = levelsOn(def, day);
  const kept = reading.level && !inUse.some((l) => l.id === reading.level!.id) ? [reading.level] : [];
  const levels = def.levels.filter((l) => inUse.includes(l) || kept.includes(l));
  const plusOnes = given ? 0 : (loggedDay(day)?.taps[def.metric.id] ?? []).reduce((n, t) => n + (t.plusOnes ?? 0), 0);
  return { def, version, reading, levels, retired: kept[0]?.id ?? null, plusOnes };
}

/** A card counted with +1: a "+1" button and the total in a box, written through the session's queue, not the draft. */
export const isTapped = (card: Card): boolean => card.version.type === 'number' && card.version.input === 'increment';

/**
 * How a row is answered (design.md, "Answering on the Log"). One tap: 'tick' for a yes that needs no no, 'tap' for a
 * metric counted with +1. Opened in the row: a yes and a no in words, a bar, a number to type, a button per value, or
 * a level.
 */
export type HowAnswered = 'tick' | 'tap' | 'words' | 'bar' | 'typed' | 'values' | 'levels';

export function howAnswered(card: Card): HowAnswered {
  if (isTapped(card)) return 'tap';
  const type = card.version.type;
  if (type === 'level') return 'levels';
  if (type === 'bool') return oneTap(card) ? 'tick' : 'words';
  const control = controlOf(card.version);
  return control === 'buttons' ? 'values' : control === 'bar' ? 'bar' : 'typed';
}

/** Whether it opens in the row before it can be answered; the rest answer with one press where they are. */
export const opensInRow = (how: HowAnswered): boolean => how !== 'tick' && how !== 'tap' && how !== 'words';

/**
 * True when a yes is all there is to say: a day without a tap is a no. Not when a day must be answered (a no isn't a
 * blank), when the goal is "none at all" (a check would celebrate a slip), or when its maker wrote both words, as in
 * "Office" and "Home": an empty circle wouldn't say "Home".
 */
function oneTap({ def, version, reading }: Card): boolean {
  if (version.required || (version.yes_label && version.no_label)) return false;
  return goalOn(def, reading.day)?.direction !== 'none';
}

/** A +1 metric's write, in the order it was made: one tap, Undo +1, or a total typed in its box (null clears it). */
export type TapWrite = { day: Day; metric: string } & (
  { kind: 'tap' } | { kind: 'undo' } | { kind: 'set'; answer: Answer }
);

/** A +1 card beyond its value: the taps still being written (an undo counts −1), and how many Undo +1 can take back. */
export interface Tapping {
  pending: number;
  undoable: number;
}

/** What a +1 card's control is given on the Log: its taps, and what +1 and Undo +1 do. */
export type TapControl = Tapping & { onTap: () => void; onUndo: () => void };

/**
 * What a +1 card shows: the total typed or sent last, else the stored one. Taps still being written are never added
 * into it: they show apart, as `pending`, so the total is always one the repository holds or was asked to hold.
 * Undo +1 takes back the taps made since the last correction, so a correction not written yet leaves only the taps
 * after it.
 */
export function tappingOf(
  card: Card,
  writes: readonly TapWrite[],
  typing: Readonly<Record<string, Answer>>,
): { shown: Shown; touched: boolean; answer: Answer | undefined; tapping: Tapping } {
  const id = card.def.metric.id;
  const own = writes.filter((w) => w.metric === id);
  let last = -1;
  own.forEach((w, i) => {
    if (w.kind === 'set') last = i;
  });
  const set = own[last];
  const answer = id in typing ? (typing[id] ?? null) : set?.kind === 'set' ? set.answer : undefined;
  const pending = id in typing ? 0 : own.slice(last + 1).reduce((n, w) => n + (w.kind === 'tap' ? 1 : -1), 0);
  const stored = answer === undefined ? card.plusOnes : 0;
  return {
    shown: shownOf(card, answer === undefined ? {} : { [id]: answer }),
    touched: answer !== undefined,
    answer,
    tapping: { pending, undoable: Math.max(0, stored + pending) },
  };
}

/**
 * What a control shows: the draft's answer once touched, else the value logged. With nothing logged, `hint` is the
 * default or the kept last value: shown, never stored until it is pressed or typed.
 */
export interface Shown {
  value: number | null;
  level: string | null;
  hint: { value: number | null; level: string | null; from: Day | null } | null;
}

export function shownOf(card: Card, draft: Draft): Shown {
  const id = card.def.metric.id;
  const r = card.reading;
  const hint =
    r.kind === 'default' || r.kind === 'last' ? { value: r.value, level: r.level?.id ?? null, from: r.from } : null;
  if (id in draft) {
    const answer = draft[id] ?? null;
    if (answer === null) return { value: null, level: null, hint };
    return 'level' in answer ? { value: null, level: answer.level, hint } : { value: answer.value, level: null, hint };
  }
  if (r.kind === 'logged') return { value: r.value, level: r.level?.id ?? null, hint: null };
  return { value: null, level: null, hint };
}

/** True when the card holds an answer (touched or logged): what the category counts count. */
export const isAnswered = (shown: Shown) => shown.value !== null || shown.level !== null;

/** What a row's button says: the answer, or what a day with nothing logged shows; each null when there is none. */
export interface Said {
  answer: string | null;
  shows: string | null;
  /** The same for a screen reader, when the words alone say nothing ("😠": its description too). */
  spoken?: string;
}

/**
 * The answer of a row in words. A value nobody touched says itself in the measure it was logged with, which may be
 * another one ("7 h" on a day now measured in minutes).
 */
export function saidOf(card: Card, shown: Shown, touched: boolean): Said {
  const v = card.version;
  const words = (value: number | null, level: string | null): string | null => {
    if (level !== null) return card.levels.find((l) => l.id === level)?.name ?? null;
    if (value === null) return null;
    const own = touched ? null : card.reading.version;
    if (own && own.type !== 'bool' && own.type !== 'level') return numShort(own, value);
    if (v.type !== 'bool') return numShort(v, value);
    return value === 1 ? answerWords(v).yes : answerWords(v).no;
  };
  const answer = words(shown.value, shown.level);
  const shows = answer === null && shown.hint ? words(shown.hint.value, shown.hint.level) : null;
  const level = card.levels.find((l) => l.id === (shown.level ?? shown.hint?.level));
  return { answer, shows, spoken: level && spokenLevel(level) };
}

/**
 * What a screen reader says for a level: its name, and for a name with no letter or digit ("😀") its description too,
 * which the validator requires there. Other names are said alone, the description staying the tooltip.
 */
export function spokenLevel(l: Pick<MetricLevelRow, 'name' | 'hint'>): string | undefined {
  return hasWords(l.name) || !l.hint?.trim() ? undefined : l.name + ' ' + l.hint.trim();
}

/** How many digits a number has before its decimals. */
export const digitsOf = (n: number): number => String(Math.trunc(Math.abs(n))).length;

/**
 * As wide as an amount with that many digits can be written, every decimal and its unit included: the room a number
 * keeps while it changes, so nothing beside it moves.
 */
export function widestAmount(v: MetricVersionRow, digits: number, unit = true): Widest {
  const whole = Number('8'.repeat(digits));
  const n = isHM(v) ? whole + 58 / 60 : Number(whole + '.' + '8'.repeat(v.decimals ?? 0));
  const text = numShort(unit ? v : { ...v, unit: null }, n);
  return [(v.min ?? 0) < 0 ? '-' + text : text];
}

/** A value kept inside the version's limits (0 and a billion when it has none). */
export const clamp = (v: number, version: MetricVersionRow): number =>
  Math.max(version.min ?? 0, Math.min(version.max ?? 1e9, v));

/** The step of − and +: a +1 metric's own step, else the version's step, else 1. */
export const stepOf = (v: MetricVersionRow): number => (v.input === 'increment' ? v.increment : v.step) || v.step || 1;

/**
 * The value one step up or down from `current` (blank counts as 0), rid of the float's noise only (`tidy`), so steps of
 * 0.1, 0.125 or 0.001 stay exact and a value typed with more decimals than the step keeps them.
 */
export const stepBy = (v: MetricVersionRow, current: number | null, dir: 1 | -1): number =>
  clamp(tidy((current ?? 0) + dir * stepOf(v)), v);

/** A number moved onto the nearest step of a range (a rating of 0–10 in 0.25s), counted from its lowest. */
export const snap = (v: MetricVersionRow, x: number): number => {
  const lo = v.min ?? 0;
  const step = v.step || 1;
  return clamp(lo + Math.round((x - lo) / step) * step, v);
};

/** Where an untouched bar's handle waits: the middle step. Nothing is stored until it is touched. */
export const sliderStart = (v: MetricVersionRow): number => snap(v, ((v.min ?? 0) + (v.max ?? 10)) / 2);

/**
 * The slider's number while it moves: always its step's decimals, at most 3 (7.00 and 7.25 in 0.25s; 7.0 and 7.5 in
 * halves; 7 in whole steps), so its digits don't jump as `fmt` would make them (7, 7.25, 7.5). Only this readout:
 * averages, Stats and Records keep `fmt`. A time reads as one ("3 h 45").
 */
export const readout = (v: MetricVersionRow, n: number): string =>
  isHM(v) ? numShort(v, n) : fmtFixed(n, Math.min(decimalsNeeded(v.step || 1), 3));

/** The range's ends as the readout writes them: the widest value is one of them, so its box is as wide as both. */
export const readoutEnds = (v: MetricVersionRow): [string, string] => [readout(v, v.min ?? 0), readout(v, v.max ?? 10)];

/** Each value of a rating with buttons, lowest first, in its own step (0, 0.5, … 3), rounded so halves stay exact. */
export function ratingValues(v: MetricVersionRow): number[] {
  const lo = v.min ?? 0;
  const step = v.step || 1;
  return Array.from(
    { length: Math.min(ratingCount(v), MAX_BUTTONS) },
    (_, i) => Math.round((lo + i * step) * 1e6) / 1e6,
  );
}

/** The yes/no buttons' words: the metric's own, or "Done" and "Not done". */
export const answerWords = (v: MetricVersionRow): { yes: string; no: string; own: { yes: boolean; no: boolean } } => ({
  yes: v.yes_label || t('log.done'),
  no: v.no_label || t('log.notDone'),
  own: { yes: !!v.yes_label, no: !!v.no_label },
});

/**
 * What each of the two words has over it in an open row. A check never celebrates a slip: with "none at all" it goes on
 * the no, and the yes has the metric's own icon. Two words of the maker's with no goal, or a goal that limits the days,
 * don't say which one is good: a full and an empty circle. Otherwise a check for yes and a dash for no.
 */
export function wordSigns({ def, version, reading }: Pick<Card, 'def' | 'version' | 'reading'>): {
  yes: TileSign;
  no: TileSign;
} {
  const goal = goalOn(def, reading.day);
  const { icon } = def.metric;
  if (goal?.direction === 'none') return { yes: iconShapes(icon) ? { icon: icon! } : { fill: 1 }, no: 'check' };
  const own = !!(version.yes_label && version.no_label);
  const limits = goal !== null && (goal.direction === 'at_most' || goal.days_limit === 'at_most');
  if (limits || (own && !goal)) return { yes: { fill: 1 }, no: { fill: 0 } };
  return { yes: 'check', no: 'dash' };
}

/** "Today", "Yesterday", "3 days ago": above the open day's date. */
export function dayEyebrow(day: string, todayDay: string): string {
  const ago = daysInclusive(day, todayDay) - 1;
  return ago === 0 ? t('log.today') : ago === 1 ? t('log.yesterday') : t('log.daysAgo', { count: ago });
}

/** What the status line says: its words, with a check once the day is saved. */
export const saveOutcome = (s: SaveState): Outcome => ({
  text: saveStateText(s),
  done: s.kind === 'stored' || s.kind === 'saved',
});

function saveStateText(s: SaveState): string {
  switch (s.kind) {
    case 'none':
      return t('log.notLogged');
    case 'stored':
      return s.at ? t('log.savedOn', { date: shortDate(s.at.slice(0, 10)), time: fmtTime(s.at) }) : t('common.saved');
    case 'saving':
      return t('common.saving');
    case 'saved':
      return s.at
        ? t('log.savedForAt', { date: shortDate(s.day), time: fmtTime(s.at) })
        : t('log.savedFor', { date: shortDate(s.day) });
    case 'failed':
      return t('common.notSaved', { message: s.message });
    case 'deleted':
      return t('log.deleted');
    case 'deleteFailed':
      return t('common.notDeleted', { message: s.message });
  }
}
