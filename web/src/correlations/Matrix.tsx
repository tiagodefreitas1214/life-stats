// The All pairs grid: every pair as a square, coloured by direction and strength, with a legend.
import { CatDot } from '../components/CatDot';
import { catOf, catVars, nameOf } from '../data';
import { t } from '../i18n';
import type { Metric } from '../types';
import { MIN_PAIR_DAYS, strength } from './maths';
import { catSpans, cellKey, corrFill, type Cell, type Pick } from './pairs';
import { cellTitle, fmtR, strengthText } from './words';

/** Every pair as a square: columns are one day, rows the same day or the day after. */
export function PairMatrix(p: { ms: Metric[]; cells: Map<string, Cell>; lag: number; sel: Cell | null; pick: Pick }) {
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
