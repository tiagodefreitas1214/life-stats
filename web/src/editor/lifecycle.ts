// Archiving, unarchiving, deleting and restoring a metric from the page: through the repository (one transaction and
// one History entry each, repository/lifecycle.ts), the Log's day saved first, and the metric put in the store. Each
// is done at once, with no question first: the message that says so offers Undo, the opposite action (Clarification
// h). No DOM.
import { forgetPairMetric } from '../correlations/selection';
import { putMetric, repository } from '../data';
import { flushSave } from '../log/session';
import type { MetricDef } from '../metrics/defs';
import type { Lifecycle } from '../repository/lifecycle';
import { named, showNotice } from '../shell/notice';
import { forgetChartMetric } from '../stats/place';
import { saveHash } from '../nav';
import { t } from '../i18n';

export type { Lifecycle };

/** What undoes each action. */
const OPPOSITE: Readonly<Record<Lifecycle, Lifecycle>> = {
  archive: 'unarchive',
  unarchive: 'archive',
  delete: 'restore',
  restore: 'delete',
};

/** Carry out one action on a metric and put the result in the store. */
export async function changeState(id: string, action: Lifecycle): Promise<MetricDef> {
  await flushSave();
  const r = repository();
  const def =
    action === 'archive' || action === 'unarchive'
      ? await r.setArchived(id, action === 'archive')
      : await r.setDeleted(id, action === 'delete');
  putMetric(def);
  if (action === 'delete') {
    // Nothing on the page points to it any more: Stats falls back to another metric, the correlations to the
    // clearest pair, and the address follows.
    forgetChartMetric(id);
    forgetPairMetric(id);
    saveHash();
  }
  return def;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Do it now and say so, with Undo. `focusAfterUndo` puts the focus back where it was once Undo brought the metric
 * back (a card's menu); `focus` moves it to Undo, for when what had it is gone.
 */
export async function changeNow(
  def: MetricDef,
  action: Lifecycle,
  { focus = false, focusAfterUndo }: { focus?: boolean; focusAfterUndo?: () => void } = {},
): Promise<boolean> {
  const { id, name } = def.metric;
  try {
    await changeState(id, action);
  } catch (e) {
    showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
    return false;
  }
  const back = OPPOSITE[action];
  showNotice(
    named('lifecycle.did.' + action, name),
    {
      label: t('lifecycle.undoLabel', { name }),
      run: async () => {
        try {
          await changeState(id, back);
          showNotice(named('lifecycle.did.' + back, name));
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

/**
 * Bring a metric back into use, as the creator's first screen offers for one with the name typed: restored when it
 * was deleted, then unarchived when it was archived. Each is its own History entry.
 */
export async function bringBack(def: MetricDef): Promise<MetricDef> {
  let now = def;
  if (now.metric.deleted_at !== null) now = await changeState(now.metric.id, 'restore');
  if (now.metric.state === 'archived') now = await changeState(now.metric.id, 'unarchive');
  return now;
}
