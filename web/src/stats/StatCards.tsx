// Every metric in the range as a card, by category: its figure, how its goal did, the change against the period
// before, a small trend and the goal bar. A click charts that metric.
import { CatDot } from '../components/CatDot';
import { CardBoundary } from '../components/CardBoundary';
import { StatusMark } from '../components/StatusMark';
import { CatHead } from '../components/CatHead';
import { ProgressBar } from '../components/ProgressBar';
import { Sparkline } from '../charts/Sparkline';
import { catVars, groupedDefs, metricVars, readingsIn } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { goalText, granFor, shownOf, statOf, type Gran } from '../stats';
import { deltaOf, sparkOf, splitMain } from './cards';
import type { Previous } from './range';
import { ArchivedMark } from '../components/ArchivedMark';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';

export function StatCards(p: {
  from: string;
  to: string;
  prev: Previous | null;
  charted: string;
  onChart: (def: MetricDef) => void;
}) {
  const gran = granFor(p.from, p.to);
  return (
    <div className="cats" id="stat-cards">
      {groupedDefs().map((g) => (
        <section key={g.cat.key} className="cat" style={catVars(g.cat)}>
          <CatHead cat={g.cat} />
          <div className="statgrid">
            {g.metrics.map((def) => (
              <CardBoundary key={def.metric.id} name="stats">
                <StatCard {...p} def={def} gran={gran} pressed={def.metric.id === p.charted} />
              </CardBoundary>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function StatCard(p: {
  def: MetricDef;
  from: string;
  to: string;
  prev: Previous | null;
  gran: Gran;
  pressed: boolean;
  onChart: (def: MetricDef) => void;
}) {
  const shown = shownOf(p.def, p.to);
  if (!shown) return null;
  const s = statOf(shown, p.from, p.to);
  const delta = deltaOf(shown, s, p.prev);
  const spark = sparkOf(shown, p.from, p.to, p.gran);
  const [figure, rest] = splitMain(shown, s.main);
  const open = () => p.onChart(p.def);
  const goal = s.goal;
  // How many of the range's days were skipped, said beside the goal without a judgement (step 5.11b).
  const skipped = goal ? readingsIn(p.def, p.from, p.to).filter((r) => r.kind === 'skipped').length : 0;
  const inProgress = !!goal?.open && s.status !== 'empty';
  // The same slots in the same order for every metric, so tiles and rows can line them up (style.css).
  return (
    <div
      className="statcard"
      style={metricVars(p.def)}
      data-key={shown.key}
      role="button"
      tabIndex={0}
      aria-pressed={p.pressed}
      title={t('stats.showInChart', { name: shown.name })}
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
        <Icon name={p.def.metric.icon} />
        <span data-user-text>{shown.name}</span>
        <ArchivedMark def={p.def} />
      </div>
      <span className={'sc-status pill s-' + (inProgress ? 'neutral' : s.status)}>
        <StatusMark status={s.status} open={inProgress} side={goal?.side} />
      </span>
      <div className="sc-value">
        <strong>{figure}</strong>
        {rest ? <span>{rest}</span> : null}
      </div>
      <div className="sc-sub hint">{s.sub}</div>
      <div className="sc-delta">
        {delta && (
          <div className="delta">
            {delta.icon ? <UiIcon name={delta.icon} lead /> : null}
            {delta.text}
            <span>{delta.against}</span>
          </div>
        )}
      </div>
      <div className="sc-trend">{spark && <Sparkline spark={spark} />}</div>
      <div className="sc-goal">
        {goal?.meter ? (
          <ProgressBar meter={goal.meter} />
        ) : (
          <span className="nogoal">{goal ? goal.text : t('goal.none')}</span>
        )}
      </div>
      <div className="sc-goaltext hint">
        {goal ? (goal.meter ? goal.text + ' · ' : '') + goalText(shown, goal.goal, goal.version) : ''}
        {skipped ? ' · ' + t('stats.skipped', { count: skipped }) : ''}
      </div>
    </div>
  );
}
