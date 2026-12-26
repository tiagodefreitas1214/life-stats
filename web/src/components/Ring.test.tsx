// @vitest-environment jsdom
// The ring as it is drawn: each state with its own colour, sign and word together, the icon inside, nothing said to a
// screen reader by the drawing itself; and the "extremes" profile, where every number must still be one.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { setLanguage } from '../i18n';
import { lastDaysOf } from '../metrics/lastDays';
import { readDays } from '../metrics/reading';
import { isPast, ringOf, type Ring, type RingState } from '../metrics/ring';
import { judgeSlips } from '../metrics/slips';
import { MAX_NAME, MAX_UNIT, validateMetric } from '../metrics/validate';
import { extremes } from '../testing/extremes';
import { GoalRing, RING_SIGNS, RingStatus, SmallDrawing } from './Ring';

const STATES = Object.keys(RING_SIGNS) as RingState[];
/** A goal to reach, and a limit: by the amount or by the days. */
const GOALS = {
  reach: { days_count: null, direction: 'at_least' },
  limit: { days_count: null, direction: 'at_most' },
  days: { days_count: 3, days_limit: 'at_least', direction: 'at_least' },
  daysLimit: { days_count: 3, days_limit: 'at_most', direction: 'at_least' },
} as unknown as Record<string, Ring['goal']>;
const goal = GOALS.reach!;
const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => {
  const box = document.createElement('div');
  box.innerHTML = renderToStaticMarkup(node);
  return box;
};

describe('colour, sign and word are always together', () => {
  test.each(STATES)('%s', (state) => {
    const ring = { state, idealSoFar: false, goal };
    const status = html(<RingStatus ring={ring} />).querySelector('.ring-status')!;
    expect(status.getAttribute('data-state')).toBe(state);
    expect(status.querySelector('svg')!.getAttribute('data-icon')).toBe(RING_SIGNS[state]);
    expect(status.textContent!.trim()).not.toBe('');
  });

  test('no two states share a sign or a word, in either language', async () => {
    expect(new Set(Object.values(RING_SIGNS)).size).toBe(STATES.length);
    for (const language of ['en', 'es']) {
      await setLanguage(language);
      const words = STATES.map((state) => html(<RingStatus ring={{ state, idealSoFar: false, goal }} />).textContent);
      expect(new Set(words).size, language).toBe(STATES.length);
    }
    await setLanguage('en');
  });

  test('a limit that was passed says so with its own sign, in the same quiet state; every other state is as it was', () => {
    for (const [name, goal] of Object.entries(GOALS))
      for (const state of STATES) {
        const ring = { state, idealSoFar: false, goal };
        const past = state === 'missed' && name.toLowerCase().includes('limit');
        expect(isPast(ring), `${name}, ${state}`).toBe(past);
        const status = html(<RingStatus ring={ring} />).querySelector('.ring-status')!;
        expect(status.getAttribute('data-state')).toBe(state);
        const sign = status.querySelector('svg')!.getAttribute('data-icon');
        expect(sign, `${name}, ${state}`).toBe(past ? 'circle-exclamation-point' : RING_SIGNS[state]);
        expect(status.textContent === 'Past the limit', `${name}, ${state}`).toBe(past);
      }
  });

  test('a goal nobody judges yet has no sign and no word', () => {
    expect(html(<RingStatus ring={{ state: null, idealSoFar: false, goal }} />).innerHTML).toBe('');
  });

  test('an average that would reach the ideal says “so far”, never “Ideal”', () => {
    expect(html(<RingStatus ring={{ state: 'going', idealSoFar: true, goal }} />).textContent).toBe(
      'At the ideal so far',
    );
  });
});

const TODAY = '2026-10-16';
const all = extremes(TODAY).map(({ m, log }) => {
  const readings = readDays(m.def, m.versions[0]!.valid_from, TODAY, log, TODAY);
  return { m, readings, slips: judgeSlips(m.def, readings, TODAY).slips };
});

describe('the extremes', () => {
  test('are what the app allows, at its limits', () => {
    for (const { m } of all) expect(validateMetric(m.def), m.metric.name).toEqual([]);
    expect(Math.max(...all.map(({ m }) => m.metric.name.length))).toBe(MAX_NAME);
    expect(Math.max(...all.map(({ m }) => m.versions[0]!.unit?.length ?? 0))).toBe(MAX_UNIT);
    expect(Math.max(...all.map(({ m }) => m.levels.length))).toBe(10);
  });

  test('all draw, in the 44 px place, with numbers that are numbers', () => {
    for (const { m, readings, slips } of all) {
      for (const { day } of readings) {
        const ring = ringOf(m.def, day, TODAY, { readings, slips });
        const box = html(
          ring ? (
            <GoalRing ring={ring} icon={m.metric.icon} />
          ) : (
            <SmallDrawing days={lastDaysOf(m.def, day, readings)} icon={m.metric.icon} />
          ),
        );
        const drawing = box.querySelector('svg')!;
        expect(drawing.getAttribute('viewBox')).toBe('0 0 44 44');
        expect(drawing.outerHTML, `${m.metric.name}, ${day}`).not.toMatch(/NaN|Infinity|undefined/);
        // It is a picture of what is said beside it, so it says nothing itself.
        expect([...box.querySelectorAll('svg, i')].every((x) => x.getAttribute('aria-hidden') === 'true')).toBe(true);
      }
    }
  });
});

test('a small drawing with no day yet is the icon alone, or a dot, in the middle of its place', () => {
  const none = { kind: 'curve' as const, marks: [] };
  const box = html(<SmallDrawing days={none} icon="moon" />);
  expect(box.querySelectorAll('.small[data-none] .icon')).toHaveLength(1);
  expect(html(<SmallDrawing days={none} icon={null} />).querySelectorAll('.dot')).toHaveLength(1);
  const one = html(<SmallDrawing days={{ kind: 'curve', marks: [{ at: 6, size: 0.5 }] }} icon={null} />);
  expect(one.querySelectorAll('.dot, [data-none]')).toHaveLength(0);
});

test('a day with no value between two others is crossed by a dotted line, and days in a row by a solid one', () => {
  const curve = (...at: number[]) =>
    [...html(<SmallDrawing days={{ kind: 'curve', marks: at.map((x) => ({ at: x, size: 0.5 })) }} icon="moon" />)
      .querySelectorAll('.curve')].map((p) => [p.classList.contains('is-gap'), p.getAttribute('d')!.match(/M/g)!.length]); // prettier-ignore
  expect(curve(0, 1, 2)).toEqual([[false, 2]]);
  expect(curve(0, 1, 3, 4, 6)).toEqual([
    [false, 2],
    [true, 2],
  ]);
  expect(curve(0, 6)).toEqual([[true, 1]]);
  expect(curve(6)).toEqual([]);
});

test('a metric with no icon, or one this version doesn’t offer, has a dot in its ring', () => {
  const { m, readings, slips } = all[0]!;
  const ring = ringOf(m.def, TODAY, TODAY, { readings, slips })!;
  expect(html(<GoalRing ring={ring} icon={null} />).querySelectorAll('.dot')).toHaveLength(1);
  expect(html(<GoalRing ring={ring} icon="from-a-later-version" />).querySelectorAll('.dot')).toHaveLength(1);
  expect(html(<GoalRing ring={ring} icon="moon" />).querySelectorAll('.icon')).toHaveLength(1);
});
