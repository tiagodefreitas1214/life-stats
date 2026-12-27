// A date typed in a date box, as a person does it: the text, and then out of the box, which is when it is read. And a day
// picked from the calendar that is open.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { longDate } from '../util';

export function typeDate(box: HTMLElement, text: string): void {
  fireEvent.change(box, { target: { value: text } });
  fireEvent.blur(box);
}

/** The calendar that is open, in its place beside its button or, on a phone, in its sheet. */
export const openCalendar = (): HTMLElement => document.querySelector<HTMLElement>('.calendar')!;

/** The button of a day in the month on screen. */
export const dayIn = (day: string): HTMLButtonElement =>
  openCalendar().querySelector<HTMLButtonElement>(`[data-day="${day}"]`)!;

/** Opens the calendar by its button's name and picks a day of the month it opens on. */
export async function pickDay(opener: string, day: string): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: opener }));
  const cell = within(openCalendar()).getByRole('button', { name: new RegExp('^' + longDate(day)) });
  await act(async () => fireEvent.click(cell));
}
