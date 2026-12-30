// What the lines of Settings hold now, in words: on its first page how many, and the day the next one is erased; on the screen
// of the archived ones, what is logged in each. No DOM.
import {
  activeGroups,
  archivedCategories,
  categoryList,
  DEFS,
  deletedYearGoals,
  isArchived,
  isOther,
  listsOf,
  readingsOf,
  today,
} from '../data';
import { pausedToday } from '../editor/pause';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { fmt, fmtDate, localDayOf, plural } from '../util';

/** "3 January": a day that is near, with no year. */
export const dayMonth = (day: Day): string => fmtDate(day, { day: 'numeric', month: 'long' });
/** The same, with its year when it isn't this one. */
export const dayWords = (day: Day): string =>
  day.slice(0, 4) === today().slice(0, 4)
    ? dayMonth(day)
    : fmtDate(day, { day: 'numeric', month: 'long', year: 'numeric' });

/** "1 category, 3 metrics, 2 goals", without what there is none of; "None" with nothing. */
function holds(categories: number, metrics: number, goals = 0): string {
  const parts = [
    categories ? plural(categories, 'category') : '',
    metrics ? plural(metrics, 'metric') : '',
    goals ? plural(goals, 'goal') : '',
  ];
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

/** "53 days logged, up to 4 October". */
export function loggedText(def: MetricDef): string {
  const logged = readingsOf(def).filter((r) => r.kind === 'logged');
  const last = logged.at(-1);
  if (!last) return t('settings.archived.nothing');
  const count = logged.length;
  return t('settings.archived.logged', { count, n: fmt(count), day: dayWords(last.day) });
}

/** The day each deleted category, metric or goal is erased, the next one first. */
function eraseDays(): Day[] {
  const all = [...(DEFS?.deleted ?? []), ...(DEFS?.deletedCategories ?? []), ...deletedYearGoals()];
  return all.flatMap((d) => (d.eraseDueAt ? [localDayOf(d.eraseDueAt)] : [])).sort();
}

/** "erased on 3 January", or with several days, the next one; '' with nothing to erase. */
function erasedText(): string {
  const days = eraseDays();
  const next = days[0];
  if (!next) return '';
  const words = t(days.at(-1) === next ? 'settings.home.erased' : 'settings.home.nextErased', { day: dayMonth(next) });
  return ', ' + words;
}

const deletedHeld = () =>
  holds(DEFS?.deletedCategories.length ?? 0, DEFS?.deleted.length ?? 0, deletedYearGoals().length);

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
