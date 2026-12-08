// @vitest-environment jsdom
// The tab bar as a keyboard and screen reader user meets it (WAI-ARIA tabs pattern).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, test } from 'vitest';
import { Tabs } from './Tabs';
import { VIEWS, type View } from './views';

afterEach(cleanup);

/** The tab bar with its own open tab, as the page keeps it. */
function TabBar({ start = 'today' as View }) {
  const [open, setOpen] = useState<View>(start);
  return <Tabs open={open} onOpen={setOpen} />;
}

const tabs = () => screen.getAllByRole('tab');
const selected = () => screen.getByRole('tab', { selected: true });

test('a named tab list inside the Sections navigation, with one tab per view', () => {
  render(<TabBar />);
  const nav = screen.getByRole('navigation', { name: 'Sections' });
  const list = within(nav).getByRole('tablist', { name: 'Sections' });
  expect(
    within(list)
      .getAllByRole('tab')
      .map((t) => t.textContent),
  ).toEqual(['Log', 'Stats', 'Records', 'Timeline', 'Missing data', 'Settings']);
});

test('each tab names the panel it controls', () => {
  render(<TabBar />);
  for (const [i, tab] of tabs().entries()) {
    expect(tab.getAttribute('aria-controls')).toBe('view-' + VIEWS[i]?.view);
    expect(tab.id).toBe('tab-' + VIEWS[i]?.view);
  }
});

test('only the open tab is selected and in the Tab order', () => {
  render(<TabBar start="records" />);
  expect(selected().textContent).toBe('Records');
  expect(tabs().filter((t) => t.tabIndex === 0)).toEqual([selected()]);
  expect(tabs().filter((t) => t.getAttribute('aria-selected') === 'true')).toHaveLength(1);
});

test('a click opens a tab', () => {
  render(<TabBar />);
  fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
  expect(selected().textContent).toBe('Timeline');
  expect(screen.getByRole('tab', { name: 'Timeline' }).tabIndex).toBe(0);
});

test('the arrow keys move to the next and previous tab, round the ends, and open it', () => {
  render(<TabBar />);
  fireEvent.keyDown(selected(), { key: 'ArrowRight' });
  expect(selected().textContent).toBe('Stats');
  expect(document.activeElement).toBe(selected());
  fireEvent.keyDown(selected(), { key: 'ArrowLeft' });
  fireEvent.keyDown(selected(), { key: 'ArrowLeft' });
  expect(selected().textContent).toBe('Settings');
  expect(document.activeElement).toBe(selected());
  fireEvent.keyDown(selected(), { key: 'ArrowRight' });
  expect(selected().textContent).toBe('Log');
});

test('Home and End go to the first and last tab; other keys do nothing', () => {
  render(<TabBar start="records" />);
  fireEvent.keyDown(selected(), { key: 'End' });
  expect(selected().textContent).toBe('Settings');
  fireEvent.keyDown(selected(), { key: 'Home' });
  expect(selected().textContent).toBe('Log');
  fireEvent.keyDown(selected(), { key: 'ArrowDown' });
  fireEvent.keyDown(selected(), { key: 'a' });
  expect(selected().textContent).toBe('Log');
});
