// @vitest-environment jsdom
// The shell around the views, on the fake repository: it loads the data, opens today on the Log tab, shows the
// offline banner while the connection says so, and saves the open day on Ctrl+S. The page starts once per module
// (as it does in a browser), so this is one test.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { App, type Connection } from './App';
import { entries, setRepository } from './data';
import { fakeToday } from './testing/clock';
import { memoryRepository } from './testing/fixtures';

test('the page loads, follows the connection, and Ctrl+S saves the open day at once', async () => {
  fakeToday('2026-12-08');
  const repo = memoryRepository();
  setRepository(repo);
  let tell: (online: boolean) => void = () => {};
  const connection: Connection = {
    onConnectionChange: (listener) => {
      tell = listener;
      return () => {};
    },
  };
  render(<App repo={repo} connection={connection} />);

  expect(await screen.findByText('Not logged yet')).toBeTruthy();
  const banner = document.getElementById('offline')!;
  expect(banner.hidden).toBe(true);
  act(() => tell(false));
  expect(banner.hidden).toBe(false);
  act(() => tell(true));
  expect(banner.hidden).toBe(true);

  const save = vi.spyOn(repo, 'saveDay');
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  await act(async () => {
    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(save).toHaveBeenCalledTimes(1);
  expect(entries['2026-12-08']?.values.coffee).toBe(1);
  expect(screen.getByRole('status').textContent).toBe('✓ Saved for 8 Dec at 12:00');
});
