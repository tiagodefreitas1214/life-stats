// @vitest-environment jsdom
// Reading a chart one place at a time: the mouse points and a press holds, a finger drags and leaves it, the arrow keys
// walk, Enter opens, Escape and a press outside let go. jsdom has no layout, so a place is 10 px wide here.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { Reading } from './Reading';

const onOpen = vi.fn();
const inLabel = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  render(
    <>
      <Reading
        name="Sleep"
        count={5}
        at={(_, x) => (x < 0 ? null : Math.min(4, Math.floor(x / 10)))}
        labelTop={0}
        spoken={(i) => 'day ' + (i + 1)}
        label={(i) => (
          <button type="button" onClick={inLabel}>
            {'open ' + (i + 1)}
          </button>
        )}
        onOpen={onOpen}
      >
        {(i) => <output>{i === null ? 'none' : i + 1}</output>}
      </Reading>
      <button type="button">outside</button>
    </>,
  );
});

const chart = () => screen.getByRole('slider');
/** The place read, and whether a press or a key holds it. */
const read = () => document.querySelector('output')!.textContent;
const held = () => !!document.querySelector('.reading-label.is-held');
const at = (x: number, pointerType = 'mouse') => ({ clientX: x, clientY: 5, pointerType });

test('the mouse reads the place under it, and nothing once it leaves', () => {
  expect(read()).toBe('none');
  expect(document.querySelector('.reading-label')).toBeNull();
  fireEvent.pointerMove(chart(), at(12));
  expect([read(), held()]).toEqual(['2', false]);
  fireEvent.pointerMove(chart(), at(999)); // always the nearest, never none
  expect(read()).toBe('5');
  fireEvent.pointerLeave(chart().parentElement!, at(999));
  expect(read()).toBe('none');
});

test('a press holds it, so the label can be reached; the same place again, or one outside, lets it go', () => {
  fireEvent.pointerDown(chart(), at(22));
  expect([read(), held()]).toEqual(['3', true]);
  fireEvent.pointerMove(chart(), at(42));
  fireEvent.pointerLeave(chart().parentElement!, at(42));
  expect(read()).toBe('3');
  // The label's own button is pressed, not the chart behind it.
  const open = screen.getByRole('button', { name: 'open 3' });
  fireEvent.pointerDown(open, at(2));
  fireEvent.click(open);
  expect(inLabel).toHaveBeenCalledOnce();
  expect(read()).toBe('3');
  fireEvent.pointerDown(chart(), at(2));
  expect(read()).toBe('1');
  fireEvent.pointerDown(chart(), at(2));
  expect(read()).toBe('none');
  fireEvent.pointerDown(chart(), at(2));
  act(() => void fireEvent.pointerDown(screen.getByRole('button', { name: 'outside' })));
  expect(read()).toBe('none');
});

test('a finger drags from place to place, and the last one stays after it is lifted', () => {
  fireEvent.pointerDown(chart(), at(2, 'touch'));
  fireEvent.pointerMove(chart(), at(12, 'touch'));
  fireEvent.pointerMove(chart(), at(32, 'touch'));
  expect(read()).toBe('4');
  fireEvent.pointerUp(chart(), at(32, 'touch'));
  fireEvent.pointerLeave(chart().parentElement!, at(32, 'touch'));
  expect([read(), held()]).toEqual(['4', true]);
  // The page scrolled instead: the browser takes the finger away.
  fireEvent.pointerCancel(chart(), at(32, 'touch'));
  expect(read()).toBe('none');
});

test('the arrow keys walk, by a day or a week, and stop at the ends; it is a slider for a screen reader', () => {
  const now = () => [chart().getAttribute('aria-valuenow'), chart().getAttribute('aria-valuetext')];
  // Before anything is read it stands at the last place, the newest.
  expect(now()).toEqual(['5', 'day 5']);
  const press = (key: string) => {
    fireEvent.keyDown(chart(), { key });
    return read();
  };
  expect(press('ArrowLeft')).toBe('5'); // the first key only shows where it is
  expect(press('ArrowLeft')).toBe('4');
  expect(now()).toEqual(['4', 'day 4']);
  expect(press('ArrowRight')).toBe('5');
  expect(press('ArrowRight')).toBe('5');
  expect(press('PageDown')).toBe('1');
  expect(press('End')).toBe('5');
  expect(press('Home')).toBe('1');
  expect(press('x')).toBe('1');
  fireEvent.keyDown(chart(), { key: 'Enter' });
  expect(onOpen).toHaveBeenCalledWith(0);
  expect(press('Escape')).toBe('none');
  // Nothing is read, so there is nothing to open, and Escape is for whatever is around the chart.
  fireEvent.keyDown(chart(), { key: 'Enter' });
  expect(onOpen).toHaveBeenCalledOnce();
});

test('a drawing with buttons of its own is beside the slider, never in it; a press there is the button’s', () => {
  cleanup();
  const press = vi.fn();
  render(
    <Reading name="Year" count={5} at={(_, x) => Math.floor(x / 10)} spoken={String} label={String} under>
      {(i) => (
        <div>
          <button type="button" onClick={press}>
            March
          </button>
          <output>{i === null ? 'none' : i + 1}</output>
        </div>
      )}
    </Reading>,
  );
  const [march, days] = [screen.getByRole('button', { name: 'March' }), document.querySelector('output')!];
  expect(chart().childElementCount).toBe(0);
  fireEvent.pointerMove(march, at(12));
  fireEvent.pointerDown(march, at(12));
  expect(read()).toBe('none');
  fireEvent.click(march);
  expect(press).toHaveBeenCalledOnce();
  // Its days are read as in any other, and the keys go on from the one that was pressed.
  fireEvent.pointerDown(days, at(12));
  fireEvent.mouseDown(days);
  expect([read(), held(), document.activeElement]).toEqual(['2', true, chart()]);
  fireEvent.keyDown(chart(), { key: 'ArrowRight' });
  expect(read()).toBe('3');
});

test('it lets go when the focus leaves the chart, but not for its own label', () => {
  chart().focus();
  fireEvent.keyDown(chart(), { key: 'Home' });
  const open = screen.getByRole('button', { name: 'open 1' });
  act(() => open.focus());
  expect(read()).toBe('1');
  act(() => screen.getByRole('button', { name: 'outside' }).focus());
  expect(read()).toBe('none');
});
