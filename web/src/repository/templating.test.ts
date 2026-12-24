// What every Repository does with a metric made from a template (step 5.13a), run on the fake and on
// LocalRepository: each of the sixteen is a metric the validator accepts, in English and in Spanish, in its group's
// category (one of the user's named as the group, or one made with the group's key and no name of its own, then
// found again by that key); its name and its levels
// follow the template's words until the user changes them, and an edit that doesn't say so keeps them as they are; a
// delete accepts the name as shown in either language while it follows the template, and a group's category its
// words in either. checkRows / checkModel are clean after every write. The suite is in this test file, not in a helper
// module: see contract.test.ts.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { draftOfForm, formOfTemplate } from '../editor/form';
import { setLanguage } from '../i18n';
import { fakeToday } from '../testing/clock';
import { categoryId } from '../testing/local';
import { REPOSITORIES, type Subject } from '../testing/repositories';
import { groupCategory } from '../templates/choose';
import { asShown } from '../templates/names';
import { templateOf, TEMPLATES, type Template } from '../templates/templates';
import { draftOf, MetricRefused } from './edit';
import type { MetricDraft, Repository } from './types';

const TODAY = '2026-12-20';

for (const [name, makeRepository] of REPOSITORIES) {
  describe(name + ' keeps the contract of templates', () => {
    let subject: Subject;
    let repo: Repository;

    async function write<T>(action: () => Promise<T>): Promise<T> {
      const result = await action();
      expect(await subject.problems()).toEqual([]);
      return result;
    }
    /** A template's metric as screen 1's Choose fills the form and Save sends it, in the page's language. */
    async function fromTemplate(tpl: Template) {
      const form = formOfTemplate(tpl, TODAY, groupCategory(tpl.group, (await repo.getDefinitions()).categories));
      const { draft, problems } = draftOfForm(form);
      expect(problems).toEqual([]);
      return write(() => repo.createMetric(draft!));
    }
    const def = async (id: string) => (await repo.getDefinitions()).metrics.find((d) => d.metric.id === id)!;
    const edit = async (id: string, change: (d: MetricDraft) => MetricDraft) =>
      write(async () => repo.editMetric(id, change(draftOf(await def(id))), { from: TODAY }));

    beforeEach(async () => {
      fakeToday(TODAY);
      subject = await makeRepository();
      repo = subject.repo;
    });

    afterEach(async () => {
      setLanguage('en');
      expect(await subject.problems()).toEqual([]);
    });

    test.each(['en', 'es'])(
      'in %s, each template is a metric the validator accepts, following its words, in its group’s category',
      async (lng) => {
        setLanguage(lng);
        for (const tpl of TEMPLATES) {
          const made = await fromTemplate(tpl);
          expect(made.metric).toMatchObject({ template_key: tpl.key, name_from_template: 1, icon: tpl.icon });
          expect(made.metric.priority).toBe('normal');
          expect(made.goals).toEqual([]);
          expect(made.versions[0]!.required).toBe(0);
          if (tpl.levels) expect(made.levels.map((l) => l.key)).toEqual(tpl.levels);
        }
        const { categories, metrics } = await repo.getDefinitions();
        const keysIn = (id: string) =>
          metrics.filter((d) => d.metric.category_id === id && d.metric.template_key).map((d) => d.metric.template_key);
        const ofGroup = (group: string) => TEMPLATES.filter((t) => t.group === group).map((t) => t.key);
        // "Body" is a category of the user's, named as the group in English: the group's templates go in it.
        expect(categories.filter((c) => c.key === 'body')).toEqual([]);
        expect(keysIn(categoryId('body'))).toEqual(ofGroup('body'));
        // The other groups get one category each, by its key, with no name of its own: its words in the page's
        // language.
        for (const group of ['mind', 'habits', 'cutDown']) {
          const rows = categories.filter((c) => c.key === group);
          expect(rows).toHaveLength(1);
          expect(rows[0]!.name).toBe('');
          expect(keysIn(rows[0]!.id)).toEqual(ofGroup(group));
        }
      },
    );

    test('renamed, a metric no longer follows its template; its delete then asks for the name the user gave', async () => {
      const sleep = await fromTemplate(templateOf('sleep')!);
      await write(() => repo.saveValues('2026-12-10', { [sleep.metric.id]: { value: 7 } }));
      // While it follows the template, its name in either language deletes it…
      await expect(repo.deleteMetric(sleep.metric.id, 'Siesta')).rejects.toBeInstanceOf(MetricRefused);
      await write(() => repo.deleteMetric(sleep.metric.id, 'Sueño'));
      await write(() => repo.restoreMetric(sleep.metric.id));

      // …renamed, only the user's own does, and History says it stopped following.
      await edit(sleep.metric.id, (d) => ({
        ...d,
        metric: { ...d.metric, name: 'Siesta', name_from_template: 0 },
      }));
      const [renamed] = await repo.getHistory(sleep.metric.id);
      expect(renamed!.fields).toEqual([
        { field: 'name', before: 'Sleep', after: 'Siesta' },
        { field: 'name_from_template', before: 1, after: 0 },
      ]);
      await expect(repo.deleteMetric(sleep.metric.id, 'Sleep')).rejects.toBeInstanceOf(MetricRefused);
      await expect(repo.deleteMetric(sleep.metric.id, 'Sueño')).rejects.toBeInstanceOf(MetricRefused);
      await write(() => repo.deleteMetric(sleep.metric.id, 'Siesta'));
    });

    test('a group’s category is found again by its key, and deleted with its words in either language', async () => {
      const mood = await fromTemplate(templateOf('mood')!);
      const energy = await fromTemplate(templateOf('energy')!);
      expect(energy.metric.category_id).toBe(mood.metric.category_id);
      await write(() => repo.saveValues('2026-12-10', { [mood.metric.id]: { value: 4 } }));
      const mind = mood.metric.category_id!;
      await expect(repo.deleteCategory(mind, '')).rejects.toBeInstanceOf(MetricRefused);
      await expect(repo.deleteCategory(mind, 'Mood')).rejects.toBeInstanceOf(MetricRefused);
      await write(() => repo.deleteCategory(mind, 'Mente'));
      await write(() => repo.restoreCategory(mind));
      await write(() => repo.deleteCategory(mind, 'Mind'));
    });

    test('a template’s level keys are written, kept by an edit that leaves them out, and dropped when it says so', async () => {
      const alcohol = await fromTemplate(templateOf('alcohol')!);
      const keys = async () => (await def(alcohol.metric.id)).levels.map((l) => l.key);
      expect(await keys()).toEqual(['none', 'low', 'moderate', 'high']);
      // A draft made before levels had keys says nothing of them: they stay.
      const withoutKeys = (rename: Record<string, string>) => (d: MetricDraft) => ({
        ...d,
        levels: d.levels.map((level) => {
          const l = { ...level, name: rename[level.name] ?? level.name };
          delete l.key;
          return l;
        }),
      });
      await edit(alcohol.metric.id, withoutKeys({}));
      expect(await keys()).toEqual(['none', 'low', 'moderate', 'high']);
      // But a level renamed in its words of the user's own is theirs (step 5.14), whatever the draft says of its key:
      // kept, the key would show the template's "Low" in place of "A drink".
      await edit(alcohol.metric.id, withoutKeys({ Low: 'A drink' }));
      expect(await keys()).toEqual(['none', null, 'moderate', 'high']);
      expect((await def(alcohol.metric.id)).levels.map((l) => l.name)).toContain('A drink');
      await edit(alcohol.metric.id, (d) => ({
        ...d,
        levels: d.levels.map((l) => (l.key === 'high' ? { ...l, key: null } : l)),
      }));
      expect(await keys()).toEqual(['none', null, 'moderate', null]);
    });

    test('a name or a description changed to words of the user’s own is theirs, whatever the draft’s flags say', async () => {
      const meditation = await fromTemplate(templateOf('meditation')!);
      // As an edit sent without the form would: the flags as they were, the name changed.
      await edit(meditation.metric.id, (d) => ({ ...d, metric: { ...d.metric, name: 'Sitting' } }));
      let now = (await def(meditation.metric.id)).metric;
      expect(now).toMatchObject({ name: 'Sitting', name_from_template: 0, hint_from_template: 1 });
      expect(asShown(await def(meditation.metric.id), 'es').metric.name).toBe('Sitting');
      // Words of the template in the other language still follow it; a description of one's own doesn't.
      await edit(meditation.metric.id, (d) => ({
        ...d,
        metric: { ...d.metric, name: 'Meditación', name_from_template: 1, hint: 'Mine' },
      }));
      now = (await def(meditation.metric.id)).metric;
      expect(now).toMatchObject({ name: 'Meditación', name_from_template: 1, hint: 'Mine', hint_from_template: 0 });
      // And a new metric the same way.
      const draft = draftOfForm(formOfTemplate(templateOf('reading')!, TODAY, { id: null, made: null })).draft!;
      const made = await write(() => repo.createMetric({ ...draft, metric: { ...draft.metric, name: 'Novels' } }));
      expect(made.metric).toMatchObject({ name: 'Novels', template_key: 'reading', name_from_template: 0 });
    });

    test('a name that follows a template’s words needs a template, or nothing is written', async () => {
      const draft = draftOfForm(formOfTemplate(templateOf('mood')!, TODAY, { id: null, made: null })).draft!;
      const before = await repo.getDefinitions();
      const error = await repo
        .createMetric({ ...draft, metric: { ...draft.metric, template_key: null } })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(MetricRefused);
      expect((error as MetricRefused).issues.map((i) => i.code)).toEqual(['issue.templateKey']);
      expect(await repo.getDefinitions()).toEqual(before);
    });
  });
}
