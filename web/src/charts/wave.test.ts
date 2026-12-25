// The surface of the water: from side to side, never out of its cell, and seen even when it is empty or full.
import { expect, test } from 'vitest';
import { seeded } from '../demo/random';
import { WAVE, wavePath } from './wave';

const numbers = (d: string): number[] => d.match(/-?\d+(\.\d+)?/g)!.map(Number);

test('one point alone is a flat surface', () => {
  expect(wavePath([0.5])).toEqual({ line: 'M0 30C35 30 35 30 70 30', area: 'M0 30C35 30 35 30 70 30V60H0Z' });
});

test('empty keeps a little at the bottom, and full shows its surface', () => {
  expect(wavePath([0, 1]).line).toBe('M0 57C35 57 35 1.8 70 1.8');
});

test('it goes from one side to the other and never leaves the cell, whatever its points are', () => {
  const { next } = seeded(9);
  for (let n = 1; n <= 11; n++) {
    const { line } = wavePath(Array.from({ length: n }, () => next() * 1.4 - 0.2));
    const list = numbers(line);
    const xs = list.filter((_, i) => i % 2 === 0);
    const ys = list.filter((_, i) => i % 2 === 1);
    expect([xs[0], xs.at(-1)]).toEqual([0, WAVE.width]);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(Math.min(...ys)).toBeGreaterThan(0);
    expect(Math.max(...ys)).toBeLessThan(WAVE.height);
  }
});
