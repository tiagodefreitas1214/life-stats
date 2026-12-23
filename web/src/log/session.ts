// The day open on the Log tab, its unsaved answers (the draft: only what was touched) and their saving. A change is saved shortly after it is
// made, so a drag or a word typed becomes one save; one save runs at a time; a save that failed is kept and can be
// retried. No DOM: LogView draws this, and the shell saves it before switching tabs or leaving (App.tsx). What needs
// the page (asking a question, animating a change of day) comes through setDayUi.
import { loggedDay, putLogDay, repository, today } from '../data';
import { t } from '../i18n';
import type { Answer } from '../repository/types';
import { longDate } from '../util';
import type { Draft, SaveState } from './model';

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
}

/** What the session needs from the page: a yes/no question, and a way to show the change to another day. */
export interface DayUi {
  confirm(question: string): boolean;
  present(apply: () => void, direction: 'day-back' | 'day-forward'): Promise<void> | void;
}

/** How long after the last change the day is saved. */
export const AUTOSAVE_MS = 600;

let state: DayState = { day: null, draft: {}, dirty: false, status: { kind: 'none' }, retry: false, loads: 0 };
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saving: Promise<boolean> | null = null;
let ui: DayUi = { confirm: () => true, present: (apply) => apply() };
const listeners = new Set<() => void>();

/** Be told after every change; returns how to stop (useSyncExternalStore's subscribe). */
export function subscribeDay(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** The current state; a new object after every change (useSyncExternalStore's snapshot). */
export const getDayState = (): DayState => state;
export const isDirty = (): boolean => state.dirty;
export const isSaving = (): boolean => saving !== null;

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

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Open a day as it is stored. Unsaved changes of the day before are dropped: callers save them first (goDay). */
export function loadDay(day: string) {
  stopTimer();
  const entry = loggedDay(day);
  update({
    day,
    draft: {},
    dirty: false,
    status: entry ? { kind: 'stored', at: entry.updatedAt } : { kind: 'none' },
    retry: false,
    loads: state.loads + 1,
  });
}

/**
 * The page stayed open into a new day (past dayStartsAtHour): open it, unless another day is open or there are unsaved
 * changes. Either way the tab draws again, since what counts as today moved (the reminder, the eyebrow).
 */
export function newDayStarted(lastToday: string, newToday: string) {
  if (!state.dirty && state.day === lastToday) loadDay(newToday);
  else update({});
}

/** One control changed: show it now, save shortly. */
export function setValue(metricId: string, answer: Answer) {
  stopTimer();
  update({ draft: { ...state.draft, [metricId]: answer }, dirty: true, retry: false, status: { kind: 'saving' } });
  saveTimer = setTimeout(() => void flushSave(), AUTOSAVE_MS);
}

/** Save the open day now, after any save still running. Resolves false if it failed. */
export async function flushSave(): Promise<boolean> {
  stopTimer();
  while (saving) await saving;
  const day = state.day;
  if (!state.dirty || day === null) return true;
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
      if (day === state.day && !state.dirty) update({ status: { kind: 'saved', day, at: saved?.updatedAt } });
      return true;
    })
    .catch((e: unknown) => {
      update({ dirty: true, retry: true, status: { kind: 'failed', message: messageOf(e) } });
      return false;
    })
    .finally(() => {
      saving = null;
    });
  return saving;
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
export async function deleteDay(): Promise<void> {
  const day = state.day;
  if (day === null || !ui.confirm(t('log.confirmDelete', { date: longDate(day) }))) return;
  // Cancel the pending save first, so it can't bring the day back.
  const hadChanges = state.dirty;
  stopTimer();
  update({ dirty: false });
  while (saving) await saving;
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
