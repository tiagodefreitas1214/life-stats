// The two dates of Stats as they are picked: by pressing days, by typing, from an event, and all of it in any order.
import { describe, expect, test } from 'vitest';
import { isDay, readDate } from '../parts/readDate';
import { addDays, daysInclusive } from '../util';
import {
  bandOf,
  daysPicked,
  pressed,
  pressedEvent,
  spanOf,
  startWith,
  typed,
  waitingFor,
  type TwoDates,
} from './twoDates';

const TODAY = '2026-12-27';
const START = '2024-02-10';
const OCTOBER = startWith({ from: '2026-10-03', to: '2026-10-20' });
const options = { today: TODAY, min: START, max: TODAY };
/** What a box makes of a text (DateField.tsx): a day of those it can hold, or the text as it was typed. */
const box = (at: TwoDates, side: 'from' | 'to', text: string): TwoDates => {
  const min = side === 'to' && isDay(at.from) ? at.from : START;
  return typed(at, side, text && (readDate(text, { ...options, min }).day ?? text), options);
};

describe('pressing days', () => {
  test('3 to 20 October, then 10 and 25 November: those days, never swapped', () => {
    const from = pressed(OCTOBER, '2026-11-10');
    expect([from.from, from.to, daysPicked(from)]).toEqual(['2026-11-10', '', 0]);
    const both = pressed(from, '2026-11-25');
    expect([both.from, both.to, daysPicked(both)]).toEqual(['2026-11-10', '2026-11-25', 16]);
    // And a third press begins again.
    expect(pressed(both, '2026-11-12')).toEqual({ from: '2026-11-12', to: '', next: 'to' });
  });

  test('a second press before the first is the new "From", and the same day twice is one day', () => {
    const at = pressed(pressed(OCTOBER, '2026-11-10'), '2026-11-02');
    expect(at).toEqual({ from: '2026-11-02', to: '', next: 'to' });
    expect(daysPicked(pressed(at, '2026-11-02'))).toBe(1);
  });

  test('the band goes up to the day pointed at while "To" is waited for, and never backwards', () => {
    const from = pressed(OCTOBER, '2026-11-10');
    expect(bandOf(OCTOBER, '2026-12-01')).toEqual({ from: '2026-10-03', to: '2026-10-20' });
    expect(bandOf(from, null)).toBeNull();
    expect(bandOf(from, '2026-11-14')).toEqual({ from: '2026-11-10', to: '2026-11-14' });
    expect(bandOf(from, '2026-11-01')).toBeNull();
  });
});

describe('typing', () => {
  test('a "From" after the "To" empties it; one before it keeps it', () => {
    const late = box(OCTOBER, 'from', '10 nov');
    expect([late.from, late.to]).toEqual(['2026-11-10', '']);
    expect(spanOf(box(late, 'to', '25/11'))).toEqual({ from: '2026-11-10', to: '2026-11-25' });
    const early = box(OCTOBER, 'from', '1/10');
    expect(spanOf(early)).toEqual({ from: '2026-10-01', to: '2026-10-20' });
    // It goes on from there: a press gives the "To".
    expect(spanOf(pressed(early, '2026-10-15'))).toEqual({ from: '2026-10-01', to: '2026-10-15' });
  });

  test('a "To" before the "From" stays in its box, and is one as soon as the "From" allows it', () => {
    const wrong = box(OCTOBER, 'to', '1 oct');
    expect([wrong.to, daysPicked(wrong)]).toEqual(['1 oct', 0]);
    expect(spanOf(box(wrong, 'from', '20 sep'))).toEqual({ from: '2026-09-20', to: '2026-10-01' });
    expect(box(wrong, 'from', '2 oct').to).toBe('1 oct');
  });

  test('what can’t be read stays, gives no days, and nothing else is lost', () => {
    const soon = box(OCTOBER, 'from', 'soon');
    expect(soon).toEqual({ from: 'soon', to: '2026-10-20', next: 'from' });
    expect(spanOf(pressed(soon, '2026-10-05'))).toEqual({ from: '2026-10-05', to: '2026-10-20' });
    const none = box(OCTOBER, 'from', '');
    expect([none.from, none.to, daysPicked(none)]).toEqual(['', '2026-10-20', 0]);
    expect(pressed(none, '2026-10-22')).toEqual({ from: '2026-10-22', to: '', next: 'to' });
  });

  test('a box reached by hand is the one the next press is for; "To" waits for a "From"', () => {
    expect(spanOf(pressed(waitingFor(OCTOBER, 'to'), '2026-10-11'))).toEqual({ from: '2026-10-03', to: '2026-10-11' });
    expect(waitingFor({ from: '', to: '', next: 'from' }, 'to').next).toBe('from');
    expect(box(OCTOBER, 'to', '').next).toBe('to');
  });
});

describe('from an event', () => {
  test('its day is the "From", and today the "To" until another is picked', () => {
    const moved = pressedEvent(OCTOBER, '2026-03-15', TODAY);
    expect(spanOf(moved)).toEqual({ from: '2026-03-15', to: TODAY });
    expect(spanOf(pressed(moved, '2026-04-30'))).toEqual({ from: '2026-03-15', to: '2026-04-30' });
    // A later event ends it; an earlier one begins it again.
    expect(spanOf(pressedEvent(moved, '2026-11-26', TODAY))).toEqual({ from: '2026-03-15', to: '2026-11-26' });
    expect(spanOf(pressedEvent(moved, '2025-05-01', TODAY))).toEqual({ from: '2025-05-01', to: TODAY });
  });
});

test('pressed, typed and from events in any order: two days in order, or none', () => {
  // The same numbers every time (mulberry32).
  let seed = 20261227;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
  const span = daysInclusive(START, TODAY);
  const day = () => addDays(START, Math.floor(random() * span));
  const words = (d: string) => (random() < 0.1 ? 'soon' : random() < 0.1 ? '' : d.split('-').reverse().join('/'));
  let at = OCTOBER;
  for (let i = 0; i < 4000; i++) {
    const d = day();
    const before = at;
    const what = Math.floor(random() * 5);
    if (what === 0) at = pressed(at, d);
    else if (what === 1) at = box(at, 'from', words(d));
    else if (what === 2) at = box(at, 'to', words(d));
    else if (what === 3) at = pressedEvent(at, d, TODAY);
    else at = waitingFor(at, random() < 0.5 ? 'from' : 'to');

    const { from, to } = at;
    if (isDay(from) && isDay(to)) {
      expect(from <= to, JSON.stringify([before, at])).toBe(true);
      expect(daysPicked(at)).toBe(daysInclusive(from, to));
    } else expect(daysPicked(at)).toBe(0);
    if (at.next === 'to') expect(isDay(from)).toBe(true);
    // A press is always one of the two, and what was pressed is never moved to the other side of what stays.
    if (what === 0) expect([from, to]).toContain(d);
    // A "From" never becomes the "To" of another one: that was the swap. (An event gives today as the "To".)
    if (what !== 3 && isDay(before.from) && before.from !== before.to)
      expect(to === before.from && from !== before.from).toBe(false);
  }
});
