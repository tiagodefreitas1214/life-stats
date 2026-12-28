// @vitest-environment jsdom
// A section pressed while the page still loads. In a file of its own: the page starts once per module load.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from './App';
import { setRepository } from './data';
import { fakeToday } from './testing/clock';
import { memoryRepository } from './testing/fixtures';

test('a section pressed while the data loads stays open, whatever the address asked for', async () => {
  fakeToday('2026-12-08');
  history.replaceState(null, '', '#settings&screen=import');
  const repo = memoryRepository();
  setRepository(repo);
  render(<App repo={repo} />);
  const tab = (name: string) => screen.getByRole('tab', { name });
  expect(document.querySelector('#view-today')!.getAttribute('aria-busy')).toBe('true');
  fireEvent.click(tab('Timeline'));

  await waitFor(() => expect(location.hash).toBe('#timeline'));
  expect(document.querySelector('#view-timeline')!.getAttribute('aria-busy')).toBeNull();
  expect(tab('Timeline').getAttribute('aria-selected')).toBe('true');

  // Settings opens on its first page, not on the screen of an address that was left.
  fireEvent.click(tab('Settings'));
  await waitFor(() => expect(location.hash).toBe('#settings'));
  expect(document.querySelector('.set-head')).toBeNull();
});
