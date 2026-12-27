// "Deleted" in Settings → Metrics (step 5.9b): each deleted category with the metrics deleted with it under it, then
// the metrics deleted on their own, each with the day it is erased for good and Restore. Restoring a category brings
// back exactly the metrics deleted with it; one of them restored alone comes back in "Other", and the rest still goes.
// Erasing needs nothing here: deleting asked for it (ADR 0019).
import { DEFS } from '../data';
import { changeCategoryNow } from '../editor/lifecycle';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { DeletedMetric } from '../repository/types';
import { useStore } from '../useStore';
import { localDayOf, shortDate } from '../util';
import { StateButton } from './Metrics';

/** When it goes for good, or when it was deleted for a row that never asked. */
const whenText = (deletedAt: string, eraseDueAt: string | null) =>
  eraseDueAt
    ? t('lifecycle.erasedOn', { day: shortDate(localDayOf(eraseDueAt)) })
    : t('lifecycle.deletedOn', { day: shortDate(localDayOf(deletedAt)) });

export function DeletedMetrics() {
  useStore();
  const deleted = DEFS?.deleted ?? [];
  const categories = DEFS?.deletedCategories ?? [];
  if (!deleted.length && !categories.length) return <p className="set-none">{t('settings.deleted.none')}</p>;
  const byId = new Map(deleted.map((d) => [d.def.metric.id, d]));
  const withACategory = new Set(categories.flatMap((c) => c.metrics));
  const alone = deleted.filter((d) => !withACategory.has(d.def.metric.id));
  return (
    <>
      <div className="setting" id="setting-deleted">
        {categories.map((c) => {
          const { id, name } = c.category;
          return (
            <div key={id} className="metriclist">
              <div className="cathead-set" id={'set-delcat-' + id}>
                <div className="grow">
                  <b data-user-text>{name}</b>
                  <span className="hint">
                    {t('lifecycle.categoryMetrics', { count: c.metrics.length })} ·{' '}
                    {whenText(c.deletedAt, c.eraseDueAt)}
                  </span>
                </div>
                <span className="metricbtns">
                  <button
                    className="textbtn"
                    type="button"
                    data-state="restore"
                    aria-label={t('lifecycle.category.restoreLabel', { name })}
                    onClick={() =>
                      void changeCategoryNow(id, 'restore', {
                        focus: true,
                        focusAfterUndo: () =>
                          document.querySelector<HTMLElement>(`#set-delcat-${CSS.escape(id)} [data-state]`)?.focus(),
                      })
                    }
                  >
                    {t('lifecycle.restore')}
                  </button>
                </span>
              </div>
              {c.metrics.length ? <div className="hint">{t('lifecycle.restoreAlone')}</div> : null}
              <ul>
                {c.metrics.map((mid) => {
                  const gone = byId.get(mid);
                  return gone ? <DeletedRow key={mid} gone={gone} /> : null;
                })}
              </ul>
            </div>
          );
        })}
        {alone.length ? (
          <div className="metriclist">
            <ul>
              {alone.map((gone) => (
                <DeletedRow key={gone.def.metric.id} gone={gone} />
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <p className="hint">{t('lifecycle.deletedHelp')}</p>
    </>
  );
}

function DeletedRow({ gone }: { gone: DeletedMetric }) {
  const def: MetricDef = gone.def;
  const { id, name } = def.metric;
  return (
    <li id={'set-metric-' + id} className="deletedrow">
      <div className="grow">
        <b data-user-text>{name}</b>
        <span className="hint">{whenText(gone.deletedAt, gone.eraseDueAt)}</span>
      </div>
      <span className="metricbtns">
        <StateButton def={def} action="restore" />
      </span>
    </li>
  );
}
