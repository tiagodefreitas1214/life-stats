// The All pairs grid: every pair as a square, coloured by direction and strength, with a legend.
import { memo } from 'react';
import { CatDot } from '../components/CatDot';
import { catVars } from '../data';
import { t } from '../i18n';
import type { Shown } from '../stats';
import { MIN_PAIR_DAYS, strength } from './maths';
import { catSpans, cellKey, corrFill, inOrder, isPair, type Cell, type Pair, type Pick } from './pairs';
import { cellTitle, fmtR, strengthText } from './words';

/**
 * One square. Kept between drawings: picking a pair draws again only the two squares whose `pressed` changes, not
 * the hundreds of a long list of metrics (each writes its words). `pick` must stay the same function for that.
 */
const PairCell = memo(function PairCell({
  c,
  lag,
  pressed,
  pick,
  titleOf,
}: {
  c: Cell;
  lag: number;
  pressed: boolean;
  pick: Pick;
  titleOf: typeof cellTitle;
}) {
  const title = titleOf(c, lag);
  const unsure = c.ok && c.conf === 'chance';
  return (
    <td>
      <button
        type="button"
        className={'corrcell' + (c.ok ? '' : ' thin') + (unsure ? ' unsure' : '')}
        title={title}
        aria-label={title}
        style={c.ok && c.r !== null ? { background: corrFill(c.r, unsure) } : undefined}
        aria-pressed={pressed}
        onClick={() => pick(inOrder(c, lag, null))}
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
});

/** Every pair as a square: columns are one day, rows the same day or the day after. */
export function PairMatrix(p: {
  ms: Shown[];
  cells: Map<string, Cell>;
  lag: number;
  /** The pair explained. */
  on: Pair | null;
  pick: Pick;
  /** A square's words: `cellTitle`, unless a test counts the squares drawn. */
  titleOf?: typeof cellTitle;
}) {
  const { ms, lag } = p;
  const cols = lag ? ms : ms.slice(0, -1);
  const rows = lag ? ms : ms.slice(1);
  return (
    <>
      <table className="corr">
        <thead>
          <tr className="catrow">
            <th />
            {catSpans(cols).map((sp, k) => (
              <th
                key={k}
                scope="colgroup"
                colSpan={sp.n}
                style={catVars(sp.cat)}
                data-user-text={sp.cat.own || undefined}
              >
                <CatDot />
                {sp.cat.label}
              </th>
            ))}
          </tr>
          <tr>
            <th />
            {cols.map((m) => (
              <th key={m.key} scope="col" data-user-text>
                {m.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((mb) => (
            <tr key={mb.key}>
              <th scope="row" style={catVars(mb.cat)} data-user-text>
                {mb.short} <CatDot />
              </th>
              {cols.map((ma) => {
                const c = p.cells.get(cellKey(ma, mb));
                if (!c) return <td key={ma.key} />; // on the same day, the upper triangle would repeat the same pairs
                return (
                  <PairCell
                    key={ma.key}
                    c={c}
                    lag={lag}
                    pressed={isPair(c, p.on, lag)}
                    pick={p.pick}
                    titleOf={p.titleOf ?? cellTitle}
                  />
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
