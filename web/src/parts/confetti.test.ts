// The confetti: 70 pieces of every shape and colour, that fly to both sides and up, and never further than there is room for.
import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { burst, CONFETTI, reachOf, SHAPES, TINTS } from './confetti';

const count = <T>(all: readonly T[], one: T) => all.filter((x) => x === one).length;

test('as many of each shape and of each colour, to both sides and most of them up', () => {
  const pieces = burst(seeded(70).next, reachOf({ width: 390, height: 844 }));
  expect(pieces).toHaveLength(CONFETTI.pieces);
  for (const shape of SHAPES)
    expect(Math.abs(count(pieces.map((p) => p.shape), shape) - 70 / 3)).toBeLessThan(1); // prettier-ignore
  for (const tint of TINTS) expect(count(pieces.map((p) => p.tint), tint)).toBe(14); // prettier-ignore
  // Every shape is in every colour.
  expect(new Set(pieces.map((p) => p.shape + p.tint)).size).toBe(SHAPES.length * TINTS.length);
  const left = pieces.filter((p) => p.x < 0).length;
  expect(left).toBeGreaterThan(20);
  expect(left).toBeLessThan(50);
  expect(pieces.filter((p) => p.y < 0).length).toBeGreaterThan(50);
});

test('they stay in the window, and in a wide one near what they burst from', () => {
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [1280, 900],
    [3840, 2160],
  ] as const) {
    // prettier-ignore
    const reach = reachOf({ width, height });
    expect(reach.side).toBeLessThan(width / 2);
    expect(reach.over).toBeLessThan(height / 2);
    expect(Math.max(reach.side, reach.over)).toBeLessThanOrEqual(420);
    for (const p of burst(seeded(width).next, reach)) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(Math.ceil(reach.side));
      expect(p.y).toBeGreaterThanOrEqual(-Math.ceil(reach.over));
      expect(p.y).toBeLessThanOrEqual(reach.under);
    }
  }
});
