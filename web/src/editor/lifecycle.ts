// Archiving, unarchiving, deleting and restoring a metric or a category from the page (steps 5.6a, 5.9b): through the
// repository (one transaction each, with a History entry for each metric it touches, repository/lifecycle.ts), the
// Log's day saved first, and the definitions read again (a metric's change can take its category with it). Archive
// and restore are done at once; the message that says so offers Undo, the opposite action. A delete with something
// logged asks first (DeleteDialog.tsx, opened by askDelete); with nothing logged it is done at once too. No DOM.
import { forgetPairMetric } from '../correlations/selection';
import { categoryLabel as labelOf, DEFS, repository, setDefinitions } from '../data';
import { t } from '../i18n';
import { flushSave } from '../log/session';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { saveHash } from '../nav';
import { dueAt } from '../repository/erase';
import type { Lifecycle } from '../repository/lifecycle';
import type { DeleteSummary } from '../repository/types';
import { named, showNotice } from '../shell/notice';
import type { Piece } from './entries';
import { forgetChartMetric } from '../stats/place';
import { localDayOf, shortDate } from '../util';
import { openDelete } from './open';

export type { Lifecycle };

/** What a delete is asked for. */
export type Target = { metric: string } | { category: string };

/** What undoes each action. */
const OPPOSITE: Readonly<Record<Lifecycle, Lifecycle>> = {
  archive: 'unarchive',
  unarchive: 'archive',
  delete: 'restore',
  restore: 'delete',
};

/** Nothing on the page points to these metrics any more: Stats and the correlations fall back, the address follows. */
function forget(ids: readonly string[]) {
  for (const id of ids) {
    forgetChartMetric(id);
    forgetPairMetric(id);
  }
  saveHash();
}

/** The day an erase asked for now is carried out. */
export const dayErased = (): Day => localDayOf(dueAt(new Date().toISOString()));
const eraseDay = (): string => shortDate(dayErased());

/** Carry out one action on a metric, then read the definitions again. `typedName`: what a delete's question asked for. */
export async function changeState(id: string, action: Lifecycle, typedName?: string): Promise<void> {
  await flushSave();
  const r = repository();
  if (action === 'archive' || action === 'unarchive') await r.setArchived(id, action === 'archive');
  else if (action === 'delete') await r.deleteMetric(id, typedName);
  else await r.restoreMetric(id);
  setDefinitions(await r.getDefinitions());
  if (action === 'delete') forget([id]);
}

/** Carry out one action on a category and its metrics, then read the definitions again. */
export async function changeCategory(id: string, action: Lifecycle, typedName?: string): Promise<void> {
  await flushSave();
  const r = repository();
  const going = action === 'delete' ? (DEFS?.metrics.filter((d) => d.metric.category_id === id) ?? []) : [];
  if (action === 'archive' || action === 'unarchive') await r.setCategoryArchived(id, action === 'archive');
  else if (action === 'delete') await r.deleteCategory(id, typedName);
  else await r.restoreCategory(id);
  setDefinitions(await r.getDefinitions());
  if (going.length) forget(going.map((d) => d.metric.id));
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface Said {
  /** The sentence once it is done. */
  did: Piece[];
  /** The Undo button's name. */
  undoLabel: string;
  /** Do it, or undo it. */
  run: (action: Lifecycle) => Promise<void>;
  /** The sentence once undone. */
  undone: (action: Lifecycle) => Piece[];
}

/**
 * Do it now and say so, with Undo. `focusAfterUndo` puts the focus back where it was once Undo brought it back (a
 * card's menu); `focus` moves it to Undo, for when what had it is gone.
 */
async function sayDone(
  action: Lifecycle,
  said: Said,
  { focus = false, focusAfterUndo }: { focus?: boolean; focusAfterUndo?: () => void },
): Promise<boolean> {
  try {
    await said.run(action);
  } catch (e) {
    showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
    return false;
  }
  const back = OPPOSITE[action];
  showNotice(
    said.did,
    {
      label: said.undoLabel,
      run: async () => {
        try {
          await said.run(back);
          showNotice(said.undone(back));
          if (focusAfterUndo) requestAnimationFrame(focusAfterUndo);
        } catch (e) {
          showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
        }
      },
    },
    focus,
  );
  return true;
}

interface FocusOptions {
  focus?: boolean;
  focusAfterUndo?: () => void;
}

/**
 * A metric archived, unarchived, restored, or deleted (with nothing logged, or once its name is typed), at once and
 * said with Undo. Undo of a delete restores it; Undo of a restore deletes it again, as it was.
 */
export function changeNow(def: MetricDef, action: Lifecycle, options: FocusOptions = {}, typedName?: string) {
  const { id, name } = def.metric;
  const words = (a: Lifecycle) => named('lifecycle.did.' + a, name, a === 'delete' ? { day: eraseDay() } : {});
  return sayDone(
    action,
    {
      did: words(action),
      undoLabel: t('lifecycle.undoLabel', { name }),
      run: (a) => changeState(id, a, a === 'delete' ? (typedName ?? name) : undefined),
      undone: words,
    },
    options,
  );
}

/** A category's name as shown: its own, or its key's words (a template's group). */
const categoryLabel = (id: string) => {
  const row = DEFS?.categories.find((c) => c.id === id);
  return row ? labelOf(row) : '';
};

/** A category archived, unarchived, restored or deleted with its metrics, at once and said with Undo. */
export function changeCategoryNow(id: string, action: Lifecycle, options: FocusOptions = {}, typedName?: string) {
  const gone = DEFS?.deletedCategories.find((c) => c.category.id === id)?.category;
  const name = categoryLabel(id) || (gone ? labelOf(gone) : '');
  const count = (a: Lifecycle) =>
    a === 'archive' || a === 'delete'
      ? (DEFS?.metrics.filter((d) => d.metric.category_id === id && (a === 'delete' || d.metric.state !== 'archived'))
          .length ?? 0)
      : a === 'restore'
        ? (DEFS?.deletedCategories.find((c) => c.category.id === id)?.metrics.length ?? 0)
        : (DEFS?.metrics.filter((d) => d.metric.archived_with === id).length ?? 0);
  // Counted before it is done: the sentence says what it took, or brought back.
  const counts = new Map<Lifecycle, number>();
  const words = (a: Lifecycle) =>
    named('lifecycle.category.' + a, name, { count: counts.get(a) ?? 0, day: eraseDay() });
  return sayDone(
    action,
    {
      get did() {
        return words(action);
      },
      undoLabel: t('lifecycle.category.undoLabel', { name }),
      run: async (a) => {
        counts.set(a, count(a));
        await changeCategory(id, a, a === 'delete' ? (typedName ?? name) : undefined);
      },
      undone: words,
    },
    options,
  );
}

/**
 * Delete a metric or a category, as the user asked: with nothing ever logged, at once and with Undo; else the question
 * (DeleteDialog.tsx), which calls `changeNow` or `changeCategoryNow` with the name typed.
 */
export async function askDelete(target: Target, options: FocusOptions = {}): Promise<void> {
  await flushSave();
  let summary: DeleteSummary;
  try {
    summary = await repository().deleteSummary(target);
  } catch (e) {
    showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
    return;
  }
  if ('metric' in target) {
    const def = DEFS?.metrics.find((d) => d.metric.id === target.metric);
    if (!def) return;
    if (summary.nothingLogged) await changeNow(def, 'delete', { focus: true, ...options });
    else openDelete({ target, name: def.metric.name, archived: def.metric.state === 'archived', summary, options });
    return;
  }
  const row = DEFS?.categories.find((c) => c.id === target.category);
  if (!row) return;
  if (summary.nothingLogged) await changeCategoryNow(row.id, 'delete', { focus: true, ...options });
  else openDelete({ target, name: labelOf(row), archived: row.archived_at !== null, summary, options });
}

/**
 * Bring a metric back into use, as the creator's first screen offers for one with the name typed: restored when it
 * was deleted, then unarchived when it was archived. Each is its own History entry.
 */
export async function bringBack(def: MetricDef): Promise<MetricDef> {
  const id = def.metric.id;
  if (def.metric.deleted_at !== null) await changeState(id, 'restore');
  const now = DEFS?.metrics.find((d) => d.metric.id === id);
  if (now?.metric.state === 'archived') await changeState(id, 'unarchive');
  return DEFS?.metrics.find((d) => d.metric.id === id) ?? def;
}
