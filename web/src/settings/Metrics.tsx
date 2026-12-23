// "Metrics" on the Settings tab: every metric in use, grouped by category in its order, with how it is answered and
// its goal in words; Move up, Move down, Edit and History for each; and "+ New metric". The order is not history:
// moving back is the undo. Below them the archived metrics (Unarchive, History, Delete) and the deleted ones
// (Restore), each done at once and said in a message with Undo.
import { useState } from 'react';
import { activeGroups, catOf, DEFS, isArchived, repository, setDefinitions, today } from '../data';
import { changeNow, type Lifecycle } from '../editor/lifecycle';
import { openCreator, openEditor, openHistory } from '../editor/open';
import { t } from '../i18n';
import { versionOn, type MetricDef } from '../metrics/defs';
import { goalLine } from '../editor/preview';
import { useStore } from '../useStore';
import { localDayOf, shortDate } from '../util';

/** How a metric is answered, in words: "Yes / no", "Amount (min)", "Rating 0 to 10", "Levels". */
export function answerText(def: MetricDef, day: string): string {
  const v = versionOn(def, day) ?? def.versions.filter((x) => x.deleted_at === null).at(-1);
  if (!v) return '';
  if (v.type === 'number') return v.unit ? t('settings.metrics.amountIn', { unit: v.unit }) : t('editor.answer.number');
  if (v.type === 'scale') return t('settings.metrics.rating', { low: v.min ?? 0, high: v.max ?? 10 });
  return t('editor.answer.' + v.type);
}

/**
 * Put a metric one place up or down within its category, then read the definitions again (a move may renumber the
 * whole category). The focus stays on the button that moved it.
 */
async function move(list: readonly MetricDef[], i: number, by: -1 | 1) {
  const id = list[i]!.metric.id;
  // Before the one above, or before the one two below (the end when there is none).
  const before = by < 0 ? list[i - 1]!.metric.id : (list[i + 2]?.metric.id ?? null);
  const r = repository();
  await r.moveMetric(id, before);
  setDefinitions(await r.getDefinitions());
  requestAnimationFrame(() => {
    const row = document.getElementById('set-metric-' + id);
    const same = row?.querySelector<HTMLButtonElement>(`[data-move="${by}"]:not(:disabled)`);
    (same ?? row?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)'))?.focus();
  });
}

export function Metrics() {
  useStore();
  const day = today();
  const groups = DEFS ? activeGroups() : [];
  const archived = DEFS ? DEFS.metrics.filter(isArchived) : [];
  const deleted = DEFS?.deleted ?? [];
  const [failed, setFailed] = useState('');
  const moveOr = (list: readonly MetricDef[], i: number, by: -1 | 1) => {
    setFailed('');
    move(list, i, by).catch((e: unknown) =>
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
        {groups.map((g) => (
          <div key={g.cat.key} className="metriclist">
            <div className="hint" data-user-text>
              {g.cat.label}
            </div>
            <ul>
              {g.metrics.map((d, i) => {
                const name = d.metric.name;
                return (
                  <li key={d.metric.id} id={'set-metric-' + d.metric.id}>
                    <div className="grow">
                      <b data-user-text>{name}</b>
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
                        onClick={() => moveOr(g.metrics, i, -1)}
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
                        onClick={() => moveOr(g.metrics, i, 1)}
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
        <div>
          <button className="textbtn" type="button" disabled={!DEFS} onClick={() => void openCreator()}>
            {t('editor.newMetric')}
          </button>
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
                  <li key={d.metric.id} id={'set-metric-' + d.metric.id}>
                    <div className="grow">
                      <b data-user-text>{name}</b>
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
      {deleted.length ? (
        <div className="setting" id="setting-deleted">
          <div className="sethead">
            <b>{t('lifecycle.deletedGroup')}</b>
            <span className="hint">{t('lifecycle.deletedHelp')}</span>
          </div>
          <div className="metriclist">
            <ul>
              {deleted.map(({ def: d, deletedAt }) => (
                <li key={d.metric.id} id={'set-metric-' + d.metric.id}>
                  <div className="grow">
                    <b data-user-text>{d.metric.name}</b>
                    <span className="hint">{t('lifecycle.deletedOn', { day: shortDate(localDayOf(deletedAt)) })}</span>
                  </div>
                  <span className="metricbtns">
                    <StateButton def={d} action="restore" />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Unarchive, Delete or Restore, done at once: the row moves to another list, so the focus goes to the message's
 * Undo, and Undo puts it back on this row's button.
 */
function StateButton({ def, action }: { def: MetricDef; action: Exclude<Lifecycle, 'archive'> }) {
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
