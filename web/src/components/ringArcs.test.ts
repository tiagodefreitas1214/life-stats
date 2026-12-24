// The ring's arcs: an unfinished ring always shows its opening, a met one is a whole circle, a limit empties, each day
// has its own part, and grey is never told from "still to come" by its colour alone.
import { describe, expect, test } from 'vitest';
import type { Ring, RingPart } from '../metrics/ring';
import { ringArcs, type Arc } from './ringArcs';

const ring = (p: Partial<Ring>): Ring =>
  ({ shape: 'fill', state: 'going', fill: 0, closed: false, ideal: null, parts: [], needle: null, ...p }) as Ring;
const drawn = (p: Partial<Ring>) => ringArcs(ring(p)).main.filter((a) => a.tone !== 'track');
/** How much of the turn an arc covers with its rounded ends: 2 of the ring's 107 units at each. */
const covers = (a: Arc) => (a.length >= 1 ? 1 : a.length + 4 / (2 * Math.PI * 17));

describe('a ring that fills', () => {
  test('starts at the top and is as long as what is done', () => {
    expect(drawn({ fill: 0.4 })).toEqual([{ from: 0, length: 0.4, tone: 'state' }]);
  });
  test('99.99% still shows an opening; met is a whole circle', () => {
    expect(covers(drawn({ fill: 0.9999 })[0]!)).toBeLessThan(0.98);
    expect(covers(drawn({ fill: 1 })[0]!)).toBeLessThan(0.98); // an average on the last day, not over yet
    expect(drawn({ fill: 1, closed: true, state: 'met' })).toEqual([{ from: 0, length: 1, tone: 'state' }]);
  });
  test('nothing done is an empty ring, with a dot once its colour has something to say', () => {
    expect(drawn({ fill: 0 })).toEqual([]);
    expect(drawn({ fill: 0, state: null })).toEqual([]);
    for (const state of ['behind', 'far', 'missed'] as const) expect(drawn({ fill: 0, state })).toHaveLength(1);
  });
});

describe('a limit', () => {
  test('starts full, and opens from the top as it is used', () => {
    expect(drawn({ shape: 'drain', fill: 1 })).toEqual([{ from: 0, length: 1, tone: 'state' }]);
    expect(drawn({ shape: 'drain', fill: 0.25 })).toEqual([{ from: 0.75, length: 0.25, tone: 'state' }]);
  });
  test('passed is a thin grey ring, and met a closed one', () => {
    expect(drawn({ shape: 'drain', fill: 0, state: 'missed' })).toEqual([
      { from: 0, length: 1, tone: 'missed', thin: true },
    ]);
    expect(drawn({ shape: 'drain', fill: 1, closed: true, state: 'met' })[0]!.length).toBe(1);
  });
});

describe('the ideal’s ring', () => {
  const met = { fill: 1, closed: true, state: 'met' as const };
  test('comes once the goal is met, with how far the ideal is, and closes at the ideal', () => {
    expect(ringArcs(ring({ fill: 0.9, ideal: { fill: 0.5, closed: false } })).second).toEqual([]);
    expect(ringArcs(ring({ ...met, ideal: { fill: 0.6, closed: false } })).second).toEqual([
      { from: 0, length: 1, tone: 'track' },
      { from: 0, length: 0.6, tone: 'ideal' },
    ]);
    expect(ringArcs(ring({ ...met, ideal: { fill: 1, closed: true } })).second).toEqual([
      { from: 0, length: 1, tone: 'ideal' },
    ]);
  });
  test('there is none without an ideal', () => {
    expect(ringArcs(ring(met)).second).toEqual([]);
  });
});

describe('a ring in parts', () => {
  const part = (state: RingPart['state'], fill = state ? 1 : 0): RingPart => ({ day: '2026-10-12', state, fill });
  test('has one for each day asked, in order, never touching', () => {
    const parts = [part('met'), part('ideal'), part('missed'), part(null), part(null, 0.5)];
    const { main } = ringArcs(ring({ shape: 'parts', parts }));
    const tracks = main.filter((a) => a.tone === 'track');
    expect(tracks).toHaveLength(5);
    tracks.forEach((a, i) => {
      expect(a.from).toBeGreaterThan(i / 5);
      expect(a.from + covers(a)).toBeLessThan((i + 1) / 5 + 0.02);
    });
    expect(main.filter((a) => a.tone !== 'track').map((a) => [a.tone, a.thin ?? false])).toEqual([
      ['met', false],
      ['ideal', false],
      ['missed', true],
      ['state', false],
    ]);
  });
  test('one day alone is a whole ring, and today’s part fills', () => {
    expect(ringArcs(ring({ shape: 'parts', parts: [part('met')] })).main.at(-1)).toEqual({
      from: 0,
      length: 1,
      tone: 'met',
    });
    expect(ringArcs(ring({ shape: 'parts', parts: [part(null, 0.5)] })).main.at(-1)!.length).toBe(0.5);
  });
  test('a week with no day asked for is an empty ring', () => {
    expect(ringArcs(ring({ shape: 'parts' })).main).toEqual([{ from: 0, length: 1, tone: 'track' }]);
  });
});

test('the needle: the zone is at the top, and the ends are the ends of the arc', () => {
  const at = (needle: number | null) => ringArcs(ring({ shape: 'needle', needle })).needle;
  expect(at(0.5)).toBeCloseTo(0);
  expect(at(0)).toBeCloseTo(0.625);
  expect(at(1)).toBeCloseTo(0.375);
  expect(at(null)).toBeNull();
  const zone = ringArcs(ring({ shape: 'needle', needle: 0.5 })).main[1]!;
  expect([zone.from, zone.length, zone.tone]).toEqual([0.875, 0.25, 'met']);
});
