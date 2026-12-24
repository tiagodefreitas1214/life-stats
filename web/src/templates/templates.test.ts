// The templates (step 5.13a): every one has its words in both languages and an icon the page offers; the search finds
// them by any of their words in either language, case and accents aside; a group's category is found by its key, then
// by its name in either language, else made; and a metric made from one shows the template's words in the page's
// language only where it still follows them.
import { beforeEach, describe, expect, test } from 'vitest';
import { isIcon } from '../icons/icons';
import { isSlider } from '../log/model';
import type { MetricDef } from '../metrics/defs';
import { makeRows } from '../model/rows';
import type { MetricVersionRow } from '../model/types';
import { answerWith } from '../repository/edit';
import { defOf, seedStore } from '../testing/fixtures';
import { groupCategory, templateMatches, yoursFrom } from './choose';
import { asShown, namesOf, shownName, templateText, TEMPLATE_LANGUAGES } from './names';
import { TEMPLATE_GROUPS, TEMPLATES, templateOf } from './templates';

describe('the templates', () => {
  test('sixteen, in four groups, each with an icon the page offers', () => {
    expect(TEMPLATES).toHaveLength(16);
    expect(new Set(TEMPLATES.map((t) => t.key)).size).toBe(16);
    expect(new Set(TEMPLATES.map((t) => t.group))).toEqual(new Set(TEMPLATE_GROUPS));
    for (const t of TEMPLATES) expect(isIcon(t.icon), t.key).toBe(true);
  });

  test.each(TEMPLATE_LANGUAGES)('in %s: every name, description, search word, unit and level has its words', (lng) => {
    for (const t of TEMPLATES) {
      for (const path of [
        'name',
        'hint',
        'words',
        ...(t.unit ? ['unit'] : []),
        ...(t.levels ?? []).map((k) => 'levels.' + k),
      ])
        expect(templateText(lng, t.key, path)?.trim(), `${t.key}.${path}`).toBeTruthy();
      // A template without a unit has none in either language.
      if (!t.unit) expect(templateText(lng, t.key, 'unit'), `${t.key}.unit`).toBeNull();
    }
  });

  test('Mood, Energy and Stress go from 1 to 10 in 0.25s, so they open with the slider; the other ratings too', () => {
    for (const key of ['mood', 'energy', 'stress']) {
      expect(templateOf(key)!.answer, key).toMatchObject({ type: 'scale', min: 1, max: 10, step: 0.25 });
    }
    for (const tpl of TEMPLATES.filter((t) => t.answer.type === 'scale')) {
      const answer = answerWith({ ...tpl.answer, unit: '' });
      expect(isSlider(answer as MetricVersionRow), tpl.key).toBe(true);
    }
  });

  test('a template this version doesn’t have has no words', () => {
    expect(templateOf('juggling')).toBeUndefined();
    expect(templateText('en', 'juggling', 'name')).toBeNull();
  });
});

describe('the search', () => {
  const found = (text: string) => templateMatches(text).map((t) => t.key);

  test('nothing typed shows every template', () => {
    expect(found('')).toHaveLength(16);
    expect(found('  ')).toHaveLength(16);
  });

  test('"gym" and "gimnasio" both find Exercise, whatever the page speaks', () => {
    expect(found('gym')).toEqual(['exercise']);
    expect(found('gimnasio')).toEqual(['exercise']);
    expect(found('GIMNASIO')).toEqual(['exercise']);
  });

  test('accents and case aside, in either language, every typed word', () => {
    expect(found('sueño')).toEqual(['sleep']);
    expect(found('SUENO')).toEqual(['sleep']);
    expect(found('cafe')).toEqual(['coffee']);
    expect(found('screen time')).toEqual(['screenTime']);
    expect(found('juggling')).toEqual([]);
  });
});

describe('a group’s category', () => {
  const rows = makeRows('profile', '2026-12-20T10:00:00.000Z');

  test('one with the group’s key; else one the user named as the group, in either language; else a new one', () => {
    const named = rows.category({ name: 'Cuerpo ' });
    const keyed = rows.category({ name: 'My body', key: 'body' });
    expect(groupCategory('body', [named, keyed])).toEqual({ id: keyed.id, made: null });
    expect(groupCategory('body', [named])).toEqual({ id: named.id, made: null });
    const made = groupCategory('body', [rows.category({ name: 'Mind' })]);
    expect(made.made).toEqual({ id: made.id, name: '', color: null, key: 'body' });
  });

  test('never an archived or deleted one', () => {
    const archived = rows.category({ key: 'mind', archived_at: '2026-12-01T10:00:00.000Z' });
    const deleted = rows.category({ name: 'Mind', deleted_at: '2026-12-01T10:00:00.000Z' });
    expect(groupCategory('mind', [archived, deleted]).made?.key).toBe('mind');
  });
});

describe('a metric made from a template', () => {
  beforeEach(() => seedStore());
  const sleep = (fields: Partial<MetricDef['metric']>): MetricDef => {
    const def = defOf('sleep');
    return { ...def, metric: { ...def.metric, template_key: 'sleep', name: 'Sleep', ...fields } };
  };

  test('shows the template’s name and description in the page’s language while it follows them', () => {
    const def = sleep({ name_from_template: 1, hint_from_template: 1 });
    expect(asShown(def, 'es').metric).toMatchObject({ name: 'Sueño', hint: 'Horas dormidas anoche' });
    expect(asShown(def, 'en').metric).toMatchObject({ name: 'Sleep', hint: 'Hours slept last night' });
    expect(namesOf(def.metric)).toEqual(['Sleep', 'Sleep', 'Sueño']);
  });

  test('renamed, its own words in every language, and the same object when nothing follows', () => {
    const def = sleep({ name: 'Siesta', name_from_template: 0, hint_from_template: 0 });
    expect(asShown(def, 'es')).toBe(def);
    expect(shownName(def.metric, 'es')).toBe('Siesta');
    expect(namesOf(def.metric)).toEqual(['Siesta', 'Siesta', 'Siesta']);
  });

  test('its levels follow while they keep their key', () => {
    const base = defOf('anger');
    const def: MetricDef = {
      ...base,
      metric: { ...base.metric, template_key: 'alcohol' },
      levels: base.levels.map((l, i) => ({ ...l, key: i === 1 ? 'low' : null })),
    };
    const shown = asShown(def, 'es');
    expect(shown.levels.map((l) => l.name)).toEqual(def.levels.map((l, i) => (i === 1 ? 'Bajo' : l.name)));
    expect(asShown(def, 'es')).toBe(shown); // kept, so drawing again changes nothing
  });

  test('one this version doesn’t know shows as stored', () => {
    const def = sleep({ template_key: 'juggling', name_from_template: 1 });
    expect(asShown(def, 'es')).toBe(def);
  });

  test('is found by its template, live, archived or deleted', () => {
    const def = sleep({ deleted_at: '2026-12-01T10:00:00.000Z' });
    expect(yoursFrom(templateOf('sleep')!, [defOf('happy'), def])).toBe(def);
    expect(yoursFrom(templateOf('water')!, [def])).toBeUndefined();
  });
});
