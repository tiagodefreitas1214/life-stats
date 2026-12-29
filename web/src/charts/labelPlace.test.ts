// The label of a card: beside what the mouse is on, never over it, never out of the card.
import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { placeLabel, type Spot } from './labelPlace';

const CARD = { width: 330, height: 400 };
const LABEL = { width: 150, height: 80 };
const mark = (left: number, top: number, width = 10, height = 40): Spot => ({ left, top, width, height });
const covers = (at: { left: number; top: number }, m: Spot, size = LABEL) =>
  at.left < m.left + m.width &&
  at.left + size.width > m.left &&
  at.top < m.top + m.height &&
  at.top + size.height > m.top;

test('to the right of it, and to the left where there is no room', () => {
  expect(placeLabel([mark(60, 300)], LABEL, CARD)).toEqual({ left: 82, top: 300 });
  expect(placeLabel([mark(260, 300)], LABEL, CARD)).toEqual({ left: 98, top: 300 });
});

test('over it on a card too narrow for either side', () => {
  const at = placeLabel([mark(70, 300)], { width: 140, height: 80 }, { width: 160, height: 400 });
  expect(at.top + 80).toBeLessThanOrEqual(300);
  expect(at.left).toBeGreaterThanOrEqual(0);
});

test('a place on a line has no size of its own, and is not covered either', () => {
  const at = placeLabel([mark(264, 266, 1, 0)], { width: 176, height: 90 }, { width: 363, height: 286 });
  expect(at.left + 176).toBeLessThanOrEqual(264 - 5);
});

test('on a month by day it is clear of the mouse too, which can be half a day from the dot', () => {
  const [dot, half] = [mark(322, 180, 12, 12), 16.6];
  expect(placeLabel([dot], LABEL, { width: 1026, height: 300 }).left).toBeGreaterThan(328 + half);
});

test('a card has it inside, clear of the day in both of its charts', () => {
  const { next } = seeded(5);
  for (let i = 0; i < 2000; i++) {
    const card = { width: 150 + next() * 250, height: 280 + next() * 200 };
    // As wide as its words, up to the card (styles/stats-cards.css).
    const label = { width: Math.min(90 + next() * 60, card.width - 12), height: 50 + next() * 60 };
    const x = 14 + next() * (card.width - 40);
    const low = mark(x, card.height - 90 + next() * 40, 4 + next() * 18, 10 + next() * 30);
    const marks = next() < 0.5 ? [low] : [low, mark(x + 4, card.height - 220 + next() * 50, 8, 8)];
    const at = placeLabel(marks, label, card);
    expect(at.left).toBeGreaterThanOrEqual(0);
    expect(at.top).toBeGreaterThanOrEqual(0);
    expect(at.left + label.width).toBeLessThanOrEqual(card.width);
    expect(at.top + label.height).toBeLessThanOrEqual(card.height);
    expect(marks.some((m) => covers(at, m, label))).toBe(false);
  }
});
