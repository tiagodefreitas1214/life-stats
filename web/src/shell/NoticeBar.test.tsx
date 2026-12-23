// @vitest-environment jsdom
// The message bar: a sentence with the user's own name marked as theirs, Undo running what the message offers, ✕
// closing it, and closing on its own after a while, but never while the focus is on it.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { closeNotice, named, NOTICE_MS, showNotice } from './notice';
import { NoticeBar } from './NoticeBar';

afterEach(() => act(() => closeNotice()));

test('a sentence with a name: the name is the user’s own, the rest the page’s words', () => {
  expect(named('lifecycle.did.restore', 'Gym')).toEqual([
    { text: 'Gym', user: true },
    { text: ' is back, with every value.' },
  ]);
  expect(named('lifecycle.deletedOn', '', { day: '8 Dec' })).toEqual([{ text: 'Deleted 8 Dec' }]);
});

test('Undo runs what the message offers; ✕ closes it; the bar is there, empty, with no message', async () => {
  const undo = vi.fn(async () => {});
  render(<NoticeBar />);
  const bar = document.querySelector('.noticebar')!;
  expect(bar.getAttribute('aria-live')).toBe('polite');
  expect(bar.textContent).toBe('');
  act(() => showNotice(named('lifecycle.did.archive', 'Gym'), { label: 'Undo: Gym as it was', run: undo }, true));
  expect(bar.querySelector('[data-user-text]')?.textContent).toBe('Gym');
  const button = screen.getByRole('button', { name: 'Undo: Gym as it was' });
  expect(document.activeElement).toBe(button);
  await act(async () => fireEvent.click(button));
  expect(undo).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Close the message' }));
  expect(bar.textContent).toBe('');
});

test('it closes on its own after a while, but not while the focus is on it', () => {
  vi.useFakeTimers();
  render(<NoticeBar />);
  const bar = document.querySelector('.noticebar')!;
  act(() => showNotice([{ text: 'Done.' }], { label: 'Undo', run: async () => {} }));
  act(() => vi.advanceTimersByTime(NOTICE_MS - 1));
  expect(bar.textContent).toContain('Done.');
  act(() => vi.advanceTimersByTime(1));
  expect(bar.textContent).toBe('');

  act(() => showNotice([{ text: 'Again.' }], { label: 'Undo', run: async () => {} }));
  act(() => screen.getByRole('button', { name: 'Undo' }).focus());
  act(() => vi.advanceTimersByTime(NOTICE_MS * 3));
  expect(bar.textContent).toContain('Again.');
  act(() => screen.getByRole('button', { name: 'Undo' }).blur());
  act(() => vi.advanceTimersByTime(NOTICE_MS));
  expect(bar.textContent).toBe('');
});
