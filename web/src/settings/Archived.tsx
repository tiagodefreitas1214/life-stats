// "Archived" in Settings: the archived categories, each with its archived metrics under it, then the archived metrics of
// the others. Each can be brought back, or deleted; a metric's History is here too.
import { archivedCategories, categoryOfId, catOf, catVars, DEFS, isArchived, metricVars, today } from '../data';
import { askDelete, changeCategoryNow } from '../editor/lifecycle';
import { openHistory } from '../editor/open';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import type { MetricDef } from '../metrics/defs';
import type { CategoryRow as CategoryRowData } from '../model/types';
import { useStore } from '../useStore';
import { answerText, StateButton } from './Metrics';

export function ArchivedMetrics() {
  useStore();
  const day = today();
  const archived = DEFS ? DEFS.metrics.filter(isArchived) : [];
  const shelved = archivedCategories();
  const loose = archived.filter((d) => !shelved.some((c) => c.id === d.metric.category_id));
  if (!archived.length && !shelved.length) return <p className="set-none">{t('settings.archived.none')}</p>;
  return (
    <>
      <div className="setting" id="setting-archived">
        {shelved.map((c) => (
          <div key={c.id} className="metriclist">
            <ArchivedCategory row={c} />
            <ul>
              {archived
                .filter((d) => d.metric.category_id === c.id)
                .map((d) => (
                  <ArchivedRow key={d.metric.id} def={d} day={day} />
                ))}
            </ul>
          </div>
        ))}
        {loose.length ? (
          <div className="metriclist">
            <ul>
              {loose.map((d) => (
                <ArchivedRow key={d.metric.id} def={d} day={day} />
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <p className="hint">{t('lifecycle.archivedHelp')}</p>
    </>
  );
}

/** An archived metric's row: Unarchive, History, and Delete (the two questions first when something is logged). */
function ArchivedRow({ def, day }: { def: MetricDef; day: string }) {
  const { id, name } = def.metric;
  return (
    <li id={'set-metric-' + id} style={metricVars(def)}>
      <div className="grow">
        <b data-user-text>
          <Icon name={def.metric.icon} />
          {name}
        </b>
        <span className="hint" data-user-text>
          {catOf(def).label} · {answerText(def, day)}
        </span>
      </div>
      <span className="metricbtns">
        <StateButton def={def} action="unarchive" />
        <button
          className="textbtn"
          type="button"
          aria-label={t('history.openLabel', { name })}
          onClick={() => void openHistory(id)}
        >
          {t('history.open')}
        </button>
        <StateButton def={def} action="delete" />
      </span>
    </li>
  );
}

/** An archived category's row: how many metrics went with it, Unarchive (exactly those come back) and Delete. */
function ArchivedCategory({ row }: { row: CategoryRowData }) {
  const { id, name } = row;
  const count = DEFS?.metrics.filter((d) => d.metric.archived_with === id).length ?? 0;
  const back = (which: string) => () =>
    document.querySelector<HTMLElement>(`#set-archcat-${CSS.escape(id)} [data-state="${which}"]`)?.focus();
  return (
    <div className="cathead-set" id={'set-archcat-' + id} style={catVars(categoryOfId(id))}>
      <div className="grow">
        <b data-user-text>{name}</b>
        <span className="hint">{t('lifecycle.categoryMetrics', { count })}</span>
      </div>
      <span className="metricbtns">
        <button
          className="textbtn"
          type="button"
          data-state="unarchive"
          aria-label={t('lifecycle.category.unarchiveLabel', { name })}
          onClick={() => void changeCategoryNow(id, 'unarchive', { focus: true, focusAfterUndo: back('unarchive') })}
        >
          {t('lifecycle.unarchive')}
        </button>
        <button
          className="textbtn danger"
          type="button"
          data-state="delete"
          aria-label={t('lifecycle.category.deleteLabel', { name })}
          onClick={() => void askDelete({ category: id }, { focusAfterUndo: back('delete') })}
        >
          {t('common.delete')}
        </button>
      </span>
    </div>
  );
}
