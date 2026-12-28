// The editor's sentences in the page's language: a key and its values, the numbers and days written the page's way.
// A count stays a number, so the sentence takes its plural. Shared by the creator, the editor and History.
import { categoryOfId, DEFS } from '../data';
import { t } from '../i18n';
import type { Issue } from '../metrics/validate';
import { MetricRefused } from '../repository/edit';
import { fmt, shortDate } from '../util';

export type Values = Readonly<Record<string, string | number>>;

/** A sentence from its key and values: numbers through fmt, days ('2026-12-01') as short dates. */
export function say(key: string, values: Values = {}): string {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(values)) {
    if (k === 'count') out[k] = v;
    else out[k] = typeof v === 'number' ? fmt(v) : /^\d{4}-\d\d-\d\d$/.test(v) ? shortDate(v) : v;
  }
  return t(key, out);
}

/** A problem's words in the page's language: its numbers and days written the page's way. */
export const issueText = (issue: Pick<Issue, 'code' | 'values'>): string => say(issue.code, issue.values);

/** What went wrong, in words: each refusal, or the error's own message. */
export const problemOf = (e: unknown): string =>
  e instanceof MetricRefused
    ? e.issues.map(issueText).join(' ')
    : t('common.notSaved', { message: e instanceof Error ? e.message : String(e) });

/**
 * A category's name as the page shows it: the user's own words (marked), or a built-in one's in the page's language;
 * "Other" for none, or one no longer there.
 */
export function categoryOf(id: string | null): { text: string; user?: true } {
  // A deleted category is named as it was (History speaks of it), not as "Other".
  const gone = id ? DEFS?.deletedCategories.find((d) => d.category.id === id)?.category : undefined;
  if (gone?.name) return { text: gone.name, user: true };
  const c = categoryOfId(id);
  return c.own ? { text: c.label, user: true } : { text: c.label };
}

/** A category's name as the page shows it, "Other" for none. */
export const categoryName = (id: string | null): string => categoryOf(id).text;
