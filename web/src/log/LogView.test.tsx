// @vitest-environment jsdom
// The Log tab as the user meets it, on the fake repository: the day bar, every kind of control, saving, Retry,
// deleting a day and the missing-data reminder.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { entries, setConfig, setEntries, setRepository, setSkipped } from '../data';
import { registerNav } from '../nav';
import { DEFAULT_SETTINGS } from '../repository/fixtures';
import { SETTING_OPTIONS } from '../settings/options';
import { MemoryRepository } from '../repository/memory';
import { longDate } from '../util';
import { LOG_CONFIG } from './fixtures';
import { LogView } from './LogView';
import { flushSave, loadDay, setDayUi } from './session';

let repo: MemoryRepository;
const confirm = vi.fn<(question: string) => boolean>(() => true);
const showView = vi.fn();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 8, 12)); // Tuesday 8 December, noon
  repo = new MemoryRepository({ config: LOG_CONFIG, settings: DEFAULT_SETTINGS, settingOptions: SETTING_OPTIONS });
  const blank = Object.fromEntries(LOG_CONFIG.metrics.map((m) => [m.key, null]));
  await repo.saveDay('2026-12-07', { ...blank, sleep: 7, coffee: 3, anger: 1, gym: true });
  setRepository(repo);
  setConfig(LOG_CONFIG);
  setEntries(await repo.getDays());
  setSkipped([]);
  confirm.mockClear();
  confirm.mockReturnValue(true);
  setDayUi({ confirm, present: (apply) => apply() });
  registerNav({ showView, saveHash: () => {} });
  loadDay('2026-12-08');
});

afterEach(async () => {
  cleanup();
  await act(() => flushSave());
  vi.useRealTimers();
});

/** Save now instead of waiting for the autosave. */
const save = () => act(() => flushSave());
/** Do something whose effect comes after a few awaits (moving to a day, deleting it), and let it finish. */
const settle = (action: () => void) =>
  act(async () => {
    action();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const status = () => screen.getByRole('status').textContent;
const card = (name: string) => screen.getByText(name, { selector: '.name' }).closest('.metric') as HTMLElement;
const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
/** A button by its words, also while it is hidden (a hidden button has no accessible name to find it by). */
const button = (text: string) => screen.getByText(text, { selector: 'button' });

test('the day bar: Today, Yesterday, and buttons that stop at today', async () => {
  render(<LogView />);
  expect(screen.getByText('Today', { selector: '.eyebrow' })).toBeTruthy();
  expect(screen.getByText(longDate('2026-12-08'))).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next day' }).hasAttribute('disabled')).toBe(true);
  expect(screen.getByRole('button', { name: 'Today' }).hasAttribute('disabled')).toBe(true);
  expect(status()).toBe('Not logged yet');
  expect(button('Delete this day').hidden).toBe(true);

  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(screen.getByText('Yesterday', { selector: '.eyebrow' })).toBeTruthy();
  expect(screen.getByText(longDate('2026-12-07'))).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next day' }).hasAttribute('disabled')).toBe(false);
  expect(status()).toBe('✓ Saved on 8 Dec at 12:00');
  expect(button('Delete this day').hidden).toBe(false);
  expect((screen.getByLabelText('Pick a day') as HTMLInputElement).value).toBe('2026-12-07');
});

test('picking a date opens it', async () => {
  render(<LogView />);
  const picker = screen.getByLabelText('Pick a day') as HTMLInputElement;
  picker.value = '2026-12-01';
  await settle(() => picker.dispatchEvent(new Event('change')));
  expect(screen.getByText('7 days ago', { selector: '.eyebrow' })).toBeTruthy();
});

test('a yes/no starts as not done on a new day, and a tap saves it', async () => {
  render(<LogView />);
  const gym = within(card('Gym')).getByRole('button', { name: 'Not done — tap if you did' });
  expect(gym.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(gym);
  expect(gym.textContent).toBe('✓ Done');
  expect(gym.getAttribute('aria-pressed')).toBe('true');
  expect(status()).toBe('Saving…');
  await save();
  expect(status()).toBe('✓ Saved for 8 Dec at 12:00');
  expect(entries['2026-12-08']?.values.gym).toBe(true);
  expect(within(card('Reading')).getByRole('button').textContent).toBe('Not done — tap if you did');
});

test('amounts: − and + step, emptyValue shows, typing is kept until the box is left', async () => {
  render(<LogView />);
  expect(box('Coffee').value).toBe('0');
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  expect(box('Coffee').value).toBe('2');
  fireEvent.click(screen.getByRole('button', { name: 'Decrease Sleep' }));
  expect(box('Sleep').value).toBe('0'); // blank counts as 0, and min holds

  fireEvent.focus(box('Sleep'));
  fireEvent.change(box('Sleep'), { target: { value: '7,5' } });
  expect(box('Sleep').value).toBe('7,5');
  fireEvent.blur(box('Sleep'));
  expect(box('Sleep').value).toBe('7.5');
  fireEvent.change(box('Sleep'), { target: { value: '30' } });
  fireEvent.blur(box('Sleep'));
  expect(box('Sleep').value).toBe('24');
  fireEvent.change(box('Sleep'), { target: { value: '' } });
  fireEvent.blur(box('Sleep'));
  expect(box('Sleep').value).toBe('');
  await save();
  expect(entries['2026-12-08']?.values).toMatchObject({ coffee: 2, sleep: null });
});

test('times take 3h45, 3:45 or 45m and show as h:mm', async () => {
  render(<LogView />);
  const screenTime = box('Screen time');
  expect(screenTime.placeholder).toBe('h:mm');
  expect(within(card('Screen time')).getByText('h:min')).toBeTruthy();
  fireEvent.change(screenTime, { target: { value: '3h45' } });
  fireEvent.blur(screenTime);
  expect(screenTime.value).toBe('3:45');
  fireEvent.change(screenTime, { target: { value: '45m' } });
  fireEvent.blur(screenTime);
  expect(screenTime.value).toBe('0:45');
  await save();
  expect(entries['2026-12-08']?.values.screen).toBe(0.75);
});

test('a fine rating stays "not rated" until touched, never 0; a tap rates it; Clear unrates it', async () => {
  render(<LogView />);
  const happy = card('Happiness');
  const slider = within(happy).getByRole('slider', { name: 'Happiness' }) as HTMLInputElement;
  expect(happy.querySelector('.slider')?.classList.contains('unset')).toBe(true);
  expect(within(happy).getByText('not rated — drag to rate')).toBeTruthy();
  expect(slider.title).toBe('not rated — drag to rate'); // compact rows show the hint only as the tooltip
  expect(within(happy).getByText('/ 10')).toBeTruthy(); // cards hide it while unrated; compact rows keep it
  expect(slider.value).toBe('5');

  fireEvent.click(slider); // tapping the waiting thumb rates it there
  expect(happy.querySelector('.slider')?.classList.contains('unset')).toBe(false);
  expect(within(happy).queryByText('not rated — drag to rate')).toBeNull();
  expect(slider.title).toBe('');
  expect(within(happy).getByText('/ 10')).toBeTruthy();
  expect(happy.querySelector('.readout')?.textContent).toBe('5');

  fireEvent.change(slider, { target: { value: '7.25' } });
  expect(happy.querySelector('.readout')?.textContent).toBe('7.25');
  fireEvent.click(within(happy).getByRole('button', { name: 'Increase Happiness' }));
  expect(happy.querySelector('.readout')?.textContent).toBe('7.5');
  await save();
  expect(entries['2026-12-08']?.values.happy).toBe(7.5);

  fireEvent.click(within(happy).getByRole('button', { name: 'Clear' }));
  expect(happy.querySelector('.slider')?.classList.contains('unset')).toBe(true);
  expect(within(happy).getByText('not rated — drag to rate')).toBeTruthy();
  expect(slider.title).toBe('not rated — drag to rate');
  await save();
  expect(entries['2026-12-08']?.values.happy).toBeNull();
});

test('a rating in whole steps: one button per number; pressing the chosen one again clears it', () => {
  render(<LogView />);
  const energy = within(card('Energy')).getByRole('group', { name: 'Energy' });
  const buttons = within(energy).getAllByRole('button');
  expect(buttons.map((b) => b.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  fireEvent.click(buttons[6]!);
  expect(buttons[6]!.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(buttons[6]!);
  expect(buttons.every((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true);
});

test('levels: the first is chosen on a new day, each has its hint, and a saved day shows its level', async () => {
  render(<LogView />);
  const anger = () => within(card('Anger')).getByRole('group', { name: 'Anger' });
  const pressed = () =>
    within(anger())
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true')
      .map((b) => b.textContent);
  expect(pressed()).toEqual(['None']);
  expect(within(anger()).getByRole('button', { name: 'High' }).title).toBe('Most of the day');
  fireEvent.click(within(anger()).getByRole('button', { name: 'Moderate' }));
  expect(pressed()).toEqual(['Moderate']);
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(pressed()).toEqual(['Low']);
});

test('the category counts and the This week lines follow the draft before it is saved', () => {
  render(<LogView />);
  const count = document.getElementById('count-body')!;
  expect(count.textContent).toBe('1 / 4 done'); // coffee's 0
  fireEvent.click(within(card('Gym')).getByRole('button'));
  expect(count.textContent).toBe('2 / 4 done');
  expect(within(card('Gym')).getByText('This week: 2 days · target 3 days · floor 2 days')).toBeTruthy();
  expect(card('Gym').querySelector('.meter')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Increase Sleep' }));
  fireEvent.click(screen.getByRole('button', { name: 'Increase Screen time' }));
  expect(count.classList.contains('full')).toBe(true);
  expect(count.textContent).toBe('4 / 4 done');
});

test('a save that fails says why, keeps the value, and Retry saves it', async () => {
  vi.spyOn(repo, 'saveDay').mockRejectedValueOnce(new Error("can't reach the tracker server"));
  render(<LogView />);
  const retry = button('Retry');
  expect(retry.hidden).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Increase Coffee' }));
  await save();
  expect(status()).toBe("Not saved: can't reach the tracker server");
  expect(retry.hidden).toBe(false);
  expect(box('Coffee').value).toBe('1');
  await settle(() => fireEvent.click(retry));
  expect(status()).toBe('✓ Saved for 8 Dec at 12:00');
  expect(retry.hidden).toBe(true);
  expect(entries['2026-12-08']?.values.coffee).toBe(1);
});

test('a value the server refuses is not saved, with its reason', async () => {
  render(<LogView />);
  fireEvent.change(box('Coffee'), { target: { value: '2.5' } });
  await save();
  expect(status()).toBe('Not saved: coffee must be a whole number');
  expect(button('Retry').hidden).toBe(false);
});

test('Delete this day asks first, then empties the day', async () => {
  render(<LogView />);
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Previous day' })));
  expect(box('Sleep').value).toBe('7');

  confirm.mockReturnValueOnce(false);
  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Delete this day' })));
  expect(box('Sleep').value).toBe('7');

  await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Delete this day' })));
  expect(confirm).toHaveBeenLastCalledWith('Delete everything logged for Monday, 7 December 2026?');
  expect(status()).toBe('Deleted');
  expect(box('Sleep').value).toBe('');
  expect(box('Coffee').value).toBe('0');
  expect(button('Delete this day').hidden).toBe(true);
  expect(await repo.getDays()).toEqual([]);
});

test("the reminder lists last week's days with blank required values, and opens them", async () => {
  render(<LogView />);
  const reminder = document.querySelector('.reminder') as HTMLElement;
  // Sleep is required: blank from the 1st to the 6th, newest first; today is not over yet, and the 7th has it.
  expect(
    within(reminder)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['Sun 6 Dec', 'Sat 5 Dec', 'Fri 4 Dec', 'Thu 3 Dec', 'Wed 2 Dec', 'Tue 1 Dec', 'See all']);
  await settle(() => fireEvent.click(within(reminder).getByRole('button', { name: 'Sun 6 Dec' })));
  expect(screen.getByText(longDate('2026-12-06'))).toBeTruthy();
  fireEvent.click(within(document.querySelector('.reminder') as HTMLElement).getByRole('button', { name: 'See all' }));
  expect(showView).toHaveBeenCalledWith('missing', undefined);

  act(() => setSkipped(['01', '02', '03', '04', '05', '06'].map((d) => ({ day: '2026-12-' + d, metric: 'sleep' }))));
  expect(document.querySelector('.reminder')).toBeNull();
});

test('the jump bar has a chip per category', () => {
  render(<LogView />);
  const nav = screen.getByRole('navigation', { name: 'Jump to a category' });
  expect(
    within(nav)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['Body', 'Mood']);
});
