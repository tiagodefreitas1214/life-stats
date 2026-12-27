// The Stats tab: the range, the main chart, every metric as a card with its records behind, months, and the patterns,
// which keep a range of their own (Patterns.tsx). Where it is (range, grouping, charted metrics) lives in place.ts and in
// the address; the numbers come from stats.ts and the modules next to this one.
import { memo, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { usePhone, useWide } from '../components/useWide';
import { dataStartDay, DEFS, loggedYet, today } from '../data';
import { t, useLanguage, type Language } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { saveHash, showView } from '../nav';
import { nothingLoggedIn } from '../missing/days';
import { setFillOpen } from '../missing/panel';
import { Button } from '../parts/Button';
import { Empty } from '../parts/surfaces';
import { useStore } from '../useStore';
import { scrollToView } from '../util';
import { chartedOver, MainChart, type Charted } from './MainChart';
import { MonthsPanel } from './MonthsPanel';
import { Patterns } from './Patterns';
import {
  chartedMetric,
  chooseMetric,
  chooseMonth,
  choosePair,
  comparedMetric,
  currentRange,
  getPlace,
  pickingDates,
  subscribePlace,
  type StatsPlace,
} from './place';
import { previousRange, type RangeShown } from './range';
import { RangeBar } from './RangeBar';
import { chartGran, granOffered, type ChartOf } from './series';
import type { CardRoom } from './cards';
import { StatCards } from './StatCards';

/**
 * What the cards, the months and the patterns are drawn from. It stays the same object while only the
 * chart's metric or grouping changes, so none of them is drawn again for that: on five years it is most of the work.
 */
interface Basis {
  version: number;
  language: Language;
  range: RangeShown;
}

/** One drawing of the tab: what it was drawn from. */
interface Drawn {
  place: StatsPlace;
  basis: Basis;
}

const sameRange = (a: RangeShown, b: RangeShown) =>
  a.range === b.range && a.from === b.from && a.to === b.to && a.first === b.first && a.last === b.last;

function basisOf(before: Basis | undefined, version: number, language: Language): Basis {
  const range = currentRange();
  const same = before?.version === version && before.language === language && sameRange(before.range, range);
  return same ? before : { version, language, range };
}

export function StatsView({ open }: { open: boolean }) {
  const version = useStore();
  const language = useLanguage();
  const place = useSyncExternalStore(subscribePlace, getPlace);
  const narrow = usePhone();
  const wide = useWide();
  const room: CardRoom = narrow ? 'phone' : wide ? 'wide' : 'middle';
  const [drawn, setDrawn] = useState<Drawn | null>(null);

  // Drawn while the tab is open, when the log, the language or the place changes; while a picked date is still
  // empty, what was drawn stays. Opening the tab reloads the log, so it always draws afresh.
  const stale =
    !drawn ||
    drawn.basis.version !== version ||
    drawn.basis.language !== language ||
    (drawn.place !== place && !pickingDates(place));
  if (open && DEFS && stale) {
    setDrawn({ place, basis: basisOf(drawn?.basis, version, language) });
  }

  useEffect(() => {
    if (open && drawn) saveHash();
  }, [open, drawn]);

  // Planned once per drawing: the range's own bar says how the chart groups its days.
  const charted = useMemo(() => (drawn && loggedYet() ? chartOf(drawn, room) : null), [drawn, room]);

  if (!drawn || !DEFS) return null;
  const { basis } = drawn;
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
  // Before the metric's first day there is no chart, and the bar still says how its days would be.
  const none: ChartOf = { range: basis.range, alone: null, room };
  return (
    <>
      <div className="viewhead">
        <h2>{t('stats.heading')}</h2>
      </div>
      <RangeBar
        place={place}
        shown={basis.range}
        gran={charted?.main?.gran ?? chartGran(place.gran, none)}
        offered={charted?.main?.offered ?? (['day', 'week', 'month'] as const).filter((g) => granOffered(g, none))}
      />
      {/* something is logged, so there is a metric */}
      {charted ? (
        <>
          <Chart basis={basis} charted={charted} />
          <UnderChart basis={basis} room={room} />
        </>
      ) : null}
    </>
  );
}

function chartOf({ basis, place }: Drawn, room: CardRoom): Charted | null {
  const m = chartedMetric();
  return m ? chartedOver(basis.range, m, comparedMetric(), place.gran, room) : null;
}

/** Show one metric in the main chart and bring the chart into view. */
function chartMetric(def: MetricDef) {
  chooseMetric(def.metric.id);
  scrollToChart();
}

/** Two metrics in the main chart, from How your metrics move together. */
function chartPair(metric: string, compare: string) {
  choosePair(metric, compare);
  scrollToChart();
}

/** One month of one metric in the main chart, from Months at a glance or from that chart's own year. */
function openMonth(def: MetricDef, day: string) {
  chooseMonth(def, day);
  const panel = scrollToChart();
  // The small calendars go, and the focus with them: it stays on the chart.
  if (panel?.contains(document.activeElement)) panel.focus({ preventScroll: true });
}

function scrollToChart(): HTMLElement | null {
  const panel = document.getElementById('chart-panel');
  if (panel) scrollToView(panel);
  return panel;
}

/**
 * "Days with nothing logged: 3 of 30" for the range (Clarification 10: the days the correlations leave out), with how
 * many of them are skipped whole or with everything paused, which the Log doesn't ask for, and a way to the days to
 * fill in. Not shown while every day has something logged.
 */
const NothingLogged = memo(function NothingLogged({ basis: { range } }: { basis: Basis }) {
  const n = nothingLoggedIn(range.from, range.to);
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
});

const previousOf = (range: RangeShown) => previousRange(range, today(), dataStartDay());

/** The main chart, drawn again only for a new drawing (not while the tab is hidden). */
const Chart = memo(function Chart({ basis, charted }: { basis: Basis; charted: Charted }) {
  const { range } = basis;
  return (
    <CardBoundary name="chart">
      <MainChart
        range={range}
        charted={charted}
        prev={previousOf(range)}
        foot={<NothingLogged basis={basis} />}
        onMonth={openMonth}
      />
    </CardBoundary>
  );
});

/** Everything under it, whatever it charts. */
const UnderChart = memo(function UnderChart({ basis, room }: { basis: Basis; room: CardRoom }) {
  const { range, version } = basis;
  return (
    <>
      <div className="sectionhead">
        <h2>{t('stats.everyMetric')}</h2>
        <span className="hint">{t('cards.hint')}</span>
      </div>
      <StatCards range={range} prev={previousOf(range)} room={room} onChart={chartMetric} />
      <CardBoundary name="stats">
        <MonthsPanel version={version} today={today()} onMonth={openMonth} />
      </CardBoundary>
      <Patterns version={version} today={today()} onChart={chartMetric} onBoth={chartPair} />
    </>
  );
});
