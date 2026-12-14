// @vitest-environment jsdom
// The shell around the views, on the fake repository: it loads the data, opens today on the Log tab, shows the
// offline banner while the connection says so, and saves the open day on Ctrl+S. The page starts once per module
// (as it does in a browser), so this is one test.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App, type Connection } from './App';
import { entries, setRepository } from './data';
import { LOG_CONFIG } from './log/fixtures';
import { DEFAULT_SETTINGS } from './repository/fixtures';
import { SETTING_OPTIONS } from './settings/options';
import { MemoryRepository } from './repository/memory';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('the page loads, follows the connection, and Ctrl+S saves the open day at once', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 8, 12));
  const repo = new MemoryRepository({
    config: LOG_CONFIG,
    settings: DEFAULT_SETTINGS,
    settingOptions: SETTING_OPTIONS,
  });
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
