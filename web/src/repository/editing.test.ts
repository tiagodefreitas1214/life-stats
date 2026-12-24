// What every Repository does when a metric is created, changed and undone (step 5.4a), run on the fake and on
// LocalRepository: a test per row of the spec's change table, the Clarifications' "from a day means from that day
// on", and undo. After each test no logged value or +1 row has changed, and the rows underneath pass checkRows /
// checkModel. The suite is in this test file, not in a helper module: see contract.test.ts.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { goalOn, levelById, versionOn, type MetricDef } from '../metrics/defs';
import { readDay } from '../metrics/reading';
import type { Row } from '../db/driver';
import { newId } from '../model/ids';
import { metricId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { draftOfForm, formOfTemplate } from '../editor/form';
import { templateText } from '../templates/names';
import { TEMPLATES } from '../templates/templates';
import { answerWith, draftOf, MetricRefused, planEdit } from './edit';
import { ENDING } from './goals';
import type { AnswerFields, EditChoices, GoalDraft, MetricDraft, Repository } from './types';
import { ANSWER_COLUMNS } from './versions';

const START = '2026-11-01';
const id = metricId;

/** A goal draft: an ending row's columns with these over them. */
const goal = (p: Partial<GoalDraft>): GoalDraft => ({ ...ENDING, target_level: null, ideal_level: null, ...p });

/** A new metric's draft: these fields of its answer, the defaults for the rest. */
function newDraft(answer: Partial<AnswerFields> & Pick<AnswerFields, 'type'>, extra: Partial<MetricDraft> = {}) {
  const draft: MetricDraft = {
    metric: {
      name: 'Meditation',
      short_name: null,
      icon: null,
      color: null,
      hint: null,
      category_id: null,
      priority: 'normal',
      better: 'neither',
      summary: null,
      in_records: 1,
    },
    firstDay: '2026-12-01',
    answer: answerWith(answer),
    levels: [],
    goal: null,
    ...extra,
  };
  return draft;
}

/** Three levels with new ids. */
const threeLevels = () =>
  ['Calm', 'Tense', 'Angry'].map((name) => ({ id: newId(), name, hint: null, color: null, retired: false }));

/** The refusal's fields, or [] when it was not refused. */
async function refusedAt(promise: Promise<unknown>): Promise<string[]> {
  try {
    await promise;
    return [];
  } catch (e) {
    if (e instanceof MetricRefused) return e.issues.map((i) => i.field);
    throw e;
  }
}

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' creates, changes and undoes metrics', () => {
    let subject: Subject;
    let repo: Repository;
    let logged: Row[];

    /** A metric as the repository gives it, by a test key or an id. */
    const def = async (key: string): Promise<MetricDef> => {
      const found = (await repo.getDefinitions()).metrics.find((m) => m.metric.id === key || m.metric.id === id(key));
      if (!found) throw new Error('no metric ' + key);
      return found;
    };
    /** The metric changed as `change` says, from `from`. */
    const edit = async (key: string, change: (d: MetricDraft) => void, choices: Partial<EditChoices> = {}) => {
      const before = await def(key);
      const draft = structuredClone(draftOf(before));
      change(draft);
      return repo.editMetric(before.metric.id, draft, { from: '2026-12-10', ...choices });
    };
    const history = async (key: string) => repo.getHistory((await def(key)).metric.id);
    const levelId = async (key: string, level: string) => (await def(key)).levels.find((l) => l.name === level)!.id;

    beforeEach(async () => {
      subject = await makeRepository();
      repo = subject.repo;
      const anger = async (level: string) => ({ level: await levelId('anger', level) });
      await repo.saveValues('2026-11-20', {
        [id('sleep')]: { value: 7 },
        [id('coffee')]: { value: 2 },
        [id('happy')]: { value: 6 },
        [id('anger')]: await anger('Low'),
        [id('gym')]: { value: 1 },
        [id('read')]: { value: 1 },
      });
      await repo.saveValues('2026-12-05', {
        [id('sleep')]: { value: 8 },
        [id('coffee')]: { value: 3 },
        [id('happy')]: { value: 4.5 },
        [id('anger')]: await anger('High'),
        [id('gym')]: { value: 0 },
      });
      await repo.saveValues('2026-12-15', { [id('sleep')]: { value: 6.5 }, [id('happy')]: { value: 8 } });
      logged = await subject.logged();
    });

    afterEach(async () => {
      expect(await subject.logged()).toEqual(logged);
      expect(await subject.problems()).toEqual([]);
    });

    // ------------------------------------------------------------ creating

    test('a metric made from each template, through the creator, keeps every field of its template’s answer', async () => {
      for (const tpl of TEMPLATES) {
        const { draft } = draftOfForm(formOfTemplate(tpl, '2026-12-08', { id: null, made: null }));
        // Its own name: the tests' metrics already have some of the templates' (Sleep, Coffee).
        const made = await repo.createMetric({
          ...draft!,
          metric: { ...draft!.metric, name: tpl.key + ' (template)' },
        });
        const unit = tpl.unit ? templateText('en', tpl.key, 'unit') : null;
        const want = answerWith({ ...tpl.answer, unit, required: 0 });
        const saved = made.versions.at(-1)!;
        for (const c of ANSWER_COLUMNS) expect(saved[c], tpl.key + ': ' + c).toEqual(want[c]);
      }
    });

    test('a metric of each answer is created whole, at the end, with "created" as its history', async () => {
      const levels = threeLevels();
      const drafts = [
        newDraft(
          { type: 'bool', yes_label: 'Sat' },
          {
            goal: goal({
              measure: 'day',
              direction: 'at_least',
              target: 1,
              days_count: 3,
              days_limit: 'at_least',
              period: 'week',
            }),
          },
        ),
        newDraft(
          { type: 'number', unit: 'min', min: 0, decimals: 0 },
          {
            metric: { ...newDraft({ type: 'number' }).metric, name: 'Walk', summary: 'average' },
            goal: goal({ measure: 'average', direction: 'at_least', target: 20, ideal: 30, period: 'week' }),
          },
        ),
        newDraft(
          { type: 'scale', min: 0, max: 10, step: 1 },
          { metric: { ...newDraft({ type: 'scale' }).metric, name: 'Calm' } },
        ),
        newDraft(
          { type: 'level', required: 1, when_blank: 'default' },
          {
            metric: { ...newDraft({ type: 'level' }).metric, name: 'Temper' },
            levels,
            goal: goal({ direction: 'none' }),
          },
        ),
      ];
      for (const draft of drafts) {
        const made = await repo.createMetric(draft);
        const defs = await repo.getDefinitions();
        expect(defs.metrics.at(-1)?.metric.id).toBe(made.metric.id);
        expect(made.metric.name).toBe(draft.metric.name);
        expect(made.versions).toHaveLength(1);
        expect(made.versions[0]).toMatchObject({ valid_from: '2026-12-01', ...draft.answer });
        expect(made.goals.length).toBe(draft.goal ? 1 : 0);
        expect((await repo.getHistory(made.metric.id)).map((c) => c.kind)).toEqual(['create']);
      }
      const temper = await def((await repo.getDefinitions()).metrics.at(-1)!.metric.id);
      expect(temper.levels.map((l) => [l.name, l.score, l.from_day])).toEqual([
        ['Calm', 0, null],
        ['Tense', 1, null],
        ['Angry', 2, null],
      ]);
      expect(temper.goals[0]).toMatchObject({ direction: 'none', target: null });
    });

    test('a levels goal names its level: its target is that level’s score', async () => {
      const levels = threeLevels();
      const made = await repo.createMetric(
        newDraft(
          { type: 'level' },
          { levels, goal: goal({ measure: 'day', direction: 'at_most', target_level: levels[1]!.id, period: 'day' }) },
        ),
      );
      expect(made.goals[0]?.target).toBe(1);
      expect(draftOf(made).goal?.target_level).toBe(levels[1]!.id);
    });

    test('a draft the validator refuses is refused at its field, and nothing is written', async () => {
      const before = await repo.getDefinitions();
      expect(
        await refusedAt(
          repo.createMetric({
            ...newDraft({ type: 'bool' }),
            metric: { ...newDraft({ type: 'bool' }).metric, name: ' ' },
          }),
        ),
      ).toEqual(['name']);
      expect(await refusedAt(repo.createMetric(newDraft({ type: 'scale', min: 5, max: 1 })))).toEqual(['min']);
      expect(
        await refusedAt(repo.createMetric(newDraft({ type: 'level' }, { levels: threeLevels().slice(0, 1) }))),
      ).toEqual(['levels']);
      expect(
        await refusedAt(
          repo.createMetric(
            newDraft(
              { type: 'scale', min: 0, max: 5 },
              { goal: goal({ measure: 'day', direction: 'at_least', target: 8 }) },
            ),
          ),
        ),
      ).toEqual(['target']);
      expect(await refusedAt(repo.createMetric(newDraft({ type: 'bool' }, { firstDay: '2999-01-01' })))).toEqual([
        'first_day',
      ]);
      expect(await refusedAt(edit('sleep', (d) => (d.metric.name = '')))).toEqual(['name']);
      expect(await repo.getDefinitions()).toEqual(before);
      expect(await history('sleep')).toEqual([]);
    });

    // ------------------------------------------------------------ the change table

    test('name, description, icon, colour, category and priority change in place, on every day', async () => {
      const before = await def('sleep');
      const mood = (await repo.getDefinitions()).categories.find((c) => c.name === 'Mood')!.id;
      const after = await edit('sleep', (d) => {
        Object.assign(d.metric, { name: 'Rest', hint: 'In bed', icon: 'moon', color: 'teal', priority: 'high' });
        d.metric.category_id = mood;
      });
      expect(after.metric).toMatchObject({
        name: 'Rest',
        hint: 'In bed',
        icon: 'moon',
        color: 'teal',
        priority: 'high',
        category_id: mood,
      });
      expect(after.versions).toEqual(before.versions);
      // A new category puts it at that category's end.
      const defs = await repo.getDefinitions();
      expect(defs.metrics.filter((m) => m.metric.category_id === mood).at(-1)?.metric.id).toBe(id('sleep'));
      const [entry] = await history('sleep');
      expect(entry?.kind).toBe('edit');
      expect(entry?.fields.map((f) => f.field)).toEqual(['name', 'icon', 'color', 'hint', 'category_id', 'priority']);
    });

    test('a goal changes from a day: the days before keep the goal they had', async () => {
      const after = await edit('coffee', (d) => (d.goal!.target = 10), { from: '2026-12-07' });
      expect(goalOn(after, '2026-12-06')?.target).toBe(14);
      expect(goalOn(after, '2026-12-07')?.target).toBe(10);
      expect(after.goals.filter((g) => !g.deleted_at)).toHaveLength(2);
    });

    // ------------------------------------------------------------ goal history (step 5.5)

    /** The live goal rows: their first day and target, in order. */
    const goals = (d: MetricDef) =>
      d.goals
        .filter((g) => !g.deleted_at)
        .sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1))
        .map((g) => [g.valid_from, g.target]);

    test('a goal from a day before a later goal replaces it; the undo brings both back', async () => {
      await edit('coffee', (d) => (d.goal!.target = 10), { from: '2026-12-07' });
      const after = await edit('coffee', (d) => (d.goal!.target = 12), { from: '2026-12-01' });
      expect(goals(after)).toEqual([
        [START, 14],
        ['2026-12-01', 12],
      ]);
      const [change] = await history('coffee');
      expect(change!.from).toBe('2026-12-01');
      expect(goals(await repo.undoChange(change!.id))).toEqual([
        [START, 14],
        ['2026-12-07', 10],
      ]);
    });

    test('a goal since the start replaces every goal row, from the first day; the undo brings them all back', async () => {
      await edit('coffee', (d) => (d.goal!.target = 10), { from: '2026-12-07' });
      const after = await edit('coffee', (d) => (d.goal!.target = 12), { goalFrom: 'start' });
      expect(goals(after)).toEqual([[START, 12]]);
      const [change] = await history('coffee');
      expect(change!.from).toBe(START); // nothing else was dated
      expect(goals(await repo.undoChange(change!.id))).toEqual([
        [START, 14],
        ['2026-12-07', 10],
      ]);
      // Today's goal, unchanged, since the start: the earlier one gives way.
      expect(goals(await edit('coffee', () => {}, { goalFrom: 'start' }))).toEqual([[START, 10]]);
    });

    test('a rating’s goal since the start is written again on each of its ranges', async () => {
      await edit(
        'happy',
        (d) => (d.goal = goal({ measure: 'average', direction: 'at_least', target: 6, period: 'week' })),
        { from: START },
      );
      await edit(
        'happy',
        (d) => {
          Object.assign(d.answer, { min: 0, max: 5 });
          d.goal!.target = 3;
        },
        { from: '2026-12-01' },
      );
      const after = await edit('happy', (d) => (d.goal!.target = 4), { goalFrom: 'start' });
      expect(goals(after)).toEqual([
        [START, 8],
        ['2026-12-01', 4],
      ]);
      const [change] = await history('happy');
      expect(goals(await repo.undoChange(change!.id))).toEqual([
        [START, 6],
        ['2026-12-01', 3],
      ]);
    });

    test('since the start means since the measurement in force began: days measured another way keep theirs', async () => {
      await edit(
        'sleep',
        (d) => {
          Object.assign(d.answer, { unit: 'min', max: 1440 });
          d.goal = goal({ measure: 'average', direction: 'at_least', target: 420, period: 'week' });
        },
        { from: '2026-12-01', unit: 'size' },
      );
      const after = await edit('sleep', (d) => (d.goal!.target = 450), { goalFrom: 'start' });
      expect(goals(after)).toEqual([
        [START, 8],
        ['2026-12-01', 450],
      ]);
      const [change] = await history('sleep');
      expect(change!.from).toBe('2026-12-01');
      expect(goals(await repo.undoChange(change!.id))).toEqual([
        [START, 8],
        ['2026-12-01', 420],
      ]);
    });

    test('required starts a version from a day; the days before keep their rule', async () => {
      const after = await edit('happy', (d) => (d.answer.required = 1), { from: '2026-12-01' });
      expect(versionOn(after, '2026-11-30')?.required).toBe(0);
      expect(versionOn(after, '2026-12-01')?.required).toBe(1);
    });

    test('what shows when nothing is logged starts a version from a day', async () => {
      const after = await edit('screen', (d) => (d.answer.when_blank = 'last'), { from: '2026-12-01' });
      expect(versionOn(after, '2026-11-30')?.when_blank).toBe('blank');
      expect(versionOn(after, '2026-12-01')?.when_blank).toBe('last');
    });

    test('average or total is the same on every day: no new version', async () => {
      const before = await def('sleep');
      const after = await edit('sleep', (d) => (d.metric.summary = 'total'));
      expect(after.metric.summary).toBe('total');
      expect(after.versions).toEqual(before.versions);
    });

    test('an amount’s limits, wider or narrower, change in place; values outside stay', async () => {
      const before = await def('coffee');
      // 3 cups were logged on 5 December: it stays, outside the new limit.
      const after = await edit('coffee', (d) => (d.answer.max = 2));
      expect(after.versions.map((v) => [v.id, v.max])).toEqual(before.versions.map((v) => [v.id, 2]));
      const wider = await edit('coffee', (d) => (d.answer.max = 30));
      expect(wider.versions.map((v) => [v.id, v.max])).toEqual(before.versions.map((v) => [v.id, 30]));
    });

    test('a goal that no longer fits narrower limits refuses the change', async () => {
      expect(await refusedAt(edit('sleep', (d) => (d.answer.max = 7.5)))).toEqual(['target']);
    });

    test('the unit’s spelling and the words change on every version that measures the same way, and no other', async () => {
      await edit('coffee', (d) => (d.answer.unit = 'mugs'), { from: '2026-12-01', unit: 'size' });
      const after = await edit('coffee', (d) => (d.answer.unit = 'mug'), { unit: 'spelling' });
      expect(versionOn(after, '2026-11-30')?.unit).toBe('cups');
      expect(versionOn(after, '2026-12-01')?.unit).toBe('mug');
      const read = await edit('read', (d) => (d.answer.yes_label = 'Read a book'));
      expect(read.versions.map((v) => v.yes_label)).toEqual(['Read a book']);
    });

    test('how a rating looks on the Log changes in place: no new version, a History entry, and Undo', async () => {
      // Its range changed on 10 December, so the metric has two versions: the look is the same on both.
      await edit('happy', (d) => {
        d.answer.min = 1;
        d.goal = null;
      });
      const before = await def('happy');
      const looks = async () => (await def('happy')).versions.map((v) => v.log_control);
      await edit('happy', (d) => (d.answer.log_control = 'number'));
      expect(await looks()).toEqual(['number', 'number']);
      const [entry] = await history('happy');
      expect(entry).toMatchObject({ kind: 'edit', fields: [{ field: 'log_control', before: null, after: 'number' }] });
      await repo.undoChange(entry!.id);
      const after = await def('happy');
      expect(await looks()).toEqual([null, null]);
      const plain = (d: MetricDef) => d.versions.map((v) => ({ ...v, updated_at: '' }));
      expect(plain(after)).toEqual(plain(before)); // the same versions, and nothing else of them changed
      expect(after.goals).toEqual(before.goals);
    });

    test('an amount can look like a bar; a yes/no has no such choice, and is refused at it', async () => {
      const sleep = await edit('sleep', (d) => (d.answer.log_control = 'bar'));
      expect(sleep.versions.map((v) => v.log_control)).toEqual(['bar']);
      expect(await refusedAt(edit('gym', (d) => (d.answer.log_control = 'bar')))).toEqual(['log_control']);
    });

    test('a new unit text needs to say whether it is the same unit or another size', async () => {
      expect(await refusedAt(edit('coffee', (d) => (d.answer.unit = 'mugs')))).toEqual(['unit']);
    });

    test('typed or +1 starts a version from a day', async () => {
      const after = await edit('coffee', (d) => Object.assign(d.answer, { input: 'increment', increment: 1 }));
      expect(versionOn(after, '2026-12-09')?.input).toBe('value');
      expect(versionOn(after, '2026-12-10')).toMatchObject({ input: 'increment', increment: 1 });
    });

    test('a rating’s new range starts a version, and its goal is written again on it by percentage', async () => {
      await edit(
        'happy',
        (d) => (d.goal = goal({ measure: 'average', direction: 'at_least', target: 6, period: 'week' })),
        {
          from: START,
        },
      );
      // The editor proposes the same goal on the new range: 6 of 10 is 3 of 5.
      const after = await edit(
        'happy',
        (d) => {
          Object.assign(d.answer, { min: 0, max: 5 });
          d.goal!.target = 3;
        },
        { from: '2026-12-01' },
      );
      expect(versionOn(after, '2026-11-30')).toMatchObject({ min: 0, max: 10 });
      expect(versionOn(after, '2026-12-01')).toMatchObject({ min: 0, max: 5 });
      expect(goalOn(after, '2026-11-30')?.target).toBe(6);
      expect(goalOn(after, '2026-12-01')?.target).toBe(3);
    });

    test('a goal left on the old range is refused when it doesn’t fit the new one', async () => {
      await edit('happy', (d) => (d.goal = goal({ measure: 'day', direction: 'at_least', target: 8 })), {
        from: START,
      });
      expect(
        await refusedAt(edit('happy', (d) => Object.assign(d.answer, { min: 0, max: 5 }), { from: '2026-12-01' })),
      ).toContain('target');
    });

    test('a new type or a unit of another size starts a version, and the old goal ends unless the draft sets one', async () => {
      const sleep = await edit(
        'sleep',
        (d) => {
          d.answer.unit = 'min';
          d.goal = null;
        },
        { from: '2026-12-01', unit: 'size' },
      );
      expect(versionOn(sleep, '2026-11-30')?.unit).toBe('h');
      expect(versionOn(sleep, '2026-12-01')?.unit).toBe('min');
      expect(goalOn(sleep, '2026-11-30')?.target).toBe(8);
      expect(goalOn(sleep, '2026-12-01')).toBeNull();

      const gym = await edit(
        'gym',
        (d) => {
          d.answer = answerWith({ type: 'number', unit: 'sessions', min: 0, max: 5, decimals: 0, required: 1 });
          d.goal = goal({ measure: 'total', direction: 'at_least', target: 3, period: 'week' });
        },
        { from: '2026-12-01' },
      );
      expect(versionOn(gym, '2026-11-30')?.type).toBe('bool');
      expect(versionOn(gym, '2026-12-01')?.type).toBe('number');
      expect(goalOn(gym, '2026-11-30')?.days_count).toBe(2);
      expect(goalOn(gym, '2026-12-01')).toMatchObject({ measure: 'total', target: 3 });
    });

    test('levels renamed or added keep every value on its level; one added starts on its day', async () => {
      const low = await levelId('anger', 'Low');
      const extreme = newId();
      const after = await edit('anger', (d) => {
        d.levels.find((l) => l.id === low)!.name = 'Mild';
        d.levels.push({ id: extreme, name: 'Extreme', hint: null, color: null, retired: false });
      });
      expect(after.levels.map((l) => [l.name, l.score, l.from_day])).toEqual([
        ['None', 0, null],
        ['Mild', 1, null],
        ['Moderate', 2, null],
        ['High', 3, null],
        ['Extreme', 4, '2026-12-10'],
      ]);
      expect(levelById(after, low)?.name).toBe('Mild');
    });

    test('levels put in another order after values were logged keep their ranking unless the ranking is asked for', async () => {
      const low = await levelId('anger', 'Low');
      const order = (d: MetricDraft) => {
        const [none, l, moderate, high] = d.levels;
        d.levels = [none!, moderate!, l!, high!];
      };
      await edit('anger', (d) => (d.goal = goal({ measure: 'day', direction: 'at_most', target_level: low })), {
        from: START,
      });
      const screen = await edit('anger', order);
      expect(screen.levels.map((l) => [l.name, l.score])).toEqual([
        ['None', 0],
        ['Moderate', 2],
        ['Low', 1],
        ['High', 3],
      ]);
      const ranked = await edit('anger', (d) => d.levels.reverse(), { levelOrder: 'ranking' });
      expect(ranked.levels.map((l) => [l.name, l.score])).toEqual([
        ['High', 0],
        ['Low', 1],
        ['Moderate', 2],
        ['None', 3],
      ]);
      // The goal still names Low, on every goal row.
      const lowScore = levelById(ranked, low)!.score;
      expect(ranked.goals.filter((g) => g.direction === 'at_most').map((g) => g.target)).toEqual([lowScore]);
      // Undone, the scores and the goal go back.
      const [entry] = await history('anger');
      const back = await repo.undoChange(entry!.id);
      expect(back.levels.map((l) => [l.name, l.score])).toEqual(screen.levels.map((l) => [l.name, l.score]));
      expect(goalOn(back, '2026-12-10')?.target).toBe(1);
    });

    test('levels put in another order with nothing logged follow the screen', async () => {
      const made = await repo.createMetric(newDraft({ type: 'level' }, { levels: threeLevels() }));
      const after = await edit(made.metric.id, (d) => d.levels.reverse());
      expect(after.levels.map((l) => [l.name, l.score])).toEqual([
        ['Angry', 0],
        ['Tense', 1],
        ['Calm', 2],
      ]);
    });

    test('a level removed is retired from a day: the days that used it keep it', async () => {
      const high = await levelId('anger', 'High');
      const after = await edit('anger', (d) => (d.levels = d.levels.filter((l) => l.id !== high)));
      expect(levelById(after, high)).toMatchObject({ retired_from: '2026-12-10', deleted_at: null });
      const [dec5] = await repo.getLog({ from: '2026-12-05', to: '2026-12-05' });
      expect(dec5?.values[id('anger')]?.level_id).toBe(high);
    });

    // ------------------------------------------------------------ from a day means from that day on

    test('a change from a day reaches later versions field by field; a later version keeps what a change set on it', async () => {
      await edit('happy', (d) => (d.answer.required = 1), { from: '2026-12-10' });
      // The range from 1 December reaches the version of 10 December, which keeps its "required".
      let after = await edit('happy', (d) => Object.assign(d.answer, { min: 0, max: 5 }), { from: '2026-12-01' });
      expect(versionOn(after, '2026-11-30')).toMatchObject({ max: 10, required: 0 });
      expect(versionOn(after, '2026-12-05')).toMatchObject({ max: 5, required: 0 });
      expect(versionOn(after, '2026-12-12')).toMatchObject({ max: 5, required: 1 });
      // A range from 25 November stops on 1 December, where a change set a range of its own.
      after = await edit('happy', (d) => (d.answer.max = 8), { from: '2026-11-25' });
      expect(versionOn(after, '2026-11-26')).toMatchObject({ max: 8 });
      expect(versionOn(after, '2026-12-05')).toMatchObject({ max: 5 });
      expect(versionOn(after, '2026-12-12')).toMatchObject({ max: 5, required: 1 });
      // A range from 5 December reaches 10 December, which still keeps its "required".
      after = await edit('happy', (d) => (d.answer.max = 6), { from: '2026-12-05' });
      expect(versionOn(after, '2026-12-04')).toMatchObject({ max: 5 });
      expect(versionOn(after, '2026-12-12')).toMatchObject({ max: 6, required: 1 });
      // Turning "required" off from a day before it changes nothing: the version of 10 December set its own.
      const unchanged = await edit('happy', (d) => (d.answer.required = 0), { from: '2026-11-25' });
      expect(versionOn(unchanged, '2026-12-12')).toMatchObject({ required: 1 });
    });

    test('a range change dated before the rating existed is refused', async () => {
      await edit('screen', (d) => (d.answer = answerWith({ type: 'scale', min: 0, max: 10 })), { from: '2026-12-01' });
      expect(await refusedAt(edit('screen', (d) => (d.answer.max = 5), { from: '2026-11-20' }))).toEqual(['from']);
    });

    // ------------------------------------------------------------ the first day

    test('moving the first day moves the goal that started on it, both ways', async () => {
      let after = await edit('coffee', (d) => (d.firstDay = '2026-10-01'), { from: '2026-10-01' });
      expect(after.versions.filter((v) => !v.deleted_at).map((v) => v.valid_from)).toEqual(['2026-10-01']);
      expect(after.goals.filter((g) => !g.deleted_at).map((g) => g.valid_from)).toEqual(['2026-10-01']);
      after = await edit('coffee', (d) => (d.firstDay = '2026-11-15'), { from: '2026-11-15' });
      expect(after.goals.filter((g) => !g.deleted_at).map((g) => g.valid_from)).toEqual(['2026-11-15']);
      expect(goalOn(after, '2026-11-15')?.target).toBe(14);
    });

    test('the first day can’t go past the next version', async () => {
      await edit('happy', (d) => (d.answer.required = 1), { from: '2026-12-01' });
      expect(await refusedAt(edit('happy', (d) => (d.firstDay = '2026-12-02'), { from: '2026-12-02' }))).toEqual([
        'first_day',
      ]);
    });

    // ------------------------------------------------------------ the order

    test('a metric moves within its category, and the order is not history', async () => {
      const body = (await def('sleep')).metric.category_id;
      const names = async () =>
        (await repo.getDefinitions()).metrics.filter((m) => m.metric.category_id === body).map((m) => m.metric.name);
      await repo.moveMetric(id('coffee'), id('sleep'));
      expect(await names()).toEqual(['Coffee', 'Sleep', 'Gym', 'Screen time']);
      await repo.moveMetric(id('coffee'), null);
      expect(await names()).toEqual(['Sleep', 'Gym', 'Screen time', 'Coffee']);
      expect(await history('coffee')).toEqual([]);
    });

    test('a metric dropped in another category lands where it was dropped, as one History entry; "Other" keeps none', async () => {
      const categories = (await repo.getDefinitions()).categories;
      const mood = categories.find((c) => c.name === 'Mood')!.id;
      const other = categories.find((c) => c.key === 'other')!.id;
      const names = async (category: string | null) =>
        (await repo.getDefinitions()).metrics
          .filter((m) => m.metric.category_id === category)
          .map((m) => m.metric.name);
      const before = await def('coffee');
      await repo.moveMetric(id('coffee'), id('energy'), mood);
      expect(await names(mood)).toEqual(['Happiness', 'Coffee', 'Energy', 'Anger', 'Reading']);
      expect(await names(before.metric.category_id)).toEqual(['Sleep', 'Gym', 'Screen time']);
      const [entry] = await history('coffee');
      expect(entry?.kind).toBe('edit');
      expect(entry?.fields.map((f) => f.field)).toEqual(['category_id']);
      expect((await def('coffee')).versions).toEqual(before.versions);
      // Within its new category it is only a move: no History.
      await repo.moveMetric(id('coffee'), null, mood);
      expect((await names(mood)).at(-1)).toBe('Coffee');
      expect(await history('coffee')).toHaveLength(1);
      // Dropped on "Other": no category of its own, as every metric there.
      await repo.moveMetric(id('coffee'), null, other);
      expect((await def('coffee')).metric.category_id).toBeNull();
      expect(await history('coffee')).toHaveLength(2);
      // The one to go before must be in the category it is dropped in.
      await expect(repo.moveMetric(id('gym'), id('energy'), other)).rejects.toThrow('not in the same category');
    });

    test('no metric in use is dropped in an archived category; nothing is written', async () => {
      const mood = (await repo.getDefinitions()).categories.find((c) => c.name === 'Mood')!.id;
      await repo.setCategoryArchived(mood, true);
      const before = await repo.getDefinitions();
      expect(await refusedAt(repo.moveMetric(id('coffee'), null, mood))).toEqual(['category_id']);
      expect(await repo.getDefinitions()).toEqual(before);
    });

    test('an edit that changes nothing writes nothing, even where a level taken away left a gap in the order', async () => {
      const created = await repo.createMetric(newDraft({ type: 'level' }, { levels: threeLevels() }));
      const add = async (name: string) =>
        edit(created.metric.id, (d) => d.levels.push({ id: newId(), name, hint: null, color: null, retired: false }));
      await add('Furious');
      await add('Livid');
      const [, addedFurious] = (await history(created.metric.id)).slice().reverse();
      await repo.undoChange(addedFurious!.id);
      const positions = (await def(created.metric.id)).levels
        .filter((l) => l.deleted_at === null)
        .map((l) => [l.name, l.position]);
      expect(positions).toEqual([
        ['Calm', 0],
        ['Tense', 1],
        ['Angry', 2],
        ['Livid', 4],
      ]);
      const entries = (await history(created.metric.id)).length;
      await edit(created.metric.id, () => {});
      expect(await history(created.metric.id)).toHaveLength(entries);
      // Put in another order, they are numbered again.
      await edit(created.metric.id, (d) => d.levels.reverse());
      const order = (await def(created.metric.id)).levels.filter((l) => l.deleted_at === null);
      expect(order.map((l) => [l.name, l.position])).toEqual([
        ['Livid', 0],
        ['Angry', 1],
        ['Tense', 2],
        ['Calm', 3],
      ]);
    });

    test('the edit context holds the history rows and whether anything is logged; planned with it, an edit is what is saved', async () => {
      expect(await repo.getEditContext(id('happy'))).toEqual({ history: [], hasValues: true });
      const created = await repo.createMetric(newDraft({ type: 'bool' }));
      const fresh = await repo.getEditContext(created.metric.id);
      expect(fresh.hasValues).toBe(false);
      expect(fresh.history.map((r) => r.id)).toEqual((await repo.getHistory(created.metric.id)).map((c) => c.id));

      await edit('happy', (d) => (d.answer.required = 1), { from: '2026-12-01' });
      const before = await def('happy');
      const context = await repo.getEditContext(before.metric.id);
      expect(context.history).toHaveLength(1);
      const draft = structuredClone(draftOf(before));
      draft.answer.max = 20;
      const choices = { from: '2026-12-10' };
      const metrics = (await repo.getDefinitions()).metrics.map((m) => m.metric);
      const ctx = {
        ...context,
        today: '2026-12-20',
        now: '2026-12-20T10:00:00',
        profileId: 'p',
        deviceId: 'd',
        metrics,
        chains: [],
      };
      const planned = planEdit(before, draft, choices, ctx).next;
      const saved = await repo.editMetric(before.metric.id, draft, choices);
      const shape = (d: MetricDef) =>
        d.versions
          .filter((v) => v.deleted_at === null)
          .map((v) => [v.valid_from, v.min, v.max, v.required])
          .sort();
      expect(shape(planned)).toEqual(shape(saved));
      expect(shape(saved)).toEqual([
        ['2026-11-01', 0, 10, 0],
        ['2026-12-01', 0, 10, 1],
        ['2026-12-10', 0, 20, 1],
      ]);
      await expect(repo.getEditContext('nope')).rejects.toThrow('no such metric');
    });

    // ------------------------------------------------------------ undo

    test('an undo takes a change back as a change of its own, and undoing the undo puts it back', async () => {
      await edit('sleep', (d) => (d.metric.name = 'Rest'));
      const [renamed] = await history('sleep');
      expect((await repo.undoChange(renamed!.id)).metric.name).toBe('Sleep');
      const [undo, first] = await history('sleep');
      expect(undo).toMatchObject({
        kind: 'undo',
        undoes: renamed!.id,
        fields: [{ field: 'name', before: 'Rest', after: 'Sleep' }],
      });
      expect(first).toMatchObject({ id: renamed!.id, undoneBy: undo!.id });
      expect((await repo.undoChange(undo!.id)).metric.name).toBe('Rest');
      const list = await history('sleep');
      expect(list.map((c) => [c.kind, c.undoneBy !== null])).toEqual([
        ['undo', false],
        ['undo', true],
        ['edit', false],
      ]);
    });

    test('undo, undo that undo, undo it again, and once more: each entry is marked as the last undo left it', async () => {
      await edit('sleep', (d) => (d.metric.name = 'Rest'));
      const [renamed] = await history('sleep');
      const names = [];
      let last = renamed!.id;
      for (let i = 0; i < 4; i++) {
        const def = await repo.undoChange(last);
        names.push(def.metric.name);
        last = (await history('sleep'))[0]!.id;
      }
      expect(names).toEqual(['Sleep', 'Rest', 'Sleep', 'Rest']);
      // Newest first. Each undo takes back the one before it, which puts back the one before that: the last undo and
      // the second stand, the third is undone by the last, the first by the second, and the rename stands again.
      const list = await history('sleep');
      expect(
        list.map((c) => [c.kind, c.undoneBy === null ? null : list.findIndex((x) => x.id === c.undoneBy)]),
      ).toEqual([
        ['undo', null],
        ['undo', 0],
        ['undo', null],
        ['undo', 2],
        ['edit', null],
      ]);
      // One undo less: the rename is undone, by the first undo, which stands again.
      await repo.undoChange(list[0]!.id);
      const after = await history('sleep');
      expect((await def('sleep')).metric.name).toBe('Sleep');
      expect(after.at(-1)!.undoneBy).toBe(after.at(-2)!.id);
      expect(after.at(-2)!.undoneBy).toBeNull();
    });

    test('undoing a goal change brings the goal back', async () => {
      await edit('coffee', (d) => (d.goal!.target = 10), { from: '2026-12-07' });
      const [change] = await history('coffee');
      const after = await repo.undoChange(change!.id);
      expect(goalOn(after, '2026-12-08')?.target).toBe(14);
      expect(after.goals.filter((g) => !g.deleted_at)).toHaveLength(1);
    });

    test('an undo that no longer fits is refused, names the later change, and changes nothing', async () => {
      const made = await repo.createMetric(
        newDraft(
          { type: 'scale', min: 0, max: 5 },
          { firstDay: START, goal: goal({ measure: 'average', direction: 'at_least', target: 3, period: 'week' }) },
        ),
      );
      await edit(
        made.metric.id,
        (d) => {
          Object.assign(d.answer, { max: 10 });
          d.goal!.target = 6;
        },
        { from: '2026-12-01' },
      );
      const [range] = await repo.getHistory(made.metric.id);
      await edit(made.metric.id, (d) => (d.goal!.target = 8), { from: '2026-12-10' });
      const [goalChange] = await repo.getHistory(made.metric.id);
      const before = await repo.getDefinitions();
      const refused = await repo.undoChange(range!.id).catch((e: unknown) => e);
      expect(refused).toBeInstanceOf(MetricRefused);
      expect((refused as MetricRefused).issues).toContainEqual(expect.objectContaining({ field: 'target' }));
      expect((refused as MetricRefused).issues).toContainEqual(
        expect.objectContaining({ field: 'history', id: goalChange!.id }),
      );
      expect(await repo.getDefinitions()).toEqual(before);
      expect(await repo.getHistory(made.metric.id)).toHaveLength(3);
      // The later change undone first, the range change comes off too.
      await repo.undoChange(goalChange!.id);
      const back = await repo.undoChange(range!.id);
      expect(versionOn(back, '2026-12-15')).toMatchObject({ max: 5 });
      expect(goalOn(back, '2026-12-15')?.target).toBe(3);
    });

    test('undoing a range change leaves a later version with the old range, and keeps what it set', async () => {
      await edit('happy', (d) => Object.assign(d.answer, { min: 0, max: 5 }), { from: '2026-12-01' });
      const [range] = await history('happy');
      await edit('happy', (d) => (d.answer.required = 1), { from: '2026-12-10' });
      expect(versionOn(await def('happy'), '2026-12-12')).toMatchObject({ max: 5, required: 1 });
      const after = await repo.undoChange(range!.id);
      expect(versionOn(after, '2026-12-05')).toMatchObject({ max: 10, required: 0 });
      expect(versionOn(after, '2026-12-12')).toMatchObject({ max: 10, required: 1 });
    });

    test('a creation has no undo, and a change already undone can’t be undone again', async () => {
      const made = await repo.createMetric(newDraft({ type: 'bool' }));
      const [created] = await repo.getHistory(made.metric.id);
      expect(await refusedAt(repo.undoChange(created!.id))).toEqual(['history']);
      await edit(made.metric.id, (d) => (d.metric.name = 'Sat'));
      const [renamed] = await repo.getHistory(made.metric.id);
      await repo.undoChange(renamed!.id);
      expect(await refusedAt(repo.undoChange(renamed!.id))).toEqual(['history']);
    });

    // ------------------------------------------------------------ archive, delete, restore (step 5.6a)

    test('archived and back: it stays listed with its state, one History entry each, no value touched', async () => {
      const archived = await repo.setArchived(id('coffee'), true);
      expect(archived.metric).toMatchObject({ state: 'archived' });
      expect(archived.metric.archived_at).not.toBeNull();
      const defs = await repo.getDefinitions();
      expect(defs.metrics.find((m) => m.metric.id === id('coffee'))?.metric.state).toBe('archived');
      expect((await repo.setArchived(id('coffee'), false)).metric).toMatchObject({
        state: 'active',
        archived_at: null,
      });
      const kinds = (await history('coffee')).map((c) => [c.kind, c.fields]);
      expect(kinds).toEqual([
        ['unarchive', [{ field: 'state', before: 'archived', after: 'active' }]],
        ['archive', [{ field: 'state', before: 'active', after: 'archived' }]],
      ]);
      // Archiving what is archived writes nothing.
      await repo.setArchived(id('coffee'), true);
      await repo.setArchived(id('coffee'), true);
      expect(await history('coffee')).toHaveLength(3);
      // Their opposite is the undo: History's Undo is refused, and nothing is written.
      const [archivedAgain] = await history('coffee');
      expect(await refusedAt(repo.undoChange(archivedAgain!.id))).toEqual(['history']);
      expect(await history('coffee')).toHaveLength(3);
    });

    test('deleted, it is listed apart with every row and its erase day; restored, every value is back as it was', async () => {
      const log = await repo.getLog();
      const deleted = await repo.deleteMetric(id('sleep'), 'Sleep');
      expect(deleted.def.metric.deleted_at).not.toBeNull();
      expect(deleted.eraseDueAt).not.toBeNull();
      const defs = await repo.getDefinitions();
      expect(defs.metrics.map((m) => m.metric.id)).not.toContain(id('sleep'));
      expect(defs.deleted.map((d) => [d.def.metric.id, d.deletedAt, d.eraseDueAt])).toEqual([
        [id('sleep'), deleted.deletedAt, deleted.eraseDueAt],
      ]);
      expect(defs.deleted[0]!.def.versions.length).toBeGreaterThan(0);
      await expect(repo.getHistory(id('sleep'))).rejects.toThrow('no such metric');
      const restored = await repo.restoreMetric(id('sleep'));
      expect(restored.metric.deleted_at).toBeNull();
      expect(await repo.getLog()).toEqual(log);
      expect((await history('sleep')).map((c) => c.kind)).toEqual(['restore', 'delete']);
      expect((await repo.getDefinitions()).deleted).toEqual([]);
    });

    test('an archived metric deleted and restored comes back archived', async () => {
      await repo.setArchived(id('coffee'), true);
      await repo.deleteMetric(id('coffee'), 'Coffee');
      expect((await repo.restoreMetric(id('coffee'))).metric.state).toBe('archived');
    });

    test('back among the active ones is refused past 200 of them, at its state; nothing is written', async () => {
      await repo.setArchived(id('coffee'), true);
      await repo.deleteMetric(id('sleep'), 'Sleep');
      const active = (await repo.getDefinitions()).metrics.filter((m) => m.metric.state !== 'archived').length;
      for (let i = active; i < 200; i++) {
        await repo.createMetric(
          newDraft({ type: 'bool' }, { metric: { ...newDraft({ type: 'bool' }).metric, name: 'M' + i } }),
        );
      }
      const before = await history('coffee');
      expect(await refusedAt(repo.setArchived(id('coffee'), false))).toEqual(['state']);
      expect(await refusedAt(repo.restoreMetric(id('sleep')))).toEqual(['state']);
      expect(await history('coffee')).toEqual(before);
      expect((await repo.getDefinitions()).deleted.map((d) => d.def.metric.id)).toEqual([id('sleep')]);
      // Archived, it can come back: it doesn't count.
      await repo.setArchived(id('gym'), true);
      expect((await repo.restoreMetric(id('sleep'))).metric.deleted_at).toBeNull();
    });

    test('deleting a day keeps an archived or deleted metric’s values that day, so they come back with it', async () => {
      await repo.setArchived(id('coffee'), true);
      await repo.deleteMetric(id('gym'), 'Gym');
      await repo.deleteDay('2026-11-20');
      logged = await subject.logged(); // the day's other values are gone, as asked
      const [day] = await repo.getLog({ from: '2026-11-20', to: '2026-11-20' });
      expect(Object.keys(day?.values ?? {}).sort()).toEqual([id('coffee'), id('gym')].sort());
      await repo.restoreMetric(id('gym'));
      await repo.setArchived(id('coffee'), false);
      const [back] = await repo.getLog({ from: '2026-11-20', to: '2026-11-20' });
      expect(back?.values[id('gym')]?.value).toBe(1);
      expect(back?.values[id('coffee')]?.value).toBe(2);
    });

    // ------------------------------------------------------------ erase (steps 5.6b, 5.9b)

    const DAY = 86_400_000;
    const inDays = (n: number) => new Date(Date.now() + n * DAY);

    test('a delete asks for the erase in 7 days: day 6 nothing; restored, day 8 nothing, and everything is there', async () => {
      const log = await repo.getLog();
      const asked = await repo.deleteMetric(id('sleep'), ' Sleep ');
      expect(Date.parse(asked.eraseDueAt!) - Date.now()).toBeGreaterThan(7 * DAY - 60_000);
      expect((await repo.getDefinitions()).deleted[0]?.eraseDueAt).toBe(asked.eraseDueAt);
      expect(await repo.eraseDue(inDays(6))).toEqual([]);
      await repo.restoreMetric(id('sleep'));
      expect(await repo.eraseDue(inDays(8))).toEqual([]);
      expect(await repo.getLog()).toEqual(log);
      expect(await subject.naming(id('sleep'))).toContain('metric_values');
    });

    test('a deleted metric not restored has, on day 8, every row that names it removed', async () => {
      await repo.deleteMetric(id('coffee'), 'Coffee');
      await repo.deleteMetric(id('coffee'), 'Coffee'); // deleted again: nothing, still one request
      expect(await repo.eraseDue(inDays(8))).toEqual([id('coffee')]);
      logged = await subject.logged(); // its values are gone, as asked
      expect(logged.some((r) => r.metric_id === id('coffee'))).toBe(false);
      expect(await subject.naming(id('coffee'))).toEqual(['erase_requests']);
      const defs = await repo.getDefinitions();
      expect([...defs.metrics, ...defs.deleted.map((d) => d.def)].some((d) => d.metric.id === id('coffee'))).toBe(
        false,
      );
      expect((await repo.getLog()).some((d) => id('coffee') in d.values || id('coffee') in d.taps)).toBe(false);
      expect(await repo.eraseDue(inDays(9))).toEqual([]); // done once
    });

    test('with something logged, a delete needs the name typed as shown; nothing is written otherwise', async () => {
      expect(await refusedAt(repo.deleteMetric(id('gym')))).toEqual(['delete']);
      expect(await refusedAt(repo.deleteMetric(id('gym'), 'gym'))).toEqual(['delete']);
      expect(await refusedAt(repo.deleteMetric(id('gym'), 'Gy'))).toEqual(['delete']);
      expect((await repo.getDefinitions()).deleted).toEqual([]);
      expect(await subject.naming(id('gym'))).not.toContain('erase_requests');
    });

    test('restoring cancels the waiting erase, so its day comes and nothing goes; deleted again, it waits again', async () => {
      await repo.deleteMetric(id('gym'), 'Gym');
      await repo.restoreMetric(id('gym'));
      expect(await repo.eraseDue(inDays(8))).toEqual([]);
      const again = await repo.deleteMetric(id('gym'), 'Gym');
      expect(again.eraseDueAt).not.toBeNull();
    });

    test('a metric changed to another type on the day it was created keeps the value logged that day', async () => {
      const made = await repo.createMetric(
        newDraft({ type: 'number', unit: 'min', min: 0 }, { firstDay: '2026-12-01' }),
      );
      await repo.saveValues('2026-12-01', { [made.metric.id]: { value: 5 } });
      logged = await subject.logged();
      const after = await repo.editMetric(
        made.metric.id,
        { ...draftOf(made), answer: answerWith({ type: 'bool' }) },
        { from: '2026-12-01' },
      );
      const [day] = await repo.getLog({ from: '2026-12-01', to: '2026-12-01' });
      const reading = readDay(
        after,
        '2026-12-01',
        { value: day?.values[made.metric.id], taps: undefined },
        '2026-12-22',
      );
      expect(reading).toMatchObject({ kind: 'logged', value: 5 });
      expect(reading.marks).toContain('other_version');
    });
  });
}
