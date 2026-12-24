// The Log tab's rules, with no DOM: each card as measured on the open day, what its control shows, how the controls
// change a value, the category counts, and the status line's words. The draft holds only what was touched, so a
// save sends nothing else: no default is ever stored, and a value no one touched keeps its own version.
import type { Outcome } from '../components/StatusLine';
import { loggedDay, readingOn } from '../data';
import { t } from '../i18n';
import { levelsOn, versionOn, type MetricDef } from '../metrics/defs';
import type { Reading } from '../metrics/reading';
import type { Day, MetricLevelRow, MetricVersionRow } from '../model/types';
import type { Answer } from '../repository/types';
import { tidy } from '../repository/save';
import { daysInclusive, decimalsNeeded, fmt, fmtFixed, fmtTime, shortDate } from '../util';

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

/** A fine-grained rating (0–10 in 0.25 steps) moved onto its nearest step. */
export const snap = (v: MetricVersionRow, x: number): number => {
  const lo = v.min ?? 0;
  const step = v.step || 1;
  return clamp(lo + Math.round((x - lo) / step) * step, v);
};

/** Where an unrated slider's thumb waits: the middle step. Nothing is stored until it is touched. */
export const sliderStart = (v: MetricVersionRow): number => snap(v, ((v.min ?? 0) + (v.max ?? 10)) / 2);

/**
 * The slider's number while it moves: always its step's decimals, at most 3 (7.00 and 7.25 in 0.25s; 7.0 and 7.5 in
 * halves; 7 in whole steps), so its digits don't jump as `fmt` would make them (7, 7.25, 7.5). Only this readout:
 * averages, Stats, Records and "This week" keep `fmt`.
 */
export const readout = (v: MetricVersionRow, n: number): string =>
  fmtFixed(n, Math.min(decimalsNeeded(v.step || 1), 3));

/** The range's ends as the readout writes them: the widest value is one of them, so its box is as wide as both. */
export const readoutEnds = (v: MetricVersionRow): [string, string] => [readout(v, v.min ?? 0), readout(v, v.max ?? 10)];

/**
 * The widest a +1's count of taps still being saved shows, for 99 of them ("+99…", "+24.75…"; "−" is as wide), so
 * "+1" beside it never moves under a finger tapping quickly, whatever the step.
 */
export const pendingWidest = (step: number): string => '+' + fmt(tidy(99 * step), 3) + '…';

/** The most values a rating shows as buttons, one each; a rating with more gets the slider. */
export const MAX_BUTTONS = 7;

/** How many values a rating can take: (highest − lowest) ÷ step + 1 (0 to 3 in halves: 7). */
export const ratingCount = (v: MetricVersionRow): number => {
  const lo = v.min ?? 0;
  const hi = v.max ?? 10;
  const step = v.step || 1;
  return hi > lo ? Math.floor((hi - lo) / step + 1e-9) + 1 : 1;
};

/** Each value of a rating with buttons, lowest first, in its own step (0, 0.5, … 3), rounded so halves stay exact. */
export function ratingValues(v: MetricVersionRow): number[] {
  const lo = v.min ?? 0;
  const step = v.step || 1;
  return Array.from(
    { length: Math.min(ratingCount(v), MAX_BUTTONS) },
    (_, i) => Math.round((lo + i * step) * 1e6) / 1e6,
  );
}

/** A rating with more than MAX_BUTTONS values gets the slider, in its own step; one with fewer, a button per value. */
export const isSlider = (v: MetricVersionRow): boolean => v.type === 'scale' && ratingCount(v) > MAX_BUTTONS;

/** The yes/no buttons' words: the metric's own, or "Done" and "Not done". */
export const answerWords = (v: MetricVersionRow): { yes: string; no: string; own: { yes: boolean; no: boolean } } => ({
  yes: v.yes_label || t('log.done'),
  no: v.no_label || t('log.notDone'),
  own: { yes: !!v.yes_label, no: !!v.no_label },
});

/** "Today", "Yesterday", "3 days ago": above the open day's date. */
export function dayEyebrow(day: string, todayDay: string): string {
  const ago = daysInclusive(day, todayDay) - 1;
  return ago === 0 ? t('log.today') : ago === 1 ? t('log.yesterday') : t('log.daysAgo', { count: ago });
}

/**
 * "3 / 5 done" for a category: a yes/no counts when it is a yes, the rest when answered. A yes/no or levels metric
 * where lower is better (a habit to cut down on) isn't a "done" and is left out.
 */
export function doneCount(cards: readonly Card[], draft: Draft): { done: number; total: number } {
  const counted = cards.filter(
    (c) =>
      !(c.def.metric.better === 'lower' && (c.version.type === 'bool' || c.version.type === 'level')) &&
      // A paused or skipped day isn't asked for: it counts only once something is answered on it (steps 5.11a, b).
      !((c.reading.paused || c.reading.kind === 'skipped') && !isAnswered(shownOf(c, draft))),
  );
  const done = counted.filter((c) => {
    const shown = shownOf(c, draft);
    return c.version.type === 'bool' ? shown.value === 1 : isAnswered(shown);
  }).length;
  return { done, total: counted.length };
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
