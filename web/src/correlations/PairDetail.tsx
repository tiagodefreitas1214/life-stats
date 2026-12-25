// One pair explained: what the log shows, how big and how sure, the gauge, its chart, and what it could mean.
import type { ReactNode } from 'react';
import { Scatter, Strip } from '../charts/Scatter';
import { CardBoundary } from '../components/CardBoundary';
import { Named } from '../components/Named';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { plural } from '../util';
import { MIN_PAIR_DAYS, confidenceOf, fisherCI, medianSplit, slopeOf } from './maths';
import { pairFacts, twoByTwo, type Columns, type Pair, type PairFacts } from './pairs';
import { meaningsOf } from './meanings';
import { confText, directionText, fmtR, groupSentence, headline, linkWords, sizeText, sureText } from './words';

/** −1 … +1 bar with the measured r and the range the true value could plausibly lie in. */
function Gauge({ r, ci }: { r: number; ci: [number, number] | null }) {
  const at = (v: number) => (((v + 1) / 2) * 100).toFixed(1) + '%';
  return (
    <div
      className="gauge"
      role="img"
      aria-label={'r = ' + fmtR(r) + (ci ? ', ' + t('corr.plausible', { lo: fmtR(ci[0]), hi: fmtR(ci[1]) }) : '')}
    >
      <div className="gtrack">
        {ci ? (
          <i className="gci" style={{ left: at(ci[0]), width: (((ci[1] - ci[0]) / 2) * 100).toFixed(1) + '%' }} />
        ) : null}
        <i className="gzero" />
        <i className="gmark" style={{ left: at(r) }} />
      </div>
      <div className="glabels">
        <span>{t('corr.gaugeOpposite')}</span>
        <span>{t('corr.gaugeNone')}</span>
        <span>{t('corr.gaugeTogether')}</span>
      </div>
      <div className="gkey">
        <span>
          <i className="gmark" />
          {t('corr.measured')}
        </span>
        {ci ? (
          <span>
            <i className="gci" />
            {t('corr.plausibleKey')}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** One pair explained: what the log shows, how big and how sure, its chart, and what it could mean. */
export function PairDetail({ pair, cols, lag }: { pair: Pair; cols: Columns; lag: number }) {
  // On the same day a metric always goes with itself.
  if (pair.a === pair.b && !lag)
    return (
      <p>
        <Named text={t('corr.twice', { name: pair.a.name, next: t('corr.nextDay') })} names={[pair.a.name]} />
      </p>
    );
  const f = pairFacts(pair.a, pair.b, cols, lag);
  const { a, b, xs, n, r } = f;
  return (
    <>
      {n < MIN_PAIR_DAYS || r === null ? (
        <>
          <h3 data-user-text>{a.name + ' × ' + b.name}</h3>
          <p>
            {n < MIN_PAIR_DAYS
              ? t('corr.onlyDays', { days: plural(n, 'day'), n: MIN_PAIR_DAYS })
              : t('corr.sameEvery', { name: (new Set(xs).size === 1 ? a : b).name })}
          </p>
        </>
      ) : (
        <Measured f={f} r={r} />
      )}
      {n > 0 && (
        <CardBoundary name="chart">
          <PairChart f={f} />
        </CardBoundary>
      )}
      {n > 0 && !(a.version.type === 'bool' && b.version.type === 'bool') && (
        <p className="hint">{t('corr.dotHint')}</p>
      )}
      {n >= MIN_PAIR_DAYS && r !== null && (
        <>
          <h4>{t('corr.couldMean')}</h4>
          <ul className="notes plain">
            {meaningsOf(f, confidenceOf(r, n)).map((x, k) => (
              <li key={k} className={x.check ? 'check' : undefined}>
                {x.check ? <UiIcon name="check" lead /> : null}
                {x.text}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="hint caution">{n ? t('corr.cautionOver', { days: plural(n, 'day') }) : t('corr.caution')}</p>
    </>
  );
}

/** The head of a pair with enough days: its strength and confidence, the headline, the gauge, how big, how sure. */
function Measured({ f, r }: { f: PairFacts; r: number }) {
  const ci = fisherCI(r, f.n),
    conf = confidenceOf(r, f.n);
  return (
    <>
      <div className="pairhead">
        <h3 data-user-text>{f.a.name + ' × ' + f.b.name}</h3>
        <span className="pill s-neutral">{linkWords(r, 'label')}</span>
        <span className={'pill conf-' + conf}>{confText(conf)}</span>
      </div>
      <p className="lead">{headline(f)}</p>
      <Gauge r={r} ci={ci} />
      <p>{sizeText(f, directionText(f), slopeOf(f.xs, f.ys))}</p>
      <h4>{t('corr.howSure')}</h4>
      <p>{sureText(f, ci, conf)}</p>
    </>
  );
}

/** Two yes/no habits as a table; a yes/no habit and a number as rows of dots; two numbers as a scatter. */
function PairChart({ f }: { f: PairFacts }): ReactNode {
  const { a, b, xs, ys } = f;
  if (a.version.type === 'bool' && b.version.type === 'bool') {
    const [withA, withoutA] = twoByTwo(xs, ys);
    const row = (label: string, x: { yes: number; no: number; pct: string }) => (
      <tr>
        <th scope="row">{label}</th>
        <td>{String(x.yes)}</td>
        <td>{String(x.no)}</td>
        <td className="pct">{x.pct}</td>
      </tr>
    );
    return (
      <div className="scroll">
        <table className="twobytwo" data-user-text>
          <thead>
            <tr>
              <th />
              <th scope="col">{t('corr.withName', { name: b.short })}</th>
              <th scope="col">{t('corr.withoutName', { name: b.short })}</th>
              <th scope="col">{t('corr.shareWith', { name: b.short })}</th>
            </tr>
          </thead>
          <tbody>
            {row(t('corr.withName', { name: a.short }), withA!)}
            {row(t('corr.withoutName', { name: a.short }), withoutA!)}
          </tbody>
        </table>
      </div>
    );
  }
  if (a.version.type === 'bool') {
    return (
      <>
        <p className="muted">{groupSentence(a, b, xs, ys)}</p>
        <Strip g={a} v={b} gs={xs} vs={ys} color={f.color} />
      </>
    );
  }
  const split = medianSplit(xs, ys);
  return (
    <Scatter
      a={a}
      b={b}
      xs={xs}
      ys={ys}
      r={f.r}
      slope={slopeOf(xs, ys)}
      median={split.hi.length > 0 && split.lo.length > 0 ? split.med : null}
      color={f.color}
    />
  );
}
