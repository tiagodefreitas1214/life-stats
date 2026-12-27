// Answers the app's own questions in a test, as a person would, and keeps what each one said.
import { vi } from 'vitest';
import { answer, getQuestion, subscribeQuestion, type Asked, type Question } from '../parts/ask';

/**
 * Answers every question from now on: yes, unless the test says otherwise (`mockReturnValue(false)`). What it was called
 * with is what was asked. The questions it answers are never drawn.
 */
export function answering() {
  const asked = vi.fn<(question: Question) => boolean>(() => true);
  stop();
  stop = subscribeQuestion(() => {
    const question = getQuestion();
    if (!question) return;
    const said: Partial<Asked> = { ...question };
    delete said.id;
    answer(asked(said as Question));
  });
  return asked;
}

let stop = () => {};

/** After each test: nobody answers any more, and a question left open is closed. */
export function stopAnswering() {
  stop();
  stop = () => {};
  answer(false);
}
