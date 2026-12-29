// @vitest-environment jsdom
// The cards of Stats: each one's front follows the range, a press turns it to the records and it stays turned, "All"
// widens it with every record and one year of them, "Chart it" sends it to the main chart, and the archived ones and the
// Logging card come last (docs/specs/design/stats-cards.md, "The card that turns").
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { dataStartDay, DEFS, putMetric, setLog } from '../data';
import { setLanguage } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { metricRows, rangeOf as recordsRange, spanText } from '../records/rows';
import { fakeToday } from '../testing/clock';
import type { TestDefs } from '../testing/definitions';
import { extremes } from '../testing/extremes';
import { defOf, logged, seedMetrics, seedStore } from '../testing/fixtures';
import { metricId } from '../testing/local';
import { loggedOn, TestMetric, typed } from '../testing/metric';
import { listDays } from '../util';
import { statsLog } from './fixtures';
import type { CardRoom } from './cards';
import { previousRange, shownRange, type NamedRange } from './range';
import { StatCards } from './StatCards';

const TODAY = '2026-12-08'; // a Tuesday
const onChart = vi.fn<(def: MetricDef) => void>();

beforeEach(() => {
  fakeToday(TODAY);
  vi.clearAllMocks();
  seedStore(statsLog());
});

function cardsOf(name: NamedRange = 'month', room: CardRoom = 'wide') {
  const start = dataStartDay()!;
  const range = shownRange({ range: name, at: '', from: '', to: '' }, TODAY, start)!;
  return <StatCards range={range} prev={previousRange(range, TODAY, start)} room={room} onChart={onChart} />;
}
const draw = (name?: NamedRange, room?: CardRoom) => render(cardsOf(name, room));
const cards = () => [...document.querySelectorAll<HTMLElement>('.statcard')];
const names = () => cards().map((c) => c.querySelector('.sc-name')!.textContent!);
const card = (key: string) => cards().find((c) => c.dataset.key === (key === 'logging' ? key : metricId(key)))!;
const front = (c: HTMLElement) => c.querySelector<HTMLElement>('.sc-front')!;
const back = (c: HTMLElement) => c.querySelector<HTMLElement>('.sc-back');
const turn = (c: HTMLElement) => {
  fireEvent.click(c.querySelector('.sc-front .sc-press')!);
  return back(c)!;
};
const labels = (side: HTMLElement) =>
  within(side)
    .queryAllByRole('term')
    .map((x) => x.textContent);

describe('the front', () => {
  test('its ring, its name, its figure, the change, how the goal went and a small drawing', () => {
    draw();
    const gym = front(card('gym'));
    expect(within(gym).getByRole('heading').textContent).toBe('Gym');
    expect(gym.querySelector('.ring')).not.toBeNull();
    expect(gym.querySelector('.sc-value')!.textContent).toMatch(/^2 of \d+ days$/);
    expect(gym.querySelector('.sc-how')!.textContent).toMatch(/\d/);
    expect(gym.textContent).toContain('Goal: ');
    expect(gym.querySelector('.dotcard')).not.toBeNull();
    // No goal: the metric's icon alone, and nothing about one.
    const happy = front(card('happy'));
    expect(happy.querySelector('.sc-how')).toBeNull();
    expect(happy.querySelector('.spark svg')).not.toBeNull();
  });

  test('it follows the range', () => {
    const { rerender } = draw('week');
    expect(front(card('coffee')).querySelector('.sc-value')!.textContent).toBe('2 cups');
    rerender(cardsOf('all'));
    expect(front(card('coffee')).querySelector('.sc-value')!.textContent).toBe('72 cups');
  });

  test('an amount: a week’s capsules; a month’s with “So far” over them, but not on a phone, where they are too thin', () => {
    const chart = () =>
      [...front(card('coffee')).querySelectorAll<HTMLElement>('.am-chart')].map((c) => c.dataset.chart);
    const heads = () => [...front(card('coffee')).querySelectorAll('.am-head b')].map((c) => c.textContent);
    const { rerender } = draw('week');
    expect([chart(), heads()]).toEqual([['alone'], ['Each day']]);
    rerender(cardsOf('month'));
    expect([chart(), heads()]).toEqual([
      ['sum', 'each'],
      ['So far', 'Each day'],
    ]);
    rerender(cardsOf('month', 'phone'));
    expect([chart(), heads()]).toEqual([['alone'], ['Each day']]);
    rerender(cardsOf('year'));
    expect(heads()).toEqual(['So far', 'Each month']);
    rerender(cardsOf('3m'));
    expect(heads()).toEqual(['Each week']);
  });

  test('on a phone the goal’s own words and what the change is against are left to the main chart', () => {
    draw('week', 'phone');
    const sleep = front(card('sleep'));
    expect(sleep.textContent).not.toContain('Goal: ');
    expect(sleep.querySelector('.sc-change')!.nextElementSibling!.className).toBe('vh'); // still read out
  });
});

describe('turning', () => {
  test('nothing is behind a card until it turns; then its first records, and it stays turned', () => {
    const { rerender } = draw('week');
    const shut = (side: HTMLElement) => side.hasAttribute('inert');
    expect(document.querySelector('.sc-back')).toBeNull();
    const sleep = card('sleep');
    const side = turn(sleep);
    expect(labels(side)).toEqual(['Highest day', 'Lowest day', 'Weeks in a row at the goal']);
    expect([shut(front(sleep)), shut(side)]).toEqual([true, false]);
    expect(document.activeElement).toBe(side.querySelector('.sc-press'));
    // Another card, and another range: both stay as they were left.
    turn(card('gym'));
    rerender(cardsOf('all'));
    expect([sleep, card('gym')].map((c) => c.dataset.turned)).toEqual(['true', 'true']);
    expect(document.querySelectorAll('.sc-back')).toHaveLength(2);
  });

  test('a press, or Esc, turns it back, with the focus on its front', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      draw();
      const sleep = card('sleep');
      fireEvent.click(turn(sleep).querySelector('.sc-press')!);
      expect(sleep.dataset.turned).toBeUndefined();
      expect(document.activeElement).toBe(front(sleep).querySelector('.sc-press'));
      expect(back(sleep)).not.toBeNull(); // still seen while it turns
      act(() => vi.advanceTimersByTime(1000));
      expect(back(sleep)).toBeNull();
      fireEvent.keyDown(turn(sleep), { key: 'Escape' });
      expect(sleep.dataset.turned).toBeUndefined();
      // Esc on a card that shows its front is not for it.
      const heard = vi.fn();
      document.addEventListener('keydown', heard);
      fireEvent.keyDown(front(sleep), { key: 'Escape' });
      document.removeEventListener('keydown', heard);
      expect(heard).toHaveBeenCalledTimes(1);
      expect(sleep.dataset.turned).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  test('a press between the buttons turns it too, and one on a button doesn’t', () => {
    draw();
    const sleep = card('sleep');
    fireEvent.click(front(sleep).querySelector('.sc-value')!);
    expect(sleep.dataset.turned).toBe('true');
    fireEvent.click(within(back(sleep)!).getByRole('button', { name: /^All \d+$/ }));
    expect(sleep.dataset.turned).toBe('true');
    fireEvent.click(back(sleep)!.querySelector('dl')!);
    expect(sleep.dataset.turned).toBeUndefined();
  });

  test('its buttons say what they do, and the heading of the back names the metric as the user’s', () => {
    draw();
    const side = turn(card('sleep'));
    expect(within(card('sleep')).getByRole('button', { name: 'Sleep, back to this range' })).toBeTruthy();
    expect(within(side).getByRole('heading').textContent).toBe('Sleep records');
    expect([...side.querySelectorAll('h3 [data-user-text]')].map((x) => x.textContent)).toEqual(['Sleep']);
  });

  test('a metric left out of the records has nothing behind it: a press sends it to the main chart', () => {
    const def = defOf('happy');
    act(() => void putMetric({ ...def, metric: { ...def.metric, in_records: 0 } }));
    draw();
    const happy = card('happy');
    fireEvent.click(within(happy).getByRole('button', { name: 'Happiness, show in the main chart' }));
    expect(onChart.mock.lastCall![0].metric.id).toBe(metricId('happy'));
    expect(happy.dataset.turned).toBeUndefined();
    expect(back(happy)).toBeNull();
  });
});

/** Two years of a small log: Gym from 2026, Mood with nothing after 2025. */
const YEARS: TestDefs = {
  start: '2025-06-01',
  categories: [['body', 'Body']],
  metrics: [
    {
      key: 'sleep',
      category: 'body',
      metric: { name: 'Sleep', summary: 'average' },
      version: { type: 'number', unit: 'h', required: 1 },
    },
    { key: 'gym', category: 'body', metric: { name: 'Gym' }, version: { type: 'bool' } },
    { key: 'mood', metric: { name: 'Mood' }, version: { type: 'scale', min: 1, max: 10 } },
  ],
};
const seedYears = () =>
  seedStore({
    defs: YEARS,
    log: [
      logged('2025-08-10', { sleep: 7, mood: 6 }),
      logged('2025-08-11', { sleep: 6.5 }),
      logged('2026-12-05', { sleep: 8 }),
      logged('2026-12-06', { sleep: 7.5, gym: 0 }),
    ],
  });
const open = (c: HTMLElement) => {
  const side = turn(c);
  fireEvent.click(within(side).getByRole('button', { name: /^(All \d+|See more)$/ }));
  return side;
};

describe('the records', () => {
  test('"All" widens the card with every record there is, and "See less" brings back the first ones', () => {
    draw();
    for (const key of ['sleep', 'gym', 'coffee', 'happy', 'anger']) {
      const all = metricRows(defOf(key), recordsRange('all', dataStartDay(), TODAY)).map((r) => r.label);
      const c = card(key);
      const side = turn(c);
      const few = labels(side);
      expect(few.length).toBeLessThanOrEqual(3);
      fireEvent.click(within(side).getByRole('button', { name: 'All ' + all.length }));
      expect(c.dataset.open).toBe('true');
      expect(labels(side)).toEqual(all);
      fireEvent.click(within(side).getByRole('button', { name: 'See less' }));
      expect(c.dataset.open).toBeUndefined();
      expect(labels(side)).toEqual(few);
    }
  });

  test('a phone has room for two', () => {
    draw('month', 'phone');
    expect(labels(turn(card('sleep')))).toEqual(['Highest day', 'Lowest day']);
  });

  test('with two years logged, one of them can be chosen; small again, it is all time', () => {
    seedYears();
    draw();
    const side = open(card('sleep'));
    const years = within(side).getByRole('radiogroup', { name: 'Period' });
    expect(
      within(years)
        .getAllByRole('radio')
        .map((x) => (x as HTMLInputElement).value),
    ).toEqual(['all', '2026', '2025']);
    expect(side.querySelector('.sc-notes')!.textContent).toContain('Since ' + spanText('2025-06-01', '2025-06-01'));
    fireEvent.click(within(years).getByRole('radio', { name: '2025' }));
    expect(side.querySelector('dl')!.textContent).toContain('7 h');
    expect(side.querySelector('dl')!.textContent).not.toContain('2026');
    fireEvent.click(within(side).getByRole('button', { name: 'See less' }));
    expect(side.querySelector('dl')!.textContent).toContain('8 h');
  });

  test('a year the metric has nothing in says so, and a chosen year with nothing left falls back to all time', () => {
    seedYears();
    const { rerender } = draw();
    const side = open(card('mood'));
    fireEvent.click(within(side).getByRole('radio', { name: '2026' }));
    expect(within(side).getByText('Nothing logged in 2026.')).toBeTruthy();
    fireEvent.click(within(side).getByRole('radio', { name: '2025' }));
    act(() => setLog([logged('2026-12-06', { mood: 7 })]));
    rerender(cardsOf()); // as Stats does, when the log changes
    expect(within(side).queryByRole('radiogroup')).toBeNull(); // one year alone is no choice
    expect(side.querySelector('dl')!.textContent).toContain('6 Dec 2026');
  });

  test('how records are counted is there to read on the open card', () => {
    draw();
    const side = open(card('sleep'));
    expect(within(side).getByText('How records are counted')).toBeTruthy();
    expect(side.textContent).toContain('Weeks run Monday to Sunday');
  });

  test('"Chart it" sends the metric to the main chart', () => {
    draw();
    fireEvent.click(within(turn(card('gym'))).getByRole('button', { name: 'Chart it' }));
    expect(onChart.mock.lastCall![0].metric.id).toBe(metricId('gym'));
    expect(card('gym').dataset.turned).toBe('true');
  });

  test('before the first one, what it needs, and never a zero', () => {
    const m = new TestMetric({ name: 'Yoga' });
    const v = m.version('2026-12-07', { type: 'bool' });
    const sleep = new TestMetric({ name: 'Sleep', summary: 'average' });
    const sv = sleep.version('2026-12-07', { type: 'number' });
    seedMetrics([m, sleep]);
    const { unmount } = draw();
    const texts = () => cards().map((c) => (turn(c), back(c)!.textContent));
    expect(texts()[1]).toContain('needs 1 more day logged');
    unmount();
    seedMetrics([m, sleep], [loggedOn('2026-12-07', [m, typed(v, 0)], [sleep, typed(sv, 7)])]);
    draw();
    const [yoga, slept] = texts();
    expect(yoga).toContain('needs 1 day with it done');
    expect(yoga).not.toMatch(/\b0\b/);
    expect(slept).toContain('Highest day');
    expect(slept).not.toContain('Lowest day'); // its only day
  });
});

describe('the last ones', () => {
  test('the archived metrics are after every other, each with its word', () => {
    const def = defOf('sleep');
    act(() => void putMetric({ ...def, metric: { ...def.metric, state: 'archived' } }));
    draw();
    const after = names().slice(names().indexOf('Logging') + 1);
    expect(after).toEqual([expect.stringMatching(/^Sleep.*[Aa]rchived/)]);
    const sections = [...document.querySelectorAll('#stat-cards > section h2')].map((x) => x.textContent);
    expect(sections.slice(-2)).toEqual(['Your log', 'Archived']);
    expect(labels(turn(card('sleep')))).toContain('Highest day'); // with its records
  });

  test('the Logging card: the days fully logged in the range, their change, and their records', () => {
    seedYears();
    draw('week');
    const logging = card('logging');
    expect(front(logging).textContent).toContain('Logging');
    expect(front(logging).querySelector('.sc-value')!.textContent).toMatch(/^0 of 1 day$/);
    const side = turn(logging);
    expect(within(side).getByRole('heading').textContent).toBe('Logging records');
    expect(labels(side)).toEqual(['Fully logged days in a row', 'Best in 2026', 'Best in 2025']);
    expect(side.textContent).toContain('A day counts when every required answer is there');
    expect(within(side).queryByRole('button', { name: 'Chart it' })).toBeNull();
  });

  test('with no fully logged day yet, it says what it needs', () => {
    const m = new TestMetric({ name: 'Sleep' });
    m.version('2026-12-07', { type: 'number', required: 1 });
    seedMetrics([m]);
    draw();
    expect(turn(card('logging')).textContent).toContain('needs 1 day with every required answer');
  });
});

test('at the limits of what the app allows, every card and its records are drawn, in both languages', () => {
  const all = extremes(TODAY, 60);
  const days = listDays('2026-10-09', TODAY).map((day) =>
    loggedOn(
      day,
      ...all.flatMap(({ m, log }): Parameters<typeof loggedOn>[1][] => {
        const entry = log.get(day);
        const value = entry && 'value' in entry ? entry.value : null;
        return value ? [[m, value]] : [];
      }),
    ),
  );
  seedMetrics(
    all.map((x) => x.m),
    days,
  );
  for (const lang of ['en', 'es'] as const) {
    setLanguage(lang);
    try {
      for (const range of ['week', 'month', 'all'] as const) {
        const { unmount } = draw(range, range === 'week' ? 'phone' : range === 'month' ? 'middle' : 'wide');
        expect(cards()).toHaveLength(DEFS!.metrics.length + 1);
        for (const c of cards()) {
          expect(c.textContent).not.toMatch(/NaN|Infinity|undefined|null|\[object/);
          const more = turn(c).querySelector<HTMLElement>('.sc-actions [aria-expanded]');
          if (more) fireEvent.click(more);
          expect(back(c)!.textContent).not.toMatch(/NaN|Infinity|undefined|null|\[object/);
        }
        expect(document.querySelector('[data-boundary]')).toBeNull();
        unmount();
      }
    } finally {
      setLanguage('en');
    }
  }
});

test('the headings of the groups: a category in the user’s words, the page’s own in its language', () => {
  draw();
  expect(screen.getByRole('heading', { name: 'Your log' }).closest('[data-user-text]')).toBeNull();
  expect(document.querySelector('.cathead [data-user-text]')).not.toBeNull();
});
