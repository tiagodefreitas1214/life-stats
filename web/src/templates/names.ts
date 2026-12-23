// A template's words in either language, read from the locales themselves rather than through i18next: the repository
// checks a delete's typed name against both (Decision 8), and the store shows a metric made from a template in the
// page's language (ADR 0018). No DOM and no I/O.
import en from '../locales/en.json';
import es from '../locales/es.json';
import type { MetricDef } from '../metrics/defs';
import type { MetricRow } from '../model/types';
import { templateOf } from './templates';

export type TemplateLanguage = 'en' | 'es';
const WORDS: Record<TemplateLanguage, unknown> = { en: en.templates, es: es.templates };
export const TEMPLATE_LANGUAGES: readonly TemplateLanguage[] = ['en', 'es'];

/** One of a template's texts ("sleep", "name"; "alcohol", "levels.low") in a language; null when it has none. */
export function templateText(lng: TemplateLanguage, key: string, path: string): string | null {
  if (!templateOf(key)) return null;
  let at: unknown = (WORDS[lng] as Record<string, unknown>)[key];
  for (const part of path.split('.')) at = at && typeof at === 'object' ? (at as Record<string, unknown>)[part] : null;
  return typeof at === 'string' ? at : null;
}

/** A group's name in a language ("body": "Body", "Cuerpo"); null for a key that is no group. */
export function groupText(lng: TemplateLanguage, group: string): string | null {
  const at = (WORDS[lng] as { group: Record<string, string> }).group[group];
  return typeof at === 'string' ? at : null;
}

type Named = Pick<MetricRow, 'name' | 'template_key' | 'name_from_template'>;

/** A metric's name as the page shows it in a language: its template's while it follows it, else its own. */
export const shownName = (m: Named, lng: TemplateLanguage): string =>
  (m.name_from_template && m.template_key ? templateText(lng, m.template_key, 'name') : null) ?? m.name;

/** Every name a metric goes by: its own, and while it follows its template, the template's in each language. */
export function namesOf(m: Named): string[] {
  return [m.name, ...TEMPLATE_LANGUAGES.map((lng) => shownName(m, lng))];
}

const SHOWN = new Map<TemplateLanguage, WeakMap<MetricDef, MetricDef>>();

/**
 * A metric as the page shows it in a language: its name, its description and its levels' names in its template's
 * words where they still follow them (the row keeps the words of the day it was made); the same object when nothing
 * follows. Kept per definition, so drawing again changes nothing.
 */
export function asShown(def: MetricDef, lng: TemplateLanguage): MetricDef {
  const m = def.metric;
  const key = m.template_key;
  if (!key || !templateOf(key)) return def;
  let kept = SHOWN.get(lng);
  if (!kept) SHOWN.set(lng, (kept = new WeakMap()));
  const known = kept.get(def);
  if (known) return known;
  const name = shownName(m, lng);
  const hint = (m.hint_from_template ? templateText(lng, key, 'hint') : null) ?? m.hint;
  let levelsChanged = false;
  const levels = def.levels.map((l) => {
    const words = l.key ? templateText(lng, key, 'levels.' + l.key) : null;
    if (words === null || words === l.name) return l;
    levelsChanged = true;
    return { ...l, name: words };
  });
  const shown =
    name === m.name && hint === m.hint && !levelsChanged
      ? def
      : { ...def, metric: { ...m, name, hint }, levels: levelsChanged ? levels : def.levels };
  kept.set(def, shown);
  return shown;
}
