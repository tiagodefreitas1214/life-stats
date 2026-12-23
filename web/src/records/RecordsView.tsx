// The Records tab: personal records, streaks and bests for every metric shown in Records, over all time or one year.
// The numbers come from the metrics' readings and goals as the store keeps them; rows.ts puts them in words and
// picks what to show.
import { useState, type ReactNode } from 'react';
import { CatDot } from '../components/CatDot';
import { CardBoundary } from '../components/CardBoundary';
import { CatHead } from '../components/CatHead';
import { catVars, dataStartDay, DEFS, groupedDefs, today } from '../data';
import { t } from '../i18n';
import { firstDay, type MetricDef } from '../metrics/defs';
import { useStore } from '../useStore';
import { ArchivedMark } from '../components/ArchivedMark';
import {
  loggingRow,
  metricRows,
  rangeOf,
  recordsNote,
  spanText,
  yearsLogged,
  type Range,
  type RecordRow,
} from './rows';

export function RecordsView() {
  useStore();
  const [chosen, setChosen] = useState('all'); // 'all' or a year such as '2026'

  if (!DEFS) return <Frame />;
  const years = yearsLogged();
  const scope = chosen !== 'all' && !years.includes(chosen) ? 'all' : chosen; // a year with nothing left is all time
  const range = rangeOf(scope, dataStartDay(), today());
  const logging = loggingRow(range);
  return (
    <Frame
      scopes={['all', ...years].map((s) => (
        <button key={s} type="button" aria-pressed={s === scope} onClick={() => setChosen(s)}>
          {s === 'all' ? t('records.allTime') : s}
        </button>
      ))}
      note={recordsNote(scope, range)}
      overview={
        logging ? (
          <CardBoundary name="records">
            <article className="rec rec-wide">
              <div className="rec-head">
                <span className="rec-name">{t('records.logging')}</span>
                <span className="hint">{t('records.loggingHint')}</span>
              </div>
              <Rows rows={[logging]} />
            </article>
          </CardBoundary>
        ) : null
      }
      list={groupedDefs().map((g) => {
        const defs = g.metrics.filter((def) => def.metric.in_records === 1);
        if (!defs.length) return null;
        return (
          <section key={g.cat.key} className="cat" style={catVars(g.cat)}>
            <CatHead cat={g.cat} />
            <div className="recgrid">
              {defs.map((def) => (
                <CardBoundary key={def.metric.id} name="records">
                  <MetricCard def={def} range={range} scope={scope} />
                </CardBoundary>
              ))}
            </div>
          </section>
        );
      })}
    />
  );
}

/** The tab's layout: the heading with the period buttons, the note, the logging card and the categories. */
function Frame(p: { scopes?: ReactNode; note?: string; overview?: ReactNode; list?: ReactNode }) {
  return (
    <>
      <div className="viewhead">
        <h2>{t('records.heading')}</h2>
        <div className="seg" id="records-scope" role="group" aria-label={t('records.period')}>
          {p.scopes}
        </div>
      </div>
      <p className="muted" id="records-note">
        {p.note}
      </p>
      <div id="records-overview">{p.overview}</div>
      <div className="cats" id="records-list">
        {p.list}
      </div>
    </>
  );
}

function MetricCard({ def, range, scope }: { def: MetricDef; range: Range; scope: string }) {
  const first = firstDay(def);
  const rows = metricRows(def, range);
  return (
    <article className="rec">
      <div className="rec-head">
        <span className="rec-name">
          <CatDot />
          <span data-user-text>{def.metric.name}</span>
          <ArchivedMark def={def} />
        </span>
        {first ? <span className="hint">{t('records.since', { span: spanText(first, first) })}</span> : null}
      </div>
      {rows.length ? (
        <Rows rows={rows} />
      ) : (
        <p className="rec-empty">
          {scope === 'all' ? t('records.nothingYet') : t('records.nothingIn', { year: scope })}
        </p>
      )}
    </article>
  );
}

function Rows({ rows }: { rows: RecordRow[] }) {
  return (
    <dl className="rec-rows">
      {rows.map((r, i) => (
        <div key={i} className="rec-row">
          <dt>{r.label}</dt>
          <dd>
            <b>{r.value}</b>
            {r.when ? <span data-user-text={r.named}>{r.when}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
