// Year goals on both repositories: made, changed, their items, their tag, their History and its Undo. After each test the
// rows underneath are checked (checkRows, checkModel). Every rule of what may change is in yearGoalChanges.test.ts.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { YearGoalKind } from '../model/types';
import { fakeToday } from '../testing/clock';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import type { MetricRefused } from './edit';
import type { Repository, YearGoal, YearGoalDraft, YearGoalFields } from './types';
import { yearGoalDraftOf } from './yearGoals';

/** What a form sends for a new goal of a kind: a year, no number, nothing chosen. */
const draft = (
  kind: YearGoalKind,
  name: string,
  over: Partial<YearGoalFields> = {},
  items: string[] = [],
  tag: string | null = null,
): YearGoalDraft => ({
  goal: {
    kind,
    name,
    why: '',
    icon: null,
    color: null,
    first_day: '2027-01-01',
    last_day: '2027-12-31',
    target: null,
    direction: null,
    counts: null,
    start_value: null,
    unit: null,
    decimals: kind === 'checklist' || kind === 'once' ? null : 0,
    time_format: null,
    reminders: 'none',
    on_timeline: 1,
    ...over,
  },
  tag,
  items: items.map((item) => ({ id: crypto.randomUUID(), name: item })),
});
const books = (over: Partial<YearGoalFields> = {}) => draft('sum', 'Read 12 books', { target: 12, ...over });

/** The codes and fields a refusal says. */
const refusal = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (e: MetricRefused) => (e.issues ? e.issues.map((i) => [i.field, i.code]) : e.message),
  );
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name, () => {
    let subject: Subject;
    let repo: Repository;
    beforeEach(async () => {
      fakeToday('2027-01-07');
      subject = await makeRepository();
      repo = subject.repo;
    });
    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
    });
    /** Edit a goal through its form: `set` changes the draft as it opens. */
    const edit = (goal: YearGoal, set: (d: YearGoalDraft) => void) => {
      const next = yearGoalDraftOf(goal);
      set(next);
      return repo.editYearGoal(goal.goal.id, next);
    };
    /** The names of its items, which come in no order that means anything. */
    const names = (goal: YearGoal | null) => goal?.items.map((i) => i.name).sort();
    const idOf = (goal: YearGoal, name: string) => goal.items.find((i) => i.name === name)!.id;
    const only = async () => (await repo.getYearGoals()).goals[0]!;

    test('a goal of each kind is made as its form says, and they come back the first made first', async () => {
      const drafts = [
        books({ unit: ' books ', why: '  To read more ', reminders: 'thirds' }),
        draft('value', 'Weight', { target: 75, direction: 'down', counts: 'end', start_value: 82.5, decimals: 1 }),
        draft('value', '5 km', { target: 1470, direction: 'down', counts: 'any', time_format: 'ms', last_day: null }),
        draft('average', 'The course', { target: 8, direction: 'up', last_day: '2027-06-30' }),
        draft('checklist', 'Dishes', { target: 2 }, ['Paella', ' Ramen ', 'Curry']),
        draft('once', 'Run a marathon', { on_timeline: 0 }),
      ];
      for (const d of drafts) await repo.createYearGoal(d);
      const { goals, deleted } = await repo.getYearGoals();
      expect(goals.map((g) => g.goal.name)).toEqual(drafts.map((d) => d.goal.name));
      expect(deleted).toEqual([]);
      for (const [i, g] of goals.entries()) {
        const { unit, why, ...rest } = drafts[i]!.goal;
        expect(g.goal).toMatchObject({ ...rest, unit: unit?.trim() ?? null, why: why.trim() });
        // Nothing done, not given up, and looked at as it was made.
        expect(g.goal).toMatchObject({
          done_on: null,
          abandoned_on: null,
          reminders_from: null,
          checked_on: '2027-01-07',
        });
        expect(g.entries).toEqual([]);
        expect((await repo.getYearGoalHistory(g.goal.id)).map((c) => [c.kind, c.fields])).toEqual([['create', []]]);
      }
      expect(names(goals[4]!)).toEqual(['Curry', 'Paella', 'Ramen']);
      expect(goals[4]!.items.map((i) => i.done_on)).toEqual([null, null, null]);
    });

    test('the first day can be past or still to come, the last one is today at the earliest', async () => {
      for (const first_day of ['2026-06-01', '2027-01-07', '2028-01-01'])
        await repo.createYearGoal(books({ first_day, last_day: '2028-12-31' }));
      await repo.createYearGoal(books({ last_day: '2027-01-07' }));
      expect(await refusal(repo.createYearGoal(books({ last_day: '2027-01-06' })))).toEqual([
        ['last_day', 'issue.yearGoalLastPast'],
      ]);
      expect((await repo.getYearGoals()).goals).toHaveLength(4);
    });

    test('today is the user’s: until 4:00 it is still the day before', async () => {
      fakeToday('2028-01-01', 2); // the night of 31 December
      await repo.createYearGoal(books({ last_day: '2027-12-31' }));
      expect((await only()).goal.checked_on).toBe('2027-12-31');
      fakeToday('2028-01-01', 5);
      expect(await refusal(repo.createYearGoal(books({ last_day: '2027-12-31' })))).toEqual([
        ['last_day', 'issue.yearGoalLastPast'],
      ]);
    });

    test('a refused goal writes nothing, and says every problem at its field', async () => {
      const wrong = draft('value', ' ', { target: null, decimals: 7, last_day: null, counts: 'end' }, []);
      expect(await refusal(repo.createYearGoal(wrong))).toEqual([
        ['name', 'issue.nameLength'],
        ['last_day', 'issue.yearGoalNeedsEnd'],
        ['decimals', 'issue.decimals'],
        ['target', 'issue.yearGoalNumber'],
        ['direction', 'issue.yearGoalWay'],
        ['start_value', 'issue.yearGoalStart'],
      ]);
      expect(await refusal(repo.createYearGoal(draft('checklist', 'Dishes')))).toEqual([
        ['items', 'issue.yearGoalItems'],
      ]);
      expect(await repo.getYearGoals()).toEqual({ goals: [], deleted: [] });
    });

    test('an edit writes only what changed, with one entry in the History, and none when nothing did', async () => {
      const made = await repo.createYearGoal(books());
      const same = await edit(made, () => {});
      expect(same).toEqual(made);
      const next = await edit(made, (d) => Object.assign(d.goal, { name: 'Read 20 books', target: 20, color: 'teal' }));
      expect(next.goal).toEqual({
        ...made.goal,
        name: 'Read 20 books',
        target: 20,
        color: 'teal',
        updated_at: next.goal.updated_at,
      });
      const history = await repo.getYearGoalHistory(made.goal.id);
      expect(history.map((c) => c.kind)).toEqual(['edit', 'create']);
      expect(history[0]).toMatchObject({
        undoes: null,
        undoneBy: null,
        fields: [
          { field: 'name', before: 'Read 12 books', after: 'Read 20 books' },
          { field: 'color', before: null, after: 'teal' },
          { field: 'target', before: 12, after: 20 },
        ],
      });
      expect(await refusal(edit(next, (d) => (d.goal.kind = 'average')))).toContainEqual([
        'kind',
        'issue.yearGoalFixed',
      ]);
      expect(await only()).toEqual(next);
    });

    test('its items are added, renamed and taken out in one edit, and the Undo brings them back', async () => {
      const made = await repo.createYearGoal(draft('checklist', 'Dishes', {}, ['Paella', 'Ramen', 'Curry']));
      const next = await edit(made, (d) => {
        const [paella, ramen] = ['Paella', 'Ramen'].map((name) => d.items.find((i) => i.name === name)!);
        d.items = [{ ...ramen!, name: 'Miso ramen' }, { id: crypto.randomUUID(), name: 'Pizza' }, paella!];
      });
      expect(names(next)).toEqual(['Miso ramen', 'Paella', 'Pizza']);
      expect(idOf(next, 'Paella')).toBe(idOf(made, 'Paella'));
      expect(idOf(next, 'Miso ramen')).toBe(idOf(made, 'Ramen'));
      const [change] = await repo.getYearGoalHistory(made.goal.id);
      expect(change!.fields).toEqual([
        { field: 'items', before: ['Curry', 'Paella', 'Ramen'], after: ['Miso ramen', 'Paella', 'Pizza'] },
      ]);
      // The same items in another order are the same list: they have no place of their own (ADR 0027).
      expect(await edit(next, (d) => void d.items.reverse())).toEqual(next);
      expect((await repo.getYearGoalHistory(made.goal.id)).map((c) => c.kind)).toEqual(['edit', 'create']);
      const back = await repo.undoYearGoalChange(change!.id);
      expect(back!.items.map((i) => [i.id, i.name])).toEqual(made.items.map((i) => [i.id, i.name]));
      const again = await repo.undoYearGoalChange((await repo.getYearGoalHistory(made.goal.id))[0]!.id);
      expect(again!.items.map((i) => [i.id, i.name])).toEqual(next.items.map((i) => [i.id, i.name]));
      // An item belongs to one goal, and is in its list once.
      const other = await repo.createYearGoal(draft('checklist', 'More dishes', {}, ['Pasta']));
      expect(await refusal(edit(other, (d) => void d.items.push(yearGoalDraftOf(made).items[0]!)))).toBe(
        'an item belongs to one goal',
      );
      expect(await refusal(edit(other, (d) => void d.items.push({ ...d.items[0]!, name: 'Twice' })))).toBe(
        'an item is in a list once',
      );
      expect(await refusal(edit(other, (d) => void d.items.push({ id: 'pizza', name: 'Pizza' })))).toBe(
        'an item needs an id of its own',
      );
    });

    test('one tag at most: a built-in one the first time it is used, or the user’s own', async () => {
      const climbing = await repo.createTag({ name: 'Climbing', color: 'gold' });
      const made = await repo.createYearGoal({ ...books(), tag: 'reading' });
      expect(made.tag).toBe('reading');
      const second = await repo.createYearGoal({ ...books(), tag: 'reading' });
      expect(second.goal.tag_id).toBe(made.goal.tag_id);
      const next = await edit(made, (d) => (d.tag = climbing.id));
      expect([next.tag, next.goal.tag_id]).toEqual([climbing.id, climbing.id]);
      expect((await repo.getYearGoalHistory(made.goal.id))[0]!.fields).toEqual([
        { field: 'tag', before: 'reading', after: climbing.id },
      ]);
      expect(await refusal(edit(next, (d) => (d.tag = 'milestone')))).toBe('no such tag: milestone');
      // Deleting the tag takes it off, another edit leaves that alone, and its Undo brings it back.
      await repo.deleteTag(climbing.id);
      const without = await only();
      expect(without.tag).toBeNull();
      expect((await edit(without, (d) => (d.goal.name = 'Read'))).tag).toBeNull();
      await repo.restoreTag(climbing.id);
      expect((await only()).tag).toBe(climbing.id);
      expect((await edit(await only(), (d) => (d.tag = null))).goal.tag_id).toBeNull();
    });

    test('an Undo is a change of its own, and can be undone; the same change can’t be undone twice', async () => {
      const made = await repo.createYearGoal(books());
      await edit(made, (d) => Object.assign(d.goal, { name: 'Read more', last_day: '2028-03-31' }));
      const [change] = await repo.getYearGoalHistory(made.goal.id);
      const back = await repo.undoYearGoalChange(change!.id);
      expect(back!.goal).toMatchObject({ name: 'Read 12 books', last_day: '2027-12-31', reminders_from: null });
      const [undo, undone] = await repo.getYearGoalHistory(made.goal.id);
      expect([undo!.kind, undo!.undoes, undone!.undoneBy]).toEqual(['undo', change!.id, undo!.id]);
      expect(await refusal(repo.undoYearGoalChange(change!.id))).toEqual([['history', 'issue.undoTwice']]);
      const again = await repo.undoYearGoalChange(undo!.id);
      expect(again!.goal).toMatchObject({ name: 'Read more', last_day: '2028-03-31', reminders_from: '2027-01-07' });
      expect((await repo.getYearGoalHistory(made.goal.id)).map((c) => c.kind)).toEqual([
        'undo',
        'undo',
        'edit',
        'create',
      ]);
    });

    test('undoing that it was made deletes it, and it is erased 7 days later with all it had', async () => {
      const kept = await repo.createYearGoal(books());
      const made = await repo.createYearGoal(draft('checklist', 'Dishes', {}, ['Paella', 'Ramen'], 'food'));
      const id = made.goal.id;
      const [create] = await repo.getYearGoalHistory(id);
      expect(await repo.undoYearGoalChange(create!.id)).toBeNull();
      const { goals, deleted } = await repo.getYearGoals();
      expect(goals.map((g) => g.goal.id)).toEqual([kept.goal.id]);
      expect(deleted.map((d) => [d.goal.goal.id, names(d.goal), d.goal.tag])).toEqual([
        [id, ['Paella', 'Ramen'], 'food'],
      ]);
      expect(Date.parse(deleted[0]!.eraseDueAt!) - Date.parse(deleted[0]!.deletedAt)).toBe(7 * 86_400_000);
      expect(await refusal(repo.getYearGoalHistory(id))).toBe('no such goal');
      expect(await refusal(repo.undoYearGoalChange(create!.id))).toBe('no such goal');
      expect(await refusal(repo.editYearGoal(id, yearGoalDraftOf(made)))).toBe('no such goal');
      expect(await repo.eraseDue(inDays(6))).toEqual([]);
      expect((await subject.naming(id)).sort()).toEqual(['erase_requests', 'goal_changes', 'goal_items', 'year_goals']);
      expect(await repo.eraseDue(inDays(8))).toEqual([id]);
      expect(await subject.naming(id)).toEqual(['erase_requests']);
      expect((await repo.getYearGoals()).deleted).toEqual([]);
      expect(await repo.eraseDue(inDays(9))).toEqual([]);
      expect(await only()).toEqual(kept);
    });

    test('a goal or a change that isn’t there', async () => {
      expect(await refusal(repo.editYearGoal('nothing', books()))).toBe('no such goal');
      expect(await refusal(repo.getYearGoalHistory('nothing'))).toBe('no such goal');
      expect(await refusal(repo.undoYearGoalChange('nothing'))).toBe('no such change');
    });

    test('what comes back is a copy: changing it changes nothing kept', async () => {
      const made = await repo.createYearGoal(books());
      made.goal.name = 'Changed by the page';
      expect((await only()).goal.name).toBe('Read 12 books');
    });
  });
}
