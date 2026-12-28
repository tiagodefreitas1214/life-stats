// @vitest-environment jsdom
// Whose a press is where what was pressed moves away under a pointer that stays still. The boxes of the page are stood in
// for; the same with the browser's own mouse, on a card that widens: e2e/motion.spec.ts.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { drawMoving } from './motion';
import { keepPresses } from './press';

const SIZE = { width: 80, height: 44 };
/** Where each button is, by its id. */
let at: Record<string, [number, number]>;
let pressed: string[];
let over: () => void;
let stop: () => void;
let gone: AbortController;

beforeEach(() => {
  pressed = [];
  at = { all: [100, 100], other: [300, 100] };
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const [x, y] = at[this.id] ?? at[this.querySelector('button')?.id ?? ''] ?? [0, 0];
    return new DOMRect(x, y, this.isConnected ? SIZE.width : 0, SIZE.height);
  });
  Element.prototype.animate = () => {
    const animation = { finished: new Promise(() => {}) } as unknown as Animation;
    over = () => animation.onfinish?.(null as never);
    animation.cancel = () => animation.oncancel?.(null as never);
    return animation;
  };
  document.body.innerHTML =
    '<div data-moves="card"><button id="all"><b>All 9</b></button></div><button id="other">Chart it</button><p>Words</p>';
  gone = new AbortController();
  const { signal } = gone;
  document.addEventListener('click', (e) => pressed.push((e.target as Element).closest('button')?.id ?? 'page'), {
    signal,
  });
  stop = keepPresses();
});
afterEach(() => {
  stop();
  gone.abort();
  document.body.innerHTML = '';
  delete (Element.prototype as Partial<Element>).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const byId = (id: string) => document.getElementById(id)!;
const words = () => document.querySelector('p')!;
const mouse = (type: string, target: Element, [clientX, clientY]: [number, number], detail = 1) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, detail }));
const HERE: [number, number] = [140, 120];
/** Down on one thing and up over another, with the pointer in the same place. */
const press = (down: Element, up = down, place = HERE) => {
  mouse('pointerdown', down, place);
  return () => mouse('click', up, place);
};

test('what the pointer went down on gets the press though it moved away, and has the focus', () => {
  const up = press(byId('all').querySelector('b')!, byId('other'));
  at.all = [100, 400];
  up();
  expect(pressed).toEqual(['all']);
  expect(document.activeElement).toBe(byId('all'));
});

test('nothing else changes: it didn’t move, it moved a little, it has gone, it is hidden, or a key pressed it', () => {
  press(byId('all'))();
  press(byId('all'), words())(); // covered, not moved: what is under the pointer
  const up = press(byId('all'));
  at.all = [104, 100];
  up();
  expect(pressed.splice(0)).toEqual(['all', 'page', 'all']);

  const late = press(byId('all'), byId('other'));
  at.all = [500, 500];
  byId('all').setAttribute('inert', '');
  late();
  byId('all').removeAttribute('inert');
  at.all = [100, 100];
  const later = press(byId('all'), byId('other'));
  byId('all').remove();
  later();
  mouse('click', byId('other'), [0, 0], 0);
  expect(pressed).toEqual(['other', 'other', 'other']);
});

test('a pointer that left the button by itself takes its press with it', () => {
  mouse('pointerdown', byId('all'), HERE);
  at.all = [100, 400];
  mouse('click', words(), [140, 160]); // past the edge it had
  expect(pressed).toEqual(['page']);
});

test('a second press in the same place, while what the first one set off still moves, is of the same button; after it, of what is there', () => {
  const widen = (to: [number, number]) => drawMoving(() => void (at.all = to));
  press(byId('all'))();
  widen([20, 500]);
  press(byId('other'))(); // it slid in there
  expect(pressed.splice(0)).toEqual(['all', 'all']);
  press(byId('other'))(); // a third one too
  expect(pressed.splice(0)).toEqual(['all']);
  press(byId('other'), byId('other'), [340, 120])(); // in another place
  expect(pressed.splice(0)).toEqual(['other']);

  at.all = [100, 100];
  press(byId('all'))();
  widen([20, 500]);
  over();
  press(byId('other'))();
  expect(pressed).toEqual(['all', 'other']);
});
