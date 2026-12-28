// A row's "⋯" as a test presses it: what it offers, and one of its choices.
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

/** What the menu with this label offers, in its order; it is closed again. */
export function offered(label: string): (string | null)[] {
  const dots = screen.getByRole('button', { name: label });
  fireEvent.click(dots);
  const all = [...document.querySelectorAll('.menu-items button')].map((b) => b.textContent);
  fireEvent.click(dots);
  return all;
}

/** Opens the menu with this label and presses one of its choices. */
export async function pick(label: string, text: string): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: label }));
  const item = [...document.querySelectorAll('.menu-items button')].find((b) => b.textContent === text);
  if (!item) throw new Error(`“${label}” doesn’t offer “${text}”`);
  await act(async () => fireEvent.click(item));
}

/** Once what the last press asked for the next frame is done, as the focus on a row. */
export const nextFrame = (): Promise<void> =>
  act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

/** The focus comes to this button, once it is drawn and the frame after it: however slow the computer is. */
export const focused = (name: string): Promise<void> =>
  waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name })));
