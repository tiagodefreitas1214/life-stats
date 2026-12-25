// The Stats tab: the range, the main chart, every metric as a card, months, weekdays, how metrics move together and
// everything logged. Where it is (range, grouping, charted metrics) lives in place.ts and in the address; the numbers
// come from stats.ts and the modules next to this one.
import { memo, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { CorrelationsPanel } from '../correlations/CorrelationsPanel';
import { CardBoundary } from '../components/CardBoundary';
import { usePhone } from '../components/useWide';
import { dataStartDay, DEFS, loggedYet, today } from '../data';
import { t, useLanguage, type Language } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { saveHash, showView } from '../nav';
import { nothingLoggedIn } from '../missing/days';
import { setFillOpen } from '../missing/panel';
import { Button } from '../parts/Button';
import { Empty } from '../parts/surfaces';
import { viewName } from '../shell/views';
import { useStore } from '../useStore';
import { scrollToView } from '../util';
import { chartedOver, MainChart, type Charted } from './MainChart';
import { LoggedPanel, MonthsPanel, WeekdaysPanel } from './panels';
import {
  chartedMetric,
  chooseMetric,
  chooseMonth,
  comparedMetric,
  currentRange,
  getPlace,
  pickingDates,
  subscribePlace,
  type StatsPlace,
} from './place';
import { previousRange, type RangeShown } from './range';
import { RangeBar } from './RangeBar';
import { chartGran } from './series';
import { StatCards } from './StatCards';

/** One drawing of the tab: what it was drawn from. A new one draws the charts in again. */
interface Drawn {
  n: number;
  version: number;
  language: Language;
  place: StatsPlace;
  range: RangeShown;
}

export function StatsView({ open }: { open: boolean }) {
  const version = useStore();
  const language = useLanguage();
  const place = useSyncExternalStore(subscribePlace, getPlace);
  const narrow = usePhone();
  const [drawn, setDrawn] = useState<Drawn | null>(null);

  // Drawn while the tab is open, when the log, the language or the place changes; while a picked date is still
  // empty, what was drawn stays. Opening the tab reloads the log, so it always draws afresh.
  const stale =
    !drawn ||
    drawn.version !== version ||
    drawn.language !== language ||
    (drawn.place !== place && !pickingDates(place));
  if (open && DEFS && stale) {
    setDrawn({ n: (drawn?.n ?? 0) + 1, version, language, place, range: currentRange() });
  }

  useEffect(() => {
    if (open && drawn) saveHash();
  }, [open, drawn]);

  // Planned once per drawing: the range's own bar says how the chart groups its days.
  const charted = useMemo(() => (drawn && loggedYet() ? chartOf(drawn, narrow) : null), [drawn, narrow]);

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
      <RangeBar
        place={place}
        shown={drawn.range}
        gran={charted?.main?.gran ?? chartGran(place.gran, drawn.range.from, drawn.range.to, narrow)}
        narrow={narrow}
      />
      {/* something is logged, so there is a metric */}
      {charted ? <Body drawn={drawn} charted={charted} /> : null}
    </>
  );
}

function chartOf({ range, place }: Drawn, narrow: boolean): Charted | null {
  const m = chartedMetric();
  return m ? chartedOver(range, m, comparedMetric(), place.gran, narrow) : null;
}

/** Show one metric in the main chart and bring the chart into view. */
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
 * many of them are skipped whole or with everything paused, which the Log doesn't ask for, and a way to the days to
 * fill in. Not shown while every day has something logged.
 */
function NothingLogged({ from, to }: { from: string; to: string }) {
  const n = nothingLoggedIn(from, to);
  if (!n.nothing) return null;
  return (
    <p className="mainchart-foot" id="range-nothing">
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
const Body = memo(function Body({ drawn, charted }: { drawn: Drawn; charted: Charted }) {
  const { range } = drawn;
  const { from, to } = range;
  const prev = previousRange(range, today(), dataStartDay());
  return (
    <>
      <CardBoundary name="chart">
        <MainChart range={range} charted={charted} prev={prev} foot={<NothingLogged from={from} to={to} />} />
      </CardBoundary>
      <div className="sectionhead">
        <h2>{t('stats.everyMetric')}</h2>
        <span className="hint">{t('stats.clickMetric')}</span>
      </div>
      <StatCards from={from} to={to} prev={prev} charted={charted.m.metric.id} onChart={chartMetric} />
      <CardBoundary name="stats">
        <MonthsPanel
          from={from}
          to={to}
          onMonth={(metric, day) => {
            chooseMonth(metric, day);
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
