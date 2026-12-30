// Answers the app's own questions in a test, as a person would, and keeps what each one said.
import { vi } from 'vitest';
import {
  answer,
  getQuestion,
  subscribeQuestion,
  type Asked,
  type Question,
  type Reply,
  type TwoWays,
} from '../parts/ask';

/**
 * Answers every question from now on: yes, unless the test says otherwise (`mockReturnValue(false)`, or 'second' for the
 * second of two ways). What it was called with is what was asked. The questions it answers are never drawn.
 */
export function answering() {
  const asked = vi.fn<(question: Question | TwoWays) => boolean | Reply>(() => true);
  stop();
  stop = subscribeQuestion(() => {
    const question = getQuestion();
    if (!question) return;
    const said: Partial<Asked> = { ...question };
    delete said.id;
    const reply = asked(said as Question);
    answer(typeof reply === 'boolean' ? (reply ? 'yes' : null) : reply);
  });
  return asked;
}

let stop = () => {};

/** After each test: nobody answers any more, and a question left open is closed. */
export function stopAnswering() {
  stop();
  stop = () => {};
  answer(null);
}
