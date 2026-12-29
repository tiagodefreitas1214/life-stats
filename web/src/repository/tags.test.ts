// Tags, on both repositories: the user's own made, changed, deleted and restored, and what each does to the events that
// have it. After each test the rows underneath are checked (checkRows, checkModel).
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { MetricRefused } from './edit';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import type { Repository } from './types';

const DAY = '2026-01-05';

/** The codes and fields a refusal says. */
const refusal = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (e: MetricRefused) => (e.issues ? e.issues.map((i) => [i.field, i.code]) : e.message),
  );

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name, () => {
    let subject: Subject;
    let repo: Repository;
    beforeEach(async () => {
      subject = await makeRepository();
      repo = subject.repo;
    });
    afterEach(async () => {
      expect(await subject.problems()).toEqual([]);
    });
    const event = (tags: string[], title = 'Moved') => repo.createEvent({ day: DAY, title, text: '', tags });
    const tagsOf = async (id: string) => (await repo.listEvents()).find((e) => e.id === id)?.tags;
    const own = async () => (await repo.getDefinitions()).tags.filter((t) => t.key === null);

    test('one of the user’s own: made, given to an event by its id, renamed and recoloured in place', async () => {
      const made = await repo.createTag({ name: '  Climbing ', color: 'gold' });
      expect(made).toMatchObject({ key: null, name: 'Climbing', color: 'gold', deleted_at: null });
      const ev = await event([made.id, 'sport']);
      expect(ev.tags).toEqual(['sport', made.id]); // the user's own after the built-in ones
      expect(await repo.editTag(made.id, { name: 'Bouldering', color: null })).toMatchObject({
        id: made.id,
        name: 'Bouldering',
        color: null,
      });
      expect(await tagsOf(ev.id)).toEqual(['sport', made.id]);
      const second = await repo.createTag({ name: 'Chess', color: null });
      expect((await own()).map((t) => t.name)).toEqual(['Bouldering', 'Chess']); // in the order they were made
      // Its own name in other capitals is no clash; saving it as it is writes nothing.
      expect((await repo.editTag(second.id, { name: 'CHESS', color: null })).name).toBe('CHESS');
      const same = await repo.editTag(second.id, { name: 'CHESS', color: null });
      expect(same.updated_at).toBe((await own())[1]!.updated_at);
    });

    test('two tags can’t have the same name, accents and capitals aside, in either language', async () => {
      const made = await repo.createTag({ name: 'Ánimo', color: null });
      const twin = [['name', 'issue.tagSameName']];
      for (const taken of ['animo', ' ÁNIMO ', 'health', 'SALUD', 'Musica', 'música', 'Life  change', 'tramites'])
        expect(await refusal(repo.createTag({ name: taken, color: null })), taken).toEqual(twin);
      const other = await repo.createTag({ name: 'Chess', color: null });
      expect(await refusal(repo.editTag(other.id, { name: 'Animo', color: null }))).toEqual(twin);
      expect(await refusal(repo.editTag(other.id, { name: 'Viajes', color: null }))).toEqual(twin);
      expect((await own()).map((t) => [t.id, t.name])).toEqual([
        [made.id, 'Ánimo'],
        [other.id, 'Chess'],
      ]);
    });

    test('a name of 1 to 40 characters, and a colour by its name', async () => {
      const code = async (tag: string, color: string | null = null) => refusal(repo.createTag({ name: tag, color }));
      expect(await code('  ')).toEqual([['name', 'issue.tagName']]);
      expect(await code('x'.repeat(41))).toEqual([['name', 'issue.nameLength']]);
      expect(await code('', '#ff0000')).toEqual([
        ['name', 'issue.tagName'],
        ['color', 'issue.colorFormat'],
      ]);
      expect(await own()).toEqual([]);
      await repo.createTag({ name: 'x'.repeat(40), color: null });
    });

    test('Milestone is no longer offered: a new event can’t take it, and its name is free in a log without it', async () => {
      expect(await refusal(event(['milestone']))).toBe('no such tag: milestone');
      for (const free of ['Hito', 'milestone']) await repo.createTag({ name: free, color: null });
      expect((await own()).map((t) => t.name)).toEqual(['Hito', 'milestone']);
    });

    test('a tag that isn’t there is refused, and nothing is written', async () => {
      expect(await refusal(event(['health', 'Climbing']))).toBe('no such tag: Climbing');
      expect(await repo.listEvents()).toEqual([]);
      expect((await repo.getDefinitions()).tags).toEqual([]); // nor the row of the one that is
      const ev = await event(['health']);
      expect(await refusal(repo.updateEvent(ev.id, { day: DAY, title: 'x', text: '', tags: ['health', 'nope'] }))).toBe(
        'no such tag: nope',
      );
      expect(await repo.listEvents()).toEqual([ev]);
    });

    test('deleting one takes it off its events and deletes none; restoring it brings it back on all of them', async () => {
      const made = await repo.createTag({ name: 'Climbing', color: 'red' });
      const both = await event([made.id, 'sport']);
      const alone = await event([made.id], 'Alone');
      await repo.deleteTag(made.id);
      expect(await own()).toEqual([]);
      expect(await tagsOf(both.id)).toEqual(['sport']);
      expect(await tagsOf(alone.id)).toEqual([]);
      expect(await refusal(event([made.id]))).toBe('no such tag: ' + made.id);
      expect(await refusal(repo.editTag(made.id, { name: 'Again', color: null }))).toBe('no such tag');
      // An event changed meanwhile, by someone who can't see the tag, still gets it back.
      await repo.updateEvent(both.id, { day: DAY, title: 'Moved again', text: '', tags: ['nature'] });
      expect(await tagsOf(both.id)).toEqual(['nature']);
      await repo.deleteTag(made.id); // already deleted: nothing changes

      expect(await repo.restoreTag(made.id)).toMatchObject({ id: made.id, name: 'Climbing', deleted_at: null });
      expect(await tagsOf(both.id)).toEqual(['nature', made.id]);
      expect(await tagsOf(alone.id)).toEqual([made.id]);
      expect(await repo.restoreTag(made.id)).toMatchObject({ name: 'Climbing' }); // nothing left to restore
    });

    test('an event open in a form while its tag was deleted is saved, and keeps the tag for the Undo', async () => {
      const made = await repo.createTag({ name: 'Climbing', color: null });
      const ev = await event([made.id]);
      await repo.deleteTag(made.id);
      const saved = await repo.updateEvent(ev.id, { day: DAY, title: 'Climbed', text: '', tags: ev.tags });
      expect(saved.tags).toEqual([]);
      await repo.restoreTag(made.id);
      expect(await tagsOf(ev.id)).toEqual([made.id]);
    });

    test('the Undo of a delete is refused once another tag has its name: never two alike', async () => {
      const made = await repo.createTag({ name: 'Climbing', color: null });
      await repo.deleteTag(made.id);
      const other = await repo.createTag({ name: 'climbing', color: null });
      expect(await refusal(repo.restoreTag(made.id))).toEqual([['restore', 'issue.tagSameName']]);
      expect((await own()).map((t) => t.id)).toEqual([other.id]);
      await repo.editTag(other.id, { name: 'Bouldering', color: null });
      expect((await repo.restoreTag(made.id)).name).toBe('Climbing');
      expect((await own()).map((t) => t.name)).toEqual(['Climbing', 'Bouldering']); // where it was
    });

    test('a built-in tag can’t be changed, deleted or restored', async () => {
      await event(['health']);
      const [health] = (await repo.getDefinitions()).tags;
      const no = "a built-in tag can't be changed";
      expect(await refusal(repo.editTag(health!.id, { name: 'Doctor', color: null }))).toBe(no);
      expect(await refusal(repo.deleteTag(health!.id))).toBe(no);
      expect(await refusal(repo.restoreTag(health!.id))).toBe(no);
      expect(await refusal(repo.deleteTag('no-such-id'))).toBe('no such tag');
    });
  });
}
