// @vitest-environment jsdom
// The Records tab as the user meets it: the period buttons, the logging card, and a card per metric by category.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { setConfig, setEntries, setSkipped } from '../data';
import type { Config } from '../types';
import { RecordsView } from './RecordsView';

const CONFIG: Config = {
  startDate: '2025-06-01',
  categories: [{ key: 'body', label: 'Body' }],
  metrics: [
    { key: 'sleep', label: 'Sleep', type: 'number', unit: 'h', stat: 'avg', required: true, category: 'body' },
    { key: 'gym', label: 'Gym', type: 'bool', stat: 'count', since: '2026-01-01', category: 'body' },
    { key: 'weight', label: 'Weight', type: 'number', stat: 'avg', records: false, category: 'body' },
    { key: 'mood', label: 'Mood', type: 'scale', min: 1, max: 10, stat: 'avg' },
  ],
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 12)); // 7 December 2026, noon
  setConfig(CONFIG);
  setEntries([
    { day: '2025-08-10', values: { sleep: 7, mood: 6 } },
    { day: '2025-08-11', values: { sleep: 6.5 } },
    { day: '2026-12-05', values: { sleep: 8, gym: true, weight: 70 } },
    { day: '2026-12-06', values: { sleep: 7.5, gym: false } },
  ]);
  setSkipped([]);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const period = () => screen.getByRole('group', { name: 'Period' });
const card = (name: string) => screen.getByText(name, { selector: '.rec-name *' }).closest('article') as HTMLElement;

test('All time and each logged year; the chosen one is pressed', () => {
  render(<RecordsView />);
  const buttons = within(period()).getAllByRole('button');
  expect(buttons.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
    ['All time', 'true'],
    ['2025', 'false'],
    ['2026', 'false'],
  ]);
  expect(document.getElementById('records-note')?.textContent).toMatch(/^All time, /);
});

test('a card per metric, by category, leaving out metrics with "records": false', () => {
  render(<RecordsView />);
  const sections = [...document.querySelectorAll('#records-list > section.cat')];
  expect(sections.map((s) => s.querySelector('.cathead h2')?.textContent)).toEqual(['Body', 'Other']);
  expect(sections.map((s) => [...s.querySelectorAll('.rec-name')].map((n) => n.textContent))).toEqual([
    ['Sleep', 'Gym'],
    ['Mood'],
  ]);
  expect(within(card('Sleep')).getAllByRole('term').length).toBeGreaterThan(0);
  expect(within(card('Sleep')).getByText(/^since /)).toBeTruthy();
});

test('the logging card counts fully logged days in a row', () => {
  render(<RecordsView />);
  const logging = screen.getByText('Logging').closest('article') as HTMLElement;
  expect(within(logging).getByText('Fully logged days in a row')).toBeTruthy();
  expect(within(logging).getByText('now 2 · best 2')).toBeTruthy();
});

test('a past year: its own note, the best streak alone, and an empty card for a metric not logged then', () => {
  render(<RecordsView />);
  fireEvent.click(within(period()).getByRole('button', { name: '2025' }));
  expect(within(period()).getByRole('button', { name: '2025' }).getAttribute('aria-pressed')).toBe('true');
  expect(document.getElementById('records-note')?.textContent).toMatch(/^2025, /);
  expect(within(card('Gym')).getByText('Nothing logged in 2025.')).toBeTruthy();
  expect(screen.getByText('2 days')).toBeTruthy();
});

test('a chosen year with nothing left logged falls back to all time', () => {
  render(<RecordsView />);
  fireEvent.click(within(period()).getByRole('button', { name: '2025' }));
  act(() => setEntries([{ day: '2026-12-06', values: { sleep: 7 } }]));
  expect(
    within(period())
      .getAllByRole('button')
      .map((b) => [b.textContent, b.getAttribute('aria-pressed')]),
  ).toEqual([
    ['All time', 'true'],
    ['2026', 'false'],
  ]);
  expect(within(card('Mood')).getByText('Nothing logged yet.')).toBeTruthy();
});

test('metric and category names are marked as the user’s own words', () => {
  render(<RecordsView />);
  const marked = [...document.querySelectorAll('[data-user-text]')].map((e) => e.textContent);
  expect(marked).toEqual(expect.arrayContaining(['Body', 'Other', 'Sleep', 'Gym', 'Mood']));
  expect(screen.getByText('Fully logged days in a row').closest('[data-user-text]')).toBeNull();
});
