// "Metrics" on the Settings tab: every live category in its order ("Other" where it was put, empty ones too), each a
// row with ↑ ↓, Edit and Delete while empty (CategoryRow.tsx), and under it its metrics in use, with how each is
// answered and its goal in words; Move up, Move down, Edit and History for each; then "+ New metric" and
// "+ New category". The order is not history: moving back is the undo. Below them the archived metrics (Unarchive,
// History, Delete) and the deleted ones (Restore), each done at once and said in a message with Undo.
import { useState } from 'react';
import { activeGroups, categoryList, catOf, DEFS, isArchived, metricVars, today, type CategoryWithSlot } from '../data';
import { CategoryRow, NewCategory } from './CategoryRow';
import { moveMetricBy } from './moves';
import { changeNow, type Lifecycle } from '../editor/lifecycle';
import { openCreator, openEditor, openHistory } from '../editor/open';
import { t } from '../i18n';
import { versionOn, type MetricDef } from '../metrics/defs';
import { goalLine } from '../editor/preview';
import { useStore } from '../useStore';
import { DeletedMetrics } from './DeletedMetrics';
import { Icon } from '../icons/Icon';

/** How a metric is answered, in words: "Yes / no", "Amount (min)", "Rating 0 to 10", "Levels". */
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
  const held = (cat: CategoryWithSlot) => DEFS?.metrics.filter((d) => d.metric.category_id === cat.id).length ?? 0;
  const archived = DEFS ? DEFS.metrics.filter(isArchived) : [];
  const [failed, setFailed] = useState('');
  const moveOr = (id: string, by: -1 | 1) => {
    setFailed('');
    move(id, by).catch((e: unknown) =>
      setFailed(t('common.notSaved', { message: e instanceof Error ? e.message : String(e) })),
    );
  };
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
        {groups.map((g, gi) => (
          <div key={g.cat.key} className="metriclist">
            <CategoryRow list={cats} index={gi} held={held(g.cat)} onFailed={setFailed} />
            {g.metrics.length ? null : <div className="hint">{t('settings.categories.empty')}</div>}
            <ul>
              {g.metrics.map((d, i) => {
                const name = d.metric.name;
                return (
                  <li key={d.metric.id} id={'set-metric-' + d.metric.id} style={metricVars(d)}>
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
                        ↑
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
                        ↓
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
            {t('editor.newMetric')}
          </button>
          <NewCategory />
        </div>
      </div>
      {archived.length ? (
        <div className="setting" id="setting-archived">
          <div className="sethead">
            <b>{t('lifecycle.archivedGroup')}</b>
            <span className="hint">{t('lifecycle.archivedHelp')}</span>
          </div>
          <div className="metriclist">
            <ul>
              {archived.map((d) => {
                const name = d.metric.name;
                return (
                  <li key={d.metric.id} id={'set-metric-' + d.metric.id} style={metricVars(d)}>
                    <div className="grow">
                      <b data-user-text>
                        <Icon name={d.metric.icon} />
                        {name}
                      </b>
                      <span className="hint" data-user-text>
                        {catOf(d).label} · {answerText(d, day)}
                      </span>
                    </div>
                    <span className="metricbtns">
                      <StateButton def={d} action="unarchive" />
                      <button
                        className="textbtn"
                        type="button"
                        aria-label={t('history.openLabel', { name })}
                        onClick={() => void openHistory(d.metric.id)}
                      >
                        {t('history.open')}
                      </button>
                      <StateButton def={d} action="delete" />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}
      <DeletedMetrics />
    </section>
  );
}

/**
 * Unarchive, Delete or Restore, done at once: the row moves to another list, so the focus goes to the message's
 * Undo, and Undo puts it back on this row's button.
 */
export function StateButton({ def, action }: { def: MetricDef; action: Exclude<Lifecycle, 'archive'> }) {
  const { id, name } = def.metric;
  const back = () =>
    document.querySelector<HTMLElement>(`#set-metric-${CSS.escape(id)} [data-state="${action}"]`)?.focus();
  return (
    <button
      className={'textbtn' + (action === 'delete' ? ' danger' : '')}
      type="button"
      data-state={action}
      aria-label={t('lifecycle.' + action + 'Label', { name })}
      onClick={() => void changeNow(def, action, { focus: true, focusAfterUndo: back })}
    >
      {t(action === 'delete' ? 'common.delete' : 'lifecycle.' + action)}
    </button>
  );
}
