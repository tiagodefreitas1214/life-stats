// @vitest-environment jsdom
// The Timeline tab as the user meets it: adding an event, searching and filtering, editing and deleting in place,
// and a month's numbers.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { events, setEvents } from '../data';
import { setLanguage } from '../i18n';
import type { MemoryRepository } from '../repository/memory';
import type { TimelineEvent } from '../repository/types';
import { fakeToday } from '../testing/clock';
import { typeDate } from '../testing/dates';
import type { TestDefs } from '../testing/definitions';
import { logged, memoryRepository, seedStore } from '../testing/fixtures';
import { answering } from '../testing/questions';
import { TimelineView } from './TimelineView';

const DEFS: TestDefs = {
  start: '2026-01-01',
  categories: [['body', 'Body']],
  tags: [
    ['milestone', 'Milestone'], // the default name, shown in the page's language
    ['health', 'Doctor visits'], // a name someone wrote
  ],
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
const EVENTS: TimelineEvent[] = [
  { id: '1', day: '2025-11-20', title: 'Moved to Lisbon', text: '', tags: ['retired-tag'] },
  { id: '2', day: '2026-11-02', title: 'Flu', text: 'A week in bed.', tags: ['health'] },
  { id: '3', day: '2026-11-15', title: '', text: 'Ran my first 10 km.', tags: ['milestone'] },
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

const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const newTitle = () => document.getElementById('ev-title') as HTMLInputElement;
const dateField = () => document.getElementById('ev-day') as HTMLInputElement;
const status = () => document.getElementById('ev-status')?.textContent;
const cards = () => [...document.querySelectorAll<HTMLElement>('article.event')];
const cardOf = (text: string) => screen.getByText(text).closest('article') as HTMLElement;
const tagButton = (group: string, name: string) =>
  within(screen.getByRole('group', { name: group })).getByRole('button', { name });

test('the date is today once the tab opens, and again whenever it opens empty', () => {
  const { rerender } = render(<TimelineView open={false} />);
  expect(dateField().value).toBe('');
  rerender(<TimelineView open />);
  expect(dateField().value).toBe('7 Dec 2026');
  typeDate(dateField(), '');
  rerender(<TimelineView open={false} />);
  rerender(<TimelineView open />);
  expect(dateField().value).toBe('7 Dec 2026');
});

test('newest first, by year and month, with the count and each month named', () => {
  render(<TimelineView open />);
  expect(screen.getByRole('heading', { name: 'Timeline Events' })).toBeTruthy();
  expect(document.getElementById('ev-count')?.textContent).toBe('3 events');
  const years = screen.getAllByRole('region').filter((r) => r.classList.contains('ev-year'));
  expect(years.map((y) => y.getAttribute('aria-label'))).toEqual(['2026', '2025']);
  const november = screen.getByRole('region', { name: 'November 2026' });
  expect(within(november).getByText('2 events')).toBeTruthy();
  expect(cards().map((c) => c.querySelector('.ev-title, .ev-text')?.textContent)).toEqual([
    'Ran my first 10 km.',
    'Flu',
    'Moved to Lisbon',
  ]);
});

test('a new event is checked, saved, shown, and the form is cleared', async () => {
  render(<TimelineView open />);
  fireEvent.click(screen.getByRole('button', { name: 'Add to the timeline' }));
  expect(status()).toBe('Write a title or a description first.');
  typeDate(dateField(), '8/12/2026');
  fireEvent.change(newTitle(), { target: { value: 'Started the cello' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to the timeline' }));
  expect(status()).toBe('Choose today or a day before it.');

  typeDate(dateField(), 'yesterday');
  fireEvent.click(tagButton('Tags for the new event', 'Milestone'));
  expect(tagButton('Tags for the new event', 'Milestone').getAttribute('aria-pressed')).toBe('true');
  fireEvent.change(field('What happened, and how it affected you'), { target: { value: 'Lessons on Thursdays.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to the timeline' }));
  await waitFor(() => expect(status()).toBe('Saved'));

  const card = cardOf('Started the cello');
  expect(within(card).getByText('Lessons on Thursdays.')).toBeTruthy();
  expect(within(card).getByText('Milestone')).toBeTruthy();
  expect(screen.getByRole('region', { name: 'December 2026' })).toBeTruthy();
  expect((await repo.listEvents()).at(-1)).toMatchObject({ day: '2026-12-06', tags: ['milestone'] });
  expect(newTitle().value).toBe('');
  expect(field('What happened, and how it affected you').value).toBe('');
  expect(dateField().value).toBe('7 Dec 2026');
  expect(tagButton('Tags for the new event', 'Milestone').getAttribute('aria-pressed')).toBe('false');
});

test('the search and the tag filter narrow the list, and say when nothing matches', () => {
  render(<TimelineView open />);
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search events' }), { target: { value: 'bed' } });
  expect(cards()).toHaveLength(1);
  expect(document.getElementById('ev-count')?.textContent).toBe('1 event of 3');
  fireEvent.click(tagButton('Show events with these tags', 'Milestone'));
  expect(screen.getByText('No events match the search or the tags.')).toBeTruthy();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search events' }), { target: { value: '' } });
  expect(cards()).toHaveLength(1);
  expect(within(cards()[0]!).getByText('Ran my first 10 km.')).toBeTruthy();
});

test('with no events yet: one line and the button that opens the form; the first event brings the rest', async () => {
  act(() => setEvents([]));
  render(<TimelineView open />);
  expect(screen.getByText(/^Nothing here yet\. A new job/)).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('searchbox')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Add the first event' }));
  expect(document.activeElement).toBe(newTitle());
  expect(dateField().value).toBe('7 Dec 2026');
  expect(screen.queryByRole('searchbox')).toBeNull(); // nothing to search yet
  fireEvent.change(newTitle(), { target: { value: 'New flat' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to the timeline' }));
  await waitFor(() => expect(cards()).toHaveLength(1));
  expect(screen.getByRole('searchbox', { name: 'Search events' })).toBeTruthy();
  expect(document.getElementById('ev-count')?.textContent).toBe('1 event');
});

test('a tag no longer there shows its key, in grey, and stays pickable on that event', () => {
  render(<TimelineView open />);
  const card = cardOf('Moved to Lisbon');
  const chip = within(card).getByText('retired-tag');
  expect(chip.style.getPropertyValue('--tag')).toBe('var(--quiet)');
  expect(within(cardOf('Flu')).getByText('Doctor visits').style.getPropertyValue('--tag')).toBe('var(--cat-2)');
  fireEvent.click(within(card).getByRole('button', { name: 'Edit' }));
  expect(tagButton('Tags', 'retired-tag').getAttribute('aria-pressed')).toBe('true');
});

test('an event is edited in place: Save keeps the change, Cancel drops it', async () => {
  render(<TimelineView open />);
  const card = cardOf('Flu');
  fireEvent.click(within(card).getByRole('button', { name: 'Edit' }));
  const title = within(card).getByRole('textbox', { name: 'Title' }) as HTMLInputElement;
  expect(document.activeElement).toBe(title);
  fireEvent.change(title, { target: { value: '' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(within(card).getByRole('status').textContent).toBe('Write a title or a description first.');
  fireEvent.change(title, { target: { value: 'Flu, then a cold' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.getByText('Flu, then a cold')).toBeTruthy());
  expect((await repo.listEvents()).find((e) => e.id === '2')?.title).toBe('Flu, then a cold');

  const other = cardOf('Moved to Lisbon');
  fireEvent.click(within(other).getByRole('button', { name: 'Edit' }));
  fireEvent.change(within(other).getByRole('textbox', { name: 'Title' }), { target: { value: 'Never saved' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByText('Moved to Lisbon')).toBeTruthy();
  expect(screen.queryByText('Never saved')).toBeNull();
});

test('an open edit keeps its draft while another event is added, and while the tab is away', async () => {
  const { rerender } = render(<TimelineView open />);
  fireEvent.click(within(cardOf('Flu')).getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: 'Draft words' } });
  fireEvent.change(newTitle(), { target: { value: 'Another event' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to the timeline' }));
  await waitFor(() => expect(status()).toBe('Saved'));
  rerender(<TimelineView open={false} />);
  rerender(<TimelineView open />);
  expect((screen.getByRole('textbox', { name: 'Description' }) as HTMLTextAreaElement).value).toBe('Draft words');
});

test('Delete asks first, then removes the event; a failure is said under the form', async () => {
  const ask = answering().mockReturnValue(false);
  render(<TimelineView open />);
  fireEvent.click(within(cardOf('Ran my first 10 km.')).getByRole('button', { name: 'Delete' }));
  expect(ask).toHaveBeenCalledWith({
    title: 'Delete this event?',
    text: '“15 November 2026” goes from the timeline. You can’t undo it.',
    names: [],
    action: 'Delete',
  });
  expect(cards()).toHaveLength(3);

  ask.mockReturnValue(true);
  fireEvent.click(within(cardOf('Flu')).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(cards()).toHaveLength(2));
  expect(events.map((e) => e.id)).toEqual(['1', '3']);

  vi.spyOn(repo, 'deleteEvent').mockRejectedValue(new Error("can't reach the tracker server"));
  fireEvent.click(within(cardOf('Moved to Lisbon')).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(status()).toBe("Not deleted: can't reach the tracker server"));
  expect(cards()).toHaveLength(2);
});

/** Open a month's "The month in numbers", as a click on its summary does. */
function openNumbers(month: string) {
  const details = screen.getByRole('region', { name: month }).querySelector('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  return details;
}

test("a month's numbers sit next to the month before, by category; a month with nothing logged says so", () => {
  render(<TimelineView open />);
  const details = openNumbers('November 2026');
  // Each cell's text without the per-day line under a sum.
  const text = (c: Element) =>
    [...c.childNodes]
      .filter((n) => !(n instanceof HTMLElement && n.classList.contains('unit')))
      .map((n) => n.textContent)
      .join('');
  const rows = [...details.querySelectorAll('tr')].map((r) => [...r.children].map(text));
  expect(rows).toEqual([
    ['', "Nov '26", "Oct '26"],
    ['Body'],
    ['Sleep', '8.5 h', '7 h'],
    ['Other'],
    ['Coffee', '4 cups', '—'],
  ]);
  expect(details.querySelector('td .unit')?.textContent).toBe('2 cups per day');
  expect(openNumbers('November 2025').textContent).toContain('Nothing logged this month.');
});

test('what the user wrote is marked as theirs (titles, descriptions, tags, metric names)', () => {
  render(<TimelineView open />);
  openNumbers('November 2026');
  const marked = new Set([...document.querySelectorAll('[data-user-text]')].map((e) => e.textContent));
  for (const text of ['Flu', 'A week in bed.', 'Ran my first 10 km.', 'Doctor visits', 'retired-tag', 'Sleep']) {
    expect(marked).toContain(text);
  }
  expect(marked).not.toContain('Milestone'); // a default tag name is the page's, translated with it
  expect(screen.getByRole('button', { name: 'Add to the timeline' }).closest('[data-user-text]')).toBeNull();
});

test('in Spanish a default tag name is translated, and a name someone wrote is kept', () => {
  setLanguage('es');
  try {
    render(<TimelineView open />);
    expect(within(cardOf('Ran my first 10 km.')).getByText('Hito')).toBeTruthy();
    expect(within(cardOf('Flu')).getByText('Doctor visits')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Añadir a la cronología' })).toBeTruthy();
  } finally {
    setLanguage('en');
  }
});

test("with no metrics at all a month's numbers say nothing was logged", () => {
  seedStore({ defs: { metrics: [] }, events: EVENTS });
  render(<TimelineView open />);
  expect(openNumbers('November 2026').textContent).toContain('Nothing logged this month.');
});
