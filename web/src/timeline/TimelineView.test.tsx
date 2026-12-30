// @vitest-environment jsdom
// The Timeline as the user meets it: the events first, the search and the tags, one form for a new event and an edit (a
// panel on a laptop, a sheet on a narrower window), deleting with Undo, and each month's numbers.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { events, setEvents, setYearGoals, yearGoals } from '../data';
import { setLanguage } from '../i18n';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import type { TimelineEvent } from '../repository/types';
import { closeNotice, getNotice } from '../shell/notice';
import { getPlace } from '../stats/place';
import { fakeToday } from '../testing/clock';
import { typeDate } from '../testing/dates';
import type { TestDefs } from '../testing/definitions';
import { logged, memoryRepository, seedStore } from '../testing/fixtures';
import { offered } from '../testing/menus';
import { tagId } from '../testing/local';
import { answering } from '../testing/questions';
import { yearGoal } from '../testing/yearGoals';
import { yearGoalDraftOf } from '../repository/yearGoals';
import { closeGoal, openedGoal } from './goals/open';
import { TimelineView } from './TimelineView';
import { timelineUnsaved } from './unsaved';

const DEFS: TestDefs = {
  start: '2026-01-01',
  categories: [['body', 'Body']],
  tags: ['milestone', ['doctor', 'Doctor visits']], // a built-in one no longer offered, and one of the user's own
  metrics: [
    {
      key: 'sleep',
      category: 'body',
      metric: { name: 'Sleep', summary: 'average' },
      version: { type: 'number', unit: 'h' },
    },
    { key: 'coffee', metric: { name: 'Coffee', summary: 'total' }, version: { type: 'number', unit: 'cups' } },
  ],
};
const DOCTOR = tagId('doctor');
const EVENTS: TimelineEvent[] = [
  { id: '1', day: '2025-11-20', title: 'Moved to Lisbon', text: '', tags: [], kind: 'note', goal: null },
  { id: '2', day: '2026-11-02', title: 'Flu', text: 'A week in bed.', tags: [DOCTOR], kind: 'note', goal: null },
  { id: '3', day: '2026-11-15', title: '', text: 'Ran my first 10 km.', tags: ['milestone'], kind: 'note', goal: null },
];

let repo: MemoryRepository;

beforeEach(async () => {
  fakeToday('2026-12-07');
  repo = memoryRepository(DEFS, EVENTS);
  seedStore({
    defs: DEFS,
    log: [
      logged('2026-11-02', { sleep: 9, coffee: 1 }),
      logged('2026-11-03', { sleep: 8, coffee: 3 }),
      logged('2026-10-10', { sleep: 7 }),
    ],
    events: await repo.listEvents(),
    repository: repo,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** A window as wide as a laptop's, or not. */
function windowOf(px: number) {
  window.matchMedia = vi.fn((query: string) => {
    const [, side, at] = query.match(/(min|max)-width: (\d+)px/) ?? [];
    return { matches: side === 'min' ? px >= Number(at) : side === 'max' ? px <= Number(at) : true } as MediaQueryList;
  });
}
beforeEach(() => {
  windowOf(800);
  Element.prototype.scrollIntoView = vi.fn();
  act(() => closeNotice());
});

const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const press = (name: string, within_: HTMLElement | null = null) =>
  fireEvent.click((within_ ? within(within_) : screen).getByRole('button', { name }));
const form = () => screen.queryByRole('dialog');
const cards = () => [...document.querySelectorAll<HTMLElement>('article.event')];
const cardOf = (text: string) => screen.getByText(text).closest('article') as HTMLElement;
const titles = () => cards().map((c) => c.querySelector('.ev-title, .ev-text')?.textContent);
const count = () => screen.getByRole('status').textContent;
/** A choice of an event's "⋯". */
function choose(text: string, choice: string) {
  const card = cardOf(text);
  fireEvent.click(within(card).getByRole('button', { name: /^Options for/ }));
  press(choice, card);
}
/** The tags of the form, on the next page of its sheet: presses these, and comes back to it. */
function chooseTags(...names: string[]) {
  press('Choose tags');
  for (const name of names) press(name, form());
  press('Back');
}
const chosenTags = () =>
  [...screen.getByRole('group', { name: 'Tags' }).querySelectorAll('li')].map((li) => li.textContent);
const said = () =>
  getNotice()
    ?.words.map((w) => w.text)
    .join('');

test('the events come first, newest first and by month, each with how many: no form until it is asked for', () => {
  render(<TimelineView open />);
  expect(screen.getByRole('heading', { name: 'Timeline', level: 2 })).toBeTruthy();
  expect(form()).toBeNull();
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
    'November 2026',
    'November 2025',
  ]);
  expect(within(screen.getByRole('region', { name: 'November 2026' })).getByText('2 events')).toBeTruthy();
  expect(titles()).toEqual(['Ran my first 10 km.', 'Flu', 'Moved to Lisbon']);
  expect(count()).toBe(''); // how many of how many, only while something hides some
});

test('a new event: today, checked at its boxes, saved, and shown with the focus on it', async () => {
  render(<TimelineView open />);
  press('New event');
  expect(within(form()!).getByRole('heading', { name: 'New event' })).toBeTruthy();
  expect(document.activeElement).toBe(box('What happened'));
  expect(box('When').value).toBe('7 Dec 2026');
  press('Add');
  expect(screen.getByText('Write what happened, or how it affected you.')).toBeTruthy();
  expect(document.activeElement).toBe(box('What happened'));
  typeDate(box('When'), '8/12/2026');
  fireEvent.change(box('What happened'), { target: { value: ' Started the cello ' } });
  expect(screen.queryByText('Write what happened, or how it affected you.')).toBeNull(); // gone as it is written
  press('Add');
  expect(screen.getByText('Choose today or a day before it.')).toBeTruthy();
  expect(await repo.listEvents()).toHaveLength(3);

  typeDate(box('When'), 'yesterday');
  chooseTags('Music');
  expect(chosenTags()).toEqual(['Music']);
  fireEvent.change(box('How it affected you'), { target: { value: 'Lessons on Thursdays.' } });
  press('Add');
  await waitFor(() => expect(form()).toBeNull());

  const card = cardOf('Started the cello');
  expect(within(card).getByText('Lessons on Thursdays.')).toBeTruthy();
  expect(within(card).getByText('Music')).toBeTruthy();
  expect(screen.getByRole('region', { name: 'December 2026' })).toBeTruthy();
  await waitFor(() => expect(card.contains(document.activeElement)).toBe(true));
  expect((await repo.listEvents()).at(-1)).toMatchObject({
    day: '2026-12-06',
    title: 'Started the cello',
    tags: ['music'],
  });
});

test('the search opens from its button, and closing it shows them all again; capitals and accents aside', () => {
  render(<TimelineView open />);
  expect(screen.queryByRole('searchbox')).toBeNull();
  press('Search events');
  const search = screen.getByRole('searchbox', { name: 'What to search for' });
  expect(document.activeElement).toBe(search);
  fireEvent.change(search, { target: { value: 'BÉD' } });
  expect(titles()).toEqual(['Flu']);
  expect(count()).toBe('1 event of 3');
  fireEvent.keyDown(search, { key: 'Escape' });
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(cards()).toHaveLength(3);
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search events' }));
  press('Search events');
  press('Close the search');
  expect(count()).toBe('');
});

test('the tags: several at once, "All" for none, together with the search', () => {
  render(<TimelineView open />);
  const row = screen.getByRole('group', { name: 'Show events with these tags' });
  const on = () =>
    within(row)
      .getAllByRole('button', { pressed: true })
      .map((b) => b.textContent);
  expect(on()).toEqual(['All']);
  press('Milestone', row);
  expect(on()).toEqual(['Milestone']);
  expect(titles()).toEqual(['Ran my first 10 km.']);
  press('Doctor visits', row);
  expect(on()).toEqual(['Milestone', 'Doctor visits']);
  expect(titles()).toEqual(['Ran my first 10 km.', 'Flu']);
  expect(count()).toBe('2 events of 3');
  press('Search events');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lisbon' } });
  expect(screen.getByText('No events match the search or the tags.')).toBeTruthy();
  press('All', row);
  expect(titles()).toEqual(['Moved to Lisbon']);
});

test('with no events yet: one line and the button that opens the form; the first event brings the rest', async () => {
  act(() => setEvents([]));
  render(<TimelineView open />);
  expect(screen.getByText(/^Nothing here yet\. A new job/)).toBeTruthy();
  for (const nothing of ['Search events', 'New event', 'All']) {
    expect(screen.queryByRole('button', { name: nothing })).toBeNull();
  }
  press('Add the first event');
  expect(document.activeElement).toBe(box('What happened'));
  fireEvent.change(box('What happened'), { target: { value: 'New flat' } });
  press('Add');
  await waitFor(() => expect(cards()).toHaveLength(1));
  for (const now of ['Search events', 'New event']) expect(screen.getByRole('button', { name: now })).toBeTruthy();
});

test('an event is changed in the same form, and moves to its new day', async () => {
  render(<TimelineView open />);
  choose('Flu', 'Edit');
  expect(within(form()!).getByRole('heading', { name: 'Edit event' })).toBeTruthy();
  expect([box('What happened').value, box('When').value, box('How it affected you').value]).toEqual([
    'Flu',
    '2 Nov 2026',
    'A week in bed.',
  ]);
  fireEvent.change(box('What happened'), { target: { value: '' } });
  fireEvent.change(box('How it affected you'), { target: { value: '' } });
  press('Save');
  expect(screen.getByText('Write what happened, or how it affected you.')).toBeTruthy();
  fireEvent.change(box('What happened'), { target: { value: 'Flu, then a cold' } });
  typeDate(box('When'), '20/11/2026');
  press('Save');
  await waitFor(() => expect(form()).toBeNull());
  expect(titles()).toEqual(['Flu, then a cold', 'Ran my first 10 km.', 'Moved to Lisbon']);
  expect((await repo.listEvents()).find((e) => e.id === '2')).toMatchObject({
    day: '2026-11-20',
    title: 'Flu, then a cold',
    tags: [DOCTOR],
  });
});

const words = (group: HTMLElement) =>
  within(group)
    .getAllByRole('button')
    .map((b) => b.textContent);
const filter = () => screen.queryByRole('group', { name: 'Show events with these tags' });

test('the filter has only the tags that an event has, in their order', async () => {
  render(<TimelineView open />);
  expect(words(filter()!)).toEqual(['All', 'Milestone', 'Doctor visits']);
  press('New event');
  chooseTags('Nature');
  fireEvent.change(box('What happened'), { target: { value: 'Mushroom season' } });
  press('Add');
  await waitFor(() => expect(form()).toBeNull());
  expect(words(filter()!)).toEqual(['All', 'Nature', 'Milestone', 'Doctor visits']);
});

test('with no tag on any event there is no filter; the last one going while it is chosen leaves the way out', async () => {
  act(() => setEvents([EVENTS[0]!, { ...EVENTS[1]!, tags: ['health'] }]));
  render(<TimelineView open />);
  press('Health', filter()!);
  expect(titles()).toEqual(['Flu']);
  act(() => setEvents([EVENTS[0]!]));
  expect(screen.getByText('No events match the search or the tags.')).toBeTruthy();
  press('All', filter()!);
  expect(titles()).toEqual(['Moved to Lisbon']);
  expect(filter()).toBeNull();
});

test('Milestone stays on an event that has it: taken off and put back in its form, and kept when saved', async () => {
  render(<TimelineView open />);
  choose('Ran my first 10 km.', 'Edit');
  expect(chosenTags()).toEqual(['Milestone']);
  chooseTags('Milestone');
  expect(chosenTags()).toEqual([]);
  chooseTags('Milestone', 'Sport');
  press('Save');
  await waitFor(() => expect(form()).toBeNull());
  expect((await repo.listEvents()).find((e) => e.id === '3')!.tags).toEqual(['sport', 'milestone']);
});

test('each tag in the colour of its group, and one of the user’s own in its own', () => {
  act(() => setEvents([{ ...EVENTS[1]!, tags: ['health', 'work', 'milestone', DOCTOR, 'a-tag-that-is-gone'] }]));
  render(<TimelineView open />);
  const dots = [...cardOf('Flu').querySelectorAll<HTMLElement>('.tag-dot')];
  expect(dots.map((d) => [d.parentElement!.textContent, d.style.getPropertyValue('--tag')])).toEqual([
    ['Health', 'var(--color-green)'],
    ['Work', 'var(--color-blue)'],
    ['Milestone', 'var(--color-teal)'],
    ['Doctor visits', 'var(--quiet)'], // none given
  ]);
});

test('with something typed every way out asks first; with nothing changed none does', async () => {
  const ask = answering().mockReturnValue(false);
  render(<TimelineView open />);
  choose('Flu', 'Edit');
  fireEvent.change(box('What happened'), { target: { value: 'Flu ' } });
  expect(timelineUnsaved()).toBe(false); // a space at the end isn't saved, so it isn't lost
  press('Close');
  await waitFor(() => expect(form()).toBeNull());
  expect(ask).not.toHaveBeenCalled();

  press('New event');
  fireEvent.change(box('How it affected you'), { target: { value: 'Draft words' } });
  expect(timelineUnsaved()).toBe(true);
  const ways = [() => press('Close'), () => fireEvent(form()!, new Event('cancel', { cancelable: true }))];
  for (const [i, way] of ways.entries()) {
    way();
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(i + 1));
    expect(box('How it affected you').value).toBe('Draft words');
  }
  expect(ask.mock.calls[0]![0]).toMatchObject({ title: 'Discard what you typed?', action: 'Discard' });
  ask.mockReturnValue(true);
  press('Close');
  await waitFor(() => expect(form()).toBeNull());
  await waitFor(() => expect(timelineUnsaved()).toBe(false)); // cleared just after the form is gone
  expect(await repo.listEvents()).toHaveLength(3);
});

test('on a laptop the form is beside the events: another one asks before it takes its place, and a draft waits', async () => {
  windowOf(1280);
  const ask = answering().mockReturnValue(false);
  const { rerender } = render(<TimelineView open />);
  choose('Flu', 'Edit');
  expect(form()!.tagName).toBe('SECTION'); // not over the page
  fireEvent.change(box('How it affected you'), { target: { value: 'Draft words' } });
  choose('Moved to Lisbon', 'Edit');
  await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
  expect(box('What happened').value).toBe('Flu');
  choose('Flu', 'Edit'); // the one that is open: only the focus
  expect(ask).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(box('What happened'));
  // Another section, and back; and a window that gets narrower: the same draft.
  rerender(<TimelineView open={false} />);
  rerender(<TimelineView open />);
  expect(box('How it affected you').value).toBe('Draft words');
  windowOf(800);
  rerender(<TimelineView open />);
  expect(form()!.tagName).toBe('DIALOG');
  expect(box('How it affected you').value).toBe('Draft words');
  rerender(<TimelineView open={false} />);
  expect(form()).toBeNull(); // a sheet never stands over another section
  rerender(<TimelineView open />);

  windowOf(1280);
  ask.mockReturnValue(true);
  rerender(<TimelineView open />);
  choose('Moved to Lisbon', 'Edit');
  await waitFor(() => expect(box('What happened').value).toBe('Moved to Lisbon'));
  fireEvent.keyDown(box('What happened'), { key: 'Escape' });
  await waitFor(() => expect(form()).toBeNull());
  await waitFor(() => expect(cardOf('Moved to Lisbon').contains(document.activeElement)).toBe(true)); // on what opened it
});

test('a save that fails says so in the form, which keeps everything; two presses save one event', async () => {
  render(<TimelineView open />);
  press('New event');
  fireEvent.change(box('What happened'), { target: { value: 'New job' } });
  const create = vi.spyOn(repo, 'createEvent').mockRejectedValueOnce(new Error('the disk is full'));
  press('Add');
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Not saved: the disk is full'));
  expect(box('What happened').value).toBe('New job');
  press('Add');
  press('Saving…');
  await waitFor(() => expect(form()).toBeNull());
  expect(create).toHaveBeenCalledTimes(2);
  expect(await repo.listEvents()).toHaveLength(4);
});

test('an event saved while the search or a tag hides it: said, with a way to see it', async () => {
  render(<TimelineView open />);
  press('Doctor visits', screen.getByRole('group', { name: 'Show events with these tags' }));
  press('New event');
  fireEvent.change(box('What happened'), { target: { value: 'New job' } });
  press('Add');
  await waitFor(() => expect(said()).toBe('New job is saved, but the search or the tags hide it.'));
  expect(screen.queryByText('New job')).toBeNull();
  await act(() => getNotice()!.undo!.run());
  expect(cards()).toHaveLength(4);
  await waitFor(() => expect(cardOf('New job').contains(document.activeElement)).toBe(true));
});

test('Delete is done at once, and Undo brings the event back as it was; a failure changes nothing', async () => {
  const ask = answering();
  render(<TimelineView open />);
  choose('Flu', 'Delete');
  await waitFor(() => expect(cards()).toHaveLength(2));
  expect(ask).not.toHaveBeenCalled();
  expect(await repo.listEvents()).toHaveLength(2);
  expect(said()).toBe('Deleted Flu.');
  expect(getNotice()?.focus).toBe(true);
  await act(() => getNotice()!.undo!.run());
  expect(titles()).toEqual(['Ran my first 10 km.', 'Flu', 'Moved to Lisbon']);
  expect(events.find((e) => e.id === '2')).toMatchObject({ text: 'A week in bed.', tags: [DOCTOR] });
  expect(said()).toBe('Flu is back.');

  // One with no title is called by its day, in the page's words.
  choose('Ran my first 10 km.', 'Delete');
  await waitFor(() => expect(said()).toBe('Deleted Sunday 15 November.'));
  expect(getNotice()!.words.some((w) => w.user)).toBe(false);

  vi.spyOn(repo, 'deleteEvent').mockRejectedValue(new Error('the disk is full'));
  choose('Moved to Lisbon', 'Delete');
  await waitFor(() => expect(said()).toContain('the disk is full'));
  expect(cards()).toHaveLength(2);
});

test('Delete of the event in the form asks about what is typed, then closes it', async () => {
  windowOf(1280);
  const ask = answering().mockReturnValue(false);
  render(<TimelineView open />);
  choose('Flu', 'Edit');
  fireEvent.change(box('What happened'), { target: { value: 'Flu again' } });
  choose('Flu', 'Delete');
  await waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
  expect([cards().length, box('What happened').value]).toEqual([3, 'Flu again']);
  ask.mockReturnValue(true);
  choose('Flu', 'Delete');
  await waitFor(() => expect(cards()).toHaveLength(2));
  expect(form()).toBeNull();
});

test('its menu says whose it is, and opens its month in Stats when Stats has something of it', async () => {
  const showView = vi.fn(async () => {});
  registerNav({ showView, saveHash: () => {} });
  render(<TimelineView open />);
  const old = cardOf('Moved to Lisbon'); // from before anything was logged
  fireEvent.click(within(old).getByRole('button', { name: 'Options for Moved to Lisbon' }));
  expect([...old.querySelectorAll('.menu-items > button')].map((b) => b.textContent)).toEqual(['Edit', 'Delete']);
  expect(old.querySelector('.menu-title')?.textContent).toBe('Moved to LisbonThursday, 20 November 2025');
  fireEvent.click(
    within(cardOf('Ran my first 10 km.')).getByRole('button', { name: 'Options for Sunday 15 November' }),
  );
  press('See that month in Stats');
  await waitFor(() => expect(showView).toHaveBeenCalled());
  expect(showView.mock.calls.map(([view]: unknown[]) => view)).toEqual(['stats']);
  expect(getPlace()).toMatchObject({ range: 'month', at: '2026-11-01' });
});

test("a month's numbers: those in view are one button that opens all, by category, next to the month before", () => {
  render(<TimelineView open />);
  const november = screen.getByRole('region', { name: 'November 2026' });
  const strip = within(november).getByRole('button', { name: /^The month in numbers/ });
  expect(strip.textContent).toBe('The month in numbers: Sleep 8.5 h +1.5 h vs the month beforeCoffee 4 cups ');
  fireEvent.click(strip);
  expect(strip.getAttribute('aria-expanded')).toBe('true');
  // Each cell's text without the per-day line under a sum.
  const text = (c: Element) =>
    [...c.childNodes]
      .filter((n) => !(n instanceof HTMLElement && n.classList.contains('unit')))
      .map((n) => n.textContent)
      .join('');
  expect([...november.querySelectorAll('tr')].map((r) => [...r.children].map(text))).toEqual([
    ['', "Nov '26", "Oct '26"],
    ['Body'],
    ['Sleep', '8.5 h', '7 h'],
    ['Other'],
    ['Coffee', '4 cups', '—'],
  ]);
  expect(november.querySelector('td .unit')?.textContent).toBe('2 cups per day');
  fireEvent.click(strip);
  expect(november.querySelector('table')).toBeNull();
  expect(screen.getByRole('region', { name: 'November 2025' }).textContent).toContain('Nothing logged this month.');
});

test('the month still running says which days it is read against, in the table', async () => {
  seedStore({
    defs: DEFS,
    log: [logged('2026-11-03', { sleep: 8 }), logged('2026-11-20', { sleep: 2 }), logged('2026-12-02', { sleep: 9 })],
    events: [{ id: '9', day: '2026-12-01', title: 'New job', text: '', tags: [], kind: 'note', goal: null }],
    repository: repo,
  });
  render(<TimelineView open />);
  const strip = screen.getByRole('button', { name: /^The month in numbers/ });
  expect(strip.textContent).toContain('Sleep 9 h +1 h'); // against 8 h, never the 5 h of all November
  fireEvent.click(strip);
  expect([...document.querySelectorAll('thead th')].map((h) => h.textContent)).toEqual(['', '1 – 7 Dec', '1 – 7 Nov']);
  const [sleep] = [...document.querySelectorAll('tbody tr:not(.catrow)')];
  expect([...sleep!.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['9 h', '8 h']);
});

test('what the user wrote is marked as theirs (titles, texts, tags, metric names)', () => {
  render(<TimelineView open />);
  fireEvent.click(screen.getByRole('button', { name: /^The month in numbers/ }));
  const marked = new Set([...document.querySelectorAll('[data-user-text]')].map((e) => e.textContent));
  for (const text of ['Flu', 'A week in bed.', 'Ran my first 10 km.', 'Doctor visits', 'Sleep']) {
    expect(marked).toContain(text);
  }
  expect(marked).not.toContain('Milestone'); // a default tag name is the page's, translated with it
  expect(screen.getByRole('button', { name: 'New event' }).closest('[data-user-text]')).toBeNull();
});

test('in Spanish a default tag name is translated, and a name someone wrote is kept', () => {
  setLanguage('es');
  try {
    render(<TimelineView open />);
    expect(within(cardOf('Ran my first 10 km.')).getByText('Hito')).toBeTruthy();
    expect(within(cardOf('Flu')).getByText('Doctor visits')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Noviembre 2026' })).toBeTruthy();
    press('Nuevo evento');
    expect(screen.getByRole('button', { name: 'Añadir' })).toBeTruthy();
  } finally {
    setLanguage('en');
  }
});

test("with no metrics at all a month's numbers say nothing was logged", () => {
  seedStore({ defs: { metrics: [] }, events: EVENTS });
  render(<TimelineView open />);
  expect(screen.getAllByText('Nothing logged this month.')).toHaveLength(2);
});

test('deleting the event of a year goal turns the goal’s switch off in the page too, and Undo turns it on', async () => {
  const marathon = yearGoal('once', { name: 'Run a marathon', first_day: '2026-01-01', last_day: '2026-12-31' });
  const { goal } = await repo.createYearGoal(yearGoalDraftOf({ ...marathon, tag: null }));
  await repo.finishYearGoal(goal.id, { day: '2026-12-06', words: 'Run a marathon' });
  setEvents(await repo.listEvents());
  setYearGoals(await repo.getYearGoals());
  render(<TimelineView open />);
  choose('Run a marathon', 'Delete');
  await waitFor(() => expect(yearGoals()[0]?.goal.on_timeline).toBe(0));
  expect(said()).toBe('Deleted Run a marathon.');
  await act(() => getNotice()!.undo!.run());
  expect(yearGoals()[0]?.goal.on_timeline).toBe(1);
  expect(events.at(-1)).toMatchObject({ title: 'Run a marathon', goal: goal.id });
});

test('the event of a reached goal says so, with how it went while the goal exists, and goes to it', async () => {
  const run = yearGoal('sum', {
    name: 'Run 300 km',
    target: 300,
    unit: 'km',
    first_day: '2026-01-01',
    last_day: '2026-12-31',
  });
  const { goal } = await repo.createYearGoal(yearGoalDraftOf({ ...run, tag: null }));
  await repo.addGoalEntry(goal.id, { day: '2026-05-31', amount: 340, note: '' });
  setEvents(await repo.listEvents());
  setYearGoals(await repo.getYearGoals());
  render(<TimelineView open />);
  const card = () => screen.getByText('Run 300 km').closest('article')!;
  const words = () => [...card().querySelectorAll('.ev-body > *')].map((x) => x.textContent).slice(0, 3);
  expect(words()).toEqual(['Goal reached', 'Run 300 km', 'In 5 months. You are at 340 km now.']);
  expect(card().classList.contains('is-goal')).toBe(true);
  expect(events.find((e) => e.goal === goal.id)).toMatchObject({ title: 'Run 300 km', text: '' }); // what is drawn is never stored
  choose('Run 300 km', 'See the goal');
  expect(openedGoal()).toBe(goal.id);
  act(() => void closeGoal());

  // Its goal deleted, it stays, and says only what it is.
  act(() => setYearGoals({ goals: [], deleted: [] }));
  expect(words()).toEqual(['Goal reached', 'Run 300 km']);
  expect(offered('Options for Run 300 km')).not.toContain('See the goal');
});
