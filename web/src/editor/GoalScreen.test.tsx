// @vitest-environment jsdom
// The Goal step pressed as a person does: every shape of goal the creator of session 3a could make is made on the real
// cards, buttons, lists and boxes, and only what an answer allows is drawn. What each choice does to the form is
// goalForm.test.ts's, over every goal there is.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { GoalDirection, MetricGoalRow, MetricType } from '../model/types';
import { draftOf } from '../repository/edit';
import { fakeToday } from '../testing/clock';
import { seedStore } from '../testing/fixtures';
import before from '../testing/goals-session-3a.json';
import { TestMetric } from '../testing/metric';
import { weekdayAbbr, WEEKDAYS } from '../util';
import { NO_PROBLEMS } from './fields';
import { draftOfForm, formOfDraft, newForm, withChange, type Form } from './form';
import { goalSaid, previewOf } from './preview';
import { GoalScreen } from './GoalScreen';

const TODAY = '2026-12-08';
beforeEach(() => {
  fakeToday(TODAY);
  seedStore();
});

const started = (answer: MetricType, patch: Partial<Form> = {}) =>
  withChange(withChange(newForm('Test', TODAY), { answer, answerPicked: true }), patch);

/** The step over a form of its own, as the creator keeps it: the form the presses made, and the goal it would save. */
function open(start: Form) {
  let now = start;
  function Host() {
    const [form, setForm] = useState(now);
    now = form;
    const { draft } = draftOfForm(form);
    return (
      <GoalScreen
        form={form}
        change={(p) => setForm((f) => withChange(f, p))}
        problems={NO_PROBLEMS}
        today={TODAY}
        onNext={() => undefined}
        edit={null}
        def={draft && previewOf(draft, TODAY).def}
      />
    );
  }
  render(<Host />);
  const def = () => {
    const { draft } = draftOfForm(now);
    return draft && previewOf(draft, TODAY).def;
  };
  return { form: () => now, def, goal: () => def()?.goals[0] ?? null };
}

const CARD = {
  reach: /^Get to/,
  under: /^Stay under/,
  between: /^Stay between/,
  none: /^None/,
  observe: /^No goal/,
} as const;
const COUNTING = { day: 'Each day', total: 'In total', average: 'On average', days: 'By days' } as const;

const card = (name: keyof typeof CARD) => fireEvent.click(screen.getByRole('radio', { name: CARD[name] }));
const counted = (by: keyof typeof COUNTING) => fireEvent.click(screen.getByRole('radio', { name: COUNTING[by] }));
const box = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string, n: number | null) =>
  fireEvent.change(box(name), { target: { value: n === null ? '' : String(n) } });
const list = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const choose = (name: string, value: string | null) => fireEvent.change(list(name), { target: { value: value ?? '' } });

type Saved = Pick<
  MetricGoalRow,
  'measure' | 'target' | 'target_high' | 'ideal' | 'period' | 'days_count' | 'days_limit' | 'weekdays' | 'every_days'
> & { answer: MetricType; kind: string; direction: GoalDirection; strict: 0 | 1 };
const SAVED = before.rows.map((r) => Object.fromEntries(before.columns.map((c, i) => [c, r[i]])) as unknown as Saved);

const shapeOf = (g: Saved): string =>
  [
    g.answer,
    g.kind,
    g.direction,
    g.days_limit,
    g.period,
    g.weekdays !== null ? 'weekdays' : g.every_days !== null ? 'every_n' : g.days_count !== null ? 'count' : '',
    g.ideal !== null,
    g.strict,
  ].join(' ');

/** The last goal of each shape: its card, its counting, its period, its days, its side, with an ideal and without. */
const SHAPES = [...new Map(SAVED.map((g) => [shapeOf(g), g])).values()];

/** The presses that make a goal, in the order they are on the screen. */
function make(g: Saved, form: () => Form) {
  const levelId = (score: number | null) => (score === null ? null : form().levels[score]!.id);
  const amount = () => {
    if (g.answer === 'level') choose('Level', levelId(g.target));
    else if (g.answer !== 'bool') type('Goal', g.target);
  };
  const which = () => {
    if (g.weekdays !== null) {
      choose('Which days', 'weekdays');
      for (const i of WEEKDAYS) {
        const chip = screen.getByRole('button', { name: weekdayAbbr(i) });
        if ((chip.getAttribute('aria-pressed') === 'true') !== ((g.weekdays & (1 << i)) !== 0)) fireEvent.click(chip);
      }
    } else if (g.every_days !== null) {
      choose('Which days', 'every_n');
      type('Days between one and the next', g.every_days);
    } else choose('Which days', 'every');
  };
  const segment = (by: keyof typeof COUNTING) => {
    if (screen.queryByRole('radio', { name: COUNTING[by] })) counted(by);
  };
  if (g.kind === 'none') {
    card('none');
    const strict = screen.getByRole('switch', { name: 'Strict' });
    if ((strict.getAttribute('aria-checked') === 'true') !== (g.strict === 1)) fireEvent.click(strict);
  } else if (g.kind === 'between') {
    card('between');
    type('From', g.target);
    type('To', g.target_high);
    which();
  } else if (g.kind === 'total' || g.kind === 'average') {
    card(g.direction === 'at_least' ? 'reach' : 'under');
    counted(g.kind);
    choose('Period', g.period);
    amount();
    type('Ideal', g.ideal);
  } else if (g.kind === 'days' && g.days_count !== null) {
    card(g.days_limit === 'at_least' ? 'reach' : 'under');
    segment('days');
    if (g.answer === 'bool' && g.days_limit === 'at_least') choose('Which days', 'count');
    choose('Period', g.period);
    type('Number of days', g.days_count);
    if (g.answer !== 'bool') {
      amount();
      choose('What each day needs', g.direction);
    }
    type('Ideal number of days', g.ideal);
  } else if (g.kind === 'days') {
    card('reach');
    which();
  } else {
    card(g.kind as 'reach' | 'under');
    counted('day');
    amount();
    which();
    if (g.answer === 'level') choose('Ideal', levelId(g.ideal));
    else type('Ideal', g.ideal);
  }
}

test('every shape of goal the creator of session 3a could make is made by pressing', () => {
  expect(SHAPES.length).toBeGreaterThan(60);
  for (const g of SHAPES) {
    // Limits wide enough for every number of the list, as each was made on an answer that took it.
    const wide = g.answer === 'scale' ? { low: '-5', high: '10' } : { min: '-20', decimals: null };
    const { form, goal } = open(started(g.answer, g.answer === 'bool' || g.answer === 'level' ? {} : wide));
    make(g, form);
    const row = Object.entries(g).filter(([column]) => column !== 'answer' && column !== 'kind');
    expect(goal(), shapeOf(g)).toMatchObject(Object.fromEntries(row));
    cleanup();
  }
});

describe('the four pairs of a limit on the days and what a day needs, made by hand', () => {
  test.each([
    ['reach', 'at_least', 4, 20, 'on 4 days a week (20 min or more)'],
    ['reach', 'at_most', 5, 2, 'on 5 days a week (at most 2 min)'],
    ['under', 'at_least', 2, 3, 'on at most 2 days a week (3 min or more)'],
    ['under', 'at_most', 1, 10, 'on at most 1 day a week (at most 10 min)'],
  ] as const)('%s, %s', (chosen, condition, days, amount, words) => {
    const { def, goal } = open(started('number', { unit: 'min' }));
    card(chosen);
    counted('days');
    type('Number of days', days);
    type('Goal', amount);
    choose('What each day needs', condition);
    expect(goal()).toMatchObject({
      measure: 'day',
      direction: condition,
      target: amount,
      days_count: days,
      days_limit: chosen === 'reach' ? 'at_least' : 'at_most',
      period: 'week',
    });
    expect(goalSaid(def()!, TODAY)).toBe(words);
    // The sentence reads the same way on the screen.
    const sentence = screen.getByRole('region', { name: chosen === 'reach' ? 'Get to' : 'Stay under' });
    expect(within(sentence).getByText(chosen === 'reach' ? 'At least' : 'At most')).toBeTruthy();
    expect(list('What each day needs').selectedOptions[0]!.text).toBe(condition === 'at_least' ? 'or more' : 'or less');
  });
});

/** What each answer allows, written by hand: each card and its ways of being counted, one way being no choice. */
const ALLOWED: Record<MetricType, Partial<Record<keyof typeof CARD, (keyof typeof COUNTING)[]>>> = {
  bool: { reach: [], under: [], none: [], observe: [] },
  number: {
    reach: ['day', 'total', 'average', 'days'],
    under: ['day', 'total', 'average', 'days'],
    between: [],
    none: [],
    observe: [],
  },
  scale: { reach: ['day', 'average', 'days'], under: ['day', 'average', 'days'], between: [], observe: [] },
  level: { reach: [], under: ['day', 'days'], none: [], observe: [] },
};

test.each(['bool', 'number', 'scale', 'level'] as const)('%s: only what it allows is drawn', (answer) => {
  open(started(answer));
  const allowed = ALLOWED[answer];
  const names = Object.keys(CARD) as (keyof typeof CARD)[];
  const cards = within(document.querySelector<HTMLElement>('.cr-goals')!).getAllByRole('radio');
  expect(cards).toHaveLength(Object.keys(allowed).length);
  // No goal until one is picked, and nothing under the cards.
  expect(screen.getByRole<HTMLInputElement>('radio', { name: CARD.observe }).checked).toBe(true);
  expect(screen.queryByRole('region')).toBeNull();
  for (const name of names) {
    const ways = allowed[name];
    if (!ways) {
      expect(screen.queryByRole('radio', { name: CARD[name] }), name).toBeNull();
      continue;
    }
    card(name);
    const segment = screen.queryByRole('radiogroup', { name: 'How it is counted' });
    expect(!!segment, name).toBe(ways.length > 0);
    if (segment)
      expect(
        within(segment)
          .getAllByRole('radio')
          .map((r) => r.closest('label')!.textContent),
        name,
      ).toEqual(ways.map((w) => COUNTING[w]));
  }
});

test('how it will look: it waits for the sentence to be whole, then the Log’s own words, on a made-up day', () => {
  open(started('number', { unit: 'min' }));
  expect(screen.queryByRole('region', { name: 'How it will look on your Log' })).toBeNull();
  card('reach');
  const look = () => screen.getByRole('region', { name: 'How it will look on your Log' });
  expect(look().textContent).toContain('Fill in what’s missing to see it.');
  counted('days');
  type('Number of days', 4);
  type('Goal', 20);
  expect(look().textContent).toContain('2 of 4 days, going well');
  type('Goal', null);
  expect(look().textContent).toContain('Fill in what’s missing to see it.');
});

test('a goal only a file could bring is said in words, no card is chosen, and choosing one replaces it', () => {
  const m = new TestMetric();
  m.version(TODAY, { type: 'number', unit: 'h' });
  m.goal(TODAY, { measure: 'average', direction: 'between', target: 6, target_high: 8, period: 'week' });
  const { goal } = open(formOfDraft(draftOf(m.def), TODAY));
  const from = screen.getByText(/This goal came from an imported file/);
  expect(from.textContent).toMatch(
    /6 h to 8 h a day on average, each week. It stays as it is until you choose another/,
  );
  expect(screen.getAllByRole<HTMLInputElement>('radio').some((r) => r.checked)).toBe(false);
  expect(goal()).toMatchObject({ measure: 'average', direction: 'between', target: 6, target_high: 8 });
  card('observe');
  expect(screen.queryByText(/This goal came from an imported file/)).toBeNull();
  expect(goal()).toBeNull();
});
