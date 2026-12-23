// The editor's sentences in the page's language: a key and its values, the numbers and days written the page's way.
// A count stays a number, so the sentence takes its plural. Shared by the creator, the editor and History.
import { DEFS } from '../data';
import { t } from '../i18n';
import type { Issue } from '../metrics/validate';
import { categoryKey } from '../repository/rules';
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

/** A category's name as the page shows it: the user's own, or "Other" for none, in the page's language. */
export function categoryOf(id: string | null): { text: string; user?: true } {
  const c = id ? DEFS?.categories.find((x) => x.id === id) : undefined;
  return c ? { text: c.name || categoryKey(c), user: true } : { text: t('common.other') };
}

/** A category's name as the page shows it, "Other" for none. */
export const categoryName = (id: string | null): string => categoryOf(id).text;
