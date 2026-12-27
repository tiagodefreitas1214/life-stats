// @vitest-environment jsdom
// The creator as the user meets it, on the fake repository: Back, Next and the step bar keep what was typed; each
// problem shows at its field; the preview draws the Log's own control; nothing is stored until Save, and Save puts
// the metric on the Log with its "created" entry; closing with something typed asks first; "none at all" turns
// "Required" chosen; a metric that already has the word can be opened in the card that edits instead.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DEFS, putDeleted, putMetric } from '../data';
import { LogView } from '../log/LogView';
import { loadDay, setDayUi } from '../log/session';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import { typeDate } from '../testing/dates';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { answering } from '../testing/questions';
import { EditorHost } from './EditorHost';
import { closeEditor, editorUnsaved, openCreator, openEditor } from './open';

const TODAY = '2026-12-08';
let repo: MemoryRepository;
const showView = vi.fn();
let asked: ReturnType<typeof answering>;

beforeEach(() => {
  fakeToday(TODAY);
  // After a save the Log scrolls to the card (log/showCard.ts); jsdom has neither of these.
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // less motion
  repo = memoryRepository();
  seedStore({ repository: repo });
  registerNav({ showView, saveHash: () => {} });
  setDayUi({ present: (apply) => apply() });
  showView.mockClear();
  asked = answering();
});

afterEach(() => act(() => closeEditor()));

const open = async () => {
  render(<EditorHost />);
  await act(() => openCreator());
};
const stored = async (key: string) => (await repo.getDefinitions()).metrics.find((d) => d.metric.id === metricId(key))!;
const heading = () => screen.getByRole('heading', { level: 2 }).textContent;
const box = (name: string | RegExp) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const type = (name: string | RegExp, text: string) => fireEvent.change(box(name), { target: { value: text } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** The main button of the last step, or of the card that edits. */
const save = async () => act(async () => press(/^(Create metric|Save .* changes?)$/));
/** What most metrics never need, on the last step. */
const openMore = () => press('Colour, first day and more');
const pick = (name: RegExp) => fireEvent.click(screen.getByRole('radio', { name }));
const next = () => press(/^(Next|Create)/);
const back = () => press('Back');
/** What most metrics never change is behind a button. */
const openLimits = () => press(/^Limits/);

test('under StrictMode, as npm run dev draws it, the name box keeps the focus, and a new screen gives it to its heading', async () => {
  // StrictMode runs each effect twice: the second run must not take screen 1 for a new screen.
  render(
    <StrictMode>
      <EditorHost />
    </StrictMode>,
  );
  await act(() => openCreator());
  expect(document.activeElement).toBe(box('Name'));
  type('Name', 'Stretched');
  next();
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
  expect(heading()).toBe('How will you answer each day?');
});

test('Back, Next and the step bar keep what was typed on every screen', async () => {
  await open();
  expect(heading()).toBe('What do you want to track?');
  type('Name', 'Meditation');
  press('Create “Meditation”');
  expect(heading()).toBe('How will you answer each day?');
  pick(/^Amount/);
  type('Unit', 'min');
  next();
  expect(heading()).toBe('What do you want to achieve?');
  expect((screen.getByRole('radio', { name: /^No goal/ }) as HTMLInputElement).checked).toBe(true);
  pick(/^Get to/);
  type('Goal', '20');
  next();
  expect(heading()).toBe('Preview');
  back();
  expect((screen.getByRole('radio', { name: /^Get to/ }) as HTMLInputElement).checked).toBe(true);
  expect(box('Goal').value).toBe('20');
  back();
  expect(box('Unit').value).toBe('min');
  back();
  expect(box('Name').value).toBe('Meditation');
  press('Step 4: Save');
  expect(heading()).toBe('Preview');
  expect(screen.getByText(/Goal: 20 min or more a day/)).toBeTruthy();
});

test('every word on the four screens is filled in, and each answer says what it is for', async () => {
  const words = () => {
    const d = document.querySelector('dialog')!;
    const attrs = [...d.querySelectorAll('[aria-label], [title], [placeholder]')].flatMap((el) =>
      ['aria-label', 'title', 'placeholder'].map((a) => el.getAttribute(a) ?? ''),
    );
    return [d.textContent ?? '', ...attrs].join('\n');
  };
  await open();
  type('Name', 'Noise');
  for (const screenOn of [1, 2, 3, 4]) {
    if (screenOn === 2) {
      pick(/^Levels/); // its levels, with a name and a description each
      for (const hint of ['Done or not', 'Minutes, glasses, km', 'A score: mood, energy', 'Steps with a name'])
        expect(words()).toContain(hint);
    }
    expect(words()).not.toContain('{{');
    if (screenOn < 4) next();
  }
  expect(heading()).toBe('Preview');
});

test('each problem shows at its field, and Next waits until it is fixed', async () => {
  await open();
  // With nothing typed there is no button to go on with, only what to do; Enter says what is missing.
  expect(screen.queryByRole('button', { name: /^(Next|Create)/ })).toBeNull();
  expect(screen.getByText('Press a template and it’s ready. Everything can be changed.')).toBeTruthy();
  fireEvent.keyDown(box('Name'), { key: 'Enter' });
  expect(heading()).toBe('What do you want to track?');
  expect(box('Name').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByText('A name has 1 to 60 characters, not only spaces.')).toBeTruthy();
  type('Name', 'Focus');
  next();
  next();
  expect(screen.getByText('Pick how you will answer.')).toBeTruthy();
  pick(/^Rating/);
  openLimits();
  type('Lowest', '10');
  type('Highest', '0');
  next();
  expect(heading()).toBe('How will you answer each day?');
  const lowest = box('Lowest');
  expect(lowest.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(lowest.getAttribute('aria-describedby')!)?.textContent).toBe(
    'The lowest must be below the highest.',
  );
  type('Lowest', 'ten');
  expect(document.getElementById(box('Lowest').getAttribute('aria-describedby')!)?.textContent).toBe(
    'Write a number, such as 7 or 7.5.',
  );
  type('Lowest', '1');
  type('Highest', '5');
  next();
  expect(heading()).toBe('What do you want to achieve?');
});

test('the preview draws the Log’s own row; Save stores the metric, its "created" entry, and puts it on the Log', async () => {
  await open();
  type('Name', 'Focus');
  next();
  pick(/^Rating/);
  openLimits();
  type('Lowest', '1');
  type('Highest', '5');
  type('Step', '1');
  next();
  next();
  const preview = within(screen.getByRole('region', { name: 'Preview' }));
  const buttons = (group: HTMLElement) =>
    within(group)
      .getAllByRole('button')
      .map((b) => b.textContent);
  fireEvent.click(preview.getByRole('button', { name: 'Rate: Focus' }));
  expect(buttons(preview.getByRole('group', { name: 'Focus' }))).toEqual(['1', '2', '3', '4', '5']);
  expect(preview.getByText(/^Example: average 4 of 5/)).toBeTruthy();
  // Trying the preview stores nothing.
  fireEvent.click(preview.getByRole('button', { name: '4' }));
  expect(preview.getByRole('button', { name: '4, change it: Focus' })).toBeTruthy();
  expect((await repo.getDefinitions()).metrics.some((d) => d.metric.name === 'Focus')).toBe(false);
  expect(await repo.getLog()).toEqual([]);

  await save();
  expect(screen.queryByRole('dialog')).toBeNull();
  const saved = (await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Focus')!;
  expect(saved.versions[0]).toMatchObject({ type: 'scale', min: 1, max: 5, step: 1, valid_from: TODAY, required: 0 });
  expect((await repo.getHistory(saved.metric.id)).map((c) => c.kind)).toEqual(['create']);
  expect(DEFS?.metrics.some((d) => d.metric.id === saved.metric.id)).toBe(true);
  expect(await repo.getLog()).toEqual([]);

  loadDay(TODAY);
  render(<LogView />);
  const card = document.getElementById('card-' + saved.metric.id)!;
  fireEvent.click(within(card).getByRole('button', { name: 'Rate: Focus' }));
  expect(buttons(within(card).getByRole('group', { name: 'Focus' }))).toEqual(['1', '2', '3', '4', '5']);
});

test('screen 4: an icon found by a word in either language, shown on the preview and saved; "No icon" takes it off', async () => {
  await open();
  type('Name', 'Rest');
  next();
  pick(/^Yes or no/);
  next();
  next();
  const icons = within(screen.getByRole('group', { name: 'Icon' }));
  const names = () => icons.getAllByRole('radio').map((r) => r.parentElement!.textContent);
  // Eight in view, none of them chosen, the ones that say "rest" first; the arrow opens all of them.
  expect(names()).toHaveLength(8);
  expect(names().slice(0, 2)).toEqual(['Moon', 'Bed']);
  expect(icons.getAllByRole<HTMLInputElement>('radio').some((r) => r.checked)).toBe(false);
  press('All the icons');
  expect((icons.getByRole('radio', { name: 'No icon' }) as HTMLInputElement).checked).toBe(true);
  const search = icons.getByRole('searchbox', { name: 'Search icons' });
  fireEvent.change(search, { target: { value: 'sueño' } }); // Spanish, on an English page
  expect(names()).toEqual(['No icon', 'Moon', 'Bed', 'Alarm clock']);
  fireEvent.change(search, { target: { value: 'SLEEP' } });
  fireEvent.click(icons.getByRole('radio', { name: 'Moon' }));
  // Searching on: the chosen icon stays in the grid, and a word that finds nothing says so.
  fireEvent.change(search, { target: { value: 'zzz' } });
  expect((icons.getByRole('radio', { name: 'Moon' }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getByText('No icon for “zzz”. Try another word.')).toBeTruthy();
  const preview = screen.getByRole('region', { name: 'Preview' });
  expect(preview.querySelector('.metric .place svg.icon')).not.toBeNull();
  expect(within(preview).getByText('Rest')).toBeTruthy();

  await save();
  const saved = (await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Rest')!;
  expect(saved.metric.icon).toBe('moon');

  await act(() => openEditor(saved.metric.id));
  press(/^Category, icon and colour/);
  const again = within(screen.getByRole('group', { name: 'Icon' }));
  expect(again.getAllByRole<HTMLInputElement>('radio')[0]).toMatchObject({ checked: true }); // the chosen one is the first
  press('All the icons');
  fireEvent.click(again.getByRole('radio', { name: 'No icon' }));
  back();
  await save();
  expect((await repo.getDefinitions()).metrics.find((d) => d.metric.id === saved.metric.id)!.metric.icon).toBeNull();
});

test('the eight icons keep their places while they are tried, and one chosen among all of them comes first', async () => {
  await open();
  type('Name', 'Guitar practice');
  next();
  pick(/^Yes or no/);
  next();
  next();
  const icons = within(screen.getByRole('group', { name: 'Icon' }));
  const names = () => icons.getAllByRole('radio').map((r) => r.parentElement!.textContent);
  const start = names();
  expect(start.slice(0, 2)).toEqual(['Guitar', 'Music notes']);
  fireEvent.click(icons.getAllByRole('radio')[4]!);
  expect(names()).toEqual(start);
  const all = () => screen.getByRole('button', { name: 'All the icons' });
  expect(all().getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(all());
  expect(all().getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(icons.getByRole('radio', { name: 'Pill' }));
  fireEvent.click(all());
  expect(names()).toEqual(['Pill', ...start.slice(0, 7)]);
});

test('a mistake behind "Colour, first day and more" opens it, and saves nothing', async () => {
  await open();
  type('Name', 'Walks');
  next();
  pick(/^Yes or no/);
  next();
  next();
  openMore();
  const firstDay = () => screen.queryByRole('textbox', { name: 'First day' });
  typeDate(firstDay()!, 'soon');
  openMore();
  expect(firstDay()).toBeNull();
  await save();
  expect(firstDay()).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Colour, first day and more' }).getAttribute('aria-expanded')).toBe('true');
  expect((await repo.getDefinitions()).metrics.some((d) => d.metric.name === 'Walks')).toBe(false);
});

test('the preview of a new metric with a goal is on the made-up day, still to answer; what it says is an example', async () => {
  await open();
  type('Name', 'Guitar');
  next();
  pick(/^Yes or no/);
  next();
  pick(/^Get to/);
  type('Number of days', '4');
  next();
  const preview = within(screen.getByRole('region', { name: 'Preview' }));
  const says = () => screen.getByRole('region', { name: 'Preview' }).querySelector('.metric .line')!.textContent;
  expect(says()).toBe('2 of 4 days, going well');
  fireEvent.click(preview.getByRole('button', { name: /Guitar/, pressed: false }));
  expect(says()).toBe('3 of 4 days, going well'); // the row counts what is tried
  expect(preview.getByText(/^Example: .* · Goal: .*4 days a week/)).toBeTruthy();
});

test('screen 4: a colour, each named for a screen reader, drawn on the preview’s edge and saved as its name', async () => {
  await open();
  type('Name', 'Walks');
  next();
  pick(/^Yes or no/);
  next();
  next();
  openMore();
  const colors = within(screen.getByRole('group', { name: 'Colour' }));
  expect(colors.getAllByRole('radio').map((r) => r.parentElement!.textContent)).toEqual([
    'The category’s colour',
    'Blue',
    'Orange',
    'Green',
    'Violet',
    'Pink',
    'Teal',
    'Red',
    'Gold',
  ]);
  expect((colors.getByRole('radio', { name: 'The category’s colour' }) as HTMLInputElement).checked).toBe(true);
  const card = () => screen.getByRole('region', { name: 'Preview' }).querySelector<HTMLElement>('.metric')!;
  expect(card().style.getPropertyValue('--cat')).toBe('var(--quiet)'); // "Other", the category picked
  fireEvent.click(colors.getByRole('radio', { name: 'Teal' }));
  expect(card().style.getPropertyValue('--cat')).toBe('var(--color-teal)');
  await save();
  expect((await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Walks')!.metric.color).toBe('teal');
});

test('screen 4: "New category…" makes one with the metric, named and coloured; closing first makes none', async () => {
  await open();
  type('Name', 'Lessons');
  next();
  pick(/^Yes or no/);
  next();
  next();
  const select = screen.getByRole('combobox', { name: 'Category' }) as HTMLSelectElement;
  expect([...select.options].map((o) => o.textContent)).toEqual(['Body', 'Mood', 'Other', 'New category…']);
  fireEvent.change(select, { target: { value: 'new-category' } });
  const card = () => screen.getByRole('region', { name: 'Preview' }).querySelector<HTMLElement>('.metric')!;
  // The first colour no category shows (Body and Mood show Blue and Orange) is chosen, and on the preview.
  const its = within(screen.getByRole('group', { name: 'Colour of the new category' }));
  expect((its.getByRole('radio', { name: 'Green' }) as HTMLInputElement).checked).toBe(true);
  expect(card().style.getPropertyValue('--cat')).toBe('var(--color-green)');
  fireEvent.click(its.getByRole('radio', { name: 'Gold' }));
  expect(card().style.getPropertyValue('--cat')).toBe('var(--color-gold)');
  // A name another category has is said at its box once Save is pressed, and nothing is saved.
  type('Name of the new category', ' body ');
  await save();
  expect(screen.getByText('Another category is already called “Body”.')).toBeTruthy();
  expect(box('Name of the new category').getAttribute('aria-invalid')).toBe('true');
  type('Name of the new category', 'Study');
  await save();
  expect(screen.queryByRole('dialog')).toBeNull();
  const defs = await repo.getDefinitions();
  const study = defs.categories.find((c) => c.name === 'Study')!;
  expect(study).toMatchObject({ color: 'gold' });
  expect(defs.categories.map((c) => c.name)).toEqual(['Body', 'Mood', 'Study', '']);
  expect(defs.metrics.find((d) => d.metric.name === 'Lessons')!.metric.category_id).toBe(study.id);
  expect(DEFS!.categories.some((c) => c.id === study.id)).toBe(true);

  // Closed before saving: no category is left behind.
  await act(() => openCreator());
  type('Name', 'Piano');
  next();
  pick(/^Yes or no/);
  next();
  next();
  fireEvent.change(screen.getByRole('combobox', { name: 'Category' }), { target: { value: 'new-category' } });
  type('Name of the new category', 'Music');
  await act(async () => press('Close'));
  expect((await repo.getDefinitions()).categories.some((c) => c.name === 'Music')).toBe(false);
});

test('closing with something typed asks first; nothing is stored', async () => {
  await open();
  expect(editorUnsaved()).toBe(false);
  type('Name', 'Meditation');
  expect(editorUnsaved()).toBe(true);
  asked.mockReturnValue(false);
  await act(async () => press('Close'));
  expect(asked).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'Discard what you typed?', action: 'Discard', safe: 'Keep editing' }),
  );
  expect(screen.getByRole('dialog')).toBeTruthy();
  asked.mockReturnValue(true);
  await act(async () => press('Close'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(editorUnsaved()).toBe(false);
  expect((await repo.getDefinitions()).metrics.some((d) => d.metric.name === 'Meditation')).toBe(false);
});

/** What a day with nothing logged can be, in its group, and the one chosen. */
const blankDays = () => within(screen.getByRole('radiogroup', { name: 'What if you log nothing one day?' }));
const choices = () => blankDays().getAllByRole<HTMLInputElement>('radio');
const chosenDay = () => choices().find((r) => r.checked)!;
const nameOf = (r: HTMLElement) => document.getElementById(r.getAttribute('aria-labelledby')!)!.textContent;
const lineOf = (r: HTMLElement) => document.getElementById(r.getAttribute('aria-describedby')!)!.textContent;

test('a day with nothing logged is one question: what the answer offers, each with a line of what it means', async () => {
  await open();
  type('Name', 'Weight');
  next();
  pick(/^Amount/);
  next();
  next();
  expect(choices().map((r) => [nameOf(r), lineOf(r)])).toEqual([
    ['Stays blank', 'In Stats it shows no information.'],
    ['Counts as 0', 'It fills itself in when the day ends.'],
    ['Repeats the last value', 'For what changes little, like your weight.'],
    ['Required', 'You will be reminded in “Days to fill in”.'],
  ]);
  expect(nameOf(chosenDay())).toBe('Stays blank');
  fireEvent.click(blankDays().getByRole('radio', { name: 'Repeats the last value' }));
  await save();
  const saved = (await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Weight')!;
  expect(saved.versions[0]).toMatchObject({ required: 0, when_blank: 'last' });
});

test('levels name the first one, the user’s own word, and start blank when more is better', async () => {
  await open();
  type('Name', 'Sleep quality');
  next();
  pick(/^Levels/);
  next();
  next();
  expect(choices().map(nameOf)).toEqual(['Counts as “None”', 'Stays blank', 'Required']);
  openMore();
  pick(/^Higher/);
  expect(choices().map(nameOf)).toEqual(['Stays blank', 'Counts as “None”', 'Required']);
  expect(blankDays().getByText('None').hasAttribute('data-user-text')).toBe(true);
  expect(nameOf(chosenDay())).toBe('Stays blank');
});

test('"none at all" comes with "Required" chosen, says why, and it stays changeable', async () => {
  await open();
  type('Name', 'Smoking');
  next();
  pick(/^Yes or no/);
  next();
  pick(/^None/);
  next();
  expect(nameOf(chosenDay())).toBe('Required');
  expect(screen.getByText(/a forgotten day shouldn’t count as a success/)).toBeTruthy();
  fireEvent.click(blankDays().getByRole('radio', { name: 'Stays blank' }));
  expect(nameOf(chosenDay())).toBe('Stays blank');
  expect(screen.queryByText(/a forgotten day shouldn’t count as a success/)).toBeNull();
});

test('a required metric started on an earlier day says how many past days it asks for', async () => {
  await open();
  type('Name', 'Steps');
  next();
  pick(/^Amount/);
  next();
  next();
  fireEvent.click(blankDays().getByRole('radio', { name: 'Required' }));
  typeDate(screen.getByLabelText('First day'), '1/12');
  expect(screen.getByText(/that asks for 7 past days too/)).toBeTruthy();
});

test('a metric that already has the word in its name can be opened in its card instead', async () => {
  await open();
  type('Name', 'slee');
  expect(screen.getByText('Already yours')).toBeTruthy();
  await act(async () => press('Sleep Open it'));
  expect(asked.mock.calls[0]?.[0].title).toBe('Discard what you typed?');
  expect(screen.getByRole('dialog', { name: 'Edit Sleep' })).toBeTruthy();
});

test('one archived or deleted with that word is offered back: pressed, it comes into use and opens to be edited', async () => {
  putMetric(await repo.setArchived(metricId('coffee'), true));
  putDeleted(await repo.deleteMetric(metricId('gym'), 'Gym'));
  await open();
  type('Name', 'coffee');
  await act(async () => press('Coffee Archived: use it again'));
  expect(screen.getByRole('dialog', { name: 'Edit Coffee' })).toBeTruthy();
  expect((await stored('coffee')).metric.state).toBe('active');

  act(() => closeEditor());
  await act(() => openCreator());
  type('Name', 'gym');
  await act(async () => press('Gym Deleted: restore it'));
  expect(screen.getByRole('dialog', { name: 'Edit Gym' })).toBeTruthy();
  expect((await stored('gym')).metric.deleted_at).toBeNull();
  expect((await repo.getHistory(metricId('gym'))).map((c) => c.kind)).toEqual(['restore', 'delete']);
});

// ------------------------------------------------------------ editing

test('a rating says how it looks on the Log: one comes picked, and the control to try and the preview follow the choice', async () => {
  await open();
  type('Name', 'Focus');
  next();
  pick(/^Rating/);
  openLimits();
  const question = () => within(screen.getByRole('radiogroup', { name: 'How it looks on the Log' }));
  const looks = () => question().getAllByRole('radio') as HTMLInputElement[];
  const picked = () =>
    looks()
      .find((r) => r.checked)
      ?.closest('label')?.textContent;
  const tryIt = () => screen.getByRole('region', { name: /^Try it/ });
  fireEvent.click(within(tryIt()).getByRole('button', { name: 'Rate: Focus' }));
  // 0 to 10 in 0.25s: 41 values, so the bar, and no buttons to choose.
  expect(looks().map((r) => r.closest('label')?.textContent)).toEqual(['Bar', 'Number']);
  expect(picked()).toBe('Bar');
  expect(tryIt().querySelector('input[type="range"]')).toBeTruthy();
  type('Highest', '5');
  type('Step', '1');
  expect(looks()).toHaveLength(3);
  expect(picked()).toBe('Buttons');
  fireEvent.click(question().getByRole('radio', { name: 'Number' }));
  expect(picked()).toBe('Number');
  expect(tryIt().querySelector('.figure input')).toBeTruthy();
  next();
  next();
  // The preview is the row as the Log draws it: closed until it is pressed.
  const preview = within(screen.getByRole('region', { name: 'Preview' }));
  expect(preview.queryByRole('textbox', { name: 'Focus' })).toBeNull();
  fireEvent.click(preview.getByRole('button', { name: 'Rate: Focus' }));
  expect(preview.getByRole('textbox', { name: 'Focus' })).toBeTruthy();
  await save();
  const saved = (await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Focus')!;
  expect(saved.versions[0]!.log_control).toBe('number');
});

// ------------------------------------------------------------ what the screens show, and where

const tryRow = () => screen.queryByRole('region', { name: 'Try it: this is how it will look on your Log' });
const inTry = () => within(tryRow()!);
const details = () => screen.queryAllByRole('region', { name: 'Details' });
const pressIn = (at: ReturnType<typeof within>, name: string | RegExp) =>
  fireEvent.click(at.getByRole('button', { name }));

test('Answer: four cards; the chosen one’s details in one card under them, and one row to try', async () => {
  await open();
  type('Name', 'Meditation');
  press('Create “Meditation”');
  expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
    'Yes or no Done or not',
    '45Amount Minutes, glasses, km',
    'Rating A score: mood, energy',
    'Levels Steps with a name',
  ]);
  expect([details().length, tryRow()]).toEqual([0, null]);
  pick(/^Amount/);
  expect(within(details()[0]!).getByRole('textbox', { name: 'Unit' })).toBeTruthy();
  expect(inTry().getByRole('button', { name: 'Add: Meditation' })).toBeTruthy();
  pick(/^Rating/);
  expect(details()).toHaveLength(1);
  expect(within(details()[0]!).getByText('From 0 to 10, in steps of 0.25')).toBeTruthy();
  expect(inTry().getByRole('button', { name: 'Rate: Meditation' })).toBeTruthy();
});

test('Answer: the row to try is the Log’s own, with each answer: opened, moved, pressed, and nothing is stored', async () => {
  await open();
  type('Name', 'Focus');
  next();
  pick(/^Yes or no/);
  pressIn(inTry(), 'Done: Focus');
  expect(inTry().getByRole('button', { name: 'Done: Focus' }).getAttribute('aria-pressed')).toBe('true');

  pick(/^Amount/);
  type('Unit', 'min');
  pressIn(inTry(), 'Add: Focus');
  pressIn(inTry(), 'Increase Focus');
  pressIn(inTry(), /^Done/);
  expect(tryRow()!.textContent).toContain('1 min');
  // Another way to log it: what was tried no longer fits, and the row starts again.
  pick(/^\+1 button/);
  expect(tryRow()!.textContent).not.toContain('1 min');
  pressIn(inTry(), 'Add 1: Focus');
  expect(tryRow()!.textContent).toContain('1 min');

  pick(/^Rating/);
  pressIn(inTry(), 'Rate: Focus');
  fireEvent.change(inTry().getByRole('slider'), { target: { value: '7' } });
  pressIn(inTry(), /^Done/);
  expect(tryRow()!.textContent).toContain('7');

  pick(/^Levels/);
  fireEvent.click(inTry().getByRole('button', { name: /None/ }));
  pressIn(inTry(), /^High/);
  expect(tryRow()!.textContent).toContain('High');

  expect((await repo.getDefinitions()).metrics.some((d) => d.metric.name === 'Focus')).toBe(false);
  expect(await repo.getLog()).toEqual([]);
});

test('Answer: “Limits and step” opens by itself when something in it is wrong, and stays open while it is fixed', async () => {
  await open();
  type('Name', 'Focus');
  next();
  pick(/^Amount/);
  const button = () => screen.getByRole('button', { name: /^Limits/ });
  expect(button().getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('textbox', { name: 'From' })).toBeNull();
  openLimits();
  type('From', '20');
  type('To', '10');
  openLimits();
  expect(button().getAttribute('aria-expanded')).toBe('false');
  // The row to try falls back on the answer as it starts: it never goes away while something is typed.
  expect(inTry().getByRole('button', { name: 'Add: Focus' })).toBeTruthy();
  next();
  expect(heading()).toBe('How will you answer each day?');
  expect(button().getAttribute('aria-expanded')).toBe('true');
  expect(box('From').getAttribute('aria-invalid')).toBe('true');
  openLimits(); // a mistake can't be put out of sight
  expect(button().getAttribute('aria-expanded')).toBe('true');
  type('To', '30');
  expect(button().getAttribute('aria-expanded')).toBe('true');
  // With a "+1" there is no step in it.
  pick(/^\+1 button/);
  expect(button().textContent).toBe('Limits');
});

test('Answer: a yes or no says how it is answered in its card; not once both words are written', async () => {
  await open();
  type('Name', 'Journal');
  press('Create “Journal”');
  const text = 'Tap when you did it. A day you don’t tap counts as no.';
  expect(screen.queryByText(text)).toBeNull();
  pick(/^Yes or no/);
  type('Word for yes', 'Office');
  expect(screen.getByText(text)).toBeTruthy();
  type('Word for no', 'Home');
  expect(screen.queryByText(text)).toBeNull();
  expect(tryRow()!.textContent).toMatch(/Office.*Home/);
});

test('screen 4: "Important" shows on the preview, says what it does, and is saved as a high priority', async () => {
  await open();
  type('Name', 'Walks');
  next();
  pick(/^Yes or no/);
  next();
  next();
  const important = screen.getByRole('switch', { name: 'Important' });
  expect(important.getAttribute('aria-checked')).toBe('false');
  const hint = document.getElementById(important.getAttribute('aria-describedby')!)!;
  expect(hint.textContent).toBe('It comes first in its category on the Log, and first in the days to fill in.');
  const card = () => screen.getByRole('region', { name: 'Preview' }).querySelector<HTMLElement>('.metric')!;
  expect(card().querySelector('.importantmark')).toBeNull();
  fireEvent.click(important);
  expect(card().querySelector('.importantmark')!.textContent).toBe('Important');
  expect(hint.textContent).not.toContain('already'); // no other important metric
  await save();
  expect((await repo.getDefinitions()).metrics.find((d) => d.metric.name === 'Walks')!.metric.priority).toBe('high');
});
