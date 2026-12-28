// "Paused" in Settings: the metrics in use that a pause covers today, each with the day it lasts until and Resume; and
// "Pause everything…", or "Resume everything".
import { PauseEverything } from '../editor/PauseButtons';
import { pauseOn, resumeNow } from '../editor/pause';
import { metricVars, today } from '../data';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import type { MetricDef } from '../metrics/defs';
import { Button } from '../parts/Button';
import { useStore } from '../useStore';
import { shortDate } from '../util';
import { pausedNow } from './held';

export function Paused() {
  useStore();
  const paused = pausedNow();
  return (
    <>
      {paused.length ? (
        <ul className="surface set-rows" id="setting-paused">
          {paused.map((d) => (
            <PausedRow key={d.metric.id} def={d} />
          ))}
        </ul>
      ) : (
        <p className="set-none">{t('settings.paused.none')}</p>
      )}
      <div>
        <PauseEverything />
      </div>
      <p className="hint">{t('settings.paused.help')}</p>
    </>
  );
}

function PausedRow({ def }: { def: MetricDef }) {
  const { id, name, icon } = def.metric;
  const until = pauseOn(def, today())?.to_day ?? null;
  const rowId = 'set-paused-' + id;
  const back = () => document.querySelector<HTMLElement>(`#${CSS.escape(rowId)} button`)?.focus();
  return (
    <li className="set-row" id={rowId} data-moves={rowId} style={metricVars(def)}>
      <Icon name={icon} />
      <div className="set-words">
        <b data-user-text>{name}</b>
        <span>{until ? t('pause.pausedUntil', { date: shortDate(until) }) : t('settings.paused.open')}</span>
      </div>
      <Button
        icon="circle-play"
        aria-label={t('pause.resumeLabel', { name })}
        onClick={() => void resumeNow({ scope: { metric: id }, name }, { focusAfterUndo: back })}
      >
        {t('pause.resume')}
      </Button>
    </li>
  );
}
