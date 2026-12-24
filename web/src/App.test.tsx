// @vitest-environment jsdom
// The shell around the views, on the fake repository: it loads the data, opens today on the Log tab, and saves the
// open day on Ctrl+S. The page starts once per module (as it does in a browser), so this is one test.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { App } from './App';
import { loggedDay, setRepository } from './data';
import { fakeToday } from './testing/clock';
import { memoryRepository } from './testing/fixtures';
import { metricId } from './testing/local';
import { UNTIL_LOADED } from './testing/page';

test('the page loads, and Ctrl+S saves the open day at once', async () => {
  fakeToday('2026-12-08');
  const repo = memoryRepository();
  setRepository(repo);
  render(<App repo={repo} />);

  // The page has loaded and opened today: however long that takes here, not a fixed second.
  expect(await screen.findByText('Not logged yet', {}, UNTIL_LOADED)).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();

  const save = vi.spyOn(repo, 'saveValues');
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  await act(async () => {
    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0]).toEqual(['2026-12-08', { [metricId('coffee')]: { value: 1 } }]);
  expect(loggedDay('2026-12-08')?.values[metricId('coffee')]?.value).toBe(1);
  expect(screen.getByRole('status').textContent).toBe('✓ Saved for 8 Dec at 12:00');
});
