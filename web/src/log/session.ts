// The day open on the Log tab: what was answered and is still being written, and the row that is open with what it holds
// and nobody has kept yet (design.md, "Saving with Done"). No DOM: LogView draws this, and the shell saves it before
// switching tabs or leaving (App.tsx). What needs the page (asking a question, animating a change of day, the messages
// with "Recover" and Undo) comes through setDayUi.
//
// Two things, never mixed:
// - The writes: an answer given with one press, a row's Done, a +1, a Clear. Each is written at once, in the order they
//   were made and one at a time; its answer goes into the store before the next one starts, so no answer read before a
//   write can overwrite it, and 20 quick taps are 20. One that failed waits, with the ones after it, for Retry or the
//   next answer.
// - The open row: moving, typing and picking only change what it shows. "Done" makes it a write; closing it any other
//   way stores nothing, and says so when there was something to lose.
import { DEFS, loggedDay, putLogDay, repository, today } from '../data';
import { t } from '../i18n';
import type { Question } from '../parts/ask';
import { isAsking } from '../parts/over';
import type { Answer, Cleared, LoggedDay } from '../repository/types';
import { longDate } from '../util';
import {
  cardOf,
  isAnswered,
  keptOf,
  saidOf,
  sameAnswer,
  shownOf,
  type Card,
  type Draft,
  type SaveState,
  type Write,
} from './model';

export interface DayState {
  /** The open day ('YYYY-MM-DD'); null until the data has loaded. */
  day: string | null;
  /** The answers still to write, in the order they were made; the first may be being written. */
  writes: readonly Write[];
  /** What `writes` say of the open day, by metric: what the cards show until the store has it. Taps aren't in it. */
  draft: Draft;
  /** The row open on the day, and what it holds and isn't stored: left out while nothing was touched, null once emptied. */
  row: { metric: string; change?: Answer } | null;
  /** The metric answered last since the day was opened. */
  last: string | null;
  status: SaveState;
  /** A write failed and can be tried again. */
  retry: boolean;
  /** Counts the loads, so the controls start fresh on every one (also when the same day loads again). */
  loads: number;
}

/** A row's change that wasn't stored: what "Recover" puts back. */
export interface Unsaved {
  day: string;
  metric: string;
  /** What the row held; null once it was emptied. */
  answer: Answer;
  /** That in words, or, for an emptied one, the answer still stored. */
  said: string;
}

/** What the session needs from the page. */
export interface DayUi {
  /** A question of the app's own: true for a yes. */
  ask(question: Question): Promise<boolean>;
  /** Show the change to another day. */
  present(apply: () => void, direction: 'day-back' | 'day-forward'): Promise<void> | void;
  /** A row was closed without "Done" and held a change. */
  unsaved(lost: Unsaved): void;
  /** An answer was cleared; `said` is the answer in words. */
  cleared(what: Cleared, said: string): void;
}

const EMPTY: DayState = {
  day: null,
  writes: [],
  draft: {},
  row: null,
  last: null,
  status: { kind: 'none' },
  retry: false,
  loads: 0,
};
let state = EMPTY;
/** What is running against the repository: one thing at a time. */
let running: Promise<unknown> | null = null;
/** The writes being written, one after another, while they are. */
let writing: Promise<boolean> | null = null;
/** The first of the writes failed: the rest wait, until Retry or the next answer. */
let stalled = false;
const QUIET: DayUi = {
  ask: () => Promise.resolve(true),
  present: (apply) => apply(),
  unsaved: () => {},
  cleared: () => {},
};
let ui = QUIET;
const listeners = new Set<() => void>();

/** Be told after every change; returns how to stop (useSyncExternalStore's subscribe). */
export function subscribeDay(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** The current state; a new object after every change (useSyncExternalStore's snapshot). */
export const getDayState = (): DayState => state;
/** An answer was given that the repository hasn't confirmed. What an open row holds isn't one: see `isRowChanged`. */
export const isDirty = (): boolean => state.writes.length > 0;
export const isSaving = (): boolean => running !== null;

/** Set once at start by the shell. */
export function setDayUi(next: Partial<DayUi>) {
  ui = { ...QUIET, ...next };
}

function update(change: Partial<DayState>) {
  state = { ...state, ...change };
  if ('writes' in change || 'day' in change) state.draft = draftOf(state.day, state.writes);
  for (const listener of listeners) listener();
}

/** What the writes of `day` say, the latest of each metric: a Clear says there is no answer. */
function draftOf(day: string | null, writes: readonly Write[]): Draft {
  const draft: Draft = {};
  for (const w of writes) {
    if (w.day === day && w.kind !== 'tap') draft[w.metric] = w.kind === 'set' ? w.answer : null;
  }
  return draft;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The writes not started yet, dropped: one being written finishes. */
const started = (): readonly Write[] => (writing ? state.writes.slice(0, 1) : []);

/** Open a day as it is stored, with no row open. What wasn't written of the day before is dropped: goDay writes it first. */
export function loadDay(day: string) {
  stalled = false;
  const entry = loggedDay(day);
  update({
    day,
    writes: started(),
    row: null,
    last: null,
    status: entry ? { kind: 'stored', at: entry.updatedAt } : { kind: 'none' },
    retry: false,
    loads: state.loads + 1,
  });
}

/**
 * The page stayed open into a new day (past dayStartsAtHour): open it, unless another day is open, or something is not
 * stored yet. Either way the tab draws again, since what counts as today moved (the reminder, the eyebrow).
 */
export function newDayStarted(lastToday: string, newToday: string) {
  if (!isDirty() && !isRowChanged() && state.day === lastToday) loadDay(newToday);
  else update({});
}

// ------------------------------------------------------------ the writes

/** One metric answered on the open day, or its answer taken back (null): written at once. */
export function setValue(metric: string, answer: Answer) {
  queue(metric, { kind: 'set', answer });
}

/** One +1 for a +1 metric on the open day, after everything answered before it. */
export function tapMetric(metric: string) {
  queue(metric, { kind: 'tap' });
}

/** All the open day holds for a metric, taken back; the page is told, so it can offer Undo. */
function clearMetric(metric: string) {
  const card = cardOn(metric);
  const said = card ? (saidOf(card, shownOf(card, state.draft), metric in state.draft).answer ?? '') : '';
  queue(metric, { kind: 'clear', said });
}

type What = { kind: 'tap' } | { kind: 'set'; answer: Answer } | { kind: 'clear'; said: string };

function queue(metric: string, what: What) {
  const { day } = state;
  if (day === null) return;
  // An answer takes the place of the one before it for that metric, unless that one is being written already. A tap
  // never does: it adds to what is there.
  const replaced = (w: Write, i: number) =>
    what.kind !== 'tap' && w.kind !== 'tap' && w.metric === metric && w.day === day && !(writing && i === 0);
  stalled = false;
  update({
    writes: [...state.writes.filter((w, i) => !replaced(w, i)), { day, metric, ...what }],
    last: metric,
    retry: false,
    status: { kind: 'saving' },
  });
  void write();
}

/** Run something against the repository, once nothing else of the session is running: at once when nothing is. */
async function alone<T>(job: () => Promise<T>): Promise<T> {
  while (running) await running;
  const run = job();
  // Those waiting only wait: what failed is for whoever asked for it.
  const mine = run.then(
    () => {},
    () => {},
  );
  running = mine;
  void mine.then(() => {
    if (running === mine) running = null;
  });
  return run;
}

/** One write, as the repository does it: the day as stored after it, and what a Clear took back. */
async function send(w: Write): Promise<{ saved: LoggedDay | null; cleared?: Cleared | null }> {
  if (w.kind === 'clear') return repository().clearValue(w.day, w.metric);
  if (w.kind === 'tap') return { saved: await repository().tap(w.day, w.metric) };
  return { saved: await repository().saveValues(w.day, { [w.metric]: w.answer }) };
}

/** The writes, in order, one at a time. Resolves false if one failed: it and the ones after it stay, for Retry. */
function write(): Promise<boolean> {
  if (writing) return writing;
  if (stalled) return Promise.resolve(false);
  if (!state.writes.length) return Promise.resolve(true);
  update({ retry: false, status: { kind: 'saving' } });
  writing = (async () => {
    while (state.writes.length > 0) {
      const w = state.writes[0]!;
      try {
        const { saved, cleared } = await alone(() => send(w));
        putLogDay(w.day, saved);
        const writes = state.writes.filter((x) => x !== w);
        const done = w.day === state.day && !writes.length;
        update({ writes, ...(done ? { status: { kind: 'saved', day: w.day, at: saved?.updatedAt } } : {}) });
        if (w.kind === 'clear' && cleared) ui.cleared(cleared, w.said);
      } catch (e) {
        stalled = true;
        writing = null;
        update({ retry: true, status: { kind: 'failed', message: messageOf(e) } });
        return false;
      }
    }
    // Before anything else runs, so an answer given next starts writing again.
    writing = null;
    return true;
  })();
  return writing;
}

/** Write what isn't written yet, trying again what failed. Resolves false if something still can't be. */
export async function flushSave(): Promise<boolean> {
  stalled = false;
  const wrote = await write();
  while (running) await running;
  return wrote;
}

/** The Undo of a Clear: the rows it took come back. Its day may be another one by now. Rejects with why it can't. */
export async function undoClear(cleared: Cleared): Promise<void> {
  await flushSave();
  putLogDay(cleared.day, await alone(() => repository().undoClear(cleared)));
}

// ------------------------------------------------------------ the open row

/** The card of a metric on the open day; null for one the Log doesn't have. */
function cardOn(metric: string): Card | null {
  const def = DEFS?.metrics.find((d) => d.metric.id === metric);
  return def && state.day ? cardOf(def, state.day) : null;
}

/**
 * What the open row holds that isn't stored, when closing it would lose something: another answer than the one it opened
 * with, its default included.
 */
function changeToLose(): Unsaved | null {
  const { row, day, draft } = state;
  if (!row || day === null || row.change === undefined) return null;
  const card = cardOn(row.metric);
  if (!card) return null;
  const { metric, change } = row;
  const kept = shownOf(card, draft);
  if (change === null) {
    const { answer } = saidOf(card, kept, metric in draft);
    return answer === null ? null : { day, metric, answer: null, said: answer };
  }
  if (sameAnswer(change, isAnswered(kept) ? kept : kept.hint)) return null;
  return { day, metric, answer: change, said: saidOf(card, shownOf(card, { [metric]: change }), true).answer ?? '' };
}

/** An open row holds a change that isn't stored: leaving the page asks first. */
export const isRowChanged = (): boolean => changeToLose() !== null;

/** Open a metric's row, closing the one that was open; with a change put back in it, still not stored ("Recover"). */
export function openRow(metric: string, change?: Answer) {
  if (state.row?.metric !== metric) closeRow();
  else if (change === undefined) return;
  update({ row: change === undefined ? { metric } : { metric, change } });
}

/** The open row shows another answer: nothing is stored. */
export function changeRow(change: Answer) {
  if (state.row) update({ row: { metric: state.row.metric, change } });
}

/** Close the open row without storing anything; the page is told when it held a change. */
export function closeRow() {
  if (!state.row) return;
  const lost = changeToLose();
  update({ row: null });
  if (lost) ui.unsaved(lost);
}

/**
 * "Done": what the open row holds is stored, and it closes. A default or the last value it shows is kept for this day;
 * an emptied one is a Clear; with nothing in it, it only closes.
 */
export function keepRow() {
  const { row, draft } = state;
  if (!row) return;
  const card = cardOn(row.metric);
  const shown = card && shownOf(card, draft);
  update({ row: null });
  if (!shown) return;
  const kept = keptOf(shown, row.change);
  if (kept) setValue(row.metric, kept);
  else if (kept === null && isAnswered(shown)) clearMetric(row.metric);
}

/** "Clear": what is stored for the open row's metric is taken back at once, and the row closes with it. */
export function clearRow() {
  const { row } = state;
  if (!row) return;
  update({ row: null });
  clearMetric(row.metric);
}

// ------------------------------------------------------------ the days

/**
 * Open another day, up to today: any past day can be logged. The open row closes and the open day is saved first; if
 * that fails, the person is asked whether to throw the changes away. Resolves false when they keep them, and the day
 * stays open; so it does behind a question that something else opened meanwhile.
 */
export async function goDay(to: string): Promise<boolean> {
  const now = today();
  const day = to > now ? now : to;
  const from = state.day;
  if (day === from) return true;
  closeRow();
  const saved = await flushSave();
  if (isAsking()) return false;
  if (!saved && from) {
    const yes = await ui.ask({
      title: t('log.discard.title'),
      text: t('log.discard.text', { date: longDate(from) }),
      action: t('log.discard.action'),
      safe: t('log.discard.stay'),
    });
    // Only the answers that were asked about.
    if (!yes || state.day !== from) return false;
  }
  // The values slide in from the side you are moving towards.
  await ui.present(
    () => {
      if (!isAsking()) loadDay(day);
    },
    from && day < from ? 'day-back' : 'day-forward',
  );
  return state.day === day;
}

/** Delete everything logged for the open day, once the person has said yes. */
export async function deleteDay(notShown?: { count: number; list: string }): Promise<void> {
  const day = state.day;
  if (day === null) return;
  // With a list open, the whole day still goes: the question says how many of its values are not on screen.
  const yes = await ui.ask({
    title: t('log.deleteDay.title'),
    text: notShown?.count
      ? t('log.deleteDay.textHidden', { date: longDate(day), count: notShown.count, name: notShown.list })
      : t('log.deleteDay.text', { date: longDate(day) }),
    names: notShown?.count ? [notShown.list] : [],
    action: t('common.delete'),
  });
  // Only the day that was asked about.
  if (!yes || state.day !== day) return;
  // Drop the writes not started first, so they can't bring the day back; if the delete fails, they stay for Retry.
  const dropped = state.writes.filter((w) => !started().includes(w));
  update({ writes: started() });
  try {
    await alone(() => repository().deleteDay(day));
    // An archived or deleted metric's values that day stay: the store keeps them as the repository does.
    const [left] = await repository().getLog({ from: day, to: day });
    putLogDay(day, left ?? null);
    if (state.day !== day) return; // a new day began meanwhile, and is open
    loadDay(day);
    update({ status: { kind: 'deleted' } });
  } catch (e) {
    stalled = dropped.length > 0;
    update({
      writes: [...state.writes, ...dropped],
      retry: stalled,
      status: { kind: 'deleteFailed', message: messageOf(e) },
    });
  }
}
