// Whether the creator, the editor, a metric's History, a category's name and colour, a list, or the questions before a delete
// or a pause are open, and with what: the Log and Settings open them, App draws them (EditorHost). No DOM. The open day's answers are saved first, so the store the preview reads holds them;
// leaving the page asks first while the creator or the editor holds work not saved yet.
import { repository } from '../data';
import { flushSave } from '../log/session';
import type { DeleteSummary, EditContext, MetricChange } from '../repository/types';
import type { PauseFor } from './pause';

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
  /** The template it opens filled in from, on its last screen (the welcome screen's, step 5.13b); none: screen 1. */
  template?: string | null;
  /**
   * The category whose menu opened it (null: "Other"), which a new metric starts in, a template's too, in place of its
   * group's. None when it was opened from anywhere else.
   */
  category?: string | null;
  /** The metric being changed; null for a new one. */
  editing: Editing | null;
  /** The metric whose History is open, instead of the creator. */
  history: HistoryOpen | null;
  /** The metric or category the two questions before a delete are about, instead of either. */
  deleting?: DeleteOpen | null;
  /** What the pause's questions are for (step 5.11a), instead of any of them. */
  pausing?: PauseOpen | null;
  /** The category whose name and colour are open, instead of any of them; a new one's, with no id. */
  naming?: { id: string | null } | null;
  /** The list that is open, instead of any of them; a new one, with no id. */
  listing?: { id: string | null } | null;
}

/** The pause's questions: what it is for, and where the focus goes once its Undo is pressed. */
export interface PauseOpen {
  for: PauseFor;
  options: { focusAfterUndo?: () => void };
}

/** The two questions before a delete (step 5.9b): what goes, in numbers, and what to do once it is done. */
export interface DeleteOpen {
  target: { metric: string } | { category: string };
  /** Its name as shown, which the second question asks for. */
  name: string;
  /** Archived already: "Archive instead" isn't offered. */
  archived: boolean;
  summary: DeleteSummary;
  options: { focus?: boolean; focusAfterUndo?: () => void };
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
export async function openCreator(name = '', from: Pick<EditorState, 'template' | 'category'> = {}) {
  await flushSave();
  unsaved = false;
  update({ open: true, opens: state.opens + 1, name, ...from, editing: null, history: null });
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

/** Open the two questions before deleting a metric or a category. */
export function openDelete(deleting: DeleteOpen) {
  unsaved = false;
  update({ open: false, opens: state.opens + 1, name: '', editing: null, history: null, deleting });
}

/** Open the pause's questions: from which day, and until which. */
export function openPause(pausing: PauseOpen) {
  unsaved = false;
  update({ open: false, opens: state.opens + 1, name: '', editing: null, history: null, pausing });
}

/** Open a category's name and colour; null: a new category's. */
export function openCategory(id: string | null) {
  unsaved = false;
  update({ open: false, opens: state.opens + 1, name: '', editing: null, history: null, naming: { id } });
}

/** Open a list: its name and its metrics; null: a new one. */
export function openList(id: string | null) {
  unsaved = false;
  update({ open: false, opens: state.opens + 1, name: '', editing: null, history: null, listing: { id } });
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
  if (state.open || state.history || state.deleting || state.pausing || state.naming || state.listing)
    update({ ...state, open: false, history: null, deleting: null, pausing: null, naming: null, listing: null });
}

/** Said by the form that is open as it changes: true while it holds something not saved. */
export function setEditorUnsaved(value: boolean) {
  unsaved = value;
}

/** True while what is open holds work not saved: leaving the page asks first. */
export const editorUnsaved = (): boolean => (state.open || !!state.naming || !!state.listing) && unsaved;
