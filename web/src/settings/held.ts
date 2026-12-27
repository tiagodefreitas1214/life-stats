// What each line of the first page of Settings holds now, in words: how many, and the day the next one is erased. No DOM.
import { activeGroups, archivedCategories, categoryList, DEFS, isArchived, isOther, listsOf } from '../data';
import { pausedToday } from '../editor/pause';
import { t } from '../i18n';
import type { Day } from '../model/types';
import { fmtDate, localDayOf, plural } from '../util';

/** "1 category, 3 metrics", without what there is none of; "None" with neither. */
function holds(categories: number, metrics: number): string {
  const parts = [categories ? plural(categories, 'category') : '', metrics ? plural(metrics, 'metric') : ''];
  return parts.filter(Boolean).join(', ') || t('settings.home.none');
}

/** The metrics in use, and the categories: "Other" counts only with a metric in it, as nobody made it. */
export function metricsText(): string {
  const groups = activeGroups();
  const metrics = groups.reduce((n, g) => n + g.metrics.length, 0);
  const others = new Set(DEFS?.categories.filter(isOther).map((c) => c.id));
  const own = categoryList().filter((c) => !others.has(c.id ?? '')).length;
  const other = groups.some((g) => !g.cat.id || others.has(g.cat.id));
  const categories = own + (other ? 1 : 0);
  if (!metrics && !categories) return t('settings.home.none');
  return t('settings.home.inUse', {
    metrics: plural(metrics, 'metric'),
    categories: plural(categories, 'category'),
  });
}

/** "2 lists", and their names, which are the user's. */
export function listsText(): { count: string; names: string } {
  const names = listsOf().map((l) => l.list.name);
  return names.length
    ? { count: plural(names.length, 'list') + ': ', names: names.join(', ') }
    : { count: t('settings.home.none'), names: '' };
}

/** The metrics in use that a pause covers today. */
export const pausedNow = () => (DEFS?.metrics ?? []).filter((d) => !isArchived(d) && pausedToday(d));
export const pausedText = (): string => holds(0, pausedNow().length);

export const archivedText = (): string =>
  holds(archivedCategories().length, (DEFS?.metrics ?? []).filter(isArchived).length);

/** The day each deleted category or metric is erased, the next one first. */
function eraseDays(): Day[] {
  const all = [...(DEFS?.deleted ?? []), ...(DEFS?.deletedCategories ?? [])];
  return all.flatMap((d) => (d.eraseDueAt ? [localDayOf(d.eraseDueAt)] : [])).sort();
}

/** "erased on 3 January", or with several days, the next one; '' with nothing to erase. */
function erasedText(): string {
  const days = eraseDays();
  const next = days[0];
  if (!next) return '';
  const day = fmtDate(next, { day: 'numeric', month: 'long' });
  return ', ' + t(days.at(-1) === next ? 'settings.home.erased' : 'settings.home.nextErased', { day });
}

const deletedHeld = () => holds(DEFS?.deletedCategories.length ?? 0, DEFS?.deleted.length ?? 0);

/** "1 metric, erased on 3 January". */
export const deletedText = (): string => deletedHeld() + erasedText();

/** Both on one line, for a phone: "Archived: 2 metrics. Deleted: 1 metric, erased on 3 January". */
export function goneText(): string {
  const none = t('settings.home.none');
  const archived = archivedText();
  const deleted = deletedHeld();
  const parts = [
    archived === none ? '' : t('settings.home.archived') + ': ' + archived,
    deleted === none ? '' : t('settings.home.deleted') + ': ' + deletedText(),
  ];
  return parts.filter(Boolean).join('. ') || none;
}
