// The findings worth reading first, split by direction, each a button that explains its pair.
import { t } from '../i18n';
import { plural } from '../util';
import { cellKey, findingsOf, pairFacts, type Cell, type Columns, type Pick, type RealCell } from './pairs';
import { confText, findingTitle, fmtR, headline, strengthText } from './words';

/** The findings, split by direction, with how many pairs were compared. */
export function FindingList(p: {
  findings: NonNullable<ReturnType<typeof findingsOf>>;
  cols: Columns;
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
          <Finding key={cellKey(c.a, c.b)} c={c} cols={p.cols} lag={p.lag} pressed={c === p.sel} pick={p.pick} />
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

function Finding(p: { c: RealCell; cols: Columns; lag: number; pressed: boolean; pick: Pick }) {
  const { c } = p;
  return (
    <button type="button" className="finding" aria-pressed={p.pressed} onClick={() => p.pick(c, true)}>
      <span className="ftitle" data-user-text>
        {findingTitle(c, p.lag)}
        <span className="pill s-neutral">{strengthText(c.r)}</span>
        <span className={'pill conf-' + c.conf}>{confText(c.conf)}</span>
        {c.a.cat.key === c.b.cat.key ? <span className="pill s-empty">{t('corr.sameCategory')}</span> : null}
      </span>
      <span className="ftext">{headline(pairFacts(c.a, c.b, p.cols, p.lag))}</span>
      <span className="fmeta">{'r = ' + fmtR(c.r) + ' · ' + plural(c.n, 'day')}</span>
    </button>
  );
}
