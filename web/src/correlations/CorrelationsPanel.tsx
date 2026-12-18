// How your metrics move together: Same day / Next day, the findings worth reading first (Findings.tsx), the All pairs
// grid (Matrix.tsx), and one pair explained in plain words with its chart (PairDetail.tsx). The rules are in pairs.ts,
// maths.ts and words.ts; the picked pair and the lag are in selection.ts.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { groupedMetrics } from '../data';
import { t, useLanguage } from '../i18n';
import { saveHash } from '../nav';
import { listDays, scrollToView } from '../util';
import { FindingList } from './Findings';
import { PairMatrix } from './Matrix';
import { PairDetail } from './PairDetail';
import { cellsFor, findingsOf, realCells, selectedCell, type Cell } from './pairs';
import { chooseLag, getCorr, pickPair, subscribeCorr } from './selection';

const LAGS = [
  { lag: 0, label: 'corr.sameDay' },
  { lag: 1, label: 'corr.nextDay' },
] as const;

export function CorrelationsPanel({ from, to, version }: { from: string; to: string; version: number }) {
  const { pair, lag } = useSyncExternalStore(subscribeCorr, getCorr);
  const language = useLanguage();

  // Every pair is measured once per range, log, lag and language; picking a pair only changes what is explained.
  const all = useMemo(() => {
    const days = listDays(from, to);
    const ms = groupedMetrics().flatMap((g) => g.metrics); // by category, so related metrics sit together
    const cells = cellsFor(ms, days, lag);
    const real = realCells(cells);
    return { version, language, days, ms, cells, real, findings: findingsOf(real) };
  }, [from, to, lag, version, language]);
  const sel = selectedCell(all.cells, all.real, pair);

  useEffect(() => {
    saveHash();
  }, [pair, lag]);

  const pick = (c: Cell, scroll: boolean) => {
    pickPair(c.a, c.b);
    const detail = document.getElementById('corr-detail');
    if (scroll && detail) scrollToView(detail, 'nearest');
  };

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
        {all.findings && <FindingList findings={all.findings} days={all.days} lag={lag} sel={sel} pick={pick} />}
      </div>
      <details className="allpairs">
        <summary>
          {/* One text node with its space: two nodes shift the hint by a sub-pixel. */}
          {`${t('corr.allPairs')} `}
          <span className="hint">{t('corr.allPairsHint')}</span>
        </summary>
        <div className="scroll" id="corr-matrix">
          <PairMatrix ms={all.ms} cells={all.cells} lag={lag} sel={sel} pick={pick} />
        </div>
      </details>
      <div id="corr-detail" className="corrdetail">
        <PairDetail cell={sel} days={all.days} lag={lag} />
      </div>
    </div>
  );
}
