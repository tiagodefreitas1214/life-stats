// @vitest-environment jsdom
// The page's own movements, with the browser's animations and the boxes of the page stood in for: what moves from where,
// what stays, and that nothing does with "reduce motion" on. What a press does in the middle of one, in the real page:
// e2e/motion.spec.ts.
import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { comeIn, drawMoving, holdUntilDrawn, isStill, lightUp, settle, useSlide } from './motion';

interface Played {
  el: Element;
  frames: Keyframe[];
  over: () => void;
  cancelled: boolean;
}
let played: Played[] = [];
let reduced = false;

/** The boxes: a list of rows 50 px high from the top, a card around them, 300 px wide. */
const ROW = 50;
function box(this: Element): DOMRect {
  const rows = [...document.querySelectorAll('[data-moves]:not(.surface)')];
  const card = this.matches('.surface');
  const own = this.classList.contains('moving-away') ? 0 : rows.indexOf(this) * ROW;
  const held = parseFloat((this as HTMLElement).style.translate?.split(' ')[1] ?? '') || 0;
  const [top, height] = card ? [0, this.querySelectorAll('[data-moves]').length * ROW] : [own + held, ROW];
  const width = this.classList.contains('is-wide') ? 600 : 300;
  return { top, height, left: 0, width, right: width, bottom: top + height, x: 0, y: top, toJSON: () => '' };
}

beforeEach(() => {
  played = [];
  reduced = false;
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(box);
  Element.prototype.animate = function (frames) {
    let end: (how: 'over' | 'cut') => void = () => {};
    const finished = new Promise<Animation>((over, cut) => {
      end = (how) => (how === 'over' ? over(animation) : cut(new Error('cut')));
    });
    finished.catch(() => {});
    const one: Played = {
      el: this,
      frames: frames as Keyframe[],
      cancelled: false,
      over: () => {
        animation.onfinish?.(null as never);
        end('over');
      },
    };
    const animation = {
      id: '',
      finished,
      cancel: () => {
        one.cancelled = true;
        animation.oncancel?.(null as never);
        end('cut');
      },
    } as unknown as Animation;
    played.push(one);
    return animation;
  };
  Element.prototype.getAnimations = () => [];
});
afterEach(() => {
  delete (Element.prototype as Partial<Element>).animate;
  delete (Element.prototype as Partial<Element>).getAnimations;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const List = ({ rows }: { rows: string[] }) => (
  <ul className="surface" data-moves="card">
    {rows.map((r) => (
      <li key={r} id={'row-' + r} data-moves={r}>
        {r} <button type="button">Open {r}</button>
      </li>
    ))}
  </ul>
);
const rowOf = (name: string) => document.getElementById('row-' + name)!;
/** A page with a list of these rows, and how to draw it with others. */
function listOf(first: string[]) {
  const { rerender } = render(<List rows={first} />);
  return (rows: string[]) => drawMoving(() => rerender(<List rows={rows} />));
}
/** What moved: each row, and where it comes from. */
const moves = () =>
  played.filter((p) => p.el.id && p.frames[0]!.translate).map((p) => [p.el.id, p.frames[0]!.translate]);

test('two rows that change places come from where each was, and what didn’t move stays', () => {
  const change = listOf(['a', 'b', 'c']);
  change(['b', 'a', 'c']);
  expect(moves()).toEqual([
    ['row-b', '0px 50px'],
    ['row-a', '0px -50px'],
  ]);
});

test('a row that goes leaves a picture that says nothing and takes no press; the others go up, and so does the card', async () => {
  const change = listOf(['a', 'b', 'c']);
  change(['a', 'c']);
  expect(moves()).toEqual([['row-c', '0px 50px']]);
  const picture = document.querySelector<HTMLElement>('.moving-away')!;
  expect(picture.textContent).toContain('b');
  expect([picture.inert, picture.ariaHidden, picture.id, picture.dataset.moves]).toEqual([true, 'true', '', undefined]);
  const face = document.querySelector('.moving-face')!;
  expect(played.find((p) => p.el === face)!.frames[0]).toEqual({ scale: '1 1.5' }); // from the three rows it had
  await act(async () => played.forEach((p) => p.over()));
  expect(document.querySelector('.moving-away, .moving-face')).toBeNull();
});

test('a row that comes back fades in where it stays, and the ones after it make room', () => {
  const change = listOf(['a', 'c']);
  change(['a', 'b', 'c']);
  expect(moves()).toEqual([['row-c', '0px -50px']]);
  expect(played.find((p) => p.el === rowOf('b'))!.frames).toEqual([{ opacity: 0 }, {}]);
});

test('a change made while something still moves takes over from it', () => {
  const change = listOf(['a', 'b']);
  change(['b', 'a']);
  const first = [...played];
  change(['a', 'b']);
  expect(first.every((p) => p.cancelled)).toBe(true);
  expect(played.length).toBeGreaterThan(first.length);
});

test('a row dropped settles from where it was held; with nothing drawn, it goes back', async () => {
  const change = listOf(['a', 'b', 'c']);
  const drop = (name: string, by: number) => {
    const el = rowOf(name);
    el.style.translate = `0 ${by}px`;
    holdUntilDrawn(el, () => (el.style.translate = ''));
  };
  drop('a', 80);
  change(['b', 'a', 'c']);
  expect(moves()).toEqual([
    ['row-b', '0px 50px'],
    ['row-a', '0px 30px'], // held at 80, its place is 50
  ]);
  expect(rowOf('a').className).toBe('is-settling');
  await act(async () => played.forEach((p) => p.over()));
  expect(rowOf('a').className).toBe('');

  played = [];
  drop('c', -20);
  settle();
  expect(moves()).toEqual([['row-c', '0px -20px']]);
  settle(); // nothing held: nothing to do
  expect(played).toHaveLength(1);
});

test('a card that widens grows from its size, what it holds fades in, and it is drawn once', () => {
  const Card = ({ wide }: { wide: boolean }) => (
    <div id="card" className={wide ? 'is-wide' : ''} data-moves="one" data-grows=".back">
      <div className="back">
        <p>Records</p>
      </div>
    </div>
  );
  const { rerender } = render(<Card wide={false} />);
  drawMoving(() => rerender(<Card wide />), 300);
  const [grown, inside] = played;
  expect(grown!.frames[0]).toMatchObject({ scale: '0.5 1', transformOrigin: '0 0' });
  expect(inside!.el.textContent).toBe('Records');
});

test('a page further in comes from the right, and the one before it from the left; the first one is only drawn', () => {
  function Pages({ page }: { page: number }) {
    const el = useRef<HTMLDivElement>(null);
    useSlide(el, page);
    return (
      <div ref={el} key={page}>
        {page}
      </div>
    );
  }
  const { rerender } = render(<Pages page={0} />);
  expect(played).toHaveLength(0);
  rerender(<Pages page={1} />);
  rerender(<Pages page={0} />);
  expect(played.map((p) => p.frames[0]!.translate)).toEqual(['24px 0', '-24px 0']);
});

test('with “reduce motion” on, or in a browser without animations, a change is only drawn', () => {
  const change = listOf(['a', 'b']);
  reduced = true;
  expect(isStill()).toBe(true);
  const el = rowOf('a');
  el.style.translate = '0 20px';
  holdUntilDrawn(el, () => (el.style.translate = ''));
  change(['b']);
  comeIn(document.body, 'below');
  lightUp(document.body, document.body);
  expect(played).toHaveLength(0);
  expect(document.querySelector('.moving-away')).toBeNull();
  expect(el.style.translate).toBe(''); // let go all the same
  reduced = false;
  delete (Element.prototype as Partial<Element>).animate;
  expect(isStill()).toBe(true);
});
