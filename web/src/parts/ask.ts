// The app's own yes-or-no question (design.md, "The app's own questions"), asked from anywhere and drawn by
// QuestionSheet.tsx, which the page has once. One at a time: while one is open nothing else can be asked, and what asked is
// told no. No DOM.
import { t } from '../i18n';
import { isAsking, openedOver } from './over';

export interface Question {
  title: string;
  /** What will happen, under the title. */
  text: string;
  /** The user's own names in its text, in the order it has them. */
  names?: readonly string[];
  /** The button that does it, named by what it does: "Discard", never "OK". */
  action: string;
  /** The one that changes nothing, which has the focus: "Cancel" when nothing says it better. */
  safe?: string;
}

export interface Asked extends Question {
  /** Counts the questions, so each one is drawn anew. */
  id: number;
}

let asked: Asked | null = null;
let count = 0;
let settle: (yes: boolean) => void = () => {};
const listeners = new Set<() => void>();

export function subscribeQuestion(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getQuestion = (): Asked | null => asked;

function update(next: Asked | null) {
  asked = next;
  for (const listener of listeners) listener();
}

/** Closing a form with something typed. */
export const discardTyped = (): Question => ({
  title: t('editor.discard.title'),
  text: t('editor.discard.text'),
  action: t('editor.discard.action'),
  safe: t('editor.discard.keep'),
});

/** Ask, and wait: true once the person presses the button that does it, false for any other way out. */
export function ask(question: Question): Promise<boolean> {
  if (isAsking()) return Promise.resolve(false);
  return new Promise((resolve) => {
    const closed = openedOver({ question: true, close: () => answer(false) });
    settle = (yes) => {
      settle = () => {};
      update(null);
      closed();
      resolve(yes);
    };
    update({ ...question, id: ++count });
  });
}

/** The answer to the open question; without one, nothing. */
export const answer = (yes: boolean) => settle(yes);
