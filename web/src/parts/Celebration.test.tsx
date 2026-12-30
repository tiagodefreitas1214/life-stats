// @vitest-environment jsdom
// The sheet of a celebration: what it says and to whom, the ways to close it from its first frame, and its confetti, which a
// screen reader never hears and which "reduce motion" has not.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Celebration } from './Celebration';
import { CONFETTI } from './confetti';

const animate = Element.prototype.animate;
let still: boolean;
beforeEach(() => {
  still = false;
  // A browser with animations: jsdom has none, and there nothing moves.
  Element.prototype.animate = vi.fn(() => ({ cancel: () => {}, finished: Promise.resolve() }) as unknown as Animation);
  Element.prototype.getAnimations = () => [];
  window.matchMedia = vi.fn((q: string) => ({ matches: q.includes('reduced-motion') && still }) as MediaQueryList);
});
afterEach(() => void (Element.prototype.animate = animate));

function show(onClose = vi.fn()) {
  render(
    <Celebration
      what="Goal reached"
      sign="trophy"
      name="Read 24 books"
      icon={<svg />}
      color="var(--color-violet)"
      line="24 books in 10 months"
      after="You can go on."
      done="Great!"
      onClose={onClose}
    >
      <a href="#timeline">See</a>
    </Celebration>,
  );
  return onClose;
}
const pieces = () => document.querySelectorAll('.confetti i');

test('it is called by what it is and whose, says how it went, and its button has the focus', () => {
  show();
  const sheet = within(screen.getByRole('dialog', { name: 'Goal reached: Read 24 books' }));
  expect(sheet.getByText('24 books in 10 months')).toBeTruthy();
  expect(sheet.getByText('You can go on.')).toBeTruthy();
  expect(sheet.getByRole('link', { name: 'See' })).toBeTruthy();
  expect(document.activeElement).toBe(sheet.getByRole('button', { name: 'Great!' }));
  // Whose it is, in the user's own words both times.
  expect([...document.querySelectorAll('[data-user-text]')].map((e) => e.textContent)).toEqual(
    Array(2).fill('Read 24 books'),
  );
});

test.each([
  ['its button', () => fireEvent.click(screen.getByRole('button', { name: 'Great!' }))],
  ['Esc', () => fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))],
  // jsdom lays nothing out: everywhere but the corner of the page is beside it.
  ['a press beside it', () => [fireEvent.pointerDown, fireEvent.click].map((f) => f(screen.getByRole('dialog'), { clientX: 9 }))], // prettier-ignore
])('%s closes it while the confetti still falls', (_, close) => {
  const onClose = show();
  expect(pieces()).toHaveLength(CONFETTI.pieces);
  close();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('the confetti is out of a screen reader’s way, and gone from the page once it fell', () => {
  vi.useFakeTimers();
  show();
  expect(document.querySelector('.confetti')!.getAttribute('aria-hidden')).toBe('true');
  act(() => vi.advanceTimersByTime(CONFETTI.ms - 1));
  expect(pieces()).toHaveLength(CONFETTI.pieces);
  act(() => vi.advanceTimersByTime(1));
  expect(document.querySelector('.confetti')).toBeNull();
  expect(screen.getByRole('dialog')).toBeTruthy();
});

test('with “reduce motion” there is the sheet and no confetti', () => {
  still = true;
  show();
  expect(screen.getByRole('button', { name: 'Great!' })).toBeTruthy();
  expect(document.querySelector('.confetti')).toBeNull();
});
