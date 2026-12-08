// How your metrics move together: Same day / Next day, the findings worth reading first, the All pairs grid, and
// one pair explained in plain words with its chart. The rules are in model.ts and correlate.ts; the picked pair and
// the lag are in selection.ts.
import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { Scatter, Strip } from '../charts/Scatter';
import { CatDot } from '../components/CatDot';
import {
  MIN_PAIR_DAYS,
  confText,
  confidenceOf,
  directionText,
  fisherCI,
  fmtR,
  headline,
  pairFacts,
  signedStrength,
  slopeOf,
  strength,
  strengthText,
  sureText,
  type PairFacts,
} from '../correlate';
import { catOf, catVars, groupedMetrics, nameOf } from '../data';
import { t, useLanguage } from '../i18n';
import { saveHash } from '../nav';
import type { Metric } from '../types';
import { listDays, plural, scrollToView } from '../util';
import {
  catSpans,
  cellKey,
  cellTitle,
  cellsFor,
  corrFill,
  findingTitle,
  findingsOf,
  groupSentence,
  meaningsOf,
  realCells,
  selectedCell,
  sizeText,
  twoByTwo,
  type Cell,
  type RealCell,
} from './model';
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
          {/* One text node with its space, as before: two nodes shift the hint by a sub-pixel. */}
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

type Pick = (c: Cell, scroll: boolean) => void;

/** The findings, split by direction, with how many pairs were compared. */
function FindingList(p: {
  findings: NonNullable<ReturnType<typeof findingsOf>>;
  days: string[];
  lag: number;
  sel: Cell | null;
  pick: Pick;
}) {
  const f = p.findings;
  const group = (title: string, cls: string, list: RealCell[]) =>
    list.length ? (
      <div className={'fgroup ' + cls}>
        <h3>
          <i className="fdir" aria-hidden="true" />
          {title}
        </h3>
        {list.map((c) => (
          <Finding key={cellKey(c.a, c.b)} c={c} days={p.days} lag={p.lag} pressed={c === p.sel} pick={p.pick} />
        ))}
      </div>
    ) : null;
  return (
    <>
      {f.nothingClear && <p className="muted">{t('corr.nothingClear')}</p>}
      <div className="findings">
        {group(t('corr.together'), 'pos', f.together)}
        {group(t('corr.opposite'), 'neg', f.opposite)}
      </div>
      <p className="hint">{f.hint}</p>
    </>
  );
}

function Finding(p: { c: RealCell; days: string[]; lag: number; pressed: boolean; pick: Pick }) {
  const { c } = p;
  return (
    <button type="button" className="finding" aria-pressed={p.pressed} onClick={() => p.pick(c, true)}>
      <span className="ftitle" data-user-text>
        {findingTitle(c, p.lag)}
        <span className="pill s-neutral">{strengthText(c.r)}</span>
        <span className={'pill conf-' + c.conf}>{confText(c.conf)}</span>
        {c.a.category === c.b.category ? <span className="pill s-empty">{t('corr.sameCategory')}</span> : null}
      </span>
      <span className="ftext">{headline(pairFacts(c.a, c.b, p.days, p.lag))}</span>
      <span className="fmeta">{'r = ' + fmtR(c.r) + ' · ' + plural(c.n, 'day')}</span>
    </button>
  );
}

/** Every pair as a square: columns are one day, rows the same day or the day after. */
function PairMatrix(p: { ms: Metric[]; cells: Map<string, Cell>; lag: number; sel: Cell | null; pick: Pick }) {
  const { ms, lag } = p;
  const cols = lag ? ms : ms.slice(0, -1);
  const rows = lag ? ms : ms.slice(1);
  return (
    <>
      <table className="corr">
        <thead>
          <tr className="catrow">
            <th />
            {catSpans(cols, catOf).map((sp, k) => (
              <th key={k} scope="colgroup" colSpan={sp.n} style={catVars(sp.cat)} data-user-text>
                <CatDot />
                {sp.cat.label}
              </th>
            ))}
          </tr>
          <tr>
            <th />
            {cols.map((m) => (
              <th key={m.key} scope="col" data-user-text>
                {nameOf(m)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((mb) => (
            <tr key={mb.key}>
              <th scope="row" style={catVars(catOf(mb))} data-user-text>
                {nameOf(mb)} <CatDot />
              </th>
              {cols.map((ma) => {
                const c = p.cells.get(cellKey(ma, mb));
                if (!c) return <td key={ma.key} />; // on the same day, the upper triangle would repeat the same pairs
                const title = cellTitle(c, lag);
                const unsure = c.ok && c.conf === 'chance';
                return (
                  <td key={ma.key}>
                    <button
                      type="button"
                      className={'corrcell' + (c.ok ? '' : ' thin') + (unsure ? ' unsure' : '')}
                      title={title}
                      aria-label={title}
                      style={c.ok && c.r !== null ? { background: corrFill(c.r, unsure) } : undefined}
                      aria-pressed={c === p.sel}
                      onClick={() => p.pick(c, false)}
                    >
                      {c.ok && c.r !== null ? (
                        <>
                          <span className="r">{fmtR(c.r)}</span>
                          <span className="w">{strength(c.r) === 'no' ? t('corr.none') : strengthText(c.r)}</span>
                        </>
                      ) : (
                        '·'
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="corrlegend">
        <span>{t('corr.legendOpposite')}</span>
        <i className="corrscale" />
        <span>{t('corr.legendTogether')}</span>
        <span className="sep">{t('corr.legendFaded')}</span>
        <span className="sep">{t('corr.legendThin', { n: MIN_PAIR_DAYS })}</span>
        {lag ? <span className="sep">{t('corr.legendLag')}</span> : null}
      </div>
    </>
  );
}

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
function PairDetail({ cell, days, lag }: { cell: Cell | null; days: string[]; lag: number }) {
  if (!cell) {
    return <p className="muted">{t('corr.needDays', { n: MIN_PAIR_DAYS, all: t('presets.all') })}</p>;
  }
  const f = pairFacts(cell.a, cell.b, days, lag);
  const { a, b, xs, n, r } = f;
  return (
    <>
      {n < MIN_PAIR_DAYS || r === null ? (
        <>
          <h3 data-user-text>{a.label + ' × ' + b.label}</h3>
          <p>
            {n < MIN_PAIR_DAYS
              ? t('corr.onlyDays', { days: plural(n, 'day'), n: MIN_PAIR_DAYS })
              : t('corr.sameEvery', { name: (n >= MIN_PAIR_DAYS && new Set(xs).size === 1 ? a : b).label })}
          </p>
        </>
      ) : (
        <Measured f={f} r={r} />
      )}
      {n > 0 && <PairChart f={f} />}
      {n > 0 && !(a.type === 'bool' && b.type === 'bool') && <p className="hint">{t('corr.dotHint')}</p>}
      {n >= MIN_PAIR_DAYS && r !== null && (
        <>
          <h4>{t('corr.couldMean')}</h4>
          <ul className="notes plain">
            {meaningsOf(f, confidenceOf(r, n)).map((x, k) => (
              <li key={k} className={x.check ? 'check' : undefined}>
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
        <h3 data-user-text>{f.a.label + ' × ' + f.b.label}</h3>
        <span className="pill s-neutral">{signedStrength(r)}</span>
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
  if (a.type === 'bool' && b.type === 'bool') {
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
              <th scope="col">{nameOf(b) + ' ✓'}</th>
              <th scope="col">{t('corr.withoutName', { name: nameOf(b) })}</th>
              <th scope="col">{t('corr.shareWith', { name: nameOf(b) })}</th>
            </tr>
          </thead>
          <tbody>
            {row(nameOf(a) + ' ✓', withA!)}
            {row(t('corr.withoutName', { name: nameOf(a) }), withoutA!)}
          </tbody>
        </table>
      </div>
    );
  }
  if (a.type === 'bool') {
    return (
      <>
        <p className="muted">{groupSentence(a, b, xs, ys)}</p>
        <Strip g={a} v={b} gs={xs} vs={ys} color={f.color} />
      </>
    );
  }
  return <Scatter a={a} b={b} xs={xs} ys={ys} r={f.r} color={f.color} />;
}
