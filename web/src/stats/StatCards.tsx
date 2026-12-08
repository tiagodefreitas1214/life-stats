// Every metric in the range as a card, by category: its figure, goal status, change against the period before, a
// small trend and the goal bar. A click charts that metric.
import { CatDot } from '../components/CatDot';
import { CatHead } from '../components/CatHead';
import { meterOf } from '../components/meter';
import { ProgressBar } from '../components/ProgressBar';
import { Sparkline } from '../charts/Sparkline';
import { catVars, groupedMetrics, valueOf } from '../data';
import { t } from '../i18n';
import { computeStat, goalText, granFor, statusWord, type Gran } from '../stats';
import type { Metric } from '../types';
import { deltaOf, sparkOf, splitMain } from './cards';
import type { Previous } from './range';

export function StatCards(p: {
  from: string;
  to: string;
  prev: Previous | null;
  charted: string;
  onChart: (m: Metric) => void;
}) {
  const gran = granFor(p.from, p.to);
  return (
    <div className="cats" id="stat-cards">
      {groupedMetrics().map((g) => (
        <section key={g.cat.key} className="cat" style={catVars(g.cat)}>
          <CatHead cat={g.cat} />
          <div className="statgrid">
            {g.metrics.map((m) => (
              <StatCard key={m.key} {...p} m={m} gran={gran} pressed={m.key === p.charted} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function StatCard(p: {
  m: Metric;
  from: string;
  to: string;
  prev: Previous | null;
  gran: Gran;
  pressed: boolean;
  onChart: (m: Metric) => void;
}) {
  const { m } = p;
  const s = computeStat(m, p.from, p.to, valueOf);
  const delta = deltaOf(m, s, p.prev);
  const spark = sparkOf(m, p.from, p.to, p.gran);
  const [figure, rest] = splitMain(m, s.main);
  const open = () => p.onChart(m);
  // The same slots in the same order for every metric, so tiles and rows can line them up (style.css).
  return (
    <div
      className="statcard"
      data-key={m.key}
      role="button"
      tabIndex={0}
      aria-pressed={p.pressed}
      title={t('stats.showInChart', { name: m.label })}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
    >
      <div className="sc-name">
        <CatDot />
        <span data-user-text>{m.label}</span>
      </div>
      <span className={'sc-status pill s-' + s.status}>{statusWord(s.status, s.goal)}</span>
      <div className="sc-value">
        <strong>{figure}</strong>
        {rest ? <span>{rest}</span> : null}
      </div>
      <div className="sc-sub hint">{s.sub}</div>
      <div className="sc-delta">
        {delta && (
          <div className="delta">
            {delta.text}
            <span>{delta.against}</span>
          </div>
        )}
      </div>
      <div className="sc-trend">{spark && <Sparkline spark={spark} />}</div>
      <div className="sc-goal">
        {meterOf(s) ? <ProgressBar stat={s} /> : <span className="nogoal">{m.goal ? '' : t('goal.none')}</span>}
      </div>
      <div className="sc-goaltext hint">{s.goal ? goalText(m, s.goal, s.unitWord) : ''}</div>
    </div>
  );
}
