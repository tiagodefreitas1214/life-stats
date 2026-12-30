// @vitest-environment jsdom
// The app's own questions as a person meets them: which button has the focus, every way out, two ways to go on, a second
// question while one is open, and what waits behind it: the browser's Back and what comes by itself, as a new day.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { ask, askWhich, type Question } from './ask';
import { isAsking, onceAnswered, stayedUnder } from './over';
import { Popup } from './Popup';
import { Questions, QuestionSheet } from './QuestionSheet';
import { Sheet } from './Sheet';

const DISCARD: Question = {
  title: 'Discard your changes?',
  text: 'Your changes to Coffee aren’t saved.',
  names: ['Coffee'],
  action: 'Discard',
  safe: 'Keep editing',
};
const open = () => screen.queryByRole('alertdialog');
const button = (name: string) => screen.getByRole('button', { name });
/** Ask on the page, and what the answer was: null until there is one. */
async function asked(question = DISCARD) {
  const result: { answer: boolean | null } = { answer: null };
  await act(async () => void ask(question).then((yes) => (result.answer = yes)));
  return result;
}
const waits = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)));

beforeEach(() => {
  history.replaceState({ log: 'here' }, '', '#today');
  render(
    <StrictMode>
      <Questions />
    </StrictMode>,
  );
});

test('it says what will happen, with the user’s names marked, and the safe button has the focus', async () => {
  await asked();
  const question = screen.getByRole('alertdialog', { name: 'Discard your changes?' });
  expect(question.getAttribute('aria-describedby')).toBe(question.querySelector('.sheet-body')!.id);
  expect(question.querySelector('[data-user-text]')!.textContent).toBe('Coffee');
  expect(document.activeElement).toBe(button('Keep editing'));
  expect(question.className).toContain('sheet');
});

test.each([
  ['its safe button', () => fireEvent.click(button('Keep editing')), false],
  ['the cross', () => fireEvent.click(button('Close')), false],
  ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' }), false],
  ['a phone’s Back', () => open()!.dispatchEvent(new Event('cancel', { cancelable: true })), false],
  ['the button that does it', () => fireEvent.click(button('Discard')), true],
])('%s closes it with its answer', async (_, press, answer) => {
  const result = await asked();
  await act(async () => void press());
  expect(result.answer).toBe(answer);
  expect(open()).toBeNull();
  expect(isAsking()).toBe(false);
});

test.each([
  ['the first way, which has the focus', () => fireEvent.click(document.activeElement!), 0],
  ['the second way', () => fireEvent.click(button('Remove it')), 1],
  ['the cross', () => fireEvent.click(button('Close')), null],
  ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' }), null],
])('of two ways to go on, %s is its own answer', async (_, press, answer) => {
  const answered = vi.fn();
  const question = {
    title: 'Keep its event?',
    text: 'It is on the Timeline.',
    ways: ['Keep it', 'Remove it'],
  } as const;
  await act(async () => void askWhich(question).then(answered));
  expect(document.activeElement).toBe(button('Keep it'));
  await act(async () => void press());
  expect(answered.mock.calls).toEqual([[answer]]);
  expect(open()).toBeNull();
});

test('a press beside it does nothing, nor does the second press of a double one that opened it', async () => {
  const result = await asked();
  fireEvent.pointerDown(open()!, { clientX: -5, clientY: -5 });
  fireEvent.click(open()!, { clientX: -5, clientY: -5 });
  fireEvent.click(button('Discard'), { detail: 2 });
  await waits();
  expect(result.answer).toBeNull();
  expect(open()).not.toBeNull();
});

test('one at a time: another one asked meanwhile gets a no and isn’t drawn', async () => {
  const first = await asked();
  const second = await asked({ ...DISCARD, title: 'Delete this day?' });
  expect(second.answer).toBe(false);
  expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
  expect(open()!.textContent).toContain('Discard your changes?');
  await act(async () => fireEvent.click(button('Discard')));
  expect(first.answer).toBe(true);
  // And the next one is asked as if nothing had happened.
  expect((await asked()).answer).toBeNull();
});

test('the browser’s Back is its Escape: the page keeps its address and its place', async () => {
  const result = await asked();
  history.replaceState(null, '', '#stats'); // where Back went
  await act(async () => expect(stayedUnder()).toBe(true));
  expect(result.answer).toBe(false);
  expect(open()).toBeNull();
  expect([location.hash, history.state]).toEqual(['#today', { log: 'here' }]);
  // With nothing open it goes where it says.
  expect(stayedUnder()).toBe(false);
});

test('what comes by itself waits for the answer, and for what the answer started', async () => {
  const order: string[] = [];
  await act(async () => void ask(DISCARD).then(() => order.push('answered')));
  onceAnswered(() => order.push('a new day'));
  await waits();
  expect(order).toEqual([]);
  await act(async () => fireEvent.click(button('Discard')));
  await waits();
  expect(order).toEqual(['answered', 'a new day']);
  onceAnswered(() => order.push('at once'));
  expect(order.at(-1)).toBe('at once');
});

test('a question of its own holds the page too; while it does what was asked, nothing closes it', async () => {
  const close = vi.fn();
  const own = (busy: boolean) => (
    <QuestionSheet title="Start your own log?" onSafe={close} busy={busy} action={<button>Start</button>}>
      The demo goes.
    </QuestionSheet>
  );
  const { rerender, unmount } = render(own(false));
  expect(isAsking()).toBe(true);
  expect((await asked()).answer).toBe(false);
  await act(async () => void stayedUnder());
  expect(close).toHaveBeenCalledTimes(1);
  rerender(own(true));
  fireEvent.keyDown(open()!, { key: 'Escape' });
  await act(async () => void stayedUnder());
  expect(close).toHaveBeenCalledTimes(1);
  unmount();
  expect(isAsking()).toBe(false);
});

test('over a sheet: Back answers the question, then closes the sheet; a sheet alone doesn’t hold a new day', async () => {
  const closed = vi.fn();
  function Page() {
    const [shown, setShown] = useState(true);
    const close = () => {
      closed();
      setShown(false);
    };
    return shown ? (
      <Sheet title="Pause" onClose={close}>
        Until when?
      </Sheet>
    ) : null;
  }
  render(<Page />);
  const job = vi.fn();
  onceAnswered(job);
  expect(job).toHaveBeenCalledTimes(1);
  const result = await asked();
  await act(async () => void stayedUnder());
  expect([result.answer, closed.mock.calls.length]).toEqual([false, 0]);
  await act(async () => void stayedUnder());
  expect(closed).toHaveBeenCalledTimes(1);
  expect(stayedUnder()).toBe(false);
});

test('a sheet that is a step of its own is left by Back; what stands over it, or its second page, closes first', async () => {
  const [closed, wentBack, picked] = [vi.fn(), vi.fn(), vi.fn()];
  const opener = { current: null };
  const page = (second: boolean, calendar: boolean) => (
    <Sheet title="Save up" onClose={closed} onBack={second ? wentBack : undefined} step>
      {calendar ? (
        <Popup opener={opener} label="Pick a day" onClose={picked}>
          Days
        </Popup>
      ) : null}
    </Sheet>
  );
  const { rerender } = render(page(false, false));
  expect(stayedUnder()).toBe(false);
  rerender(page(false, true));
  await act(async () => expect(stayedUnder()).toBe(true));
  expect([picked.mock.calls.length, closed.mock.calls.length]).toEqual([1, 0]);
  rerender(page(true, false));
  await act(async () => expect(stayedUnder()).toBe(true));
  expect([wentBack.mock.calls.length, closed.mock.calls.length]).toEqual([1, 0]);
  rerender(page(false, false));
  const result = await asked();
  await act(async () => expect(stayedUnder()).toBe(true));
  expect(result.answer).toBe(false);
  expect(stayedUnder()).toBe(false);
  expect(closed).not.toHaveBeenCalled();
});

test('Escape empties a search first, and closes an open list, before it closes the sheet', () => {
  const close = vi.fn();
  render(
    <Sheet title="Icon" onClose={close}>
      <input type="search" defaultValue="moon" aria-label="Search icons" />
    </Sheet>,
  );
  const search = screen.getByRole<HTMLInputElement>('searchbox');
  // Left to the browser, which empties it.
  expect(fireEvent.keyDown(search, { key: 'Escape' })).toBe(true);
  expect(close).not.toHaveBeenCalled();
  search.value = '';
  expect(fireEvent.keyDown(search, { key: 'Escape' })).toBe(false);
  expect(close).toHaveBeenCalledTimes(1);
});

test('closed by the browser alone, it answers the safe way and never stays half open', async () => {
  const result = await asked();
  const node = open() as HTMLDialogElement;
  node.showModal = vi.fn(() => node.setAttribute('open', ''));
  node.removeAttribute('open');
  await act(async () => void fireEvent(node, new Event('close')));
  expect(result.answer).toBe(false);
  expect(open()).toBeNull();
});
