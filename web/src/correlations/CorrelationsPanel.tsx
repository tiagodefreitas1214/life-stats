// How your metrics move together: Same day / Next day, the findings worth reading first (Findings.tsx), the All pairs
// grid (Matrix.tsx), and one pair explained in plain words with its chart (PairDetail.tsx). The rules are in pairs.ts,
// maths.ts and words.ts; the picked pair and the lag are in selection.ts.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { groupedDefs } from '../data';
import { Summary } from '../components/Summary';
import { t, useLanguage } from '../i18n';
import { saveHash } from '../nav';
import { NeedsMore } from '../stats/NeedsMore';
import { shownOf, type Shown } from '../stats';
import { listDays, scrollToView } from '../util';
import { FindingList } from './Findings';
import { PairMatrix } from './Matrix';
import { PairDetail } from './PairDetail';
import { cellsFor, columnsOf, findingsOf, pairsNeed, realCells, selectedCell, type Cell } from './pairs';
import { chooseLag, getCorr, pickPair, subscribeCorr } from './selection';

const LAGS = [
  { lag: 0, label: 'corr.sameDay' },
  { lag: 1, label: 'corr.nextDay' },
] as const;

/** What picking a pair does. One function for every drawing, so the grid's squares are kept (Matrix.tsx). */
const pick = (c: Cell, scroll: boolean) => {
  pickPair(c.a.key, c.b.key);
  const detail = document.getElementById('corr-detail');
  if (scroll && detail) scrollToView(detail, 'nearest');
};

export function CorrelationsPanel({ from, to, version }: { from: string; to: string; version: number }) {
  const { pair, lag } = useSyncExternalStore(subscribeCorr, getCorr);
  const language = useLanguage();
  const [grid, setGrid] = useState(false);

  // Every pair is measured once per range, log, lag and language; picking a pair only changes what is explained.
  const all = useMemo(() => {
    const cols = columnsOf(listDays(from, to)); // each metric's values read once, for every pair
    // By category, so related metrics sit together.
    const ms = groupedDefs()
      .flatMap((g) => g.metrics)
      .map((def) => shownOf(def, to))
      .filter((s): s is Shown => s !== null);
    const cells = cellsFor(ms, cols, lag);
    const real = realCells(cells);
    return { version, language, cols, ms, cells, real, findings: findingsOf(real), need: pairsNeed(ms, cells) };
  }, [from, to, lag, version, language]);
  const sel = selectedCell(all.cells, all.real, pair);

  useEffect(() => {
    saveHash();
  }, [pair, lag]);

  // Not with a pair to explain, nor the next day against this one: there the way back to "Same day" has to stay.
  if (all.need && !lag && !sel) {
    const part = t('corr.heading');
    return (
      <NeedsMore>
        {'metrics' in all.need ? t('corr.needMetrics', { part }) : t('corr.needMore', { part, count: all.need.days })}
      </NeedsMore>
    );
  }
  return (
    <div className="panel" id="corr-panel">
      <div className="panelhead">
        <h2>{t('corr.heading')}</h2>
        <div className="chartctl">
          <div className="seg" id="corr-lag" role="group" aria-label={t('corr.compare')}>
            {LAGS.map((x) => (
              <button
                key={x.lag}
                type="button"
                data-lag={x.lag}
                aria-pressed={x.lag === lag}
                onClick={() => chooseLag(x.lag)}
              >
                {t(x.label)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="muted">{t('corr.intro')}</p>
      <div id="corr-findings" className="stack tight">
        {all.findings && <FindingList findings={all.findings} cols={all.cols} lag={lag} sel={sel} pick={pick} />}
      </div>
      <details className="allpairs" onToggle={(e) => setGrid(e.currentTarget.open)}>
        <Summary>
          {t('corr.allPairs')} <span className="hint">{t('corr.allPairsHint')}</span>
        </Summary>
        {/* Drawn once it is open: 200 metrics are 20,000 squares, and the rest of Stats would wait for them. */}
        {grid ? (
          <div className="scroll" id="corr-matrix">
            <PairMatrix ms={all.ms} cells={all.cells} lag={lag} sel={sel} pick={pick} />
          </div>
        ) : null}
      </details>
      <div id="corr-detail" className="corrdetail">
        <PairDetail cell={sel} cols={all.cols} lag={lag} />
      </div>
    </div>
  );
}
