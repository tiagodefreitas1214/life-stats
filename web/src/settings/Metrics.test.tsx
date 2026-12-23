// @vitest-environment jsdom
// Settings → Metrics: every metric in use by category, with how it is answered and its goal in words; Move up and Move
// down within its category (not history), the focus staying on the button pressed; Edit opens the editor, History the
// metric's history; the archived metrics and the deleted ones apart, each brought back at once.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFS, putMetric } from '../data';
import { EditorHost } from '../editor/Creator';
import { closeEditor } from '../editor/open';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { Metrics } from './Metrics';

let repo: MemoryRepository;

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
});

afterEach(() => act(() => closeEditor()));

const row = (key: string) => document.getElementById('set-metric-' + metricId(key))!;
const body = () =>
  DEFS!.metrics.filter((d) => d.metric.category_id === DEFS!.categories[0]!.id).map((d) => d.metric.name);

test('each metric says how it is answered and its goal', () => {
  render(<Metrics />);
  expect(row('sleep').textContent).toContain('Amount (h) · Goal: 8 h or more a day on average, each week');
  expect(row('happy').textContent).toContain('Rating 0 to 10 · No goal set');
});

test('Move down and Move up put a metric in another place in its category, and write no history', async () => {
  render(<Metrics />);
  expect(body()).toEqual(['Sleep', 'Gym', 'Coffee', 'Screen time']);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move Sleep down' })));
  expect(body()).toEqual(['Gym', 'Sleep', 'Coffee', 'Screen time']);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move Coffee up' })));
  expect(body()).toEqual(['Gym', 'Coffee', 'Sleep', 'Screen time']);
  expect((screen.getByRole('button', { name: 'Move Gym up' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Move Screen time down' }) as HTMLButtonElement).disabled).toBe(true);
  expect(await repo.getHistory(metricId('sleep'))).toEqual([]);
  const stored = (await repo.getDefinitions()).metrics.map((d) => d.metric.name);
  expect(stored.slice(0, 4)).toEqual(['Gym', 'Coffee', 'Sleep', 'Screen time']);
});

test('Edit opens the editor of that metric', async () => {
  render(
    <>
      <Metrics />
      <EditorHost />
    </>,
  );
  await act(async () => fireEvent.click(within(row('coffee')).getByRole('button', { name: 'Edit Coffee' })));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('heading', { level: 2 }).textContent).toBe('Preview and save');
  dialog.getByRole('button', { name: '1 Name' }).click();
  await act(async () => {});
  expect((dialog.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Coffee');
});

test('History opens that metric’s history', async () => {
  render(
    <>
      <Metrics />
      <EditorHost />
    </>,
  );
  await act(async () => fireEvent.click(within(row('coffee')).getByRole('button', { name: 'History of Coffee' })));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('heading', { level: 2 }).textContent).toBe('History');
  expect(dialog.getByText('Coffee', { selector: '.ed-where [data-user-text]' })).toBeTruthy();
});

test('an archived metric is listed apart, with Unarchive; a deleted one under "Deleted metrics", with Restore', async () => {
  putMetric(await repo.setArchived(metricId('coffee'), true));
  putMetric(await repo.setDeleted(metricId('gym'), true));
  render(
    <>
      <Metrics />
      <NoticeBar />
    </>,
  );
  expect(body()).toEqual(['Sleep', 'Coffee', 'Screen time']); // the store still holds Coffee, archived
  expect(within(document.getElementById('setting-metrics')!).queryByText('Coffee')).toBeNull();
  expect(within(document.getElementById('setting-metrics')!).queryByText('Gym')).toBeNull();
  const archived = within(document.getElementById('setting-archived')!);
  expect(archived.getByText('Archived')).toBeTruthy();
  expect(row('coffee').textContent).toContain('Amount');
  const deleted = within(document.getElementById('setting-deleted')!);
  expect(deleted.getByText('Deleted metrics')).toBeTruthy();
  expect(row('gym').textContent).toContain('Deleted 8 Dec');

  await act(async () => fireEvent.click(deleted.getByRole('button', { name: 'Restore Gym' })));
  expect(document.getElementById('setting-deleted')).toBeNull();
  expect(within(document.getElementById('setting-metrics')!).getByText('Gym')).toBeTruthy();
  await act(async () => fireEvent.click(archived.getByRole('button', { name: 'Unarchive Coffee' })));
  expect(document.getElementById('setting-archived')).toBeNull();
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('coffee'))?.metric.state).toBe('active');
  expect((await repo.getHistory(metricId('coffee'))).map((c) => c.kind)).toEqual(['unarchive', 'archive']);
  act(() => closeNotice());
});
