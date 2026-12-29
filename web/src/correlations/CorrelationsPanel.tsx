// How your metrics move together (docs/specs/design/stats-patterns.md): the same day or the next; on one side the links
// worth reading first, of all the metrics or of one (Findings.tsx), on the other any two metrics, chosen from their
// lists, and what their days say (PairDetail.tsx); and folded, the grid of all pairs (Matrix.tsx). The rules are in
// pairs.ts, maths.ts and words.ts; the picked pair and the lag are in selection.ts.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { groupedDefs } from '../data';
import { Named } from '../components/Named';
import { Summary } from '../components/Summary';
import { t, useLanguage } from '../i18n';
import { saveHash } from '../nav';
import { IconButton } from '../parts/Button';
import { Choice } from '../parts/choices';
import { InfoButton } from '../stats/InfoButton';
import { MetricPick } from '../stats/MetricPick';
import { NeedsMore } from '../stats/NeedsMore';
import { metricById } from '../stats/place';
import { shownOf, type Shown } from '../stats';
import { listDays, scrollToView } from '../util';
import { explainPair, GRID } from './explain';
import { FindingList } from './Findings';
import { MIN_PAIR_DAYS } from './maths';
import { PairMatrix } from './Matrix';
import { PairDetail } from './PairDetail';
import {
  cellsFor,
  columnsOf,
  findingsOf,
  pairFacts,
  pairShown,
  pairsNeed,
  realCells,
  type Pair,
  type Pick,
} from './pairs';
import type { View } from './PairViews';
import { chooseLag, chooseOnly, getCorr, pickPair, subscribeCorr } from './selection';

const LAGS = [
  { value: '0', text: 'corr.sameDay' },
  { value: '1', text: 'corr.nextDay' },
] as const;

/** Explains a pair. One function for every drawing, so the grid's squares are kept (Matrix.tsx). */
const pick: Pick = ({ a, b }) => {
  pickPair(a.key, b.key);
  const [list, pair] = ['corr-findings', 'corr-pair'].map((id) => document.getElementById(id));
  if (!list || !pair) return;
  // Under the list, as on a phone, the pair comes to the top; beside it, only what is out of view moves.
  const under = pair.getBoundingClientRect().top >= list.getBoundingClientRect().bottom;
  scrollToView(pair, under ? 'start' : 'nearest');
};

interface Props {
  from: string;
  to: string;
  /** The store's version. */
  version: number;
  /** Shows two metrics in the main chart, by id. */
  onBoth: (metric: string, compare: string) => void;
}

export function CorrelationsPanel({ from, to, version, onBoth }: Props) {
  const { pair, lag, only } = useSyncExternalStore(subscribeCorr, getCorr);
  const language = useLanguage();
  const [grid, setGrid] = useState(false);
  // The drawing chosen stays from one pair to the next.
  const [view, setView] = useState<View>('average');

  // Every pair is measured once per range, log, lag and language; picking a pair only changes what is explained.
  const all = useMemo(() => {
    const cols = columnsOf(listDays(from, to)); // each metric's values read once, for every pair
    // By category, so related metrics sit together.
    const ms = groupedDefs()
      .flatMap((g) => g.metrics)
      .map((def) => shownOf(def, to))
      .filter((s): s is Shown => s !== null);
    const cells = cellsFor(ms, cols, lag);
    return { version, language, cols, ms, cells, real: realCells(cells), need: pairsNeed(ms, cells) };
  }, [from, to, lag, version, language]);
  const findings = useMemo(() => findingsOf(all.real, lag, only), [all, lag, only]);
  const on = pairShown(all.ms, pair, findings);
  const [a, b] = [on?.a, on?.b];
  const drawn = useMemo(
    () => (a && b ? explainPair(pairFacts({ a, b }, all.cols, lag), all.cols, view) : null),
    [a, b, all, lag, view],
  );

  useEffect(() => {
    saveHash();
  }, [pair, lag]);

  // Not with a pair to explain, nor the next day against this one: there the way back to "Same day" has to stay.
  if (all.need && !lag && !on) {
    const part = t('corr.heading');
    return (
      <NeedsMore>
        {'metrics' in all.need ? t('corr.needMetrics', { part }) : t('corr.needMore', { part, count: all.need.days })}
      </NeedsMore>
    );
  }
  const listed = only === null ? null : (metricById(only) ?? null);
  return (
    <div className="panel lk" id="corr-panel">
      <div className="has-info">
        <div className="lk-head">
          <h2>{t('corr.heading')}</h2>
          <div id="corr-lag">
            <Choice
              label={t('corr.whichDay')}
              options={LAGS.map(({ value, text }) => ({ value, text: t(text) }))}
              value={lag ? '1' : '0'}
              onChange={(value) => chooseLag(value === '1' ? 1 : 0)}
            />
          </div>
        </div>
        <InfoButton about={t('corr.heading')} parts={[...(drawn ? [drawn] : []), ...(grid ? [GRID] : [])]} />
      </div>
      <p className="hint">{t(lag ? 'corr.introNextDay' : 'corr.intro')}</p>
      <div className="lk-body">
        <div className="lk-list" id="corr-findings">
          <div className="lk-only">
            <span aria-hidden="true">{t('corr.linksOf')}</span>
            <MetricPick
              id="corr-only"
              label={t('corr.linksOf')}
              def={listed}
              onChange={(id) => chooseOnly(id || null)}
              empty={t('corr.allMetrics')}
            />
          </div>
          {findings ? (
            <FindingList findings={findings} lag={lag} on={on} pick={pick} />
          ) : (
            <p className="muted">
              {listed ? (
                <Named
                  text={t('corr.noPairs', { name: listed.metric.name, n: MIN_PAIR_DAYS })}
                  names={[listed.metric.name]}
                />
              ) : (
                t('corr.needDays', { n: MIN_PAIR_DAYS })
              )}
            </p>
          )}
        </div>
        <div className="lk-pair" id="corr-pair">
          <Picks on={on} />
          {on ? (
            <div id="corr-detail" className="corrdetail">
              <PairDetail pair={on} cols={all.cols} lag={lag} view={view} onView={setView} onBoth={onBoth} />
            </div>
          ) : null}
        </div>
      </div>
      <details className="allpairs" onToggle={(e) => setGrid(e.currentTarget.open)}>
        <Summary>
          {t('corr.allPairs')} <span className="hint">{t('corr.allPairsHint')}</span>
        </Summary>
        {/* Drawn once it is open: 200 metrics are 20,000 squares, and the rest of Stats would wait for them. */}
        {grid ? (
          <div className="scroll" id="corr-matrix">
            <PairMatrix ms={all.ms} cells={all.cells} lag={lag} on={on} pick={pick} />
          </div>
        ) : null}
      </details>
    </div>
  );
}

/** Any two metrics, from their lists, and the button that swaps them. */
function Picks({ on }: { on: Pair | null }) {
  const [a, b] = [on?.a ?? null, on?.b ?? null];
  // With nothing explained yet, the first one chosen waits in its list for the second.
  const [waiting, setWaiting] = useState<{ a?: string; b?: string }>({});
  const choose = (next: { a?: string; b?: string }) => {
    const [first, second] = [next.a ?? a?.key ?? waiting.a, next.b ?? b?.key ?? waiting.b];
    if (first && second) pickPair(first, second);
    else setWaiting({ a: first, b: second });
  };
  const defOf = (s: Shown | null, id?: string) => s?.def ?? (id ? (metricById(id) ?? null) : null);
  const empty = on ? undefined : t('corr.chooseMetric');
  return (
    <div className="lk-picks">
      <MetricPick
        id="corr-first"
        label={t('corr.first')}
        def={defOf(a, waiting.a)}
        onChange={(id) => choose({ a: id })}
        empty={empty}
      />
      <IconButton
        icon="arrow-left-right"
        label={t('corr.swap')}
        disabled={!a || !b || a === b}
        onClick={() => a && b && pickPair(b.key, a.key)}
      />
      <MetricPick
        id="corr-second"
        label={t('corr.second')}
        def={defOf(b, waiting.b)}
        onChange={(id) => choose({ b: id })}
        empty={empty}
      />
    </div>
  );
}
