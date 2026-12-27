// The creator's form: each answer starts as the spec's table says, every goal each answer offers makes a definition
// the validator accepts, what follows from a choice (which way is good, what a day with nothing logged is), the problems
// it finds itself, and where the validator's issues show.
import { beforeEach, describe, expect, test } from 'vitest';
import { blankDayOf, type BlankRule } from '../metrics/blank';
import { liveVersions } from '../metrics/defs';
import type { Issue } from '../metrics/validate';
import { DEFS } from '../data';
import { draftOf as storedDraft, fieldsChanged } from '../repository/edit';
import type { MetricDraft } from '../repository/types';
import { TEMPLATES, templateOf } from '../templates/templates';
import { fakeToday } from '../testing/clock';
import { TEST_DEFS, TEST_METRICS } from '../testing/definitions';
import { defOf, seedStore } from '../testing/fixtures';
import {
  ANSWERS,
  betterConflict,
  blankChoices,
  blankDay,
  controlQuestion,
  decimalsToFit,
  draftOfForm,
  draftOfTemplate,
  fieldOfIssue,
  formOfDraft,
  formOfNew,
  formOfTemplate,
  isBlankDayChosen,
  liveLevels,
  newForm,
  pickControl,
  screenOf,
  summaryConflict,
  withChange,
  type AnswerKind,
  type Form,
} from './form';
import { betterOf, cardsOf, countingsOf } from './goalForm';
import { typed } from './numbers';
import { previewOf } from './preview';

const TODAY = '2026-12-08';

beforeEach(() => {
  fakeToday(TODAY);
  seedStore();
});

/** A form with its answer picked, as screen 2 leaves it. */
const picked = (answer: AnswerKind, patch: Partial<Form> = {}) =>
  withChange(withChange(newForm('Meditation', TODAY), { answer, answerPicked: true }), patch);
const draftOf = (f: Form) => {
  const { draft, problems } = draftOfForm(f);
  expect(problems).toEqual([]);
  return draft!;
};

describe('each answer starts as the spec says', () => {
  test('yes / no: its two words are "Done" and "Not done" (stored as none of its own); a blank day shows No', () => {
    const d = draftOf(picked('bool'));
    expect(d.answer).toMatchObject({
      type: 'bool',
      yes_label: null,
      no_label: null,
      required: 0,
      when_blank: 'default',
    });
    expect(d.metric).toMatchObject({ name: 'Meditation', summary: null, better: 'neither', category_id: null });
    expect(d.firstDay).toBe(TODAY);
    expect(d.levels).toEqual([]);
    expect(d.goal).toBeNull();
  });

  test('an amount: no unit, whole numbers, typed, from 0 up, blank when nothing is logged; averaged', () => {
    const d = draftOf(picked('number'));
    expect(d.answer).toMatchObject({
      type: 'number',
      unit: null,
      decimals: 0,
      input: 'value',
      increment: null,
      min: 0,
      max: null,
      when_blank: 'blank',
    });
    expect(d.metric.summary).toBe('average');
  });

  test('an amount with +1: its step, 0 on a day with nothing logged, summed', () => {
    const d = draftOf(picked('number', { plusOne: true, increment: '2' }));
    expect(d.answer).toMatchObject({ input: 'increment', increment: 2, when_blank: 'default' });
    expect(d.metric.summary).toBe('total');
  });

  test('a rating: 0 to 10 in steps of 0.25, blank when nothing is logged', () => {
    expect(draftOf(picked('scale')).answer).toMatchObject({
      type: 'scale',
      min: 0,
      max: 10,
      step: 0.25,
      when_blank: 'blank',
    });
  });

  test('levels: None, Low, Moderate, High, in order; a blank day shows the first', () => {
    const d = draftOf(picked('level'));
    expect(d.levels.map((l) => l.name)).toEqual(['None', 'Low', 'Moderate', 'High']);
    expect(d.answer).toMatchObject({ type: 'level', when_blank: 'default' });
  });

  test('going to another answer and back keeps what was typed in each', () => {
    let f = picked('number', { unit: 'min', max: '90' });
    f = withChange(f, { answer: 'scale', low: '1', high: '5' });
    f = withChange(f, { answer: 'number' });
    expect(draftOf(f).answer).toMatchObject({ unit: 'min', max: 90 });
    expect(draftOf(withChange(f, { answer: 'scale' })).answer).toMatchObject({ min: 1, max: 5 });
  });
});

/** Every goal an answer offers: each card, counted each way it can be. */
const wants = (answer: AnswerKind): Pick<Form, 'goal' | 'counting'>[] =>
  cardsOf(answer).flatMap((goal) => countingsOf({ answer, goal }).map((counting) => ({ goal, counting })));

describe('every goal each answer offers makes a metric the validator accepts', () => {
  /** A goal with its numbers filled in, as a person would on the Goal step. */
  const withGoal = (answer: AnswerKind, patch: Partial<Form>) =>
    picked(answer, {
      unit: 'min',
      max: answer === 'number' ? '120' : '',
      target: '6',
      targetHigh: '8',
      ...patch,
    });

  const cases = ANSWERS.flatMap((answer) => wants(answer).map((want) => ({ answer, ...want })));
  test.each(cases)('$answer: "$goal", counted $counting', ({ answer, ...want }) => {
    const preview = previewOf(draftOf(withGoal(answer, want)), TODAY);
    expect(preview.issues).toEqual([]);
    expect(preview.def?.goals).toHaveLength(1);
  });

  test('each answer offers the cards and the ways of counting of the rule', () => {
    const offered = (answer: AnswerKind) =>
      Object.fromEntries(cardsOf(answer).map((goal) => [goal, countingsOf({ answer, goal })]));
    const all = ['day', 'total', 'average', 'days'];
    expect(offered('bool')).toEqual({ reach: ['days'], under: ['days'], none: ['day'] });
    expect(offered('number')).toEqual({ reach: all, under: all, between: ['day'], none: ['day'] });
    const rating = ['day', 'average', 'days'];
    expect(offered('scale')).toEqual({ reach: rating, under: rating, between: ['day'] });
    expect(offered('level')).toEqual({ reach: ['days'], under: ['day', 'days'], none: ['day'] });
  });

  test('the columns of each kind', () => {
    const goal = (answer: AnswerKind, patch: Partial<Form>) => draftOf(withGoal(answer, patch)).goal;
    expect(goal('number', { goal: 'reach', ideal: '9' })).toMatchObject({
      measure: 'day',
      direction: 'at_least',
      target: 6,
      ideal: 9,
      period: 'day',
    });
    expect(goal('number', { goal: 'between' })).toMatchObject({ direction: 'between', target: 6, target_high: 8 });
    expect(goal('number', { goal: 'reach', counting: 'total', period: 'month' })).toMatchObject({
      measure: 'total',
      direction: 'at_least',
      period: 'month',
    });
    const fewDays = { goal: 'under', counting: 'days', condition: 'at_most', daysCount: '2' } as const;
    expect(goal('number', fewDays)).toMatchObject({
      measure: 'day',
      direction: 'at_most',
      target: 6,
      days_count: 2,
      days_limit: 'at_most',
      period: 'week',
    });
    expect(goal('bool', { goal: 'reach' })).toMatchObject({
      target: 1,
      days_count: 3,
      days_limit: 'at_least',
      period: 'week',
    });
    expect(goal('bool', { goal: 'reach', which: 'every_n', everyDays: '14' })).toMatchObject({
      target: 1,
      days_count: null,
      every_days: 14,
      period: 'day',
    });
    expect(goal('bool', { goal: 'reach', which: 'weekdays', weekdays: 1 | 4 | 16 })).toMatchObject({ weekdays: 21 });
    expect(goal('level', { goal: 'none', strict: true })).toMatchObject({ direction: 'none', target: null, strict: 1 });
    const levels = picked('level');
    expect(draftOf(withChange(levels, { goal: 'under' })).goal).toMatchObject({
      direction: 'at_most',
      target_level: levels.levels[1]!.id,
    });
  });
});

describe('what follows from a choice', () => {
  test('a goal fills in which way is good', () => {
    const better = (patch: Partial<Form>) => betterOf({ ...picked('number'), ...patch });
    expect(better({ goal: 'reach' })).toBe('higher');
    expect(better({ goal: 'under' })).toBe('lower');
    expect(better({ goal: 'between' })).toBe('neither');
    expect(better({ goal: 'none' })).toBe('lower');
    expect(better({ goal: 'under', counting: 'average' })).toBe('lower');
    expect(better({ goal: 'reach', counting: 'days', condition: 'at_least' })).toBe('higher');
    expect(better({ goal: 'under', counting: 'days', condition: 'at_least' })).toBe('lower');
    expect(better({ goal: 'reach', counting: 'days', condition: 'at_most' })).toBe('lower');
    expect(better({ goal: 'under', counting: 'days', condition: 'at_most' })).toBe('higher');
    expect(betterOf({ ...picked('bool'), goal: 'under' })).toBe('lower');
    expect(withChange(picked('number'), { goal: 'reach' }).better).toBe('higher');
    expect(withChange(picked('number'), { goal: null }).better).toBe('neither');
  });

  test('"none at all" asks for an answer every day, and it stays changeable', () => {
    const quit = withChange(picked('bool'), { goal: 'none' });
    expect(blankDay(quit)).toBe('required');
    expect(isBlankDayChosen(quit)).toBe(true);
    expect(draftOf(quit).answer).toMatchObject({ required: 1, when_blank: 'default' });
    const off = withChange(quit, { blankPicked: 'blank' });
    expect(isBlankDayChosen(off)).toBe(false);
    expect(blankDay(withChange(off, { strict: true }))).toBe('blank');
    // Another goal gives back what the answer starts at, and what was picked by hand stays through all of it.
    expect(blankDay(withChange(quit, { goal: 'reach' }))).toBe('default');
    expect(blankDay(withChange(withChange(off, { goal: 'reach' }), { goal: 'none' }))).toBe('blank');
    expect(blankDay(picked('bool'))).toBe('default');
  });

  test('an answer that can’t have the goal leaves it behind, and finds it as it was', () => {
    const week = picked('number', { goal: 'reach', counting: 'total', target: '100' });
    const rating = withChange(week, { answer: 'scale' });
    expect(rating.goal).toBeNull();
    expect(withChange(rating, { answer: 'number' })).toMatchObject({ goal: 'reach', counting: 'total', target: '100' });
    // A number of days is the same goal for a yes or no; a value a day isn't.
    const days = { goal: 'reach', counting: 'days', daysCount: '4' } as const;
    expect(withChange(picked('number', days), { answer: 'bool' })).toMatchObject({ goal: 'reach', daysCount: '4' });
    expect(withChange(picked('number', { goal: 'reach' }), { answer: 'bool' }).goal).toBeNull();
  });

  test('a total or average goal says how an amount sums up', () => {
    expect(withChange(picked('number'), { goal: 'reach', counting: 'total' }).summary).toBe('total');
    const taps = picked('number', { plusOne: true });
    expect(withChange(taps, { goal: 'under', counting: 'average' }).summary).toBe('average');
  });
});

describe('a day with nothing logged', () => {
  /** What each answer offers, in the order of the table in metric-creator.md: the first is where a new one starts. */
  const OFFERS: readonly [string, Partial<Form>, readonly BlankRule[]][] = [
    ['yes or no', { answer: 'bool' }, ['default', 'blank', 'required']],
    ['an amount with +1', { answer: 'number', plusOne: true }, ['default', 'required']],
    ['a typed amount', { answer: 'number' }, ['blank', 'default', 'last', 'required']],
    ['a rating', { answer: 'scale' }, ['blank', 'required']],
    ['levels', { answer: 'level' }, ['default', 'blank', 'required']],
  ];
  const LEVELS_UP: readonly BlankRule[] = ['blank', 'default', 'required'];
  /** Every goal an answer offers and none, each way it can go, on a new metric. */
  const everyGoalOf = (given: Partial<Form>): Form[] =>
    [{ goal: null }, ...wants(given.answer!)].map((want) => {
      const f = withChange(picked(given.answer!), { ...given, max: '120' });
      return withChange(withChange(f, want), { target: '6', targetHigh: '8', condition: 'at_least' });
    });

  test.each(OFFERS)('%s: what it offers with every goal, and where it starts', (name, given, offers) => {
    for (const f of everyGoalOf(given)) {
      const choices = name === 'levels' && f.better === 'higher' ? LEVELS_UP : offers;
      const which = `${f.goal} ${f.counting}`;
      expect(blankChoices(f), which).toEqual(choices);
      expect(blankDay(f), which).toBe(f.goal === 'none' ? 'required' : choices[0]);
      expect(isBlankDayChosen(f), which).toBe(f.goal === 'none');
    }
  });

  test.each(OFFERS)('%s: each choice is saved, and stays whatever the goal becomes', (_, given, offers) => {
    for (const day of offers) {
      for (const f of everyGoalOf(given)) {
        const mine = withChange(f, { blankPicked: day });
        const draft = draftOf(mine);
        expect(blankDayOf(draft.answer)).toBe(day);
        expect(previewOf(draft, TODAY).issues).toEqual([]);
        expect(blankDay(formOfDraft(draft, TODAY))).toBe(day);
        for (const goal of [null, ...cardsOf(f.answer)]) expect(blankDay(withChange(mine, { goal }))).toBe(day);
      }
    }
  });

  test('a choice the new answer doesn’t offer waits, and comes back with the answer', () => {
    const last = withChange(picked('number'), { blankPicked: 'last' });
    const rating = withChange(last, { answer: 'scale' });
    expect(blankDay(rating)).toBe('blank');
    expect(blankDay(withChange(rating, { answer: 'number' }))).toBe('last');
  });

  test('a saved metric never changes by itself: not with its goal, nor with which way is good', () => {
    for (const def of DEFS!.metrics) {
      const stored = storedDraft(def);
      const was = blankDayOf(stored.answer);
      const f = formOfDraft(stored, TODAY);
      expect(draftOf(f).answer, def.metric.name).toEqual(stored.answer);
      for (const goal of [null, ...cardsOf(f.answer)]) {
        const day = blankDay(withChange(f, { goal }));
        // Only a new "none at all" asks for more than the metric did, and it says so.
        expect(day, `${def.metric.name} ${goal}`).toBe(
          goal === 'none' && stored.goal?.direction !== 'none' ? 'required' : was,
        );
      }
    }
  });

  test('a metric that had "none at all" and no need of an answer keeps it so', () => {
    const quit = storedDraft(defOf('gym'));
    const { draft } = draftOfForm(withChange(formOfDraft(quit, TODAY), { goal: 'none' }));
    expect(draft!.goal!.direction).toBe('none');
    const f = formOfDraft({ ...draft!, answer: { ...draft!.answer, required: 0 } }, TODAY);
    expect(f.goal).toBe('none');
    expect(blankDay(f)).toBe('default');
    expect(isBlankDayChosen(f)).toBe(false);
  });

  test('under "Required" the other choice is kept as it was, but never the last value', () => {
    const weight = withChange(picked('number'), { blankPicked: 'last' });
    const stored = draftOf(weight);
    expect(stored.answer).toMatchObject({ required: 0, when_blank: 'last' });
    const asked = draftOf(withChange(formOfDraft(stored, TODAY), { blankPicked: 'required' }));
    expect(asked.answer).toMatchObject({ required: 1, when_blank: 'blank' });
    const zero = draftOf(withChange(picked('number'), { blankPicked: 'default' }));
    const askedToo = draftOf(withChange(formOfDraft(zero, TODAY), { blankPicked: 'required' }));
    expect(askedToo.answer).toMatchObject({ required: 1, when_blank: 'default' });
  });

  test('no template changes: each starts as it always did', () => {
    const starts = Object.fromEntries(
      TEMPLATES.map((tpl) => [tpl.key, blankDay(formOfTemplate(tpl, TODAY, { id: null, made: null }))]),
    );
    expect(starts).toEqual(Object.fromEntries(TEMPLATES.map((tpl) => [tpl.key, tpl.answer.when_blank ?? 'default'])));
  });
});

describe('problems the form finds itself', () => {
  test('a number that isn’t one, a number missing, days that aren’t whole, a name missing, an answer not picked', () => {
    expect(typed('7,5')).toBe(7.5);
    expect(typed(' ')).toBeUndefined();
    expect(typed('7,5,')).toBeNaN();
    const problems = (f: Form) => draftOfForm(f).problems.map((p) => [p.field, p.key]);
    expect(problems(picked('number', { max: 'lots' }))).toEqual([['max', 'editor.problem.number']]);
    expect(problems(picked('scale', { high: '' }))).toEqual([['high', 'editor.problem.needed']]);
    expect(problems(picked('bool', { goal: 'reach', daysCount: '2.5' }))).toEqual([
      ['daysCount', 'editor.problem.whole'],
    ]);
    expect(problems(picked('bool', { goal: 'reach', which: 'weekdays' }))).toEqual([
      ['weekdays', 'editor.problem.weekdays'],
    ]);
    expect(problems(newForm(' ', TODAY))).toEqual([
      ['name', 'issue.nameLength'],
      ['answer', 'editor.problem.answer'],
    ]);
  });

  test('the validator’s issues show at the field that sets them, on its screen', () => {
    const at = (issue: Partial<Issue>, answer: AnswerKind) =>
      fieldOfIssue({ field: 'x', code: '', reason: '', table: 'metrics', id: '', ...issue }, { answer });
    expect(at({ table: 'metric_versions', field: 'min' }, 'scale')).toBe('low');
    expect(at({ table: 'metric_versions', field: 'min' }, 'number')).toBe('min');
    expect(at({ table: 'metric_levels', field: 'name', id: 'L1' }, 'level')).toBe('level:L1');
    expect(at({ table: 'metric_goals', field: 'target' }, 'level')).toBe('level');
    expect(at({ table: 'metric_goals', field: 'target_high' }, 'number')).toBe('targetHigh');
    expect(at({ table: 'metric_goals', field: 'measure' }, 'number')).toBe('goal');
    expect(at({ table: 'metrics', field: 'name' }, 'number')).toBe('name');
    expect([
      screenOf('name'),
      screenOf('low'),
      screenOf('level:L1'),
      screenOf('targetHigh'),
      screenOf('firstDay'),
    ]).toEqual([1, 2, 2, 3, 4]);
    // A rating whose lowest is not below its highest: refused at "Lowest".
    const refused = previewOf(draftOf(picked('scale', { low: '10', high: '0' })), TODAY);
    expect(refused.issues.map((i) => [fieldOfIssue(i, { answer: 'scale' }), i.code])).toEqual([
      ['low', 'issue.ratingOrder'],
    ]);
  });

  test('a first day before today starts the metric on it', () => {
    const def = previewOf(draftOf(picked('bool', { firstDay: '2026-12-01' })), TODAY).def!;
    expect(liveVersions(def)[0]!.valid_from).toBe('2026-12-01');
    expect(previewOf(draftOf(picked('bool', { firstDay: '2026-12-09' })), TODAY).issues[0]?.code).toBe('issue.future');
  });
});

describe('how it looks on the Log', () => {
  const control = (f: Form) => draftOf(f).answer.log_control;

  test('a rating starts with the one its number of values gives, and picking that one stores no choice', () => {
    const rating = (low: string, high: string, step: string) => picked('scale', { low, high, step });
    expect(controlQuestion(picked('scale'))).toEqual({ choices: ['bar', 'number'], picked: 'bar' }); // 0 to 10 in 0.25s
    expect(controlQuestion(rating('1', '5', '1'))).toEqual({
      choices: ['bar', 'number', 'buttons'],
      picked: 'buttons',
    });
    expect(controlQuestion(rating('0', '100', '1'))).toEqual({ choices: ['bar', 'number'], picked: 'number' });
    const f = rating('1', '5', '');
    expect(control(f)).toBeNull();
    const bar = withChange(f, pickControl(f, 'bar'));
    expect([controlQuestion(bar)?.picked, control(bar)]).toEqual(['bar', 'bar']);
    const back = withChange(bar, pickControl(bar, 'buttons'));
    expect([controlQuestion(back)?.picked, control(back)]).toEqual(['buttons', null]);
  });

  test('an amount asks only between two limits, and starts as a number; +1 asks nothing', () => {
    expect(controlQuestion(picked('number'))).toBeNull(); // from 0, with no highest
    const both = picked('number', { max: '6', amountStep: '0.25', decimals: 2 });
    expect(controlQuestion(both)).toEqual({ choices: ['bar', 'number'], picked: 'number' });
    const bar = withChange(both, pickControl(both, 'bar'));
    expect([controlQuestion(bar)?.picked, control(bar)]).toEqual(['bar', 'bar']);
    // Its limit taken away, a bar has no end to go to: a number again, and none stored.
    const open = withChange(bar, { max: '' });
    expect([controlQuestion(open), control(open)]).toEqual([null, null]);
    expect(controlQuestion(withChange(bar, { plusOne: true }))).toBeNull();
  });

  test('nothing is asked while the range isn’t one: no number, ends out of order, a step of 0', () => {
    for (const patch of [{ low: '' }, { high: 'ten' }, { low: '10', high: '0' }, { step: '0' }] as Partial<Form>[])
      expect(controlQuestion(picked('scale', patch))).toBeNull();
    for (const kind of ['bool', 'level'] as const) expect(controlQuestion(picked(kind))).toBeNull();
  });

  test('each answer keeps its own choice, and none reaches another answer', () => {
    const f = picked('scale');
    const rating = withChange(f, pickControl(f, 'number'));
    expect(control(rating)).toBe('number');
    const amount = withChange(rating, { answer: 'number', max: '6' });
    expect([controlQuestion(amount)?.picked, control(amount)]).toEqual(['number', null]);
    expect(control(withChange(rating, { answer: 'bool' }))).toBeNull();
    expect(control(withChange(amount, { answer: 'scale' }))).toBe('number');
  });
});

describe('editing', () => {
  /** The editor's form of a test metric, as it opens. */
  const opened = (key: string) => formOfDraft(storedDraft(defOf(key)), TODAY);

  test('every metric’s form gives back exactly the metric: an edit that changes nothing writes nothing', () => {
    for (const def of DEFS!.metrics) {
      const before = storedDraft(def);
      const form = formOfDraft(before, TODAY);
      expect(form.answerPicked).toBe(true);
      expect(draftOf(form), def.metric.name).toEqual(before);
    }
  });

  test('a template’s level stored with a description (from a file) keeps its key when left as it was; typed, it is the user’s', () => {
    // Anger as the Alcohol template's levels, the "Low" one with a name and a description of its own.
    seedStore({
      define: (rows) => {
        rows.metrics.find((m) => m.name === 'Anger')!.template_key = 'alcohol';
        const keys = ['none', 'low', 'moderate', 'high'];
        rows.levels.filter((l) => l.name !== '').forEach((l, i) => (l.key = keys[i] ?? null));
      },
    });
    const before = storedDraft(defOf('anger'));
    expect(before.levels.map((l) => [l.key, l.hint])).toContainEqual(['low', 'Brief']);
    expect(draftOf(opened('anger')), 'opened and saved, nothing changes').toEqual(before);
    const form = opened('anger');
    const typedHint = withChange(form, {
      levels: form.levels.map((l) => (l.key === 'low' ? { ...l, hint: 'A drink or two' } : l)),
    });
    expect(draftOf(typedHint).levels.find((l) => l.id === before.levels[1]!.id)).toMatchObject({
      key: null,
      hint: 'A drink or two',
    });
  });

  test('a template from a later version, its description following it with none stored: opened and saved, nothing changes', () => {
    seedStore({
      define: (rows) => {
        Object.assign(
          rows.metrics.find((m) => m.name === 'Anger')!,
          {
            template_key: 'a-template-from-a-later-version',
            hint: null,
            hint_from_template: 1,
          },
        );
      },
    });
    const before = storedDraft(defOf('anger'));
    expect(before.metric).toMatchObject({ hint: null, hint_from_template: 1 });
    expect(draftOf(opened('anger'))).toEqual(before);
    expect(draftOf(withChange(opened('anger'), { hint: 'Mine' })).metric).toMatchObject({
      hint: 'Mine',
      hint_from_template: 0,
    });
  });

  test('what the screens don’t show goes back as it was: a time format, a level’s colour', () => {
    seedStore({
      define: (rows) => {
        rows.levels.find((l) => l.name === 'High')!.color = 'red';
        rows.metrics.find((m) => m.name === 'Sleep')!.icon = 'moon';
      },
    });
    const screen = draftOf(withChange(opened('screen'), { max: '20' }));
    expect(screen.answer.time_format).toBe('hm');
    expect(draftOf(withChange(opened('anger'), { name: 'Rage' })).levels.find((l) => l.name === 'High')?.color).toBe(
      'red',
    );
    expect(draftOf(withChange(opened('sleep'), { name: 'Rest' })).metric.icon).toBe('moon');
  });

  test('"Important" is the priority: on, high; off, normal; a low one stays low until it is switched on', () => {
    expect(draftOf(picked('bool')).metric.priority).toBe('normal');
    expect(draftOf(picked('bool', { important: true })).metric.priority).toBe('high');
    seedStore({
      define: (rows) => {
        rows.metrics.find((m) => m.name === 'Sleep')!.priority = 'high';
        rows.metrics.find((m) => m.name === 'Gym')!.priority = 'low';
      },
    });
    expect(opened('sleep').important).toBe(true);
    expect(draftOf(withChange(opened('sleep'), { important: false })).metric.priority).toBe('normal');
    expect(opened('gym').important).toBe(false);
    expect(draftOf(withChange(opened('gym'), { name: 'Run' })).metric.priority).toBe('low');
    expect(draftOf(withChange(opened('gym'), { important: true })).metric.priority).toBe('high');
    expect(
      draftOf(withChange(withChange(opened('gym'), { important: true }), { important: false })).metric.priority,
    ).toBe('low');
  });

  test('a rating’s new range proposes the same goal on it, until the goal is typed over', () => {
    seedStore({
      defs: {
        ...TEST_DEFS,
        metrics: TEST_METRICS.map((m) =>
          m.key === 'happy' ? { ...m, goal: { measure: 'day', direction: 'at_least', target: 6, ideal: 8 } } : m,
        ),
      },
    });
    const wider = withChange(opened('happy'), { high: '20' });
    expect([wider.target, wider.ideal]).toEqual(['12', '16']);
    const typedOver = withChange(withChange(wider, { target: '13' }), { high: '5' });
    expect([typedOver.target, typedOver.ideal]).toEqual(['13', '4']);
    // An amount's goal never follows its limits.
    expect(withChange(opened('sleep'), { max: '12' }).target).toBe('8');
  });

  test('a retired level stays in the draft, marked, and is not offered to the goal', () => {
    const form = opened('anger');
    const low = form.levels.find((l) => l.name === 'Low')!;
    const retired = withChange(form, {
      goal: 'under',
      level: low.id,
      levels: form.levels.map((l) => (l.id === low.id ? { ...l, retired: true } : l)),
    });
    expect(liveLevels(retired).map((l) => l.name)).toEqual(['None', 'Moderate', 'High']);
    expect(retired.level).not.toBe(low.id);
    expect(draftOf(retired).levels.find((l) => l.id === low.id)?.retired).toBe(true);
  });
});

describe('a goal never overwrites a choice silently', () => {
  /** A stored metric opened in the editor, with "which way is good" set as given. */
  const opened = (key: string, better: 'higher' | 'lower' | 'neither') => {
    const d = structuredClone(storedDraft(defOf(key)));
    d.metric.better = better;
    return formOfDraft(d, TODAY);
  };

  test('a goal fills in "which way is good" only while it says "neither"', () => {
    // Stress-like: less is better, and an average goal doesn't turn it to "higher".
    const stress = withChange(opened('happy', 'lower'), { goal: 'reach', counting: 'average' });
    expect(stress.better).toBe('lower');
    // Coffee-like, turned into a yes/no: its goal goes, its "lower" stays.
    expect(withChange(opened('coffee', 'lower'), { answer: 'bool' }).better).toBe('lower');
    // Water-like: removing its goal keeps "higher".
    expect(withChange(opened('sleep', 'higher'), { goal: null }).better).toBe('higher');
    // "neither" is filled in, and a new metric's goal fills it in again as the goal changes.
    expect(withChange(opened('sleep', 'neither'), { goal: 'reach', counting: 'day' }).better).toBe('higher');
    const fresh = withChange(picked('number'), { goal: 'reach' });
    expect(withChange(fresh, { goal: 'under' }).better).toBe('lower');
    // Once chosen on screen 4, it is the user's.
    const chosen = withChange(fresh, { better: 'higher' });
    expect(withChange(chosen, { goal: 'under' }).better).toBe('higher');
  });

  test('the days that count start as the good ones to get to, and the bad ones to stay under', () => {
    const start = (key: string, better: 'higher' | 'lower', goal: 'reach' | 'under') =>
      withChange(opened(key, better), { goal, counting: 'days' }).condition;
    // At least 4 days a week with 1 coffee or less; at most 2 days with 3 or more.
    expect([start('coffee', 'lower', 'reach'), start('coffee', 'lower', 'under')]).toEqual(['at_most', 'at_least']);
    // At least 4 days with 7 h or more; at most 2 days with 6 h or less.
    expect([start('sleep', 'higher', 'reach'), start('sleep', 'higher', 'under')]).toEqual(['at_least', 'at_most']);
    // While nobody said which way is good, the card does: "or more" both times.
    for (const goal of ['reach', 'under'] as const) {
      expect(picked('number', { goal, counting: 'days' })).toMatchObject({ condition: 'at_least', betterAuto: true });
    }
  });

  test('a goal that contradicts which way is good is asked about', () => {
    const lower = opened('happy', 'lower');
    // Stay under, where more is better: the Goal step asks, until it is changed or kept.
    const against = withChange(opened('happy', 'higher'), { goal: 'under', counting: 'average' });
    expect(against.better).toBe('higher');
    expect(betterConflict(against)).toBe('lower');
    expect(betterConflict(withChange(against, { better: 'lower' }))).toBeNull();
    expect(betterConflict(withChange(against, { betterKept: 'lower' }))).toBeNull();
    expect(betterConflict(withChange(lower, { goal: 'under', counting: 'average' }))).toBeNull();
  });

  test('a goal fills in "total or average" only for a new metric whose summary nobody chose; else it asks', () => {
    const total = { goal: 'reach', counting: 'total' } as const;
    expect(withChange(picked('number'), total).summary).toBe('total');
    expect(withChange(withChange(picked('number'), { summary: 'average' }), total).summary).toBe('average');
    const sleep = withChange(opened('sleep', 'higher'), total);
    expect(sleep.summary).toBe('average');
    expect(summaryConflict(sleep)).toBe('total');
    expect(summaryConflict(withChange(sleep, { summary: 'total' }))).toBeNull();
    expect(summaryConflict(withChange(sleep, { summaryKept: 'total' }))).toBeNull();
    expect(summaryConflict(withChange(opened('sleep', 'higher'), { goal: 'under', counting: 'average' }))).toBeNull();
  });
});

describe('a template’s metric keeps every field its template sets', () => {
  const tpl = (key: string) => templateOf(key)!;
  const formOf = (d: MetricDraft) => formOfNew(d, TODAY, null);

  test('untouched, the form gives back the template’s whole draft: the metric, the answer and the levels', () => {
    for (const t of TEMPLATES) {
      const d = draftOfTemplate(t, TODAY, null);
      expect(draftOf(formOf(d)), t.key).toEqual(d);
    }
    // What the bug lost: an amount's step, a time's format and what a day with nothing logged reads as.
    expect(draftOfTemplate(tpl('sleep'), TODAY, null).answer).toMatchObject({ step: 0.5 });
    expect(draftOfTemplate(tpl('screenTime'), TODAY, null).answer).toMatchObject({ step: 0.25, time_format: 'hm' });
    expect(draftOfTemplate(tpl('exercise'), TODAY, null).answer).toMatchObject({ empty_value: 0 });
  });

  test('after Back, Next and changes on other screens, and another answer and back', () => {
    for (const key of ['sleep', 'screenTime', 'coffee', 'exercise', 'mood', 'alcohol']) {
      const d = draftOfTemplate(tpl(key), TODAY, null);
      let f = formOf(d);
      f = withChange(f, { name: 'Mine', goal: 'reach', target: '3' });
      f = withChange(f, { goal: null, blankPicked: 'required', icon: null, important: true });
      f = withChange(f, { answer: f.answer === 'bool' ? 'number' : 'bool' });
      f = withChange(f, { answer: d.answer.type });
      expect(draftOf(f).answer, key).toEqual({ ...d.answer, required: 1 });
    }
  });

  test('another kind of answer drops the fields of the old kind', () => {
    const sleep = formOf(draftOfTemplate(tpl('screenTime'), TODAY, null));
    const rating = draftOf(withChange(sleep, { answer: 'scale' })).answer;
    expect(rating).toMatchObject({ type: 'scale', time_format: null, empty_value: null, step: 0.25 });
    const yesNo = draftOf(withChange(sleep, { answer: 'bool' })).answer;
    expect(yesNo).toMatchObject({ type: 'bool', time_format: null, step: null, unit: null });
  });
});

describe('an amount’s step', () => {
  const amount = (patch: Partial<Form> = {}) => picked('number', patch);

  test('starts at 1, stored as none; blank is 1; apart from the rating’s, which starts at 0.25', () => {
    expect(amount().amountStep).toBe('1');
    expect(amount().step).toBe('0.25');
    expect(draftOf(amount()).answer.step).toBeNull();
    expect(draftOf(amount({ amountStep: '' })).answer.step).toBeNull();
    expect(draftOf(amount({ amountStep: '0.5', decimals: 1 })).answer.step).toBe(0.5);
    expect(draftOf(amount({ amountStep: '0,5', decimals: 1 })).answer.step).toBe(0.5);
    // A rating keeps its own step, and the amount's never reaches it.
    const rating = withChange(amount({ amountStep: '5' }), { answer: 'scale' });
    expect(draftOf(rating).answer.step).toBe(0.25);
    expect(draftOfForm(amount({ amountStep: 'half' })).problems).toEqual([
      { field: 'amountStep', key: 'editor.problem.number' },
    ]);
  });

  test('with +1, “Each +1 adds” moves it: the step is hidden and stays as it was', () => {
    const coffee = formOfNew(draftOfTemplate(templateOf('coffee')!, TODAY, null), TODAY, null);
    expect(draftOf(withChange(coffee, { amountStep: '7' })).answer.step).toBe(1);
    expect(draftOf(withChange(amount({ amountStep: '7' }), { plusOne: true })).answer.step).toBeNull();
  });

  test('a time’s step is shown and read as a time', () => {
    const screen = formOfNew(draftOfTemplate(templateOf('screenTime')!, TODAY, null), TODAY, null);
    expect(screen.amountStep).toBe('0:15');
    expect(draftOf(withChange(screen, { amountStep: '0:30' })).answer.step).toBe(0.5);
    expect(draftOf(withChange(screen, { amountStep: '1:00' })).answer.step).toBe(1);
  });

  test('leaving the step or “Each +1 adds” raises Decimals to what it needs, up to 3; “as typed” has no limit', () => {
    expect(decimalsToFit(amount({ decimals: 0, amountStep: '0.5' }))).toEqual({ decimals: 1 });
    expect(decimalsToFit(amount({ decimals: 1, amountStep: '0.125' }))).toEqual({ decimals: 3 });
    expect(decimalsToFit(amount({ decimals: 2, amountStep: '0.5' }))).toBeNull();
    expect(decimalsToFit(amount({ decimals: null, amountStep: '0.125' }))).toBeNull();
    expect(decimalsToFit(amount({ decimals: 0, amountStep: '0.0001' }))).toBeNull();
    expect(decimalsToFit(amount({ decimals: 0, plusOne: true, increment: '0.5' }))).toEqual({ decimals: 1 });
  });

  test('Decimals lowered below the step’s, or a step finer than 3 decimals: said at the field, and not saved', () => {
    expect(draftOfForm(amount({ decimals: 0, amountStep: '0.5' })).problems).toEqual([
      { field: 'decimals', key: 'editor.problem.stepDecimals', values: { count: 1 } },
    ]);
    expect(draftOfForm(amount({ decimals: 1, amountStep: '0.25' })).problems).toEqual([
      { field: 'decimals', key: 'editor.problem.stepDecimals', values: { count: 2 } },
    ]);
    // "Each +1 adds 0.5" with whole numbers: a total of 1.5 couldn't be typed on its card.
    expect(draftOfForm(amount({ decimals: 0, plusOne: true, increment: '0.5' })).problems).toEqual([
      { field: 'decimals', key: 'editor.problem.stepDecimals', values: { count: 1 } },
    ]);
    expect(draftOfForm(amount({ decimals: null, amountStep: '0.0001' })).problems).toEqual([
      { field: 'amountStep', key: 'editor.problem.stepTooFine', values: { max: 3 } },
    ]);
    expect(draftOfForm(amount({ decimals: 3, plusOne: true, increment: '0.0005' })).problems).toEqual([
      { field: 'increment', key: 'editor.problem.stepTooFine', values: { max: 3 } },
    ]);
    expect(draftOfForm(amount({ decimals: 3, amountStep: '0.125' })).problems).toEqual([]);
    expect(draftOfForm(amount({ decimals: null, amountStep: '0.125' })).problems).toEqual([]);
  });

  test('a metric saved before the rule, left as it was, is not held back by it', () => {
    const stored = storedDraft(defOf('coffee'));
    const before = {
      ...stored,
      answer: { ...stored.answer, input: 'increment' as const, increment: 0.5, decimals: 0 },
    };
    const f = formOfDraft(before, TODAY);
    expect(draftOfForm(withChange(f, { name: 'Coffees' })).problems).toEqual([]);
    expect(draftOfForm(withChange(f, { increment: '0.25' })).problems).toMatchObject([{ field: 'decimals' }]);
  });

  test('editing only the name of a metric with a step, a time format and a default’s value changes nothing else', () => {
    const stored = storedDraft(defOf('screen'));
    const before: MetricDraft = {
      ...stored,
      answer: { ...stored.answer, step: 0.25, time_format: 'hm', empty_value: 0, when_blank: 'default', decimals: 2 },
    };
    const renamed = draftOf(withChange(formOfDraft(before, TODAY), { name: 'Screens' }));
    expect(fieldsChanged(before, renamed).map((c) => c.field)).toEqual(['name']);
    // A step of none (1) stays none.
    const plain = storedDraft(defOf('coffee'));
    expect(plain.answer.step).toBeNull();
    const kept = draftOf(withChange(formOfDraft(plain, TODAY), { name: 'Rest' }));
    expect(fieldsChanged(plain, kept).map((c) => c.field)).toEqual(['name']);
    // Its step changed: only the step.
    const stepped = draftOf(withChange(formOfDraft(before, TODAY), { amountStep: '0:30' }));
    expect(fieldsChanged(before, stepped)).toEqual([{ field: 'step', before: 0.25, after: 0.5 }]);
  });
});
