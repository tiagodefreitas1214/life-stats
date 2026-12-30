// When a reached goal is celebrated (docs/specs/design/goals.md, "A reached goal"): at once, or 400 ms after the last "+1"; never
// over something else, after an Undo, nor twice. On a made-up screen, with no page and no goals.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { CELEBRATION } from '../../goals/numbers';
import { celebrations, type Celebrations } from './celebrate';

let party: Celebrations;
let reached: Set<string>;
let busy: boolean;
/** The goal's own sheet, while it is open, and how it closes. */
let sheet: string | null;
let room: () => Promise<void>;

beforeEach(() => {
  vi.useFakeTimers();
  reached = new Set(['books', 'run']);
  busy = false;
  sheet = null;
  room = () => Promise.resolve();
  party = celebrations({
    isReached: (id) => reached.has(id),
    isBusy: () => busy,
    makeRoom: async (id) => {
      if (sheet !== id) return;
      await room();
      sheet = null;
    },
  });
});
afterEach(() => vi.useRealTimers());

const later = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const now = async () => {
  await later(0);
  return party.get();
};

test('an entry, a tick or “I did it” opens it at once', async () => {
  party.reached('run', { byTap: false });
  expect(await now()).toBe('run');
});

test('after “+1” it waits until the presses stop, and each one starts the wait again', async () => {
  party.reached('books', { byTap: true });
  for (let i = 0; i < 5; i++) {
    await later(CELEBRATION.afterTap - 1);
    expect(party.get()).toBeNull();
    party.tapped();
  }
  await later(CELEBRATION.afterTap - 1);
  expect(party.get()).toBeNull();
  await later(1);
  expect(party.get()).toBe('books');
});

test('a press that reaches nothing starts nothing', async () => {
  party.tapped();
  await later(1000);
  expect(party.get()).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

test('an Undo in that time, and there is none; nor of a goal that isn’t reached any more', async () => {
  party.reached('books', { byTap: true });
  await later(100);
  party.calm('books');
  await later(1000);
  expect(party.get()).toBeNull();

  party.reached('run', { byTap: true });
  reached.delete('run');
  await later(1000);
  expect(party.get()).toBeNull();
});

test('one undone and reached again, by the next press, is celebrated', async () => {
  party.reached('books', { byTap: true });
  party.calm('books');
  party.reached('books', { byTap: true });
  await later(CELEBRATION.afterTap);
  expect(party.get()).toBe('books');
});

test('with something else open it waits until that closes, however long', async () => {
  busy = true;
  party.reached('books', { byTap: true });
  await later(60_000);
  party.look();
  expect(await now()).toBeNull();
  busy = false;
  party.look();
  expect(await now()).toBe('books');
});

test('the goal’s own sheet closes first, and it opens once that is gone', async () => {
  sheet = 'books';
  let gone = () => {};
  room = () => new Promise((resolve) => (gone = resolve));
  party.reached('books', { byTap: false });
  expect(await now()).toBeNull();
  // What closes meanwhile asks again, and it is opened once.
  party.look();
  gone();
  expect(await now()).toBe('books');
  expect(sheet).toBeNull();
});

test('something that opens while that sheet closes comes first', async () => {
  sheet = 'books';
  room = async () => {
    busy = true;
  };
  party.reached('books', { byTap: false });
  expect(await now()).toBeNull();
  busy = false;
  party.look();
  expect(await now()).toBe('books');
});

test('two at once come one after the other, and the same goal only once while the page is open', async () => {
  const seen: (string | null)[] = [];
  party.subscribe(() => seen.push(party.get()));
  party.reached('run', { byTap: false });
  party.reached('books', { byTap: false });
  party.reached('books', { byTap: false });
  expect(await now()).toBe('run');
  party.close();
  expect(await now()).toBe('books');
  party.close();
  party.reached('run', { byTap: false });
  party.reached('books', { byTap: true });
  await later(1000);
  expect(seen).toEqual(['run', null, 'books', null]);
});
