// The Missing data tab: days with required values still blank, newest first, to fill in or skip; and the values
// skipped on purpose, which stay blank in your data and can be brought back here.
import { useState } from 'react';
import { ImportantMark } from '../components/ImportantMark';
import { DEFS, loggedDay, repository, setSkipped } from '../data';
import { t } from '../i18n';
import { goDay } from '../log/session';
import { showView } from '../nav';
import type { Skip } from '../repository/types';
import { useStore } from '../useStore';
import { longDate } from '../util';
import { missingDays, skippedDays, type BlankDay, type BlankMetric } from './days';

export function MissingView() {
  useStore();
  const [status, setStatus] = useState('');

  /** Change what's skipped. The store then redraws this tab and the Log tab's reminder. */
  async function changeSkipped(send: () => Promise<Skip[]>, failure: 'missing.notSkipped' | 'missing.notRestored') {
    try {
      setSkipped(await send());
      setStatus('');
    } catch (e) {
      setStatus(t(failure, { message: e instanceof Error ? e.message : String(e) }));
    }
  }
  const skip = (day: string, metrics: BlankMetric[]) =>
    void changeSkipped(
      () =>
        repository().skip(
          day,
          metrics.map((m) => m.key),
        ),
      'missing.notSkipped',
    );
  const undo = (day: string, m: BlankMetric) =>
    void changeSkipped(() => repository().unskip(day, m.key), 'missing.notRestored');
  const openDay = (day: string) => {
    void showView('today');
    void goDay(day);
  };

  const loaded = DEFS !== null;
  const list = loaded ? missingDays() : [];
  const done = loaded ? skippedDays() : [];
  return (
    <>
      <div>
        <h2>{t('missing.heading')}</h2>
        <p className="muted">{t('missing.intro')}</p>
      </div>
      <span className="savestate" id="missing-status" role="status">
        {status}
      </span>
      <div className="stack">
        {!loaded ? null : list.length ? (
          list.map((x) => (
            <div key={x.day} className="missrow">
              <div className="misshead">
                <span className="missday">
                  {longDate(x.day)}
                  {loggedDay(x.day) ? null : <span className="pill s-low">{t('missing.neverSaved')}</span>}
                </span>
                <span className="spacer" />
                <button type="button" className="textbtn fillin" onClick={() => openDay(x.day)}>
                  {t('missing.fillIn')}
                </button>
                {x.metrics.length > 1 ? (
                  <button type="button" className="textbtn skipall" onClick={() => skip(x.day, x.metrics)}>
                    {t('missing.skipAll')}
                  </button>
                ) : null}
              </div>
              <Chips blank={x} action="skip" act={(day, m) => skip(day, [m])} />
            </div>
          ))
        ) : (
          <div className="empty">{t('missing.caughtUp')}</div>
        )}
      </div>
      <div id="missing-skipped">
        {done.length ? (
          <details>
            <summary>{t('missing.skipped')}</summary>
            <div className="stack">
              {done.map((x) => (
                <div key={x.day} className="missrow">
                  <span className="missday">{longDate(x.day)}</span>
                  <Chips blank={x} action="undo" act={undo} />
                </div>
              ))}
            </div>
          </details>
        ) : null}
      </div>
    </>
  );
}

/** A day's blank metrics, each with its Skip or Undo button. */
function Chips({
  blank,
  action,
  act,
}: {
  blank: BlankDay;
  action: 'skip' | 'undo';
  act: (day: string, m: BlankMetric) => void;
}) {
  return (
    <div className="misschips">
      {blank.metrics.map((m) => (
        <span key={m.key} className="misschip">
          <span data-user-text>{m.label}</span>
          <ImportantMark on={m.important} />
          <button
            type="button"
            className="linkbtn"
            aria-label={t('missing.' + action + 'Label', { name: m.label, date: longDate(blank.day) })}
            onClick={() => act(blank.day, m)}
          >
            {t('missing.' + action)}
          </button>
        </span>
      ))}
    </div>
  );
}
