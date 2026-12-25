// A metric's row on the Log, as the component tests press it: found by the metric's name, opened by the button at its
// end, and what that button says. One row is open at a time, so asking for a row's number opens it.
import { fireEvent, screen, within } from '@testing-library/react';

export const rowOf = (name: string): HTMLElement =>
  screen.getByText(name, { selector: '.metric .name' }).closest<HTMLElement>('.metric')!;

/** Opens the row, if what answers it opens and it isn't open yet. */
export function openRow(name: string): HTMLElement {
  const opener = rowOf(name).querySelector<HTMLElement>('.answer [aria-expanded="false"]');
  if (opener) fireEvent.click(opener);
  return rowOf(name);
}

/** The number typed in the row, opening it first. */
export const box = (name: string): HTMLInputElement =>
  within(openRow(name)).getByRole<HTMLInputElement>('textbox', { name });

/** Types a number in the row and leaves it, as the user does. */
export function type(name: string, value: string): void {
  const input = box(name);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

/** Closes an open number with its Done. */
export function finish(name: string): void {
  const done = rowOf(name).querySelector<HTMLElement>('.row-done');
  if (done) fireEvent.click(done);
}

/** What the end of the row says, closed: "+ Add" is "Add", an answer "7.5 h", a +1 metric's its total. */
export const says = (name: string): string | null =>
  rowOf(name).querySelector('.answer :is(.btn-row, .tap-total)')?.textContent ?? null;

/** The line under the name, as it reads. */
export const lineOf = (name: string): string => rowOf(name).querySelector('.line')?.textContent ?? '';
