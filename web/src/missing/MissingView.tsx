// The Missing data tab: days with required values still blank, newest first, to fill in or skip; the days with
// nothing logged at all, in runs, each skipped whole with "Nothing to add" (step 5.11b); and the values and whole days
// skipped on purpose, which stay blank in your data and can be asked for again here.
import { useState } from 'react';
import { ImportantMark } from '../components/ImportantMark';
import { DEFS, loggedDay, repository, setSkipped } from '../data';
import { Summary } from '../components/Summary';
import { t } from '../i18n';
import { goDay } from '../log/session';
import { showView } from '../nav';
import type { Skip } from '../repository/types';
import { useStore } from '../useStore';
import { listDays, longDate, plural, shortDate } from '../util';
import {
  missingDays,
  nothingLoggedRuns,
  skippedDays,
  skippedWhole,
  type BlankDay,
  type BlankMetric,
  type DayRun,
} from './days';

export function MissingView() {
  useStore();
  const [status, setStatus] = useState('');

  /** Change what's skipped. The store then redraws this tab and the Log tab's reminder. */
  async function changeSkipped(
    send: () => Promise<Skip[]>,
    failure: 'missing.notSkipped' | 'missing.notRestored',
    done = '',
  ) {
    try {
      setSkipped(await send());
      setStatus(done);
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
  // The run's row goes, and the focus with it: the status line says what was done.
  const nothingToAdd = (run: DayRun) =>
    void changeSkipped(
      () => repository().skipDays(listDays(run.from, run.to)),
      'missing.notSkipped',
      t('missing.nothingAdded', { span: spanOf(run) }),
    );
  const askAgain = (day: string) => void changeSkipped(() => repository().unskipDay(day), 'missing.notRestored');
  const openDay = (day: string) => {
    void showView('today');
    void goDay(day);
  };

  const loaded = DEFS !== null;
  const list = loaded ? missingDays() : [];
  const done = loaded ? skippedDays() : [];
  const whole = loaded ? skippedWhole() : [];
  const runs = loaded ? nothingLoggedRuns() : [];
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
      {runs.length ? (
        <section className="stack" id="missing-nothing" aria-labelledby="missing-nothing-head">
          <div>
            <h3 id="missing-nothing-head">{t('missing.nothingHeading')}</h3>
            <p className="muted">{t('missing.nothingIntro')}</p>
          </div>
          {runs.map((run) => {
            const span = spanOf(run);
            return (
              <div key={run.from} className="missrow">
                <div className="misshead">
                  <span className="missday">{span}</span>
                  <span className="spacer" />
                  <button type="button" className="textbtn fillin" onClick={() => openDay(run.to)}>
                    {t('missing.fillIn')}
                  </button>
                  <button
                    type="button"
                    className="textbtn"
                    aria-label={t('missing.nothingToAddLabel', { span })}
                    onClick={() => nothingToAdd(run)}
                  >
                    {t('missing.nothingToAdd')}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      ) : null}
      <div id="missing-skipped">
        {done.length || whole.length ? (
          <details>
            <Summary>{t('missing.skipped')}</Summary>
            <div className="stack">
              {whole.map((day) => (
                <div key={'whole-' + day} className="missrow">
                  <span className="missday">{longDate(day)}</span>
                  <div className="misschips">
                    <span className="misschip">
                      <span>{t('missing.wholeDay')}</span>
                      <button
                        type="button"
                        className="linkbtn"
                        aria-label={t('missing.askAgainLabel', { date: longDate(day) })}
                        onClick={() => askAgain(day)}
                      >
                        {t('missing.askAgain')}
                      </button>
                    </span>
                  </div>
                </div>
              ))}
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

/** A run's days in words: "Monday 1 December" for one, "1 Dec to 14 Dec, 14 days" for more. */
function spanOf(run: DayRun): string {
  if (run.days === 1) return longDate(run.from);
  return t('missing.run', { from: shortDate(run.from), to: shortDate(run.to), days: plural(run.days, 'day') });
}
