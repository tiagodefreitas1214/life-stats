// Whether the creator, the editor or a metric's History is open, and with what: the Log and Settings open them, App
// draws them (EditorHost). No DOM. The open day's answers are saved first, so the store the preview reads holds them;
// leaving the page asks first while the creator or the editor holds work not saved yet.
import { repository } from '../data';
import { flushSave } from '../log/session';
import type { EditContext, MetricChange } from '../repository/types';

/** The metric the editor changes, and what its planner needs besides the store (the history rows). */
export interface Editing {
  id: string;
  context: EditContext;
}

export interface EditorState {
  open: boolean;
  /** Counts the openings, so each one starts with a new form. */
  opens: number;
  /** The name typed on the first screen when it opened (empty: none). */
  name: string;
  /** The metric being changed; null for a new one. */
  editing: Editing | null;
  /** The metric whose History is open, instead of the creator. */
  history: HistoryOpen | null;
}

/** A metric's History as it opened, or as the last undo left it: its entries, newest first, and its planner's needs. */
export interface HistoryOpen {
  id: string;
  changes: MetricChange[];
  context: EditContext;
}

let state: EditorState = { open: false, opens: 0, name: '', editing: null, history: null };
let unsaved = false;
const listeners = new Set<() => void>();

export function subscribeEditor(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getEditorState = (): EditorState => state;

function update(next: EditorState) {
  state = next;
  for (const listener of listeners) listener();
}

/** Open the creator on its first screen, the Log's day saved first. */
export async function openCreator(name = '') {
  await flushSave();
  unsaved = false;
  update({ open: true, opens: state.opens + 1, name, editing: null, history: null });
}

/** Open the editor of a metric on its last screen, the Log's day saved first, with what its planner needs. */
export async function openEditor(id: string) {
  await flushSave();
  const context = await repository().getEditContext(id);
  unsaved = false;
  update({ open: true, opens: state.opens + 1, name: '', editing: { id, context }, history: null });
}

/** What a metric's History lists, read again from the repository. */
async function historyOf(id: string): Promise<HistoryOpen> {
  const [changes, context] = await Promise.all([repository().getHistory(id), repository().getEditContext(id)]);
  return { id, changes, context };
}

/** Open a metric's History, the Log's day saved first: an undo changes the metric the Log draws. */
export async function openHistory(id: string) {
  await flushSave();
  const history = await historyOf(id);
  unsaved = false;
  update({ open: false, opens: state.opens + 1, name: '', editing: null, history });
}

/** Read the open History again, after an undo: it stays open where it was. */
export async function refreshHistory() {
  if (!state.history) return;
  const history = await historyOf(state.history.id);
  if (state.history?.id === history.id) update({ ...state, history });
}

/** Close it, whatever it holds: the creator asks first when something was typed. */
export function closeEditor() {
  unsaved = false;
  if (state.open || state.history) update({ ...state, open: false, history: null });
}

/** Said by the creator as its form changes: true while it holds something not saved. */
export function setEditorUnsaved(value: boolean) {
  unsaved = value;
}

/** True while the creator is open with work not saved: leaving the page asks first. */
export const editorUnsaved = (): boolean => state.open && unsaved;
