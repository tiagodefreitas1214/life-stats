// @vitest-environment jsdom
// The sheet of the tags, as the form of an event opens it, and as a goal will: the 28 in their groups and the user's own, the
// search, making one, changing its name and colour, and deleting it with Undo.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { DEFS, events, setYearGoals, yearGoals } from '../data';
import { setLanguage } from '../i18n';
import { BUILT_IN_TAGS, builtInNames, OFFERED_TAGS } from '../model/tags';
import { Sheet } from '../parts/Sheet';
import type { MemoryRepository } from '../repository/memory';
import type { TimelineEvent } from '../repository/types';
import { yearGoalDraftOf } from '../repository/yearGoals';
import { closeNotice, getNotice } from '../shell/notice';
import { fakeToday } from '../testing/clock';
import type { TestDefs } from '../testing/definitions';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { tagId } from '../testing/local';
import { nextFrame, offered, pick } from '../testing/menus';
import { answering } from '../testing/questions';
import { yearGoal } from '../testing/yearGoals';
import { useTagPages } from './TagPages';
import { TimelineView } from './TimelineView';
import { timelineUnsaved } from './unsaved';

const GARDEN = tagId('garden');
const TAGS: TestDefs = {
  metrics: [],
  tags: ['health', 'home', 'milestone', ['garden', 'Garden'], ['doctor', 'Doctor visits']],
};
const ev = (id: string, day: string, title: string, tags: string[]): TimelineEvent => ({
  id,
  day,
  title,
  text: '',
  tags,
  kind: 'note',
  goal: null,
});
let repo: MemoryRepository;

beforeEach(async () => {
  fakeToday('2026-12-07');
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList); // a window that is no laptop's: the form is a sheet
  repo = memoryRepository(TAGS, [
    ev('1', '2026-11-02', 'Planted tomatoes', [GARDEN]),
    ev('2', '2026-11-15', 'Greenhouse', [GARDEN, 'home']),
    ev('3', '2026-11-20', 'Flu', ['health']),
  ]);
  const grow = yearGoal('once', { name: 'Grow a lemon tree', first_day: '2026-01-01', last_day: '2026-12-31' });
  await repo.createYearGoal(yearGoalDraftOf({ ...grow, tag: GARDEN }));
  seedStore({ defs: TAGS, events: await repo.listEvents(), repository: repo });
  setYearGoals(await repo.getYearGoals());
  act(() => closeNotice());
});

/** The sheet as a goal asks for it: one tag at most. */
let chosen: string[] = [];
function OfOne() {
  const pages = useTagPages({ several: false, selected: chosen, onChange: (tags) => void (chosen = tags) });
  return pages.shown ? (
    <Sheet {...pages.shown} onClose={pages.leave} />
  ) : (
    <button type="button" onClick={pages.open}>
      Tag of the goal
    </button>
  );
}

const button = (name: string | RegExp, inside: HTMLElement = sheet()) => within(inside).getByRole('button', { name });
const press = (name: string | RegExp, inside?: HTMLElement) => fireEvent.click(button(name, inside));
const sheet = () => screen.getByRole('dialog');
const group = (name: string) => within(sheet()).getByRole('group', { name });
const inGroup = (name: string) =>
  within(group(name))
    .getAllByRole('button')
    .map((b) => b.textContent)
    .filter(Boolean);
const groups = () => within(sheet()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent); // prettier-ignore
const search = (text: string) =>
  fireEvent.change(within(sheet()).getByRole('searchbox', { name: 'Search, or write a new one' }), {
    target: { value: text },
  });
const isOn = (name: string) => button(name).getAttribute('aria-pressed') === 'true';
const said = () =>
  getNotice()
    ?.words.map((w) => w.text)
    .join('');
const own = () => DEFS!.tags.filter((x) => x.key === null).map((x) => [x.name, x.color]);

/** The form of a new event, on its tags. */
function openTags() {
  render(<TimelineView open />);
  fireEvent.click(screen.getByRole('button', { name: 'New event' }));
  press('Choose tags');
}
const theOnesItHas = () => [...group('Tags').querySelectorAll('li')].map((li) => li.textContent);

test('the 28 in their six groups, and the user’s own in a last one; Milestone isn’t offered', () => {
  openTags();
  expect(within(sheet()).getByRole('heading', { level: 2 }).textContent).toBe('Tags');
  expect(within(sheet()).getByText('The same ones for your events and your goals')).toBeTruthy();
  expect(groups()).toEqual(['Body and health', 'Mind', 'Work and money', 'People', 'Free time', 'Life', 'Yours']);
  expect(inGroup('Life')).toEqual(['Life change', 'Home', 'Celebration']);
  expect(inGroup('Yours')).toEqual(['Garden', 'Doctor visits']);
  expect(within(sheet()).getAllByRole('button', { pressed: false })).toHaveLength(OFFERED_TAGS.length + 2);
  expect(within(sheet()).queryByRole('button', { name: /^Create/ })).toBeNull();
});

test('an event has several: each press puts one on or takes it off, and the form says them', async () => {
  openTags();
  press('Reading');
  press('Garden');
  press('Work');
  expect([isOn('Reading'), isOn('Garden'), isOn('Work'), isOn('Study')]).toEqual([true, true, true, false]);
  press('Work');
  press('Back');
  expect(theOnesItHas()).toEqual(['Reading', 'Garden']);
  fireEvent.change(screen.getByRole('textbox', { name: 'What happened' }), { target: { value: 'A book on trees' } });
  press('Add');
  await waitFor(() => expect(events).toHaveLength(4));
  expect(events.at(-1)!.tags.sort()).toEqual(['reading', GARDEN].sort());
});

test('a goal has one: choosing it goes back, another takes its place, and a second press leaves it with none', () => {
  chosen = [];
  render(<OfOne />);
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Tag of the goal' }));
  open();
  expect(within(sheet()).getByRole('heading', { level: 2 }).textContent).toBe('Tag');
  press('Reading');
  expect(screen.queryByRole('dialog')).toBeNull();
  open();
  expect(isOn('Reading')).toBe(true);
  press('Garden');
  expect(chosen).toEqual([GARDEN]);
  open();
  press('Garden');
  expect(chosen).toEqual([]);
});

test('the search finds a tag by a part of its name, accents and capitals aside, in either language', () => {
  openTags();
  search('  GÁRD ');
  expect([groups(), inGroup('Yours')]).toEqual([['Yours'], ['Garden']]);
  search('Lectu'); // "Lectura", which no tag of the user's can be called
  expect(inGroup('Mind')).toEqual(['Reading']);
  search('lectura');
  expect(within(sheet()).queryByRole('button', { name: /^Create/ })).toBeNull();
  search('Piano');
  expect(within(sheet()).queryAllByRole('heading', { level: 3 })).toEqual([]);
  expect(within(sheet()).getByRole('status').textContent).toBe('No tag is called that yet.');
  search('');
  expect(groups()).toHaveLength(7);
});

test('what isn’t there is made with its colour, chosen for the event, and gets the focus', async () => {
  openTags();
  search(' Piano ');
  const colours = within(sheet()).getAllByRole('radio');
  expect(colours).toHaveLength(9);
  expect((within(sheet()).getByRole('radio', { name: 'Grey' }) as HTMLInputElement).checked).toBe(true);
  fireEvent.click(within(sheet()).getByRole('radio', { name: 'Violet' }));
  press('Create “Piano”');
  await waitFor(() => expect(own()).toContainEqual(['Piano', 'violet']));
  await waitFor(() => expect(document.activeElement).toBe(button('Piano')));
  expect(groups()).toHaveLength(7); // the search is empty again
  expect(isOn('Piano')).toBe(true);
  // Enter makes one too, when nothing else was found; and chooses the one that is called just so.
  const box = within(sheet()).getByRole('searchbox');
  search('Pian');
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(own()).toHaveLength(3);
  search('Chess');
  fireEvent.keyDown(box, { key: 'Enter' });
  await waitFor(() => expect(own()).toContainEqual(['Chess', null]));
  search('health');
  fireEvent.keyDown(box, { key: 'Enter' });
  press('Back');
  expect(theOnesItHas()).toEqual(['Piano', 'Chess', 'Health']);
});

test('a name that is taken is refused where it is written, and nothing is made', async () => {
  await repo.createEvent({ day: '2026-11-21', title: 'Old', text: '', tags: ['work'] });
  openTags();
  vi.spyOn(repo, 'createTag').mockRejectedValueOnce(new Error('the disk is full'));
  search('Piano');
  press('Create “Piano”');
  await waitFor(() => expect(within(sheet()).getByRole('alert').textContent).toContain('the disk is full'));
  search('Pianos');
  expect(within(sheet()).queryByRole('alert')).toBeNull();
  search('');
  await pick('Options for Garden', 'Name and colour');
  fireEvent.change(within(sheet()).getByRole('textbox', { name: 'Name' }), { target: { value: 'lectura' } });
  press('Save');
  await waitFor(() => expect(within(sheet()).getByText('Another tag is already called “Lectura”.')).toBeTruthy());
  expect(own().map(([name]) => name)).toEqual(['Garden', 'Doctor visits']);
});

test('only the user’s own have a “⋯”; their name and colour are changed on a page of its own', async () => {
  openTags();
  expect(within(sheet()).getAllByRole('button', { name: /^Options for/ })).toHaveLength(2);
  expect(offered('Options for Garden')).toEqual(['Name and colour', 'Delete']);
  await pick('Options for Garden', 'Name and colour');
  expect(within(sheet()).getByRole('heading', { level: 2 }).textContent).toBe('Name and colour');
  const ask = answering().mockReturnValue(false);
  fireEvent.change(within(sheet()).getByRole('textbox', { name: 'Name' }), { target: { value: 'Allotment' } });
  expect(timelineUnsaved()).toBe(true);
  press('Back');
  await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
  expect(within(sheet()).getByRole('textbox', { name: 'Name' })).toBeTruthy(); // still there
  fireEvent.click(within(sheet()).getByRole('radio', { name: 'Teal' }));
  press('Save');
  await waitFor(() => expect(inGroup('Yours')).toEqual(['Allotment', 'Doctor visits']));
  await waitFor(() => expect(document.activeElement).toBe(button('Allotment')));
  expect(timelineUnsaved()).toBe(false);
  // Its events and its goal say it at once.
  const dots = [...document.querySelectorAll<HTMLElement>('.event .tag-dot')].map((d) => [
    d.parentElement!.textContent,
    d.style.getPropertyValue('--tag'),
  ]);
  expect(dots.filter(([name]) => name === 'Allotment')).toEqual([
    ['Allotment', 'var(--color-teal)'],
    ['Allotment', 'var(--color-teal)'],
  ]);
});

test('deleting one says what it came off, and Undo puts it back on all of them, also where it was chosen', async () => {
  openTags();
  press('Garden');
  await pick('Options for Garden', 'Delete');
  await waitFor(() => expect(said()).toBe('Deleted Garden. It came off 2 events and 1 goal.'));
  expect(inGroup('Yours')).toEqual(['Doctor visits']);
  expect(events.map((e) => e.tags)).toEqual([[], ['home'], ['health']]);
  expect(yearGoals()[0]!.tag).toBeNull();
  // The message is in the sheet, over what is behind it.
  expect(within(sheet()).getByRole('button', { name: /^Undo/ })).toBeTruthy();
  await act(() => getNotice()!.undo!.run());
  await nextFrame();
  expect(said()).toBe('Garden is back.');
  expect(events.filter((e) => e.tags.includes(GARDEN))).toHaveLength(2);
  expect(yearGoals()[0]!.tag).toBe(GARDEN);
  expect(isOn('Garden')).toBe(true);
  // One that nothing has.
  await pick('Options for Doctor visits', 'Delete');
  await waitFor(() => expect(said()).toBe('Deleted Doctor visits.'));
});

test('an event with a tag that was deleted meanwhile is saved without it', async () => {
  openTags();
  press('Garden');
  press('Health');
  await pick('Options for Garden', 'Delete');
  await waitFor(() => expect(inGroup('Yours')).toEqual(['Doctor visits']));
  press('Back');
  expect(theOnesItHas()).toEqual(['Health']);
  fireEvent.change(screen.getByRole('textbox', { name: 'What happened' }), { target: { value: 'A walk' } });
  press('Add');
  await waitFor(() => expect(events).toHaveLength(4));
  expect(events.at(-1)!.tags).toEqual(['health']);
});

test('Undo is refused, and says why, when another has its name by then', async () => {
  openTags();
  await pick('Options for Garden', 'Delete');
  await waitFor(() => expect(said()).toContain('Deleted Garden.'));
  const undo = getNotice()!.undo!.run;
  await repo.createTag({ name: 'garden', color: null });
  await act(() => undo());
  expect(said()).toBe('Not changed: Another tag is already called “garden”.');
});

test('a tag that is filtering and is deleted hides nothing', async () => {
  render(<TimelineView open />);
  const filter = () => screen.getByRole('group', { name: 'Show events with these tags' });
  press('Garden', filter());
  expect(document.querySelectorAll('.event')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'New event' }));
  press('Choose tags');
  await pick('Options for Garden', 'Delete');
  await waitFor(() => expect(document.querySelectorAll('.event')).toHaveLength(3));
  await act(() => getNotice()!.undo!.run());
  expect(document.querySelectorAll('.event')).toHaveLength(2);
});

test('in Spanish, with the words of the design', () => {
  setLanguage('es');
  try {
    render(<TimelineView open />);
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo evento' }));
    press('Elegir etiquetas');
    expect(within(sheet()).getByText('Las mismas para tus eventos y tus metas')).toBeTruthy();
    expect(within(sheet()).getByPlaceholderText('Busca o escribe una nueva')).toBeTruthy();
    expect(groups()).toEqual([
      'Cuerpo y salud',
      'Mente',
      'Trabajo y dinero',
      'Personas',
      'Tiempo libre',
      'Vida',
      'Tuyas',
    ]);
    expect(BUILT_IN_TAGS.every((key) => builtInNames(key).length === 2)).toBe(true);
  } finally {
    setLanguage('en');
  }
});
