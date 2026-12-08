// The Stats tab: the range, the Over time chart, every metric as a card, months, weekdays, how metrics move together,
// everything logged and the export links. Where it is (range, grouping, charted metrics) lives in place.ts and in
// the address; the numbers come from stats.ts and the modules next to this one.
import { memo, useEffect, useState, useSyncExternalStore } from 'react';
import { CorrelationsPanel } from '../corr/CorrelationsPanel';
import { CONFIG, entries, today } from '../data';
import { saveHash } from '../nav';
import type { Metric } from '../types';
import { useStore } from '../useStore';
import { listDays, scrollToView } from '../util';
import { OverTime } from './OverTime';
import { ExportPanel, LoggedPanel, MonthsPanel, WeekdaysPanel } from './panels';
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
import { PRESETS, previousRange, rangeSummary } from './range';
import { StatCards } from './StatCards';

/** One drawing of the tab: what it was drawn from. A new one draws the charts in again. */
interface Drawn {
  n: number;
  version: number;
  place: StatsPlace;
  from: string;
  to: string;
}

const pickingDates = (p: StatsPlace) => p.range === 'custom' && (!p.from || !p.to);

export function StatsView({ open }: { open: boolean }) {
  const version = useStore();
  const place = useSyncExternalStore(subscribePlace, getPlace);
  const [drawn, setDrawn] = useState<Drawn | null>(null);

  // Drawn while the tab is open, when the log or the place changes; while a picked date is still empty, what was
  // drawn stays. Opening the tab reloads the log, so it always draws afresh.
  if (open && CONFIG && (!drawn || drawn.version !== version || (drawn.place !== place && !pickingDates(place)))) {
    const [from, to] = currentRange();
    setDrawn({ n: (drawn?.n ?? 0) + 1, version, place, from, to });
  }

  useEffect(() => {
    if (open && drawn) saveHash();
  }, [open, drawn]);

  if (!drawn || !CONFIG) return null;
  return (
    <>
      <RangeBar place={place} from={drawn.from} to={drawn.to} startDate={CONFIG.startDate} />
      <Body drawn={drawn} />
    </>
  );
}

/** The presets and the dates. While a picked date is empty, the inputs show what was picked. */
function RangeBar(p: { place: StatsPlace; from: string; to: string; startDate?: string }) {
  const picking = pickingDates(p.place);
  const from = picking ? p.place.from : p.from;
  const to = picking ? p.place.to : p.to;
  const t = today();
  return (
    <div className="bar-card rangebar">
      <div className="presets" id="presets">
        {PRESETS.map((x) => (
          <button
            key={x.key}
            type="button"
            data-range={x.key}
            aria-pressed={p.place.range === x.key}
            onClick={() => choosePreset(x.key)}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="custom">
        <label>
          From{' '}
          <input
            type="date"
            id="r-from"
            value={from}
            min={p.startDate}
            max={t}
            onChange={(e) => chooseDates(e.target.value, to)}
          />
        </label>
        <label>
          To{' '}
          <input
            type="date"
            id="r-to"
            value={to}
            min={p.startDate}
            max={t}
            onChange={(e) => chooseDates(from, e.target.value)}
          />
        </label>
      </div>
    </div>
  );
}

/** Show one metric in the Over time chart and bring the chart into view. */
function chartMetric(m: Metric) {
  chooseMetric(m.key);
  scrollToChart();
}

function scrollToChart() {
  const panel = document.getElementById('chart-panel');
  if (panel) scrollToView(panel);
}

/** Everything under the range bar, drawn again only for a new drawing (not while the tab is hidden). */
const Body = memo(function Body({ drawn }: { drawn: Drawn }) {
  const { from, to, place } = drawn;
  const m = chartedMetric();
  if (!m) return null;
  const logged = listDays(from, to).filter((d) => entries[d]).length;
  return (
    <>
      <p className="rangesum" id="range-summary">
        {rangeSummary(from, to, logged)}
      </p>
      <OverTime draw={drawn.n} from={from} to={to} place={place} m={m} m2={comparedMetric()} />
      <div className="sectionhead">
        <h2>Every metric in this range</h2>
        <span className="hint">Click a metric to chart it</span>
      </div>
      <StatCards
        from={from}
        to={to}
        prev={previousRange(place.range, from, to, CONFIG?.startDate)}
        charted={m.key}
        onChart={chartMetric}
      />
      <MonthsPanel
        from={from}
        to={to}
        onMonth={(metric, first, last) => {
          chooseMonth(metric, first, last);
          scrollToChart();
        }}
      />
      <WeekdaysPanel from={from} to={to} onChart={chartMetric} />
      <CorrelationsPanel from={from} to={to} version={drawn.version} />
      <LoggedPanel from={from} to={to} />
      <ExportPanel />
    </>
  );
});
