// The app's own question (design.md, "The app's own questions"), asked from anywhere and drawn by QuestionSheet.tsx, which
// the page has once: a yes or no, or two ways to go on. One at a time: while one is open nothing else can be asked, and what
// asked is told no. No DOM.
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

/** Two ways to go on, neither of which loses anything: closing it is the third, and does nothing. */
export interface TwoWays extends Omit<Question, 'action' | 'safe'> {
  /** The first has the focus. */
  ways: readonly [first: string, second: string];
}

export type Asked = (Question | TwoWays) & {
  /** Counts the questions, so each one is drawn anew. */
  id: number;
};
/** What was pressed: the button that does it or the first way, the second way, or any other way out. */
export type Reply = 'yes' | 'second' | null;

let asked: Asked | null = null;
let count = 0;
let settle: (reply: Reply) => void = () => {};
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

function put(question: Question | TwoWays): Promise<Reply> {
  if (isAsking()) return Promise.resolve(null);
  return new Promise((resolve) => {
    const closed = openedOver({ question: true, close: () => answer(null) });
    settle = (reply) => {
      settle = () => {};
      update(null);
      closed();
      resolve(reply);
    };
    update({ ...question, id: ++count });
  });
}

/** Ask, and wait: true once the person presses the button that does it, false for any other way out. */
export const ask = async (question: Question): Promise<boolean> => (await put(question)) === 'yes';

/** Ask which of two ways to go on by, and wait: 0 or 1, or null for any other way out. */
export async function askWhich(question: TwoWays): Promise<0 | 1 | null> {
  const reply = await put(question);
  return reply === null ? null : reply === 'yes' ? 0 : 1;
}

/** The answer to the open question; without one, nothing. */
export const answer = (reply: Reply) => settle(reply);
