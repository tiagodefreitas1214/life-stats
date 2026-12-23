// The day open on the Log tab, its unsaved answers (the draft: only what was touched) and their saving. A change is saved shortly after it is
// made, so a drag or a word typed becomes one save; one save runs at a time; a save that failed is kept and can be
// retried. No DOM: LogView draws this, and the shell saves it before switching tabs or leaving (App.tsx). What needs
// the page (asking a question, animating a change of day) comes through setDayUi.
//
// A +1 metric never enters the draft: its taps, its Undo +1 and the totals typed in its box (a total waits until the
// typing stops, as the draft does) go on one queue and are written in the order they were made, one at a time and
// never beside a save of the draft. Each write's answer goes into the store before the next one starts, so no answer
// read before a write can overwrite it, and 20 quick taps are 20.
import { loggedDay, putLogDay, repository, today } from '../data';
import { t } from '../i18n';
import type { Answer } from '../repository/types';
import { longDate } from '../util';
import type { Draft, SaveState, TapWrite } from './model';

export interface DayState {
  /** The open day ('YYYY-MM-DD'); null until the data has loaded. */
  day: string | null;
  draft: Draft;
  /** The draft has changes the repository hasn't confirmed. */
  dirty: boolean;
  status: SaveState;
  /** A save failed and can be tried again. */
  retry: boolean;
  /** Counts the loads, so the controls start fresh on every one (also when the same day loads again). */
  loads: number;
  /** The +1 metrics' writes not written yet, in the order they were made; the first may be being written. */
  writes: readonly TapWrite[];
  /** Each +1 metric's total being typed, by metric id: it joins the writes once the typing stops. */
  typing: Readonly<Record<string, Answer>>;
}

/** What the session needs from the page: a yes/no question, and a way to show the change to another day. */
export interface DayUi {
  confirm(question: string): boolean;
  present(apply: () => void, direction: 'day-back' | 'day-forward'): Promise<void> | void;
}

/** How long after the last change the day is saved. */
export const AUTOSAVE_MS = 600;

let state: DayState = {
  day: null,
  draft: {},
  dirty: false,
  status: { kind: 'none' },
  retry: false,
  loads: 0,
  writes: [],
  typing: {},
};
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let typingTimer: ReturnType<typeof setTimeout> | null = null;
let saving: Promise<boolean> | null = null;
let writing: Promise<boolean> | null = null;
/** The first of the writes failed: the queue waits, as a failed save does, until Retry or the next tap. */
let stalled = false;
let ui: DayUi = { confirm: () => true, present: (apply) => apply() };
const listeners = new Set<() => void>();

/** Be told after every change; returns how to stop (useSyncExternalStore's subscribe). */
export function subscribeDay(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** The current state; a new object after every change (useSyncExternalStore's snapshot). */
export const getDayState = (): DayState => state;
/** Something the repository hasn't confirmed: the draft, a +1 metric's write, or a total being typed. */
export const isDirty = (): boolean => state.dirty || state.writes.length > 0 || Object.keys(state.typing).length > 0;
export const isSaving = (): boolean => saving !== null || writing !== null;

/** Set once at start by the shell. */
export function setDayUi(next: DayUi) {
  ui = next;
}

function update(change: Partial<DayState>) {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

function stopTimer() {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
}

function stopTypingTimer() {
  if (typingTimer !== null) clearTimeout(typingTimer);
  typingTimer = null;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Open a day as it is stored. Unsaved changes of the day before are dropped: callers save them first (goDay). */
export function loadDay(day: string) {
  stopTimer();
  stopTypingTimer();
  stalled = false;
  const entry = loggedDay(day);
  update({
    day,
    draft: {},
    dirty: false,
    status: entry ? { kind: 'stored', at: entry.updatedAt } : { kind: 'none' },
    retry: false,
    loads: state.loads + 1,
    // A write already being written finishes; the rest are dropped with the draft.
    writes: writing ? state.writes.slice(0, 1) : [],
    typing: {},
  });
}

/**
 * The page stayed open into a new day (past dayStartsAtHour): open it, unless another day is open or there are unsaved
 * changes. Either way the tab draws again, since what counts as today moved (the reminder, the eyebrow).
 */
export function newDayStarted(lastToday: string, newToday: string) {
  if (!isDirty() && state.day === lastToday) loadDay(newToday);
  else update({});
}

/** One control changed: show it now, save shortly. */
export function setValue(metricId: string, answer: Answer) {
  stopTimer();
  update({ draft: { ...state.draft, [metricId]: answer }, dirty: true, retry: false, status: { kind: 'saving' } });
  saveTimer = setTimeout(() => void flushSave(), AUTOSAVE_MS);
}

/** One +1 for a +1 metric on the open day, after every write made before it. */
export function tapMetric(metricId: string) {
  queueWrite(metricId, 'tap');
}

/** Undo +1 for a +1 metric on the open day, after every write made before it. */
export function undoTapMetric(metricId: string) {
  queueWrite(metricId, 'undo');
}

/** A total typed in a +1 metric's box (null when emptied): shown now, written as a correction once the typing stops. */
export function setTotal(metricId: string, answer: Answer) {
  stopTypingTimer();
  update({ typing: { ...state.typing, [metricId]: answer }, retry: false, status: { kind: 'saving' } });
  typingTimer = setTimeout(() => {
    typingTimer = null;
    queueTyped();
    void runWrites();
  }, AUTOSAVE_MS);
}

function queueWrite(metricId: string, kind: 'tap' | 'undo') {
  const day = state.day;
  if (day === null) return;
  // A total typed just before is written before the tap that follows it.
  queueTyped(metricId);
  stalled = false;
  update({ writes: [...state.writes, { day, metric: metricId, kind }], retry: false, status: { kind: 'saving' } });
  void runWrites();
}

/** The totals being typed (one metric's, or all), moved onto the queue. */
function queueTyped(only?: string) {
  const day = state.day;
  const ids = Object.keys(state.typing).filter((id) => only === undefined || id === only);
  if (day === null || ids.length === 0) return;
  const typing = { ...state.typing };
  const writes = [...state.writes];
  for (const id of ids) {
    writes.push({ day, metric: id, kind: 'set', answer: typing[id] ?? null });
    delete typing[id];
  }
  if (Object.keys(typing).length === 0) stopTypingTimer();
  update({ typing, writes });
}

/** One write of the queue, as the repository does it; each answers with its day as stored. */
const send = (w: TapWrite) =>
  w.kind === 'tap'
    ? repository().tap(w.day, w.metric)
    : w.kind === 'undo'
      ? repository().undoTap(w.day, w.metric)
      : repository().saveValues(w.day, { [w.metric]: w.answer });

/**
 * Write the queue in order, one at a time, never beside a save of the draft; each answer goes into the store before
 * the next write starts. Resolves false if one failed: it and the ones after it stay, for Retry.
 */
function runWrites(): Promise<boolean> {
  if (writing) return writing;
  if (stalled) return Promise.resolve(false);
  if (state.writes.length === 0) return Promise.resolve(true);
  // Retry stays offered only for a draft that failed too.
  update({ retry: state.retry && state.dirty, status: { kind: 'saving' } });
  writing = (async () => {
    while (state.writes.length > 0) {
      while (saving) await saving;
      const w = state.writes[0]!;
      try {
        const saved = await send(w);
        putLogDay(w.day, saved);
        update({ writes: state.writes.filter((x) => x !== w) });
        if (w.day === state.day && !isDirty() && !saving) {
          update({ status: { kind: 'saved', day: w.day, at: saved?.updatedAt } });
        }
      } catch (e) {
        stalled = true;
        update({ retry: true, status: { kind: 'failed', message: messageOf(e) } });
        return false;
      }
    }
    return true;
  })().finally(() => {
    writing = null;
  });
  return writing;
}

/**
 * Save the open day now: the +1 metrics' writes first, then the draft, after any save still running. Resolves false
 * if either failed.
 */
export async function flushSave(): Promise<boolean> {
  stopTimer();
  queueTyped();
  stalled = false;
  // With nothing queued and nothing running, the save starts at once (no await before it), so it is running as soon
  // as this returns.
  const wrote = state.writes.length > 0 || writing ? await runWrites() : true;
  while (saving || writing) await (saving ?? writing);
  const day = state.day;
  if (!state.dirty || day === null) return wrote && !stalled;
  // Only what was touched is sent: what is saved leaves the draft, and the cards read it from the store.
  const sent = state.draft;
  update({ dirty: false, retry: false, status: { kind: 'saving' } });
  saving = repository()
    .saveValues(day, sent)
    .then((saved) => {
      putLogDay(day, saved);
      if (day === state.day) {
        const draft = { ...state.draft };
        for (const [id, answer] of Object.entries(sent)) if (draft[id] === answer) delete draft[id];
        update({ draft });
      }
      // A change made while it was saving has its own save coming, and says so.
      if (day === state.day && !isDirty() && !writing) update({ status: { kind: 'saved', day, at: saved?.updatedAt } });
      return true;
    })
    .catch((e: unknown) => {
      update({ dirty: true, retry: true, status: { kind: 'failed', message: messageOf(e) } });
      return false;
    })
    .finally(() => {
      saving = null;
    });
  return (await saving) && wrote && !stalled;
}

/**
 * Open another day, up to today: any past day can be logged. The open day is saved first; if that fails, the person is
 * asked whether to throw the changes away. Resolves false when they keep them, and the day stays open.
 */
export async function goDay(to: string): Promise<boolean> {
  const now = today();
  const day = to > now ? now : to;
  const from = state.day;
  if (day === from) return true;
  if (!(await flushSave()) && from && !ui.confirm(t('log.discard', { date: longDate(from) }))) {
    return false;
  }
  // The values slide in from the side you are moving towards.
  await ui.present(() => loadDay(day), from && day < from ? 'day-back' : 'day-forward');
  return true;
}

/** Delete everything logged for the open day, once the person has said yes. */
export async function deleteDay(notShown?: { count: number; list: string }): Promise<void> {
  const day = state.day;
  if (day === null) return;
  // With a list open, the whole day still goes: the question says how many of its values are not on screen.
  const question = notShown?.count
    ? t('log.confirmDeleteHidden', { date: longDate(day), count: notShown.count, name: notShown.list })
    : t('log.confirmDelete', { date: longDate(day) });
  if (!ui.confirm(question)) return;
  // Cancel the pending save and the writes not started first, so they can't bring the day back.
  const hadChanges = state.dirty;
  stopTimer();
  stopTypingTimer();
  stalled = false;
  update({ dirty: false, typing: {}, writes: writing ? state.writes.slice(0, 1) : [] });
  while (saving || writing) await (saving ?? writing);
  try {
    await repository().deleteDay(day);
    // An archived or deleted metric's values that day stay: the store keeps them as the repository does.
    const [left] = await repository().getLog({ from: day, to: day });
    putLogDay(day, left ?? null);
    loadDay(day);
    update({ status: { kind: 'deleted' } });
  } catch (e) {
    update({ dirty: hadChanges, retry: hadChanges, status: { kind: 'deleteFailed', message: messageOf(e) } });
  }
}
