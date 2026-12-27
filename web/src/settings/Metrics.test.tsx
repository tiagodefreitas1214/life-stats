// @vitest-environment jsdom
// Settings, "Metrics and categories": a card per category, a row per metric with its goal in words; the search; the same
// menu as on the Log, with Move up and Move down in the place of Skip; a category made and changed in its sheet; and the
// archived and deleted ones on their screens, each brought back at once.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEFS, putMetric, setDefinitions } from '../data';
import { EditorHost } from '../editor/EditorHost';
import { closeEditor, editorUnsaved } from '../editor/open';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { categoryId, metricId } from '../testing/local';
import { nextFrame, offered, pick } from '../testing/menus';
import { answering } from '../testing/questions';
import { ArchivedMetrics } from './Archived';
import { DeletedMetrics } from './DeletedMetrics';
import { Metrics } from './Metrics';

let repo: MemoryRepository;

beforeEach(() => {
  fakeToday('2026-12-08');
  repo = memoryRepository();
  seedStore({ repository: repo });
});

afterEach(() =>
  act(() => {
    closeEditor();
    closeNotice();
  }),
);

/** The three screens a metric goes between, what they open, and the message that says it, on one page. */
const AllThree = () => (
  <>
    <Metrics />
    <ArchivedMetrics />
    <DeletedMetrics />
    <EditorHost />
    <NoticeBar />
  </>
);

const row = (key: string) => document.getElementById('set-metric-' + metricId(key))!;
const head = (key: string) => document.getElementById('set-cat-' + key)!;
const screenOf = (name: 'metrics' | 'archived' | 'deleted') => document.getElementById('setting-' + name);
/** The names of the categories' cards, in their order. */
const categoryNames = () =>
  [...document.querySelectorAll('#setting-metrics .set-catname h3')].map((b) => b.textContent);
/** The metrics on screen, in their order. */
const names = () => [...document.querySelectorAll('#setting-metrics li b')].map((b) => b.textContent);
const body = () => DEFS!.metrics.filter((d) => d.metric.category_id === categoryId('body')).map((d) => d.metric.name);
const said = () => [...document.querySelectorAll('[aria-live="polite"].vh')].map((p) => p.textContent).join('');
const message = () => document.querySelector('.noticebar .grow')!.textContent;
const search = (text: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } });

test('each metric has its goal in words, and each category how many it has', () => {
  render(<Metrics />);
  expect(row('sleep').textContent).toContain('Goal: 8 h or more a day on average, each week');
  expect(row('happy').textContent).toContain('No goal set');
  expect(head(categoryId('mood')).textContent).toBe('Mood4');
  // The names the user wrote are marked as theirs; "Other" is the page's word, and says what it is while it is empty.
  expect(
    within(head(categoryId('body')))
      .getByText('Body')
      .hasAttribute('data-user-text'),
  ).toBe(true);
  expect(within(head('other')).getByText('Other').hasAttribute('data-user-text')).toBe(false);
  expect(head('other').parentElement!.textContent).toContain('never archived or deleted');
});

test('a metric’s menu is the Log’s, with no day to skip and with its place in its category', () => {
  render(<Metrics />);
  const whole = ['Edit', 'History', 'See in Stats', 'Move up', 'Move down', 'Pause…', 'Archive', 'Delete…'];
  expect(offered('Options for Gym')).toEqual(whole);
  // At an end it can't go further.
  expect(offered('Options for Sleep')).toEqual(whole.filter((x) => x !== 'Move up'));
  expect(offered('Options for Screen time')).toEqual(whole.filter((x) => x !== 'Move down'));
  expect(offered('Options for the category Body')).toEqual([
    'New metric here',
    'Change name and colour',
    'Move down',
    'Pause its metrics…',
    'Archive with its metrics',
    'Delete…',
  ]);
  expect(offered('Options for the category Other')).toEqual(['New metric here', 'Change name and colour', 'Move up']);
});

test('Move down and Move up put a metric in another place in its category, say it, and write no history', async () => {
  render(<Metrics />);
  expect(body()).toEqual(['Sleep', 'Gym', 'Coffee', 'Screen time']);
  await pick('Options for Sleep', 'Move down');
  expect(body()).toEqual(['Gym', 'Sleep', 'Coffee', 'Screen time']);
  expect(said()).toBe('Sleep: 2 of 4');
  await nextFrame();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Options for Sleep' }));
  await pick('Options for Coffee', 'Move up');
  expect(body()).toEqual(['Gym', 'Coffee', 'Sleep', 'Screen time']);
  expect(await repo.getHistory(metricId('sleep'))).toEqual([]);
  const stored = (await repo.getDefinitions()).metrics.map((d) => d.metric.name);
  expect(stored.slice(0, 4)).toEqual(['Gym', 'Coffee', 'Sleep', 'Screen time']);
});

test('two quick moves take a row two places: the second waits for the first, then reads the order again', async () => {
  render(<Metrics />);
  const press = (label: string, text: string) => {
    fireEvent.click(screen.getByRole('button', { name: label }));
    fireEvent.click([...document.querySelectorAll('.menu-items button')].find((b) => b.textContent === text)!);
  };
  // Both chosen before the first move is saved.
  press('Options for Screen time', 'Move up');
  press('Options for Screen time', 'Move up');
  press('Options for the category Other', 'Move up');
  press('Options for the category Other', 'Move up');
  await waitFor(() => expect(categoryNames()).toEqual(['Other', 'Body', 'Mood']));
  expect(body()).toEqual(['Sleep', 'Screen time', 'Gym', 'Coffee']);
});

test('a move saved late doesn’t take the focus from where the person has gone on to', async () => {
  render(<Metrics />);
  const { moveMetric } = repo;
  let write = () => {};
  const held = new Promise<void>((resolve) => (write = resolve));
  repo.moveMetric = async (...what) => {
    await held;
    return moveMetric.apply(repo, what);
  };
  await pick('Options for Coffee', 'Move up');
  const search = screen.getByRole('searchbox');
  search.focus();
  await act(async () => write());
  expect(body()).toEqual(['Sleep', 'Coffee', 'Gym', 'Screen time']);
  await nextFrame();
  expect(document.activeElement).toBe(search);
});

test('a move that can’t be saved says why, and the order stays', async () => {
  render(<AllThree />);
  repo.moveMetric = () => Promise.reject(new Error('The disk is full.'));
  await pick('Options for Sleep', 'Move down');
  expect(message()).toBe('Not saved: The disk is full.');
  expect(body()).toEqual(['Sleep', 'Gym', 'Coffee', 'Screen time']);
  expect(said()).toBe('');
});

test('the search finds a metric by its name, whole categories by theirs, accents aside; nothing is put in order in it', () => {
  render(<Metrics />);
  search('  SLÉEP ');
  expect(names()).toEqual(['Sleep']);
  expect(categoryNames()).toEqual(['Body']);
  expect(document.querySelector('.draghandle')).toBeNull();
  expect(offered('Options for Sleep')).not.toContain('Move down');
  search('mood');
  expect(names()).toEqual(['Happiness', 'Energy', 'Anger', 'Reading']);
  search('nothing like it');
  expect(names()).toEqual([]);
  expect(screen.getByText('No metric or category of yours has that in its name.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }));
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
  expect(document.querySelector('.draghandle')).not.toBeNull();
});

test('Edit and History open what they say, of that metric', async () => {
  render(<AllThree />);
  await pick('Options for Coffee', 'Edit');
  expect(screen.getByRole('dialog', { name: 'Edit Coffee' })).toBeTruthy();
  act(() => closeEditor());
  await pick('Options for Coffee', 'History');
  expect(screen.getByRole('dialog').textContent).toContain('Coffee');
  expect(within(screen.getByRole('dialog')).getByRole('heading', { level: 2 }).textContent).toBe('History');
});

test('an archived metric is listed apart, with Use again; a deleted one under "Deleted", with Restore', async () => {
  await repo.saveValues('2025-12-06', { [metricId('coffee')]: { value: 1 } });
  await repo.saveValues('2026-10-04', { [metricId('coffee')]: { value: 2 } });
  putMetric(await repo.setArchived(metricId('coffee'), true));
  await repo.deleteMetric(metricId('gym'), 'Gym');
  seedStore({ log: await repo.getLog(), repository: repo });
  setDefinitions(await repo.getDefinitions());
  render(<AllThree />);
  expect(names()).not.toContain('Coffee');
  expect(names()).not.toContain('Gym');
  expect(row('coffee').textContent).toContain('2 days logged, up to 4 October');
  expect(offered('Options for Coffee')).toEqual(['History', 'Delete…']);
  expect(row('gym').textContent).toContain('Erased for good on 15 December');

  await act(async () => fireEvent.click(within(row('gym')).getByRole('button', { name: 'Restore Gym' })));
  expect(screenOf('deleted')).toBeNull();
  expect(names()).toContain('Gym');
  await act(async () => fireEvent.click(within(row('coffee')).getByRole('button', { name: 'Use again: Coffee' })));
  expect(screenOf('archived')).toBeNull();
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('coffee'))?.metric.state).toBe('active');
  expect((await repo.getHistory(metricId('coffee'))).map((c) => c.kind)).toEqual(['unarchive', 'archive']);
});

test('an archived metric with nothing logged says so, and one from another year says which', async () => {
  await repo.saveValues('2025-10-04', { [metricId('coffee')]: { value: 1 } });
  await repo.setArchived(metricId('coffee'), true);
  await repo.setArchived(metricId('gym'), true);
  seedStore({ log: await repo.getLog(), repository: repo });
  setDefinitions(await repo.getDefinitions());
  render(<ArchivedMetrics />);
  expect(row('coffee').textContent).toContain('1 day logged, up to 4 October 2025');
  expect(row('gym').textContent).toContain('Nothing logged');
});

// ── Categories ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The sheet of a category, by its title. */
const sheet = (name: string) => within(screen.getByRole('dialog', { name }));
const nameBox = (name: string) => sheet(name).getByRole<HTMLInputElement>('textbox', { name: 'Name' });
const save = (name: string) =>
  act(async () => fireEvent.click(sheet(name).getByRole('button', { name: 'Save', hidden: true })));
const CHANGE = 'Change name and colour';

test('New category: a name and a colour, before "Other", and the focus on it; then renamed and recoloured', async () => {
  render(<AllThree />);
  fireEvent.click(screen.getByRole('button', { name: 'New category' }));
  expect(nameBox('New category').value).toBe('');
  expect(document.activeElement).toBe(nameBox('New category'));
  // The first colour no category shows yet is chosen: Body and Mood show Blue and Orange.
  expect(sheet('New category').getByRole<HTMLInputElement>('radio', { name: 'Green' }).checked).toBe(true);
  expect(editorUnsaved()).toBe(false);
  fireEvent.change(nameBox('New category'), { target: { value: ' Work ' } });
  expect(editorUnsaved()).toBe(true);
  fireEvent.click(sheet('New category').getByRole('radio', { name: 'Gold' }));
  await act(async () => fireEvent.submit(nameBox('New category')));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Work', 'Other']);
  const work = DEFS!.categories.find((c) => c.name === 'Work')!;
  expect(work.color).toBe('gold');
  expect(head(work.id).parentElement!.textContent).toContain('No metrics in it.');
  await nextFrame();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Options for the category Work' }));

  await pick('Options for the category Work', CHANGE);
  fireEvent.change(nameBox(CHANGE), { target: { value: 'Job' } });
  fireEvent.click(sheet(CHANGE).getByRole('radio', { name: 'By its place' }));
  await save(CHANGE);
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Job', 'Other']);
  expect(DEFS!.categories.find((c) => c.id === work.id)).toMatchObject({ name: 'Job', color: null });
});

test('closed with something typed, it asks first; discarded, everything is as it was', async () => {
  const answer = answering();
  render(<AllThree />);
  await pick('Options for the category Body', CHANGE);
  await act(async () => fireEvent.click(sheet(CHANGE).getByRole('button', { name: 'Cancel' })));
  expect(screen.queryByRole('dialog')).toBeNull(); // nothing typed, nothing asked
  await pick('Options for the category Body', CHANGE);
  fireEvent.change(nameBox(CHANGE), { target: { value: 'Nope' } });
  answer.mockResolvedValueOnce(false);
  await act(async () => fireEvent.click(sheet(CHANGE).getByRole('button', { name: 'Cancel' })));
  expect(nameBox(CHANGE).value).toBe('Nope');
  answer.mockResolvedValueOnce(true);
  await act(async () => fireEvent.click(sheet(CHANGE).getByRole('button', { name: 'Cancel' })));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
});

test('a category moves among the others, "Other" too, with what is in it', async () => {
  render(<Metrics />);
  await pick('Options for the category Mood', 'Move up');
  expect(categoryNames()).toEqual(['Mood', 'Body', 'Other']);
  expect(names().slice(0, 4)).toEqual(['Happiness', 'Energy', 'Anger', 'Reading']);
  await pick('Options for the category Other', 'Move up');
  await pick('Options for the category Other', 'Move up');
  expect(categoryNames()).toEqual(['Other', 'Mood', 'Body']);
  expect(said()).toBe('Other: 1 of 3');
  expect((await repo.getDefinitions()).categories.map((c) => c.name)).toEqual(['', 'Mood', 'Body']);
});

test('a name another category has is refused at its field, with why; "Other" renamed, and back to its word', async () => {
  render(<AllThree />);
  await pick('Options for the category Other', CHANGE);
  fireEvent.change(nameBox(CHANGE), { target: { value: 'mood' } });
  await save(CHANGE);
  expect(sheet(CHANGE).getByText('Another category is already called “Mood”.')).toBeTruthy();
  expect(nameBox(CHANGE).getAttribute('aria-invalid')).toBe('true');
  fireEvent.change(nameBox(CHANGE), { target: { value: 'Misc' } });
  await save(CHANGE);
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Misc']);
  expect(within(head('other')).getByText('Misc').hasAttribute('data-user-text')).toBe(true);
  await pick('Options for the category Misc', CHANGE);
  fireEvent.change(nameBox(CHANGE), { target: { value: '' } });
  await save(CHANGE);
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
});

test('an empty category is deleted at once; the message’s Undo brings it back where it was', async () => {
  const work = await repo.createCategory({ name: 'Work', color: 'teal' });
  await repo.moveCategory(work.id, categoryId('mood'));
  setDefinitions(await repo.getDefinitions());
  render(<AllThree />);
  expect(categoryNames()).toEqual(['Body', 'Work', 'Mood', 'Other']);
  await pick('Options for the category Work', 'Delete…');
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
  const undo = screen.getByRole('button', { name: 'Undo: the category Work as it was' });
  expect(document.activeElement).toBe(undo);
  expect(message()).toBe('The category Work will be erased for good on 15 Dec.');
  await act(async () => fireEvent.click(undo));
  expect(categoryNames()).toEqual(['Body', 'Work', 'Mood', 'Other']);
  expect(message()).toBe('The category Work is back.');
  await nextFrame();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Options for the category Work' }));
});

test('a category archived with its metrics is listed with them; Use again brings back exactly those', async () => {
  putMetric(await repo.setArchived(metricId('anger'), true)); // archived on its own first
  render(<AllThree />);
  await pick('Options for the category Mood', 'Archive with its metrics');
  expect(categoryNames()).toEqual(['Body', 'Other']);
  expect(message()).toBe('Archived the category Mood with its 3 metrics: no longer asked for on the Log.');
  const card = within(screen.getByRole('region', { name: 'Mood' }));
  expect(card.getAllByRole('button', { name: /^Use again: (Happiness|Energy|Anger|Reading)$/ })).toHaveLength(4);
  expect(offered('Options for the category Mood')).toEqual(['Delete…']);
  await act(async () => fireEvent.click(card.getByRole('button', { name: 'Use again: the category Mood' })));
  expect(categoryNames()).toEqual(['Body', 'Mood', 'Other']);
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('anger'))?.metric.state).toBe('archived');
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('happy'))?.metric.state).toBe('active');
});

// ── Archive and Delete from a metric's row ──────────────────────────────────────────────────────────────────────

/** The names Settings lists in a category's card, in use. */
const listed = (key: string) =>
  [...document.querySelectorAll(`[data-drag-row="metric"][data-group="${categoryId(key)}"] b`)].map(
    (b) => b.textContent,
  );
const live = async () =>
  (await repo.getDefinitions()).metrics.map((d) => [d.metric.name, d.metric.category_id, d.metric.state]);

test('a metric archived or deleted from its row: its category and its other metrics stay as they were', async () => {
  await repo.saveValues('2026-12-07', { [metricId('coffee')]: { value: 2 } });
  setDefinitions(await repo.getDefinitions());
  render(<AllThree />);
  const categories = (await repo.getDefinitions()).categories;
  const before = await live();
  // Archive: at once, with Undo; the row goes to Archived.
  await pick('Options for Gym', 'Archive');
  expect(listed('body')).toEqual(['Sleep', 'Coffee', 'Screen time']);
  expect(within(screenOf('archived')!).getByText('Gym')).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Undo: Gym as it was' })));
  expect(listed('body')).toEqual(['Sleep', 'Gym', 'Coffee', 'Screen time']);
  // Delete with something logged: the two questions, then it goes; nothing else does.
  await pick('Options for Coffee', 'Delete…');
  const question = within(screen.getByRole('dialog', { name: 'Delete Coffee?' }));
  await act(async () => fireEvent.click(question.getByRole('button', { name: 'Continue to delete…' })));
  const forGood = within(screen.getByRole('dialog', { name: 'Delete Coffee for good?' }));
  fireEvent.change(forGood.getByRole('textbox'), { target: { value: 'Coffee' } });
  await act(async () => fireEvent.click(forGood.getByRole('button', { name: 'Delete' })));
  expect(listed('body')).toEqual(['Sleep', 'Gym', 'Screen time']);
  expect((await repo.getDefinitions()).categories).toEqual(categories);
  expect(await live()).toEqual(before.filter(([name]) => name !== 'Coffee'));
  expect((await repo.getDefinitions()).deleted.map((d) => [d.def.metric.name, d.def.metric.deleted_with])).toEqual([
    ['Coffee', null],
  ]);
});
