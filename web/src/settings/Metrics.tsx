// "Metrics" on the Settings tab: every metric, grouped by category in its order, with how it is answered and its
// goal in words; Move up, Move down, Edit and History for each; and "+ New metric". The order is
// not history: moving back is the undo.
import { useState } from 'react';
import { DEFS, groupedDefs, repository, setDefinitions, today } from '../data';
import { openCreator, openEditor, openHistory } from '../editor/open';
import { t } from '../i18n';
import { versionOn, type MetricDef } from '../metrics/defs';
import { goalLine } from '../editor/preview';
import { useStore } from '../useStore';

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
  const groups = DEFS ? groupedDefs() : [];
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
    </section>
  );
}
