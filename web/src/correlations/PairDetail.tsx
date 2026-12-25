// The pair that was chosen (docs/specs/design.md, "How your metrics move together"): what its days say in one sentence,
// how the app knows (the days in two groups, side by side), three drawings of it, how sure it is, and the way to both in
// the main chart. With too few days, or a metric that never changed, it says that, over the days there are.
import { useMemo, useState } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { Named } from '../components/Named';
import { Summary } from '../components/Summary';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { Button } from '../parts/Button';
import { Choice } from '../parts/choices';
import { halvesOf, measureOf, type Halves, type Measure } from './groups';
import { MIN_PAIR_DAYS, confidenceOf, fisherCI, type Confidence } from './maths';
import { meaningsOf } from './meanings';
import { pairFacts, type Columns, type Pair, type PairFacts } from './pairs';
import {
  differenceSaid,
  goesAgainst,
  halfSaid,
  halvesSaid,
  measured,
  sentenceOf,
  sureHead,
  sureLines,
  type Said,
} from './pairWords';
import { HowTo, PairDrawing, VIEWS, type View } from './PairViews';

interface Props {
  pair: Pair;
  cols: Columns;
  lag: number;
  /** Shows both in the main chart, by id. */
  onBoth: (metric: string, compare: string) => void;
}

const Words = ({ said }: { said: Said }) => <Named text={said.text} names={said.names} />;

export function PairDetail({ pair, cols, lag, onBoth }: Props) {
  const { a, b } = pair;
  // The drawing chosen stays from one pair to the next.
  const [view, setView] = useState<View>('average');
  const f = useMemo(() => pairFacts({ a, b }, cols, lag), [a, b, cols, lag]);
  // On the same day a metric always goes with itself.
  if (a === b && !lag)
    return (
      <p>
        <Named text={t('corr.twice', { name: a.name, next: t('corr.nextDay') })} names={[a.name]} />
      </p>
    );
  const { n, r } = f;
  const enough = n >= MIN_PAIR_DAYS && r !== null;
  const conf = enough ? confidenceOf(r, n) : null;
  const m = measureOf(b, f.ys);
  const halves = enough ? halvesOf(f, m) : null;
  const shown = enough ? view : 'days';
  return (
    <>
      <h3 className="pr-say">
        <Words said={sentenceOf(f, conf)} />
      </h3>
      {halves && conf ? <TwoHalves f={f} m={m} halves={halves} conf={conf} /> : null}
      {n ? (
        <div className="pr-views">
          {enough ? (
            <Choice
              label={t('corr.view.label')}
              options={VIEWS.map((value) => ({ value, text: t('corr.view.' + value) }))}
              value={view}
              onChange={setView}
            />
          ) : null}
          <p className="hint">
            <HowTo f={f} cols={cols} view={shown} />
          </p>
        </div>
      ) : null}
      {n ? (
        <CardBoundary name="chart">
          <PairDrawing f={f} cols={cols} view={shown} />
        </CardBoundary>
      ) : null}
      {enough && conf ? <HowSure f={f} r={r} conf={conf} /> : null}
      {a === b ? null : (
        <Button icon="chart-line" className="pr-both" onClick={() => onBoth(a.key, b.key)}>
          {t('corr.both')}
        </Button>
      )}
    </>
  );
}

/** How the app knows: the days in two halves, what they had on average, and the difference between those two numbers. */
function TwoHalves({ f, m, halves, conf }: { f: PairFacts; m: Measure; halves: Halves; conf: Confidence }) {
  const said = halvesSaid(f.a, halves);
  const gap = differenceSaid(f, m, halves);
  return (
    <>
      <div className="pr-halves">
        {(['more', 'less'] as const).map((which) => (
          <div key={which} className="pr-half" data-half={which}>
            <div className="pr-which">
              <Words said={said[which]} />
            </div>
            <strong>{measured(f, m, halves[which].value)}</strong>
            <div>
              <Words said={halfSaid(f, m, halves[which])} />
            </div>
          </div>
        ))}
        <div className="pr-gap">
          <div>{t('corr.gap.label')}</div>
          <strong>{gap.value}</strong>
          {gap.way ? <div>{gap.way}</div> : null}
        </div>
      </div>
      {goesAgainst(f, halves, conf) ? <p className="hint">{t('corr.against')}</p> : null}
    </>
  );
}

/** How far to trust it, with the checks for a drift and for weekends; what it could mean waits folded. */
function HowSure({ f, r, conf }: { f: PairFacts; r: number; conf: Confidence }) {
  const meanings = meaningsOf(f, conf);
  const checks = meanings.filter((x) => x.check);
  return (
    <div className="pr-sure">
      <p>
        <b>{sureHead(r, conf)}</b> {sureLines(f, fisherCI(r, f.n), conf).join(' ')}
      </p>
      {checks.map((x) => (
        <p key={x.text} className="pr-check">
          <UiIcon name="check" />
          <span>{x.text}</span>
        </p>
      ))}
      <p>{t('corr.caution')}</p>
      <details>
        <Summary>{t('corr.couldMean')}</Summary>
        <ul>
          {meanings
            .filter((x) => !x.check)
            .map((x) => (
              <li key={x.text}>
                <Named text={x.text} names={[f.a.name, f.b.name]} />
              </li>
            ))}
        </ul>
      </details>
    </div>
  );
}
