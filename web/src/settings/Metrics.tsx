// "Metrics" on the Settings tab: every live category in use in its order ("Other" where it was put, empty ones too),
// each a row with ↑ ↓, Edit, Archive and Delete (CategoryRow.tsx), and under it its metrics in use, with how each is
// answered and its goal in words; Move up, Move down, Edit and History for each; then "+ New metric" and
// "+ New category". Each metric and category also has a drag handle, for the mouse and touch (step 5.9d): a metric
// dropped in another category moves there, which is History. The order is not history: moving back is the undo. Then
// the lists (ListsSetting.tsx). Below them the archived categories, each with its archived metrics, then the other
// archived metrics (Unarchive, History, Delete), and the deleted ones (Restore, DeletedMetrics.tsx). Archive, Unarchive and Restore are done at once and said in a message with Undo; Delete asks
// twice first when something is logged (editor/DeleteDialog.tsx).
import { PauseEverything } from '../editor/PauseButtons';
import { useState } from 'react';
import {
  activeGroups,
  archivedCategories,
  categoryList,
  categoryOfId,
  catOf,
  catVars,
  DEFS,
  isArchived,
  metricVars,
  today,
  type CategoryWithSlot,
} from '../data';
import type { CategoryRow as CategoryRowData } from '../model/types';
import { CategoryRow, NewCategory } from './CategoryRow';
import { dropCategory, dropMetric, moveMetricBy } from './moves';
import { askDelete, changeCategoryNow, changeNow, type Lifecycle } from '../editor/lifecycle';
import { openCreator, openEditor, openHistory } from '../editor/open';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { versionOn, type MetricDef } from '../metrics/defs';
import { goalLine } from '../editor/preview';
import { useStore } from '../useStore';
import { DeletedMetrics } from './DeletedMetrics';
import { DragHandle } from './DragHandle';
import { problemOf } from './lists';
import { useDragOrder } from '../components/useDragOrder';
import { ListsSetting } from './ListsSetting';
import { Icon } from '../icons/Icon';

/** How a metric is answered, in words: "Yes or no", "Amount (min)", "Rating 0 to 10", "Levels". */
export function answerText(def: MetricDef, day: string): string {
  const v = versionOn(def, day) ?? def.versions.filter((x) => x.deleted_at === null).at(-1);
  if (!v) return '';
  if (v.type === 'number') return v.unit ? t('settings.metrics.amountIn', { unit: v.unit }) : t('editor.answer.number');
  if (v.type === 'scale') return t('settings.metrics.rating', { low: v.min ?? 0, high: v.max ?? 10 });
  return t('editor.answer.' + v.type);
}

/**
 * Put a metric one place up or down within its category (`moves.ts`: a move may renumber the whole category, and
 * reads the definitions again). The focus stays on the button that moved it.
 */
async function move(id: string, by: -1 | 1) {
  await moveMetricBy(id, by);
  requestAnimationFrame(() => {
    const row = document.getElementById('set-metric-' + id);
    const same = row?.querySelector<HTMLButtonElement>(`[data-move="${by}"]:not(:disabled)`);
    (same ?? row?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)'))?.focus();
  });
}

export function Metrics() {
  useStore();
  const day = today();
  // Every live category, and a group the definitions hold no row for (a test's "Other"), each with its metrics in use.
  const active = DEFS ? activeGroups() : [];
  const listed = DEFS ? categoryList() : [];
  const cats: CategoryWithSlot[] = [...listed, ...active.map((g) => g.cat).filter((c) => !listed.includes(c))];
  const groups = cats.map((cat) => ({ cat, metrics: active.find((g) => g.cat === cat)?.metrics ?? [] }));
  const archived = DEFS ? DEFS.metrics.filter(isArchived) : [];
  // The archived categories, each with its archived metrics under it; then the archived metrics elsewhere.
  const shelved = archivedCategories();
  const loose = archived.filter((d) => !shelved.some((c) => c.id === d.metric.category_id));
  const [failed, setFailed] = useState('');
  const moveOr = (id: string, by: -1 | 1) => {
    setFailed('');
    move(id, by).catch((e: unknown) =>
      setFailed(t('common.notSaved', { message: e instanceof Error ? e.message : String(e) })),
    );
  };
  const notSaved = (e: unknown) => setFailed(problemOf(e));
  // By mouse or touch (step 5.9d): a metric within its category or into another, and a category among the others.
  const dragMetric = useDragOrder('metric', (id, drop) => {
    setFailed('');
    dropMetric(id, drop.before, drop.group).catch(notSaved);
  });
  const dragCategory = useDragOrder('category', (id, drop) => {
    setFailed('');
    dropCategory(id, drop.before).catch(notSaved);
  });
  return (
    <section className="setgroup" aria-labelledby="metrics-head">
      <div className="eyebrow" id="metrics-head">
        {t('settings.metrics.group')}
      </div>
      <div className="setting" id="setting-metrics">
        <div className="sethead">
          <b>{t('settings.metrics.label')}</b>
          <span className="hint">{t('settings.metrics.help')}</span>
        </div>
        <p className="setactions">
          <PauseEverything />
        </p>
        {groups.map((g, gi) => (
          <div
            key={g.cat.key}
            className="metriclist"
            {...(g.cat.id
              ? { 'data-drag-row': 'category', 'data-drag-group': 'metric', 'data-id': g.cat.id, 'data-group': 'all' }
              : {})}
          >
            <CategoryRow
              list={cats}
              index={gi}
              onFailed={setFailed}
              handle={g.cat.id ? dragCategory(g.cat.id) : undefined}
            />
            {g.metrics.length ? null : <div className="hint">{t('settings.categories.empty')}</div>}
            <ul>
              {g.metrics.map((d, i) => {
                const name = d.metric.name;
                return (
                  <li
                    key={d.metric.id}
                    id={'set-metric-' + d.metric.id}
                    style={metricVars(d)}
                    {...(g.cat.id ? { 'data-drag-row': 'metric', 'data-id': d.metric.id, 'data-group': g.cat.id } : {})}
                  >
                    {g.cat.id ? <DragHandle props={dragMetric(d.metric.id)} /> : null}
                    <div className="grow">
                      <b data-user-text>
                        <Icon name={d.metric.icon} />
                        {name}
                      </b>
                      <span className="hint" data-user-text>
                        {answerText(d, day)} · {goalLine(d, day)}
                      </span>
                    </div>
                    <span className="metricbtns">
                      <button
                        className="iconbtn"
                        type="button"
                        data-move="-1"
                        aria-label={t('settings.metrics.up', { name })}
                        title={t('settings.metrics.up', { name })}
                        disabled={i === 0}
                        onClick={() => moveOr(d.metric.id, -1)}
                      >
                        <UiIcon name="arrow-up" />
                      </button>
                      <button
                        className="iconbtn"
                        type="button"
                        data-move="1"
                        aria-label={t('settings.metrics.down', { name })}
                        title={t('settings.metrics.down', { name })}
                        disabled={i === g.metrics.length - 1}
                        onClick={() => moveOr(d.metric.id, 1)}
                      >
                        <UiIcon name="arrow-down" />
                      </button>
                      <button
                        className="textbtn"
                        type="button"
                        aria-label={t('settings.metrics.edit', { name })}
                        onClick={() => void openEditor(d.metric.id)}
                      >
                        {t('log.edit')}
                      </button>
                      <button
                        className="textbtn"
                        type="button"
                        aria-label={t('history.openLabel', { name })}
                        onClick={() => void openHistory(d.metric.id)}
                      >
                        {t('history.open')}
                      </button>
                      <StateButton def={d} action="archive" />
                      <StateButton def={d} action="delete" />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {failed ? (
          <div className="ed-problem" role="alert">
            {failed}
          </div>
        ) : null}
        <div className="setbtns">
          <button className="textbtn" type="button" disabled={!DEFS} onClick={() => void openCreator()}>
            <UiIcon name="plus" lead />
            {t('editor.newMetric')}
          </button>
          <NewCategory />
        </div>
      </div>
      <ListsSetting />
      {archived.length || shelved.length ? (
        <div className="setting" id="setting-archived">
          <div className="sethead">
            <b>{t('lifecycle.archivedGroup')}</b>
            <span className="hint">{t('lifecycle.archivedHelp')}</span>
          </div>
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
      ) : null}
      <DeletedMetrics />
    </section>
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

/**
 * Unarchive or Restore, done at once, or Delete, which asks first when something is logged: the row moves to
 * another list, so the focus goes to the message's Undo, and Undo puts it back on this row's button.
 */
/**
 * One of a metric's Archive, Unarchive, Restore and Delete buttons, the same in every list (step 5.14a: a metric in use
 * has Archive and Delete in its row, as a category does). Done at once with Undo, but Delete, which asks first when
 * anything is logged; after Undo the focus comes back to the button.
 */
export function StateButton({ def, action }: { def: MetricDef; action: Lifecycle }) {
  const { id, name } = def.metric;
  const back = () =>
    document.querySelector<HTMLElement>(`#set-metric-${CSS.escape(id)} [data-state="${action}"]`)?.focus();
  return (
    <button
      className={'textbtn' + (action === 'delete' ? ' danger' : '')}
      type="button"
      data-state={action}
      aria-label={t('lifecycle.' + action + 'Label', { name })}
      onClick={() =>
        void (action === 'delete'
          ? askDelete({ metric: id }, { focusAfterUndo: back })
          : changeNow(def, action, { focus: true, focusAfterUndo: back }))
      }
    >
      {t(action === 'delete' ? 'common.delete' : 'lifecycle.' + action)}
    </button>
  );
}
