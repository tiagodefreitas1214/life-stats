// @vitest-environment jsdom
// Settings → Metrics: every metric in use by category, with how it is answered and its goal in words; Move up and Move
// down within its category (not history), the focus staying on the button pressed; Edit opens the editor, History the
// metric's history; the archived metrics and the deleted ones apart, each brought back at once.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFS, putMetric, setDefinitions } from '../data';
import { EditorHost } from '../editor/Creator';
import { closeEditor } from '../editor/open';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { categoryId, metricId } from '../testing/local';
import { Metrics } from './Metrics';

let repo: MemoryRepository;

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
});

afterEach(() => act(() => closeEditor()));

const row = (key: string) => document.getElementById('set-metric-' + metricId(key))!;
/** The category rows' names, in their order. */
const categoryNames = () => [...document.querySelectorAll('#setting-metrics .cathead-set b')].map((b) => b.textContent);
const body = () => DEFS!.metrics.filter((d) => d.metric.category_id === categoryId('body')).map((d) => d.metric.name);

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

test('two quick presses move a row two places: the second waits for the first, then reads the order again', async () => {
  render(<Metrics />);
  // Both pressed before the first move is saved, as a quick double press or Enter held down does.
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: 'Move Screen time up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Screen time up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move the category Other up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move the category Other up' }));
  });
  await waitFor(() => expect(categoryNames()).toEqual(['Other', 'Body', 'Mood']));
  expect(body()).toEqual(['Sleep', 'Screen time', 'Gym', 'Coffee']);
  // A press past the end does nothing, and the next one still runs.
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: 'Move Coffee down' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Sleep down' }));
  });
  await waitFor(() => expect(body()).toEqual(['Screen time', 'Sleep', 'Gym', 'Coffee']));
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
  dialog.getByRole('button', { name: 'Step 1: Name' }).click();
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

test('an archived metric is listed apart, with Unarchive; a deleted one under "Deleted", with Restore', async () => {
  putMetric(await repo.setArchived(metricId('coffee'), true));
  await repo.deleteMetric(metricId('gym'), 'Gym');
  setDefinitions(await repo.getDefinitions());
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
  expect(deleted.getByText('Deleted')).toBeTruthy();
  expect(row('gym').textContent).toContain('Erased for good on 15 Dec');

  await act(async () => fireEvent.click(deleted.getByRole('button', { name: 'Restore Gym' })));
  expect(document.getElementById('setting-deleted')).toBeNull();
  expect(within(document.getElementById('setting-metrics')!).getByText('Gym')).toBeTruthy();
  await act(async () => fireEvent.click(archived.getByRole('button', { name: 'Unarchive Coffee' })));
  expect(document.getElementById('setting-archived')).toBeNull();
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('coffee'))?.metric.state).toBe('active');
  expect((await repo.getHistory(metricId('coffee'))).map((c) => c.kind)).toEqual(['unarchive', 'archive']);
  act(() => closeNotice());
});

// ── Categories (step 5.9a) ──────────────────────────────────────────────────────────────────────────────────────

const cat = (key: string) => document.getElementById('set-cat-' + key)!;
const otherKey = 'other';

test('each category is a row, "Other" where it was put; Archive and Delete for each but "Other"', () => {
  render(<Metrics />);
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
  expect(within(cat(otherKey)).queryByRole('button', { name: /Delete|Archive/ })).toBeNull();
  expect(cat(otherKey).textContent).toContain('never archived or deleted');
  expect(within(cat(categoryId('body'))).getByRole('button', { name: 'Delete the category Body' })).toBeTruthy();
  expect(within(cat(categoryId('body'))).getByRole('button', { name: 'Archive the category Body' })).toBeTruthy();
  // The names the user wrote are marked as theirs; "Other" is the page's word.
  expect(
    within(cat(categoryId('body')))
      .getByText('Body')
      .hasAttribute('data-user-text'),
  ).toBe(true);
  expect(within(cat(otherKey)).getByText('Other').hasAttribute('data-user-text')).toBe(false);
});

test('New category: a name and a colour, before "Other"; then renamed, recoloured and moved; Escape leaves it', async () => {
  render(<Metrics />);
  fireEvent.click(screen.getByRole('button', { name: 'New category' }));
  const form = within(screen.getByRole('form', { name: 'New category' }));
  expect((form.getByLabelText('Name') as HTMLInputElement).value).toBe('');
  // The first colour no category shows yet is chosen.
  expect((form.getByRole('radio', { name: 'Green' }) as HTMLInputElement).checked).toBe(true); // Body and Mood show Blue and Orange
  fireEvent.change(form.getByLabelText('Name'), { target: { value: ' Work ' } });
  fireEvent.click(form.getByRole('radio', { name: 'Gold' }));
  await act(async () => fireEvent.submit(form.getByLabelText('Name')));
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Work', 'Other']);
  const work = DEFS!.categories.find((c) => c.name === 'Work')!;
  expect(work.color).toBe('gold');
  expect(cat(work.id).parentElement!.textContent).toContain('No metrics in it.');

  // Edit: rename and recolour, in place.
  fireEvent.click(within(cat(work.id)).getByRole('button', { name: 'Edit the category Work' }));
  const edit = within(screen.getByRole('form', { name: 'Edit the category Work' }));
  fireEvent.change(edit.getByLabelText('Name'), { target: { value: 'Job' } });
  fireEvent.click(edit.getByRole('radio', { name: 'By its place' }));
  await act(async () => fireEvent.click(edit.getByRole('button', { name: 'Save' })));
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Job', 'Other']);
  expect(DEFS!.categories.find((c) => c.id === work.id)).toMatchObject({ name: 'Job', color: null });

  // Escape leaves it as it was.
  fireEvent.click(within(cat(work.id)).getByRole('button', { name: 'Edit the category Job' }));
  const again = screen.getByRole('form', { name: 'Edit the category Job' });
  fireEvent.change(within(again).getByLabelText('Name'), { target: { value: 'Nope' } });
  fireEvent.keyDown(again, { key: 'Escape' });
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Job', 'Other']);

  // Move: up past Mood, then "Other" to the top.
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move the category Job up' })));
  expect(categoryNames()).toEqual(['Body', 'Job', 'Mood', 'Other']);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move the category Other up' })));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move the category Other up' })));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move the category Other up' })));
  expect(categoryNames()).toEqual(['Other', 'Body', 'Job', 'Mood']);
  expect((screen.getByRole('button', { name: 'Move the category Other up' }) as HTMLButtonElement).disabled).toBe(true);
  expect((await repo.getDefinitions()).categories.map((c) => c.name)).toEqual(['', 'Body', 'Job', 'Mood']);
});

test('a name another category has is refused in place, with why; "Other" renamed, and back to its word', async () => {
  render(<Metrics />);
  fireEvent.click(within(cat(otherKey)).getByRole('button', { name: 'Edit the category Other' }));
  let form = within(screen.getByRole('form', { name: 'Edit the category Other' }));
  fireEvent.change(form.getByLabelText('Name'), { target: { value: 'mood' } });
  await act(async () => fireEvent.submit(form.getByLabelText('Name')));
  expect(form.getByRole('alert').textContent).toBe('Another category is already called “Mood”.');
  expect(form.getByLabelText('Name').getAttribute('aria-invalid')).toBe('true');
  fireEvent.change(form.getByLabelText('Name'), { target: { value: 'Misc' } });
  await act(async () => fireEvent.submit(form.getByLabelText('Name')));
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Misc']);
  expect(within(cat(otherKey)).getByText('Misc').hasAttribute('data-user-text')).toBe(true);
  fireEvent.click(within(cat(otherKey)).getByRole('button', { name: 'Edit the category Misc' }));
  form = within(screen.getByRole('form', { name: 'Edit the category Misc' }));
  fireEvent.change(form.getByLabelText('Name'), { target: { value: '' } });
  await act(async () => fireEvent.submit(form.getByLabelText('Name')));
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
});

test('an empty category is deleted at once; the message’s Undo brings it back where it was', async () => {
  const work = await repo.createCategory({ name: 'Work', color: 'teal' });
  await repo.moveCategory(work.id, categoryId('mood'));
  setDefinitions(await repo.getDefinitions());
  render(
    <>
      <Metrics />
      <NoticeBar />
    </>,
  );
  expect(categoryNames()).toEqual(['Body', 'Work', 'Mood', 'Other']);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete the category Work' })));
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
  const undo = screen.getByRole('button', { name: 'Undo: the category Work as it was' });
  expect(document.activeElement).toBe(undo);
  expect(document.querySelector('.noticebar .grow')!.textContent).toBe(
    'The category Work will be erased for good on 15 Dec.',
  );
  await act(async () => fireEvent.click(undo));
  expect(categoryNames()).toEqual(['Body', 'Work', 'Mood', 'Other']);
  expect(document.querySelector('.noticebar .grow')!.textContent).toBe('The category Work is back.');
  act(() => closeNotice());
});

test('a category archived with its metrics is listed apart with them; Unarchive brings back exactly those', async () => {
  putMetric(await repo.setArchived(metricId('anger'), true)); // archived on its own first
  render(
    <>
      <Metrics />
      <NoticeBar />
    </>,
  );
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Archive the category Mood' })));
  expect(categoryNames()).toEqual(['Body', 'Other']);
  expect(document.querySelector('.noticebar .grow')!.textContent).toBe(
    'Archived the category Mood with its 3 metrics: no longer asked for on the Log.',
  );
  const archived = within(document.getElementById('setting-archived')!);
  const mood = within(document.getElementById('set-archcat-' + categoryId('mood'))!);
  expect(mood.getByText('3 metrics')).toBeTruthy();
  expect(archived.getAllByRole('button', { name: /^Unarchive (Happiness|Energy|Anger|Reading)$/ })).toHaveLength(4);
  await act(async () => fireEvent.click(mood.getByRole('button', { name: 'Unarchive the category Mood' })));
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('anger'))?.metric.state).toBe('archived');
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('happy'))?.metric.state).toBe('active');
  act(() => closeNotice());
});

// ── Archive and Delete on each metric's row (step 5.14a) ────────────────────────────────────────────────────────

/** The names Settings lists in a category's group, in use. */
const listed = (key: string) =>
  [...document.querySelectorAll(`[data-drag-row="metric"][data-group="${categoryId(key)}"] b`)].map(
    (b) => b.textContent,
  );
const live = async () =>
  (await repo.getDefinitions()).metrics.map((d) => [d.metric.name, d.metric.category_id, d.metric.state]);

test('each metric in use has Archive and Delete in its row; its category and its other metrics stay as they were', async () => {
  await repo.saveValues('2026-12-07', { [metricId('coffee')]: { value: 2 } });
  setDefinitions(await repo.getDefinitions());
  render(
    <>
      <Metrics />
      <EditorHost />
      <NoticeBar />
    </>,
  );
  const categories = (await repo.getDefinitions()).categories;
  const before = await live();
  // Archive: at once, with Undo; the row goes to Archived.
  await act(async () => fireEvent.click(within(row('gym')).getByRole('button', { name: 'Archive Gym' })));
  expect(listed('body')).toEqual(['Sleep', 'Coffee', 'Screen time']);
  expect(within(document.getElementById('setting-archived')!).getByText('Gym')).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo: Gym as it was' })));
  expect(listed('body')).toEqual(['Sleep', 'Gym', 'Coffee', 'Screen time']);
  // Delete with something logged: the two questions, then it goes; nothing else does.
  await act(async () => fireEvent.click(within(row('coffee')).getByRole('button', { name: 'Delete Coffee' })));
  const ask = within(screen.getByRole('dialog', { name: 'Delete Coffee?' }));
  await act(async () => fireEvent.click(ask.getByRole('button', { name: 'Continue to delete…' })));
  const forGood = within(screen.getByRole('dialog', { name: 'Delete Coffee for good?' }));
  fireEvent.change(forGood.getByRole('textbox'), { target: { value: 'Coffee' } });
  await act(async () => fireEvent.click(forGood.getByRole('button', { name: 'Delete' })));
  expect(listed('body')).toEqual(['Sleep', 'Gym', 'Screen time']);
  expect((await repo.getDefinitions()).categories).toEqual(categories);
  expect(await live()).toEqual(before.filter(([name]) => name !== 'Coffee'));
  expect((await repo.getDefinitions()).deleted.map((d) => [d.def.metric.name, d.def.metric.deleted_with])).toEqual([
    ['Coffee', null],
  ]);
  act(() => closeNotice());
});
