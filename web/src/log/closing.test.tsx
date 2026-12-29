// @vitest-environment jsdom
// Closing an open row of the Log without "Done", as the user meets it (design/log.md, "Saving with Done"): every way of
// closing it with and without a change, what is stored and what the message at the foot says; a press outside, which
// still does its own thing, once; "Recover" from another day, from another section, after midnight, for a metric
// archived or measured another way since, hidden by a list or in a folded category; and Clear with its Undo.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { loggedDay, putLists, setDefinitions, setLogList } from '../data';
import { setLanguage } from '../i18n';
import { registerNav } from '../nav';
import { answer, ask } from '../parts/ask';
import { Questions } from '../parts/QuestionSheet';
import type { MemoryRepository } from '../repository/memory';
import { closeNotice } from '../shell/notice';
import { NoticeBar } from '../shell/NoticeBar';
import { fakeToday } from '../testing/clock';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { box, finish, openRow, rowOf, says, type as typeIn } from '../testing/rows';
import { LogView } from './LogView';
import { sayCleared, sayUnsaved } from './messages';
import { flushSave, getDayState, goDay, loadDay, setDayUi } from './session';

const DAY = '2026-12-08'; // a Tuesday
let repo: MemoryRepository;
let open = 'today';
const showView = vi.fn((view: string) => void (open = view));

/** The Log on 8 December, with the day before logged, and the message bar the page has below it. */
async function start() {
  repo = memoryRepository();
  await repo.saveValues('2026-12-07', { [metricId('sleep')]: { value: 7 }, [metricId('coffee')]: { value: 3 } });
  seedStore({ log: await repo.getLog(), repository: repo });
  loadDay(DAY);
  render(
    <>
      <h1>Outside</h1>
      <LogView />
      <NoticeBar />
    </>,
  );
}

beforeEach(() => {
  fakeToday(DAY);
  open = 'today';
  showView.mockClear();
  registerNav({ showView, saveHash: () => {}, openView: () => open });
  setDayUi({ unsaved: sayUnsaved, cleared: sayCleared });
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has neither this nor the next: less motion, and no mouse
  window.matchMedia = vi.fn((asked: string) => ({ matches: asked.includes('reduced-motion') })) as never;
});

afterEach(async () => {
  await act(() => flushSave());
  act(() => {
    closeNotice();
    setLanguage('en');
  });
});

/** Do something whose effect comes after a few awaits, and let it finish. */
const settle = (action: () => unknown) =>
  act(async () => {
    action();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
/** A press with the mouse or a finger. */
const press = (target: Element) => {
  fireEvent.pointerDown(target);
  fireEvent.click(target, { detail: 1 });
};
const message = () => document.querySelector('.noticebar .grow')?.textContent ?? null;
const recover = () => settle(() => fireEvent.click(screen.getByRole('button', { name: /^(Recover|Recuperar) / })));
const isOpen = (name: string) => rowOf(name).classList.contains('is-open');
const held = (day: string, key: string) => loggedDay(day)?.values[metricId(key)]?.value;
const inRow = (name: string, label: string) => within(rowOf(name)).getByRole('button', { name: label });

const WAYS: [string, () => unknown][] = [
  ['its own button', () => press(inRow('Sleep', 'Close: Sleep'))],
  ['its name', () => press(inRow('Sleep', 'Sleep'))],
  ['Esc in it', () => fireEvent.keyDown(box('Sleep'), { key: 'Escape' })],
  ['Esc with the focus elsewhere', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
  ['a press outside', () => press(screen.getByText('Outside'))],
  ['another row', () => press(rowOf('Coffee').querySelector('.btn-row')!)],
  ['another day', () => press(screen.getByRole('button', { name: 'Previous day' }))],
  ['its ring, to Stats', () => press(screen.getByRole('button', { name: 'See Sleep in Stats' }))],
];

test.each(WAYS)(
  'closed by %s: a change is not stored, and the message says it; without one nothing is said',
  async (_, way) => {
    await start();
    openRow('Sleep');
    await settle(way);
    expect(isOpen('Sleep')).toBe(false);
    expect(message()).toBeNull();
    await settle(() => goDay(DAY));
    typeIn('Sleep', '6.25');
    await settle(way);
    await act(() => flushSave());
    expect(isOpen('Sleep')).toBe(false);
    expect(message()).toBe('6.25 h wasn’t saved in Sleep');
    expect(held(DAY, 'sleep')).toBeUndefined();
  },
);

test('one of the app’s own questions over the page leaves the row and its change as they are', async () => {
  await start();
  render(<Questions />);
  typeIn('Sleep', '6.25');
  for (const way of [
    () => press(screen.getByRole('button', { name: 'Cancel' })),
    () => fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' }),
  ]) {
    act(() => void ask({ title: 'Delete this event?', text: 'It goes.', action: 'Delete' }));
    await settle(way);
    act(() => answer(false));
    expect(isOpen('Sleep')).toBe(true);
    expect(box('Sleep').value).toBe('6.25');
    expect(message()).toBeNull();
  }
});

test('a press outside still does its own thing, once: another row’s button closes one and opens the other', async () => {
  await start();
  typeIn('Sleep', '6');
  press(rowOf('Coffee').querySelector('.btn-row')!);
  expect([isOpen('Sleep'), isOpen('Coffee')]).toEqual([false, true]);
  // A tick is stored by the same press that closes the row.
  press(within(rowOf('Gym')).getByRole('button', { name: 'Done' }));
  expect(isOpen('Coffee')).toBe(false);
  await act(() => flushSave());
  expect(held(DAY, 'gym')).toBe(1);
  expect(Object.keys(loggedDay(DAY)!.values)).toEqual([metricId('gym')]);
});

test('what is not a press outside: a drag that starts in the row, scrolling, Tab, and the messages at the foot', async () => {
  await start();
  typeIn('Sleep', '6');
  press(screen.getByText('Outside'));
  openRow('Coffee');
  // From its number to outside: the browser makes that a click on what holds both.
  fireEvent.pointerDown(box('Coffee'));
  fireEvent.click(document.body, { detail: 1 });
  fireEvent.wheel(document.body);
  fireEvent.scroll(document);
  fireEvent.pointerDown(screen.getByText('Outside')); // a finger that scrolls: no click comes after it
  fireEvent.keyDown(box('Coffee'), { key: 'Tab' });
  act(() => within(rowOf('Gym')).getByRole('button', { name: 'Done' }).focus());
  press(document.querySelector('.noticebar .grow')!);
  expect(isOpen('Coffee')).toBe(true);
  // One pressed with the keyboard is outside, wherever the last press began.
  fireEvent.click(screen.getByText('Outside'), { detail: 0 });
  expect(isOpen('Coffee')).toBe(false);
});

test('Recover puts the number back in its row, still not stored; Done stores it', async () => {
  await start();
  typeIn('Sleep', '6.25');
  press(screen.getByText('Outside'));
  await recover();
  expect(message()).toBeNull();
  expect([isOpen('Sleep'), box('Sleep').value]).toEqual([true, '6.25']);
  await act(() => flushSave());
  expect(held(DAY, 'sleep')).toBeUndefined();
  finish('Sleep');
  await act(() => flushSave());
  expect(held(DAY, 'sleep')).toBe(6.25);
});

test('Recover goes back to its own day, from another day and from another section', async () => {
  await start();
  await settle(() => goDay('2026-12-05'));
  typeIn('Sleep', '6.25');
  await settle(() => goDay('2026-12-07'));
  expect(says('Sleep')).toBe('7 h');
  await recover();
  expect([getDayState().day, box('Sleep').value]).toEqual(['2026-12-05', '6.25']);
  await settle(() => press(screen.getByRole('button', { name: 'See Sleep in Stats' })));
  expect(open).toBe('stats');
  await recover();
  expect([open, getDayState().day, box('Sleep').value]).toEqual(['today', '2026-12-05', '6.25']);
  expect(loggedDay('2026-12-05')).toBeUndefined();
});

test('Recover after midnight goes to the day it was typed on, not to the new one', async () => {
  await start();
  typeIn('Sleep', '6.25');
  press(screen.getByText('Outside'));
  fakeToday('2026-12-09');
  await settle(() => goDay('2026-12-09'));
  await recover();
  expect([getDayState().day, box('Sleep').value]).toEqual([DAY, '6.25']);
});

test('Recover says that it can’t, and changes nothing, once the metric was archived or measures another way', async () => {
  await start();
  typeIn('Sleep', '6.25');
  press(screen.getByText('Outside'));
  await repo.setArchived(metricId('sleep'), true);
  setDefinitions(await repo.getDefinitions());
  await recover();
  expect(message()).toBe('6.25 h can’t go back in Sleep: the metric changed since');
  expect(getDayState().row).toBeNull();
});

test('Recover shows a metric that the list hides now, or that is in a folded category', async () => {
  await start();
  typeIn('Sleep', '6.25');
  press(screen.getByText('Outside'));
  const only = await repo.createList({ name: 'Only the gym', metrics: [metricId('gym')] });
  act(() => {
    putLists([only]);
    setLogList(only.list.id);
  });
  expect(screen.queryByText('Sleep', { selector: '.metric .name' })).toBeNull();
  await recover();
  await waitFor(() => expect(box('Sleep').value).toBe('6.25'));
  // Folded by hand: open while its row is, and only then.
  press(screen.getByText('Outside'));
  const category = rowOf('Sleep').closest('section')!;
  fireEvent.click(category.querySelector('.catfold')!);
  expect(screen.queryByText('Sleep', { selector: '.metric .name' })).toBeNull();
  await recover();
  expect(box('Sleep').value).toBe('6.25');
});

test('Clear takes the answer back at once and closes the row; its Undo brings it back, also from another day', async () => {
  await start();
  await settle(() => goDay('2026-12-07'));
  openRow('Sleep');
  await settle(() => press(inRow('Sleep', 'Clear: Sleep')));
  await act(() => flushSave());
  expect([isOpen('Sleep'), says('Sleep'), message()]).toEqual([false, 'Add', '7 h was cleared in Sleep']);
  expect(held('2026-12-07', 'sleep')).toBeUndefined();
  await settle(() => goDay(DAY));
  await settle(() => press(screen.getByRole('button', { name: 'Undo: 7 h back in Sleep' })));
  expect(message()).toBe('7 h is back in Sleep');
  expect(held('2026-12-07', 'sleep')).toBe(7);
  // Emptied and Done is a Clear too; emptied and closed is not.
  await settle(() => goDay('2026-12-07'));
  typeIn('Sleep', '');
  press(screen.getByText('Outside'));
  expect(message()).toBe('7 h wasn’t cleared in Sleep');
  expect(says('Sleep')).toBe('7 h');
  await recover();
  expect(box('Sleep').value).toBe('');
  finish('Sleep');
  await act(() => flushSave());
  expect(message()).toBe('7 h was cleared in Sleep');
  expect(held('2026-12-07', 'sleep')).toBeUndefined();
});

test('Undo of a Clear is refused, and says why, once the day has another answer', async () => {
  await start();
  await settle(() => goDay('2026-12-07'));
  openRow('Sleep');
  await settle(() => press(inRow('Sleep', 'Clear: Sleep')));
  await act(() => flushSave());
  typeIn('Sleep', '8');
  finish('Sleep');
  await act(() => flushSave());
  await settle(() => press(screen.getByRole('button', { name: 'Undo: 7 h back in Sleep' })));
  expect(message()).toMatch(/^Not changed: there is another answer that day/);
  expect(held('2026-12-07', 'sleep')).toBe(8);
});

test('the messages in Spanish, the metric’s name as the user wrote it', async () => {
  await start();
  act(() => setLanguage('es'));
  typeIn('Sleep', '6,25');
  press(screen.getByText('Outside'));
  expect(message()).toBe('No se guardó 6,25 h en Sleep');
  expect(document.querySelector('.noticebar [data-user-text]')!.textContent).toBe('Sleep');
  expect(screen.getByRole('button', { name: 'Recuperar 6,25 h en Sleep' }).textContent).toBe('Recuperar');
  await recover();
  expect(box('Sleep').value).toBe('6,25');
});
