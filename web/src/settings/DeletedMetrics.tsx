// "Deleted metrics" in Settings → Metrics: each deleted metric with Restore, and Erase. Erase offers the export of
// everything first, says what will go (the days, values and +1 taps), and asks for the metric's name typed as
// written; the erase then waits ERASE_WAIT_DAYS and can be cancelled, or the metric restored, until then.
import { useEffect, useId, useState } from 'react';
import { DEFS, putDeleted, repository } from '../data';
import { Words } from '../editor/History';
import { t } from '../i18n';
import { ERASE_WAIT_DAYS } from '../repository/erase';
import type { DeletedMetric, EraseSummary } from '../repository/types';
import { named, showNotice } from '../shell/notice';
import { useStore } from '../useStore';
import { localDayOf, shortDate } from '../util';
import { StateButton } from './Metrics';
import { exportNow } from './YourData';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Put the focus on a row's button once it is drawn. */
const focusLater = (id: string, selector: string) =>
  requestAnimationFrame(() =>
    document.querySelector<HTMLElement>(`#set-metric-${CSS.escape(id)} ${selector}`)?.focus(),
  );

export function DeletedMetrics() {
  useStore();
  const deleted = DEFS?.deleted ?? [];
  if (!deleted.length) return null;
  return (
    <div className="setting" id="setting-deleted">
      <div className="sethead">
        <b>{t('lifecycle.deletedGroup')}</b>
        <span className="hint">{t('lifecycle.deletedHelp')}</span>
      </div>
      <div className="metriclist">
        <ul>
          {deleted.map((gone) => (
            <DeletedRow key={gone.def.metric.id} gone={gone} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function DeletedRow({ gone }: { gone: DeletedMetric }) {
  const { def, deletedAt, eraseDueAt } = gone;
  const { id, name } = def.metric;
  const [asking, setAsking] = useState(false);

  async function cancel() {
    try {
      putDeleted(await repository().cancelErase(id));
      showNotice(named('erase.cancelled', name));
      focusLater(id, '[data-erase]');
    } catch (e) {
      showNotice([{ text: t('erase.failed', { message: messageOf(e) }) }]);
    }
  }

  return (
    <li id={'set-metric-' + id} className="deletedrow">
      <div className="grow">
        <b data-user-text>{name}</b>
        <span className="hint">
          {eraseDueAt
            ? t('erase.due', { day: shortDate(localDayOf(eraseDueAt)) })
            : t('lifecycle.deletedOn', { day: shortDate(localDayOf(deletedAt)) })}
        </span>
      </div>
      <span className="metricbtns">
        <StateButton def={def} action="restore" />
        {eraseDueAt ? (
          <button
            className="textbtn"
            type="button"
            data-cancel-erase
            aria-label={t('erase.cancelLabel', { name })}
            onClick={() => void cancel()}
          >
            {t('erase.cancel')}
          </button>
        ) : (
          <button
            className="textbtn danger"
            type="button"
            data-erase
            aria-expanded={asking}
            aria-label={t('erase.openLabel', { name })}
            onClick={() => setAsking(!asking)}
          >
            {t('erase.open')}
          </button>
        )}
      </span>
      {asking && !eraseDueAt ? <EraseAsk gone={gone} onClose={() => setAsking(false)} /> : null}
    </li>
  );
}

/** What erasing would remove, in words: the values and the +1 taps, each only when there are some. */
export function summaryText(s: EraseSummary): string {
  if (!s.days) return t('erase.nothing');
  const logged = [
    s.values ? t('erase.values', { count: s.values }) : '',
    s.taps ? t('erase.taps', { count: s.taps }) : '',
  ].filter(Boolean);
  return t('erase.what', { days: t('erase.days', { count: s.days }), logged: logged.join(t('common.and')) });
}

/** The question before erasing: the export first, what goes, and the name typed. */
function EraseAsk({ gone, onClose }: { gone: DeletedMetric; onClose: () => void }) {
  const { id, name } = gone.def.metric;
  const head = useId();
  const [summary, setSummary] = useState<EraseSummary | null>(null);
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = typed.trim() === name.trim();

  useEffect(() => {
    let live = true;
    repository()
      .eraseSummary(id)
      .then((s) => live && setSummary(s))
      .catch((e: unknown) => live && setStatus(t('erase.failed', { message: messageOf(e) })));
    return () => {
      live = false;
    };
  }, [id]);

  async function erase() {
    setBusy(true);
    try {
      const now = await repository().requestErase(id, typed);
      putDeleted(now);
      onClose();
      const day = now.eraseDueAt ? shortDate(localDayOf(now.eraseDueAt)) : '';
      showNotice(named('erase.requested', name, { day }));
      focusLater(id, '[data-cancel-erase]');
    } catch (e) {
      setStatus(t('erase.failed', { message: messageOf(e) }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="eraseask" role="group" aria-labelledby={head}>
      <b id={head}>
        <Words pieces={named('erase.title', name)} />
      </b>
      <p>{summary ? summaryText(summary) : t('erase.counting')}</p>
      <p>{t('erase.wait', { count: ERASE_WAIT_DAYS })}</p>
      <p className="eraseexport">
        <span>{t('erase.exportFirst')}</span>
        <button className="textbtn" type="button" onClick={() => void exportNow('json').then(setStatus)}>
          {t('erase.export')}
        </button>
      </p>
      <label className="erasename">
        <span>
          <Words pieces={named('erase.type', name)} />
        </span>
        <input
          className="text"
          type="text"
          value={typed}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setTyped(e.target.value)}
        />
      </label>
      <div className="ed-actions">
        <button className="primary erasebtn" type="button" disabled={!ok || busy} onClick={() => void erase()}>
          {t('erase.confirm', { count: ERASE_WAIT_DAYS })}
        </button>
        <button className="textbtn" type="button" onClick={onClose}>
          {t('common.cancel')}
        </button>
      </div>
      <p className="hint" role="status">
        {status}
      </p>
    </div>
  );
}
