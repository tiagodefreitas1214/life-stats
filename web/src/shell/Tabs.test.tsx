// @vitest-environment jsdom
// The bar with the sections as a keyboard and screen reader user meets it (WAI-ARIA tabs pattern).
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { expect, test } from 'vitest';
import { Tabs } from './Tabs';
import { SECTIONS, VIEWS, sectionOf, type View } from './views';

/** The bar with its own open view, as the page keeps it. */
function Bar({ start = 'today' as View }) {
  const [open, setOpen] = useState<View>(start);
  return <Tabs open={open} onOpen={setOpen} />;
}

const tabs = () => screen.getAllByRole('tab');
const selected = () => screen.getByRole('tab', { selected: true });

test('four sections in their fixed order, each with its icon and its word', () => {
  render(<Bar />);
  const nav = screen.getByRole('navigation', { name: 'Sections' });
  const list = within(nav).getByRole('tablist', { name: 'Sections' });
  const buttons = within(list).getAllByRole('tab');
  expect(buttons.map((b) => b.textContent)).toEqual(['Log', 'Stats', 'Timeline', 'Settings']);
  expect(buttons.map((b) => b.querySelector('svg')?.getAttribute('data-icon'))).toEqual([
    'notebook-pen',
    'chart-column',
    'milestone',
    'settings',
  ]);
});

test('Settings stands apart from the others, last, and says its name when pointed at', () => {
  render(<Bar />);
  const pill = document.querySelector('.tabs-pill')!;
  expect(tabs().filter((b) => !pill.contains(b))).toEqual([screen.getByRole('tab', { name: 'Settings' })]);
  expect(tabs().filter((b) => b.title)).toEqual([screen.getByRole('tab', { name: 'Settings' })]);
});

test('each section names the panel it controls', () => {
  render(<Bar />);
  expect(tabs().map((b) => b.id)).toEqual(SECTIONS.map((s) => 'tab-' + s.view));
  expect(tabs().map((b) => b.getAttribute('aria-controls'))).toEqual(SECTIONS.map((s) => 'view-' + s.view));
});

test('only the open section is selected and in the Tab order', () => {
  render(<Bar start="timeline" />);
  expect(selected().textContent).toBe('Timeline');
  expect(tabs().filter((b) => b.tabIndex === 0)).toEqual([selected()]);
  expect(tabs().filter((b) => b.getAttribute('aria-selected') === 'true')).toHaveLength(1);
});

test.each([
  ['records', 'Stats', 'tab-stats'],
  ['missing', 'Log', 'tab-today'],
] as const)('%s has no button: %s stays chosen, controls it, and opens its own view when pressed', (view, name, id) => {
  render(<Bar start={view} />);
  expect(selected().textContent).toBe(name);
  expect(selected().id).toBe(id);
  expect(selected().getAttribute('aria-controls')).toBe('view-' + view);
  fireEvent.click(selected());
  expect(selected().getAttribute('aria-controls')).toBe('view-' + sectionOf(view));
});

test('every view belongs to one of the sections', () => {
  expect(VIEWS.map((v) => [v, sectionOf(v)])).toEqual([
    ['today', 'today'],
    ['stats', 'stats'],
    ['timeline', 'timeline'],
    ['settings', 'settings'],
    ['records', 'stats'],
    ['missing', 'today'],
  ]);
});

test('a click opens a section', () => {
  render(<Bar />);
  fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
  expect(selected().textContent).toBe('Timeline');
  expect(screen.getByRole('tab', { name: 'Timeline' }).tabIndex).toBe(0);
});

test('the arrow keys move to the next and previous section, round the ends, and open it', () => {
  render(<Bar />);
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

test('from a view without a button, the arrows start at its section', () => {
  render(<Bar start="records" />);
  fireEvent.keyDown(selected(), { key: 'ArrowRight' });
  expect(selected().textContent).toBe('Timeline');
});

test('Home and End go to the first and last section; other keys do nothing', () => {
  render(<Bar start="stats" />);
  fireEvent.keyDown(selected(), { key: 'End' });
  expect(selected().textContent).toBe('Settings');
  fireEvent.keyDown(selected(), { key: 'Home' });
  expect(selected().textContent).toBe('Log');
  fireEvent.keyDown(selected(), { key: 'ArrowDown' });
  fireEvent.keyDown(selected(), { key: 'a' });
  expect(selected().textContent).toBe('Log');
});
