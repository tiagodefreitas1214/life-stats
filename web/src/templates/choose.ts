// Screen 1's templates (step 5.13a), with no DOM: which ones match what was typed, in either language, case and
// accents aside ("gym" and "gimnasio" both find Exercise); the metric of the user's made from one, offered back
// instead of a second; and the category a template's group goes in.
import { searchable } from '../icons/icons';
import type { MetricDef } from '../metrics/defs';
import { newId } from '../model/ids';
import type { CategoryRow } from '../model/types';
import type { NewCategory } from '../repository/categories';
import { groupText, TEMPLATE_LANGUAGES, templateText } from './names';
import { TEMPLATES, type Template, type TemplateGroup } from './templates';

let WORDS: Map<string, string> | null = null;
/** A template's names and search words in both languages, as a search compares them, read once. */
function wordsOf(tpl: Template): string {
  WORDS ??= new Map(
    TEMPLATES.map((t) => [
      t.key,
      searchable(
        TEMPLATE_LANGUAGES.flatMap((lng) => [templateText(lng, t.key, 'name'), templateText(lng, t.key, 'words')])
          .filter(Boolean)
          .join(', '),
      ),
    ]),
  );
  return WORDS.get(tpl.key) ?? '';
}

/** The templates whose names or words, in either language, hold every word typed; all of them with nothing typed. */
export function templateMatches(text: string): Template[] {
  const words = searchable(text).split(' ').filter(Boolean);
  if (!words.length) return [...TEMPLATES];
  return TEMPLATES.filter((t) => words.every((w) => wordsOf(t).includes(w)));
}

/** The user's metric made from a template, live, archived or deleted: opened or restored rather than made twice. */
export const yoursFrom = (tpl: Template, defs: readonly MetricDef[]): MetricDef | undefined =>
  defs.find((d) => d.metric.template_key === tpl.key);

/**
 * The category a template's group goes in: a live one in use with the group's key; else one the user named as the
 * group in either language ("Body", "Cuerpo"); else a new one with the key, made with the metric, whose name shows the
 * group's words in the page's language until the user names it.
 */
export function groupCategory(
  group: TemplateGroup,
  categories: readonly CategoryRow[],
): { id: string | null; made: NewCategory | null } {
  const usable = categories.filter((c) => c.deleted_at === null && c.archived_at === null);
  const byKey = usable.find((c) => c.key === group);
  if (byKey) return { id: byKey.id, made: null };
  const names = TEMPLATE_LANGUAGES.map((lng) => searchable(groupText(lng, group) ?? '')).filter(Boolean);
  const byName = usable.find((c) => c.name.trim() && names.includes(searchable(c.name)));
  if (byName) return { id: byName.id, made: null };
  const id = newId();
  return { id, made: { id, name: '', color: null, key: group } };
}
