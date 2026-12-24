// The Stats tab: the range, the Over time chart, every metric as a card, months, weekdays, how metrics move together,
// everything logged and the export links. Where it is (range, grouping, charted metrics) lives in place.ts and in
// the address; the numbers come from stats.ts and the modules next to this one.
import { memo, useEffect, useState, useSyncExternalStore } from 'react';
import { CorrelationsPanel } from '../correlations/CorrelationsPanel';
import { CardBoundary } from '../components/CardBoundary';
import { dataStartDay, DEFS, loggedAtAll, loggedYet, today } from '../data';
import { t, useLanguage, type Language } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { saveHash, showView } from '../nav';
import { nothingLoggedIn } from '../missing/days';
import { setFillOpen } from '../missing/panel';
import { Button } from '../parts/Button';
import { Empty } from '../parts/surfaces';
import { viewName } from '../shell/views';
import { useStore } from '../useStore';
import { listDays, scrollToView } from '../util';
import { OverTime } from './OverTime';
import { LoggedPanel, MonthsPanel, WeekdaysPanel } from './panels';
import {
  chartedMetric,
  chooseDates,
  chooseMetric,
  chooseMonth,
  choosePreset,
  comparedMetric,
  currentRange,
  getPlace,
  subscribePlace,
  type StatsPlace,
} from './place';
import { PRESETS, presetName, previousRange, rangeSummary } from './range';
import { StatCards } from './StatCards';

/** One drawing of the tab: what it was drawn from. A new one draws the charts in again. */
interface Drawn {
  n: number;
  version: number;
  language: Language;
  place: StatsPlace;
  from: string;
  to: string;
}

const pickingDates = (p: StatsPlace) => p.range === 'custom' && (!p.from || !p.to);

export function StatsView({ open }: { open: boolean }) {
  const version = useStore();
  const language = useLanguage();
  const place = useSyncExternalStore(subscribePlace, getPlace);
  const [drawn, setDrawn] = useState<Drawn | null>(null);

  // Drawn while the tab is open, when the log, the language or the place changes; while a picked date is still
  // empty, what was drawn stays. Opening the tab reloads the log, so it always draws afresh.
  const stale =
    !drawn ||
    drawn.version !== version ||
    drawn.language !== language ||
    (drawn.place !== place && !pickingDates(place));
  if (open && DEFS && stale) {
    const [from, to] = currentRange();
    setDrawn({ n: (drawn?.n ?? 0) + 1, version, language, place, from, to });
  }

  useEffect(() => {
    if (open && drawn) saveHash();
  }, [open, drawn]);

  if (!drawn || !DEFS) return null;
  // Nothing logged at all yet: one message and the way to the Log, no chart, card or table with nothing in it.
  if (!loggedYet())
    return (
      <>
        <div className="viewhead">
          <h2>{t('stats.heading')}</h2>
        </div>
        <Empty
          icon="chart-column"
          actions={
            <Button kind="main" icon="notebook-pen" onClick={() => void showView('today')}>
              {t('stats.toLog')}
            </Button>
          }
        >
          {t('stats.nothingYet')}
        </Empty>
      </>
    );
  return (
    <>
      <div className="viewhead">
        <h2>{t('stats.heading')}</h2>
        {/* until each metric's records are on the back of its card (R.5c) */}
        <button type="button" className="linkbtn" id="to-records" onClick={() => void showView('records')}>
          {viewName('records')}
        </button>
      </div>
      <RangeBar place={place} from={drawn.from} to={drawn.to} start={dataStartDay() ?? undefined} />
      <Body drawn={drawn} />
    </>
  );
}

/** The presets and the dates. While a picked date is empty, the inputs show what was picked. */
function RangeBar(p: { place: StatsPlace; from: string; to: string; start?: string }) {
  const picking = pickingDates(p.place);
  const from = picking ? p.place.from : p.from;
  const to = picking ? p.place.to : p.to;
  const now = today();
  return (
    <div className="bar-card rangebar">
      <div className="presets" id="presets">
        {PRESETS.map((x) => (
          <button
            key={x}
            type="button"
            data-range={x}
            aria-pressed={p.place.range === x}
            onClick={() => choosePreset(x)}
          >
            {presetName(x)}
          </button>
        ))}
      </div>
      <div className="custom">
        <label>
          {t('stats.from')}{' '}
          <input
            type="date"
            id="r-from"
            value={from}
            min={p.start}
            max={now}
            onChange={(e) => chooseDates(e.target.value, to)}
          />
        </label>
        <label>
          {t('stats.to')}{' '}
          <input
            type="date"
            id="r-to"
            value={to}
            min={p.start}
            max={now}
            onChange={(e) => chooseDates(from, e.target.value)}
          />
        </label>
      </div>
    </div>
  );
}

/** Show one metric in the Over time chart and bring the chart into view. */
function chartMetric(def: MetricDef) {
  chooseMetric(def.metric.id);
  scrollToChart();
}

function scrollToChart() {
  const panel = document.getElementById('chart-panel');
  if (panel) scrollToView(panel);
}

/**
 * "Days with nothing logged: 3 of 30" for the range (Clarification 10: the days the correlations leave out), with how
 * many of them are skipped whole or with everything paused, which the Log doesn't ask for, and a way to the days to fill in. Not
 * shown while every day has something logged.
 */
function NothingLogged({ from, to }: { from: string; to: string }) {
  const n = nothingLoggedIn(from, to);
  if (!n.nothing) return null;
  return (
    <p className="rangesum hint" id="range-nothing">
      <span>
        {t('stats.nothingLogged', { count: n.nothing, of: n.of })}
        {n.quiet ? ' · ' + t('stats.nothingQuiet', { count: n.quiet }) : ''}
      </span>{' '}
      <button
        type="button"
        className="linkbtn"
        onClick={() => {
          setFillOpen(true);
          void showView('today');
        }}
      >
        {t('stats.toMissing')}
      </button>
    </p>
  );
}

/** Everything under the range bar, drawn again only for a new drawing (not while the tab is hidden). */
const Body = memo(function Body({ drawn }: { drawn: Drawn }) {
  const { from, to, place } = drawn;
  const m = chartedMetric();
  if (!m) return null; // something is logged, so there is a metric
  const logged = listDays(from, to).filter(loggedAtAll).length;
  return (
    <>
      <p className="rangesum" id="range-summary">
        {rangeSummary(from, to, logged)}
      </p>
      <NothingLogged from={from} to={to} />
      <CardBoundary name="chart">
        <OverTime draw={drawn.n} from={from} to={to} place={place} m={m} m2={comparedMetric()} />
      </CardBoundary>
      <div className="sectionhead">
        <h2>{t('stats.everyMetric')}</h2>
        <span className="hint">{t('stats.clickMetric')}</span>
      </div>
      <StatCards
        from={from}
        to={to}
        prev={previousRange(place.range, from, to, dataStartDay())}
        charted={m.metric.id}
        onChart={chartMetric}
      />
      <CardBoundary name="stats">
        <MonthsPanel
          from={from}
          to={to}
          onMonth={(metric, first, last) => {
            chooseMonth(metric, first, last);
            scrollToChart();
          }}
        />
      </CardBoundary>
      <CardBoundary name="stats">
        <WeekdaysPanel from={from} to={to} onChart={chartMetric} />
      </CardBoundary>
      <CardBoundary name="correlations">
        <CorrelationsPanel from={from} to={to} version={drawn.version} />
      </CardBoundary>
      <CardBoundary name="stats">
        <LoggedPanel from={from} to={to} version={drawn.version} language={drawn.language} />
      </CardBoundary>
    </>
  );
});
