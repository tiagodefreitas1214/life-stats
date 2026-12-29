// The last two parts of Stats, By weekday and How your metrics move together (docs/specs/design/stats-patterns.md).
// They need many days, so they keep a range of their own, whatever range is picked above: 3 months, 6 months or all.
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { CorrelationsPanel } from '../correlations/CorrelationsPanel';
import { dataStartDay } from '../data';
import { t, useLanguage } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { Choice } from '../parts/choices';
import { shownRange, type NamedRange } from './range';
import { WeekdaysPanel } from './WeekdaysPanel';

const OFFERED = ['3m', '6m', 'all'] as const satisfies readonly NamedRange[];
type PatternRange = (typeof OFFERED)[number];

interface Props {
  /** The store's version and the day it is drawn on. */
  version: number;
  today: Day;
  onChart: (def: MetricDef) => void;
  /** Two metrics in the main chart, by id. */
  onBoth: (metric: string, compare: string) => void;
}

export const Patterns = memo(function Patterns({ version, today, onChart, onBoth }: Props) {
  useLanguage();
  const [range, setRange] = useState<PatternRange>('all');
  const wanted = useMemo(() => ({ range, version, today }), [range, version, today]);
  // All the days of every metric, and of every pair: worked out once the rest of the page is there to read.
  const drawn = useDeferredValue(wanted, null);
  return (
    <section className="patterns" data-moves="patterns" aria-labelledby="patterns-heading" aria-busy={drawn !== wanted}>
      <div className="sectionhead patterns-head">
        <div>
          <h2 id="patterns-heading">{t('patterns.heading')}</h2>
          <span className="hint">{t('patterns.hint')}</span>
        </div>
        <Choice
          label={t('patterns.range')}
          options={OFFERED.map((value) => ({ value, text: t('range.' + value) }))}
          value={range}
          onChange={setRange}
        />
      </div>
      {drawn ? <Parts {...drawn} onChart={onChart} onBoth={onBoth} /> : null}
    </section>
  );
});

/** Drawn only for a new range, log or day: not when the choice above changes, which would work all out at once. */
const Parts = memo(function Parts(p: Props & { range: PatternRange }) {
  const { range, version, today, onChart, onBoth } = p;
  const { from, to } = shownRange({ range, at: '', from: '', to: '' }, today, dataStartDay() ?? today)!;
  return (
    <>
      <CardBoundary name="stats">
        <WeekdaysPanel from={from} to={to} version={version} onChart={onChart} />
      </CardBoundary>
      <CardBoundary name="correlations">
        <CorrelationsPanel from={from} to={to} version={version} onBoth={onBoth} />
      </CardBoundary>
    </>
  );
});
