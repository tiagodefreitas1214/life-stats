// The Missing data tab: days with required values still blank, newest first, to fill in or skip; and the values
// skipped on purpose, which stay blank in your data and can be brought back here.
import { useState } from 'react';
import { CONFIG, entries, repository, setSkipped } from '../data';
import { goDay, renderReminder } from '../log.js';
import { showView } from '../nav';
import type { Skip } from '../repository/types';
import type { Metric } from '../types';
import { useStore } from '../useStore';
import { longDate } from '../util';
import { missingDays, skippedDays, type BlankDay } from './days';

export function MissingView() {
  useStore();
  const [status, setStatus] = useState('');

  /** Change what's skipped. The store then redraws this tab; the Log tab's reminder is redrawn by hand until 3.6.5. */
  async function changeSkipped(send: () => Promise<Skip[]>, failure: string) {
    try {
      setSkipped(await send());
      setStatus('');
      renderReminder();
    } catch (e) {
      setStatus(failure + ': ' + (e instanceof Error ? e.message : String(e)));
    }
  }
  const skip = (day: string, metrics: Metric[]) =>
    void changeSkipped(
      () =>
        repository().skip(
          day,
          metrics.map((m) => m.key),
        ),
      'Not skipped',
    );
  const undo = (day: string, m: Metric) => void changeSkipped(() => repository().unskip(day, m.key), 'Not restored');
  const openDay = (day: string) => {
    void showView('today');
    void goDay(day);
  };

  const loaded = CONFIG !== null;
  const list = loaded ? missingDays() : [];
  const done = loaded ? skippedDays() : [];
  return (
    <>
      <div>
        <h2>Missing data</h2>
        <p className="muted">
          Days with required values still blank. Fill them in, or skip anything you've decided to leave blank. Today
          appears here once it's over.
        </p>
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
                  {entries[x.day] ? null : <span className="pill s-low">Never saved</span>}
                </span>
                <span className="spacer" />
                <button type="button" className="textbtn fillin" onClick={() => openDay(x.day)}>
                  Fill in
                </button>
                {x.metrics.length > 1 ? (
                  <button type="button" className="textbtn skipall" onClick={() => skip(x.day, x.metrics)}>
                    Skip all
                  </button>
                ) : null}
              </div>
              <Chips blank={x} word="Skip" act={(day, m) => skip(day, [m])} />
            </div>
          ))
        ) : (
          <div className="empty">All caught up — nothing left to fill in.</div>
        )}
      </div>
      <div id="missing-skipped">
        {done.length ? (
          <details>
            <summary>Skipped</summary>
            <div className="stack">
              {done.map((x) => (
                <div key={x.day} className="missrow">
                  <span className="missday">{longDate(x.day)}</span>
                  <Chips blank={x} word="Undo" act={undo} />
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
function Chips({ blank, word, act }: { blank: BlankDay; word: string; act: (day: string, m: Metric) => void }) {
  return (
    <div className="misschips">
      {blank.metrics.map((m) => (
        <span key={m.key} className="misschip">
          <span data-user-text>{m.label}</span>
          <button
            type="button"
            className="linkbtn"
            aria-label={word + ' ' + m.label + ', ' + longDate(blank.day)}
            onClick={() => act(blank.day, m)}
          >
            {word}
          </button>
        </span>
      ))}
    </div>
  );
}
