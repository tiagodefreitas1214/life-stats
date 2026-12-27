// @vitest-environment jsdom
// The card that edits a metric, on the fake repository: each line says what the metric is now, and once changed, before
// and after; the button counts the lines; opening every part of any metric and changing nothing changes nothing;
// "Before saving" says what the edit does and asks from when; a mistake is said on its line and at its field; leaving
// with a change asks first; and History, Archive and Delete are at its end.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { setDayUi } from '../log/session';
import { DEFS } from '../data';
import { cueOf, versionOn, type MetricDef } from '../metrics/defs';
import { makeRows } from '../model/rows';
import { registerNav } from '../nav';
import { stayedUnder } from '../parts/over';
import type { MemoryRepository } from '../repository/memory';
import { memoryDemo } from '../repository/memoryDemo';
import { draftOfTemplate } from './form';
import { TEMPLATES } from '../templates/templates';
import { fakeToday } from '../testing/clock';
import { typeDate } from '../testing/dates';
import { TEST_DEFS } from '../testing/definitions';
import { extremes } from '../testing/extremes';
import { logged, memoryRepository, seedStore, TEST_PROFILE, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { NOW } from '../testing/model';
import { answering } from '../testing/questions';
import { PARTS, type Part } from './card';
import { EditCard } from './EditCard';
import { EditorHost } from './EditorHost';
import { closeEditor, editorUnsaved, getEditorState, openCreator, openEditor } from './open';
import { previewOf } from './preview';

const TODAY = '2026-12-08';
let repo: MemoryRepository;
let asked: ReturnType<typeof answering>;

beforeEach(() => {
  fakeToday(TODAY);
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // less motion
  repo = memoryRepository();
  seedStore({ repository: repo });
  registerNav({ showView: vi.fn(), saveHash: () => {} });
  setDayUi({ present: (apply) => apply() });
  asked = answering();
});
afterEach(() => act(() => closeEditor()));

const heading = () => screen.getByRole('heading', { level: 2 }).textContent;
const box = (name: string | RegExp) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const type = (name: string | RegExp, text: string) => fireEvent.change(box(name), { target: { value: text } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const pick = (name: RegExp | string) => fireEvent.click(screen.getByRole('radio', { name }));
const back = () => press('Back');
const line = (part: Part) => document.getElementById('edit-' + part)!;
const openPart = (part: Part) => fireEvent.click(line(part));
const saveButton = () => screen.getByRole('button', { name: /^Save/ }) as HTMLButtonElement;
const save = async () => act(async () => fireEvent.click(saveButton()));
/** What a line says under its name. */
const says = (part: Part) => line(part).querySelector('.openrow-words > :not(b)')!.textContent!;
const changes = (part: Part) =>
  [...line(part).querySelectorAll('.card-change')].map((el) =>
    el.textContent!.replace('it was ', '').replace(' and will be ', ' '),
  );
const before = () => within(screen.getByRole('region', { name: 'Before saving' }));
const told = () =>
  before()
    .queryAllByRole('listitem')
    .map((li) => li.textContent);

/** Open a test metric's card, as its row's menu does. */
const openEdit = async (key: string) => {
  render(<EditorHost />);
  await act(() => openEditor(metricId(key)));
};
const stored = async (key: string) => (await repo.getDefinitions()).metrics.find((d) => d.metric.id === metricId(key))!;

// ------------------------------------------------------------ the lines

test('each line says what the metric is now; nothing changed, Save is off, and Discard closes at once', async () => {
  await openEdit('sleep');
  expect(screen.getByRole('dialog', { name: 'Edit Sleep' })).toBeTruthy();
  expect(PARTS.map((p) => line(p).querySelector('b')!.textContent)).toEqual([
    'Name',
    'Answer',
    'Goal',
    'A day with nothing logged',
    'Category, icon and colour',
    'More',
  ]);
  expect(PARTS.map(says)).toEqual([
    'Sleep',
    'Amount, in h',
    '8 h or more a day on average, each week',
    'Required',
    'Body · No icon',
    'Since 1 Nov',
  ]);
  expect(screen.queryByRole('region', { name: 'Before saving' })).toBeNull();
  expect(saveButton().disabled).toBe(true);
  await act(async () => press('Discard'));
  expect(asked).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await repo.getHistory(metricId('sleep'))).toEqual([]);
});

test('a line opens that part alone, with the way back, which gives the focus back to it', async () => {
  render(
    <StrictMode>
      <EditorHost />
    </StrictMode>,
  );
  await act(() => openEditor(metricId('sleep')));
  openPart('goal');
  expect(heading()).toBe('Goal');
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
  expect(line('name')).toBeNull();
  expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull();
  expect(screen.getByText('Nothing is saved until the end.')).toBeTruthy();
  back();
  expect(document.activeElement).toBe(line('goal'));
});

test('a changed line shows before and after, the button counts the lines, and typed back it is no change', async () => {
  await openEdit('sleep');
  openPart('name');
  type('Name', 'Rest');
  back();
  expect(changes('name')).toEqual(['Sleep → Rest']);
  // The user's own words are marked as theirs.
  expect(within(line('name')).getByText('Rest').closest('[data-user-text]')).toBeTruthy();
  expect(saveButton().textContent).toBe('Save 1 change');
  openPart('answer');
  press(/^Limits/);
  type('To', '16');
  back();
  expect(changes('answer')).toEqual(['Highest: 24 → 16']);
  expect(saveButton().textContent).toBe('Save 2 changes');
  openPart('name');
  type('Name', 'Sleep');
  back();
  openPart('answer');
  press(/^Limits/);
  type('To', '24');
  back();
  expect(saveButton().disabled).toBe(true);
  expect(editorUnsaved()).toBe(false);
});

describe('opening every part and changing nothing changes nothing', () => {
  const context = { history: [], hasValues: true };
  function untouched(def: MetricDef) {
    render(<EditCard id={def.metric.id} context={context} def={def} />);
    for (const part of PARTS) {
      expect(says(part), def.metric.name + ': ' + part).not.toBe('');
      openPart(part);
      expect(document.querySelector('.ed-problem'), def.metric.name + ': ' + part).toBeNull();
      back();
      expect(changes(part), def.metric.name + ': ' + part).toEqual([]);
    }
    expect(screen.queryByRole('region', { name: 'Before saving' })).toBeNull();
    expect(saveButton().disabled, def.metric.name).toBe(true);
    expect(editorUnsaved()).toBe(false);
    cleanup();
  }

  test('of every template', () => {
    for (const tpl of TEMPLATES) untouched(previewOf(draftOfTemplate(tpl, TODAY, null), TODAY).def!);
  });
  test('of every metric of the demo, goals changed halfway included', async () => {
    for (const def of (await memoryDemo({}).getDefinitions()).metrics) untouched(def);
  });
  test('of the ones at the limits of what the app allows', () => {
    for (const { m } of extremes(TODAY)) untouched(m.def);
  });
});

// ------------------------------------------------------------ what is wrong, and from when

test('a new unit asks whether it is the same one written differently; until then its line says so and Save goes there', async () => {
  await openEdit('sleep');
  openPart('answer');
  type('Unit', 'hours');
  expect(screen.getByText('The unit was “h” and is now “hours”. Is it:')).toBeTruthy();
  back();
  expect(line('answer').querySelector('.ed-problem')!.textContent).toBeTruthy();
  expect(saveButton().textContent).toBe('Save 1 change');
  await save();
  expect(heading()).toBe('Answer');
  expect(box('Unit').getAttribute('aria-invalid')).toBe('true');
  pick(/^The same unit, written differently/);
  back();
  expect(changes('answer')).toEqual(['Unit: h → hours']);
  expect(told()).toEqual(['The new words show on every day, past days too.']);
  await save();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(versionOn(await stored('sleep'), TODAY)?.unit).toBe('hours');
  expect((await repo.getHistory(metricId('sleep'))).map((c) => c.kind)).toEqual(['edit']);
  expect(DEFS!.metrics.find((d) => d.metric.id === metricId('sleep'))?.versions.at(-1)?.unit).toBe('hours');
});

test('with a mistake in one line, the others still say what changes in them', async () => {
  await openEdit('sleep');
  openPart('name');
  type('Name', 'Rest');
  back();
  openPart('goal');
  type('Goal', '');
  back();
  expect(line('goal').querySelector('.ed-problem')).toBeTruthy();
  expect(changes('name')).toEqual(['Sleep → Rest']);
  expect(saveButton().textContent).toBe('Save 2 changes');
  await save();
  expect(heading()).toBe('Goal');
  expect(await repo.getHistory(metricId('sleep'))).toEqual([]);
});

test('a rating’s new range says what it does at its field and before saving, from today or from another day', async () => {
  seedStore({ repository: repo, log: [logged('2026-12-02', { happy: 6 }), logged('2026-12-05', { happy: 4 })] });
  await openEdit('happy');
  openPart('answer');
  press(/^Limits/);
  type('Highest', '20');
  expect(screen.getByText('From 8 Dec: a new version, 0 to 20.')).toBeTruthy(); // under the range
  back();
  const today = before().getByRole('radio', { name: 'From today' }) as HTMLInputElement;
  expect(today.checked).toBe(true);
  expect(before().queryByRole('radio', { name: 'The past too' })).toBeNull(); // only a goal has it
  expect(told().join()).not.toMatch(/were logged on 0 to 10/);
  pick('From another day');
  typeDate(screen.getByLabelText('The day it applies from'), '1/12');
  expect(told()).toContain(
    '2 days from 1 Dec were logged on 0 to 10. They keep their value and their range, shown with a mark, and are compared by percentage.',
  );
  await save();
  const versions = (await stored('happy')).versions.filter((v) => v.deleted_at === null);
  expect(versions.map((v) => [v.valid_from, v.max])).toEqual([
    ['2026-11-01', 10],
    ['2026-12-01', 20],
  ]);
});

test('a day to apply from that isn’t one: Save waits, at its box', async () => {
  await openEdit('happy');
  openPart('answer');
  press(/^Limits/);
  type('Highest', '20');
  back();
  pick('From another day');
  typeDate(screen.getByLabelText('The day it applies from'), 'soon');
  await save();
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(await repo.getHistory(metricId('happy'))).toEqual([]);
});

test('the past too: what would change is beside it before it is chosen, then the past judged again, and it is stored so', async () => {
  const days = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-16', '2026-11-18'];
  seedStore({ repository: repo, log: days.map((day) => logged(day, { gym: 1 })) });
  await openEdit('gym');
  openPart('goal');
  type('Number of days', '3');
  type('Ideal number of days', '4');
  back();
  expect(before().getByText('The past keeps its goal: on 2 days a week · ideal 3 days.')).toBeTruthy();
  expect(before().getByText('1 week met instead of 2.')).toBeTruthy();
  expect(before().queryByRole('region', { name: 'The past, judged again' })).toBeNull(); // from today: the past stays
  pick('The past too');
  expect(before().getByText(/Only the goal goes back to the first day/)).toBeTruthy();
  const judged = within(before().getByRole('region', { name: 'The past, judged again' }));
  const lines = judged.getAllByRole('listitem').map((li) => li.textContent);
  expect(lines).toContain('Best streak: 2 weeks → 1 week');
  expect(lines).toContain('Met: 2 of 5 weeks → 1 of 5 weeks');
  expect(told().join()).toMatch(/Since 1 Nov, the first day measured this way, the goal is/);
  await save();
  const [change] = await repo.getHistory(metricId('gym'));
  expect(change!.from).toBe('2026-11-01');
  expect((await stored('gym')).goals.filter((g) => g.deleted_at === null)).toHaveLength(1);
});

test('a goal where there was none, with nothing logged: it says so, and never a number', async () => {
  await openEdit('screen'); // no goal
  openPart('goal');
  pick(/^Stay under/);
  type('Goal', '3');
  back();
  expect(before().getByText('The past has no goal, as now.')).toBeTruthy();
  expect(before().getByText('Nothing is logged yet, so nothing changes.')).toBeTruthy();
});

// ------------------------------------------------------------ the goal's questions

test('a goal that says the other way from "which way is good" asks, and keeping it stops asking', async () => {
  await openEdit('read'); // less is better
  openPart('goal');
  pick(/^Stay under/);
  const question = () => screen.queryByRole('group', { name: /says lower is better, but this goal aims higher/ });
  expect(question()).toBeNull(); // it aims lower, as less is better
  pick(/^Get to/);
  expect(question()).toBeTruthy();
  press('Keep lower');
  expect(question()).toBeNull();
  back();
  expect(changes('more')).toEqual([]);
});

test('a total goal on an average asks how Stats sums it up, and changing it is said on its line', async () => {
  await openEdit('screen'); // an average, with no goal
  openPart('goal');
  pick(/^Get to/);
  pick(/^In total/);
  type('Goal', '20');
  expect(
    screen.getByRole('group', { name: /sums this metric up as an average, but this goal is a total/ }),
  ).toBeTruthy();
  press('Change to a total');
  expect(screen.queryByRole('group', { name: /sums this metric up/ })).toBeNull();
  back();
  expect(changes('more')).toContain('Sums up as: An average → A total');
});

// ------------------------------------------------------------ leaving

test('with a change, Discard, ✕, Esc and the browser’s Back ask first; in a part, Esc and Back go to the card', async () => {
  await openEdit('coffee');
  openPart('name');
  type('Name', 'Espresso');
  fireEvent.keyDown(box('Name'), { key: 'Escape' });
  expect(asked).not.toHaveBeenCalled();
  expect(changes('name')).toEqual(['Coffee → Espresso']);
  openPart('goal');
  act(() => void stayedUnder());
  expect(line('goal')).toBeTruthy();
  expect(asked).not.toHaveBeenCalled();
  asked.mockReturnValue(false);
  await act(async () => press('Discard'));
  await act(async () => press('Close'));
  await act(async () => void fireEvent.keyDown(line('goal'), { key: 'Escape' }));
  await act(async () => void stayedUnder());
  expect(asked).toHaveBeenCalledTimes(4);
  expect(changes('name')).toEqual(['Coffee → Espresso']); // nothing lost
  asked.mockReturnValue(true);
  await act(async () => press('Discard'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect((await stored('coffee')).metric.name).toBe('Coffee');
});

describe('at its end: History, Archive and Delete', () => {
  const live = async () =>
    (await repo.getDefinitions()).metrics.map((d) => [d.metric.name, d.metric.category_id, d.metric.state]);

  test('with changes not saved each asks first; No keeps the card and the changes', async () => {
    await openEdit('coffee');
    openPart('name');
    type('Name', 'Espresso');
    back();
    asked.mockReturnValue(false);
    for (const [button, action] of [
      ['Delete…', 'Discard and delete'],
      ['Archive', 'Discard and archive'],
      ['History', 'Discard and open History'],
    ] as const) {
      await act(async () => press(button));
      expect(asked).toHaveBeenLastCalledWith(
        expect.objectContaining({
          text: 'Your changes to Coffee aren’t saved, and they will be lost.',
          names: ['Coffee'],
          action,
        }),
      );
    }
    expect(changes('name')).toEqual(['Coffee → Espresso']);
    expect((await stored('coffee')).metric.state).toBe('active');
  });

  test('Delete: the card closes and the metric goes, as from its menu; its category and the others stay', async () => {
    const categories = (await repo.getDefinitions()).categories;
    const was = await live();
    await openEdit('coffee');
    await act(async () => press('Delete…'));
    expect(asked).not.toHaveBeenCalled(); // nothing typed
    expect(screen.queryByRole('dialog')).toBeNull(); // nothing ever logged: deleted at once, with Undo
    expect((await repo.getDefinitions()).deleted.map((d) => d.def.metric.name)).toEqual(['Coffee']);
    expect((await repo.getDefinitions()).categories).toEqual(categories);
    expect(await live()).toEqual(was.filter(([name]) => name !== 'Coffee'));
  });

  test('Archive: at once; History: that metric’s', async () => {
    await openEdit('gym');
    await act(async () => press('Archive'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await stored('gym')).metric.state).toBe('archived');
    await act(() => openEditor(metricId('sleep')));
    await act(async () => press('History'));
    expect(getEditorState().history?.id).toBe(metricId('sleep'));
  });
});

// ------------------------------------------------------------ what is under More

describe('from the sixth important metric', () => {
  /** Five important metrics in use, and an archived one, which the Log no longer shows. */
  const fiveImportant = (rows: EditableRows) => {
    for (const m of rows.metrics) {
      if (['Sleep', 'Gym', 'Coffee', 'Screen time', 'Happiness', 'Reading'].includes(m.name)) m.priority = 'high';
      if (m.name === 'Reading') Object.assign(m, { state: 'archived', archived_at: '2026-12-03T10:00:00.000Z' });
    }
  };
  const sentence = 'You already have 5 important metrics. If everything is important, nothing is.';
  beforeEach(() => {
    repo = memoryRepository(TEST_DEFS, [], fiveImportant);
    seedStore({ repository: repo, define: fiveImportant });
  });

  test('a sixth says so next to the switch, and is saved all the same', async () => {
    await openEdit('energy');
    openPart('more');
    const important = screen.getByRole('switch', { name: 'Important' });
    expect(screen.queryByText(sentence, { exact: false })).toBeNull();
    fireEvent.click(important);
    const hint = document.getElementById(important.getAttribute('aria-describedby')!)!;
    expect(hint.textContent).toContain(sentence);
    expect(within(hint).getByRole('status').textContent).toBe(' ' + sentence);
    back();
    expect(changes('more')).toEqual(['Important: no → yes']);
    await save();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await stored('energy')).metric.priority).toBe('high');
    // Opened again it says so at once; switched off, it says nothing.
    await act(() => openEditor(metricId('energy')));
    expect(says('more')).toMatch(/^Important · /);
    openPart('more');
    expect(screen.getByText(sentence, { exact: false })).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Important' }));
    expect(screen.queryByText(sentence, { exact: false })).toBeNull();
  });

  test('one of the five, edited, is not counted against itself', async () => {
    await openEdit('sleep');
    openPart('more');
    expect(screen.getByRole('switch', { name: 'Important' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByText(/already have/)).toBeNull();
  });
});

describe('“Comes after” (step 5.12)', () => {
  /** Gym comes after Sleep. */
  const chained = (rows: EditableRows) => {
    rows.chains.push(makeRows(TEST_PROFILE, NOW).chain(metricId('gym'), metricId('sleep')));
  };
  beforeEach(() => {
    repo = memoryRepository(TEST_DEFS, [], chained);
    seedStore({ repository: repo, define: chained });
  });
  const after = () => screen.getByRole('combobox', { name: 'Comes after' }) as HTMLSelectElement;

  test('it offers every other metric in use, and is saved with a History entry', async () => {
    await openEdit('coffee');
    openPart('more');
    expect(after().value).toBe('');
    const offered = [...after().options].map((o) => o.textContent);
    expect(offered[0]).toBe('Nothing: no cue');
    expect(offered).not.toContain('Coffee');
    expect(offered).toContain('Gym');
    fireEvent.change(after(), { target: { value: metricId('gym') } });
    back();
    expect(changes('more')).toEqual(['Comes after: none → Gym']);
    await save();
    expect(cueOf(await stored('coffee'))).toBe(metricId('gym'));
    await act(() => openEditor(metricId('coffee')));
    expect(says('more')).toMatch(/^After Gym · /);
  });

  test('a circle is said at the field and on the line, with both names, and Save waits', async () => {
    await openEdit('sleep');
    openPart('more');
    fireEvent.change(after(), { target: { value: metricId('gym') } });
    const sentence = 'Gym already comes after Sleep, so Sleep can’t come after Gym.';
    expect(screen.getByText(sentence)).toBeTruthy();
    back();
    expect(line('more').textContent).toContain(sentence);
    await save();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(cueOf(await stored('sleep'))).toBeNull();
  });
});

test('a new metric offers neither History, Archive nor Delete', async () => {
  render(<EditorHost />);
  await act(() => openCreator('Walks'));
  for (const name of ['History', 'Archive', 'Delete…']) expect(screen.queryByRole('button', { name })).toBeNull();
});
