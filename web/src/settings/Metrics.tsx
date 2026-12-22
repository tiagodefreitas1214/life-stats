// "Metrics" on the Settings tab: every metric, grouped by category in its order, with how it is answered and its
// goal in words, and "+ New metric". Edit and the order come with the editor (step 5.4c), History with 5.4d.
import { DEFS, groupedDefs, today } from '../data';
import { openCreator } from '../editor/open';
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

export function Metrics() {
  useStore();
  const day = today();
  const groups = DEFS ? groupedDefs() : [];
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
              {g.metrics.map((d) => (
                <li key={d.metric.id} id={'set-metric-' + d.metric.id}>
                  <b data-user-text>{d.metric.name}</b>
                  <span className="hint" data-user-text>
                    {answerText(d, day)} · {goalLine(d, day)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <button className="textbtn" type="button" disabled={!DEFS} onClick={() => void openCreator()}>
            {t('editor.newMetric')}
          </button>
        </div>
      </div>
    </section>
  );
}
