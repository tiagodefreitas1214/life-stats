// Every metric in the range as a card, by category, the archived ones last (docs/specs/design/stats-cards.md, "The card
// that turns"): its ring or its icon, its figure, the change against the period before, how its goal went and a small
// drawing; behind it, its records. Then the Logging card: the days fully logged.
import type { ReactNode } from 'react';
import { Sparkline, type SparkWords } from '../charts/Sparkline';
import { ArchivedMark } from '../components/ArchivedMark';
import { CardBoundary } from '../components/CardBoundary';
import { CatHead } from '../components/CatHead';
import { GoalRing, SmallDrawing } from '../components/Ring';
import { activeGroups, catVars, groupedDefs, isArchived, metricVars, readingsIn } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import type { MetricDef } from '../metrics/defs';
import { fullDaysIn } from '../records/rows';
import { shownOf, type Shown } from '../stats';
import { capital } from '../util';
import { LoggingRecords, MetricRecords } from './CardRecords';
import { daysChange, sparkOf, type CardRoom, type Delta, type Spark } from './cards';
import { dotGran, layoutFor, loggingDots } from './dots';
import { GoalHow } from './GoalHow';
import { headlineOf } from './headline';
import { averageLabel, capsuleLabel, dotLabel, loggingLabel } from './label';
import type { Previous, RangeShown } from './range';
import { TurnCard } from './TurnCard';

interface Props {
  range: RangeShown;
  prev: Previous | null;
  /** How much a card has: on a phone the back holds two records, on a laptop three. */
  room: CardRoom;
  onChart: (def: MetricDef) => void;
}

export function StatCards(p: Props) {
  const archived = groupedDefs().flatMap((g) => g.metrics.filter(isArchived));
  const cards = (defs: readonly MetricDef[]) => (
    <div className="statgrid">
      {defs.map((def) => (
        <CardBoundary key={def.metric.id} name="stats">
          <StatCard {...p} def={def} />
        </CardBoundary>
      ))}
    </div>
  );
  return (
    <div className="cats" id="stat-cards">
      {activeGroups().map((g) => (
        <section key={g.cat.key} className="cat" style={catVars(g.cat)}>
          <CatHead cat={g.cat} />
          {cards(g.metrics)}
        </section>
      ))}
      <Plain name={t('records.yourLog')}>
        <div className="statgrid">
          <CardBoundary name="stats">
            <LoggingCard {...p} />
          </CardBoundary>
        </div>
      </Plain>
      {archived.length ? <Plain name={t('lifecycle.archivedGroup')}>{cards(archived)}</Plain> : null}
    </div>
  );
}

/** A group that is not a category: the page's own word, with no colour. */
function Plain({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section className="cat">
      <div className="cathead">
        <h2>{name}</h2>
      </div>
      {children}
    </section>
  );
}

/** What the label says of each place of a card's drawing. */
function sparkWords(s: Shown, spark: Spark | null, range: RangeShown): SparkWords {
  if (spark?.kind === 'dots') return { dot: (d) => dotLabel(s, d, dotGran(layoutFor(range))) };
  if (spark?.kind === 'amounts' || spark?.kind === 'columns')
    return { capsule: (i) => capsuleLabel(s, spark.drawing.amounts, i) };
  if (spark?.kind !== 'line') return {};
  return {
    line: (i) => {
      const { days } = spark.places[i]!;
      return averageLabel(s, spark.gran, days[0]!, days.at(-1)!, spark.values[i]!);
    },
  };
}

function StatCard({ def, range, prev, room, onChart }: Props & { def: MetricDef }) {
  const s = shownOf(def, range.to);
  if (!s) return null;
  const narrow = room === 'phone';
  const spark = sparkOf(s, range, room);
  const h = headlineOf(s, range, prev);
  // How many of the range's days were skipped, said beside the goal without a judgement (step 5.11b).
  const skipped = h.goal ? readingsIn(def, range.from, range.to).filter((r) => r.kind === 'skipped').length : 0;
  const front = (
    <Front
      place={
        h.ring ? (
          <GoalRing ring={h.ring.ring} icon={def.metric.icon} />
        ) : (
          <SmallDrawing days={{ kind: 'curve', marks: [] }} icon={def.metric.icon} />
        )
      }
      name={<span data-user-text>{s.name}</span>}
      mark={<ArchivedMark def={def} />}
      figure={h.figure}
      rest={h.rest}
      sub={h.sub}
      change={h.change}
      room={room}
      spark={spark}
      words={sparkWords(s, spark, range)}
    >
      {h.goal ? (
        <>
          <div className="sc-how">
            <GoalHow goal={h.goal} running={h.ring?.running ?? null} />
          </div>
          {narrow && !skipped ? null : (
            <div className="sc-quiet">
              {[narrow ? '' : h.goal.text, skipped ? t('stats.skipped', { count: skipped }) : '']
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </>
      ) : null}
    </Front>
  );
  const chart = () => onChart(def);
  return (
    <TurnCard
      id={s.key}
      style={metricVars(def)}
      label={t(def.metric.in_records ? 'cards.show' : 'cards.chart', { name: s.name })}
      backLabel={t('cards.back', { name: s.name })}
      // Left out of the records, it has nothing behind it: a press sends it to the main chart.
      instead={def.metric.in_records ? undefined : chart}
      back={(open, setOpen, tall) => (
        <CardBoundary name="records">
          <MetricRecords def={def} open={open} setOpen={setOpen} room={narrow ? 2 : 3} tall={tall} onChart={chart} />
        </CardBoundary>
      )}
    >
      {front}
    </TurnCard>
  );
}

interface FrontProps {
  /** The 44 px place at the start: the goal's ring, or the metric's icon alone. */
  place: ReactNode;
  name: ReactNode;
  mark?: ReactNode;
  figure: string;
  rest: string;
  sub: string;
  change: Delta | null;
  /** A phone has room for the change alone: what it is against is only read out, and the goal is in the main chart. */
  room: CardRoom;
  spark: Spark | null;
  words: SparkWords;
  /** How the goal went. */
  children?: ReactNode;
}

function Front({ place, name, mark, figure, rest, sub, change, room, spark, words, children }: FrontProps) {
  return (
    <>
      <div className="sc-head">
        {place}
        <h3 className="sc-name">
          {name}
          {mark}
        </h3>
      </div>
      <div className="sc-value">
        <strong>{figure}</strong> {rest ? <span>{rest}</span> : null}
      </div>
      {sub ? <div className="sc-quiet">{capital(sub)}</div> : null}
      {change ? (
        <div className="sc-quiet">
          <span className="sc-change">
            {change.icon ? <UiIcon name={change.icon} lead /> : null}
            {change.text}
          </span>
          <span className={room === 'phone' ? 'vh' : undefined}>{change.against}</span>
        </div>
      ) : null}
      {children}
      <div className="sc-trend">{spark ? <Sparkline spark={spark} room={room} words={words} /> : null}</div>
    </>
  );
}

/** The days that were fully logged: every required answer there, or skipped on purpose. */
function LoggingCard({ range, prev, room }: Props) {
  const now = fullDaysIn(range.from, range.to);
  const before = prev && fullDaysIn(prev.from, prev.to).full;
  return (
    <TurnCard
      id="logging"
      label={t('cards.show', { name: t('records.logging') })}
      backLabel={t('cards.back', { name: t('records.logging') })}
      back={(open, setOpen, tall) => (
        <CardBoundary name="records">
          <LoggingRecords open={open} setOpen={setOpen} room={room === 'phone' ? 2 : 3} tall={tall} />
        </CardBoundary>
      )}
    >
      <Front
        place={
          <span className="ring">
            <UiIcon name="notebook-pen" className="in-place" />
          </span>
        }
        name={t('records.logging')}
        figure={String(now.full)}
        rest={t('records.ofDays', { count: now.of })}
        sub={t('records.fullyLogged')}
        change={before === null ? null : daysChange(now.full - before, prev!)}
        room={room}
        spark={{ kind: 'dots', drawing: loggingDots(now.days, range) }}
        words={{ dot: (d) => loggingLabel(d, dotGran(layoutFor(range))) }}
      />
    </TurnCard>
  );
}
