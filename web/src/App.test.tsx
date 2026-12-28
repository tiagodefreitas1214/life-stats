// @vitest-environment jsdom
// The shell around the views, on the fake repository: it loads the data, opens today on the Log tab, and saves the
// open day on Ctrl+S. The page starts once per module load (as it does in a browser), so this is one test: a second one
// in this file would find it already started.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { App } from './App';
import { loggedDay, setRepository, subscribe } from './data';
import { fakeToday } from './testing/clock';
import { memoryRepository } from './testing/fixtures';
import { metricId } from './testing/local';
import { openRow } from './testing/rows';

test('the page loads, drawn once all of the data is here, and Ctrl+S saves the open day at once', async () => {
  fakeToday('2026-12-08');
  const repo = memoryRepository();
  setRepository(repo);
  // At each piece of the data the Log is still to draw: drawn from the first ones, it would read every day with half of it.
  const busy = () => document.querySelector('#view-today')!.getAttribute('aria-busy');
  const seen: (string | null)[] = [];
  const stop = subscribe(() => seen.push(busy()));
  render(<App repo={repo} />);

  expect(await screen.findByText('Not logged yet')).toBeTruthy(); // loaded, and today open
  expect(screen.queryByRole('alert')).toBeNull();
  stop();
  expect(seen.length).toBeGreaterThan(3);
  expect(new Set(seen)).toEqual(new Set(['true']));
  expect(busy()).toBeNull();

  const save = vi.spyOn(repo, 'saveValues');
  openRow('Coffee');
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  await act(async () => {
    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]).toEqual(['2026-12-08', { [metricId('coffee')]: { value: 1 } }]);
  expect(loggedDay('2026-12-08')?.values[metricId('coffee')]?.value).toBe(1);
  expect(screen.getByRole('status').textContent).toBe('Saved for 8 Dec at 12:00');
});
