// The editor's sentences in the page's language: a key and its values, the numbers and days written the page's way.
// A count stays a number, so the sentence takes its plural.
import { t } from '../i18n';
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
