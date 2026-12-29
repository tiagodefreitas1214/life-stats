// The links worth reading first (docs/specs/design/stats-patterns.md, "How your metrics move together"): of all the
// metrics or of one, split by direction, each a short sentence with how strong it is. A press explains it.
import { CatDot } from '../components/CatDot';
import { Named } from '../components/Named';
import { metricVars } from '../data';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import { capital } from '../util';
import { strength, type Strength } from './maths';
import { cellKey, isPair, type Finding, type Findings, type Pair, type Pick } from './pairs';
import { calledOf, doubtText, pairSentence, strengthText } from './words';

interface Props {
  findings: Findings;
  lag: number;
  /** The pair explained. */
  on: Pair | null;
  pick: Pick;
}

export function FindingList({ findings: f, lag, on, pick }: Props) {
  const group = (way: 'together' | 'opposite', list: Finding[]) => (
    <section className="lk-group" aria-labelledby={'corr-' + way}>
      <h3 id={'corr-' + way}>{t('corr.' + way)}</h3>
      <p className="hint">{t(list.length ? 'corr.' + way + 'Hint' : 'corr.noneClear')}</p>
      {list.length ? (
        <ul data-way={way}>
          {list.map((c) => (
            <li key={cellKey(c.a, c.b)}>
              <Link c={c} lag={lag} on={isPair(c, on, lag)} pick={pick} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
  return (
    <>
      {f.nothingClear ? <p className="muted">{t('corr.nothingClear')}</p> : null}
      {f.nothingClear && !f.together.length ? null : group('together', f.together)}
      {f.nothingClear && !f.opposite.length ? null : group('opposite', f.opposite)}
      <p className="hint">{f.hint}</p>
    </>
  );
}

function Link({ c, lag, on, pick }: { c: Finding; lag: number; on: boolean; pick: Pick }) {
  const { icon } = c.a.def.metric;
  const doubt = doubtText(c);
  return (
    <button
      type="button"
      className="item-row"
      aria-pressed={on}
      style={metricVars(c.a.def)}
      onClick={() => pick({ a: c.a, b: c.b })}
    >
      {icon ? <Icon name={icon} /> : <CatDot />}
      <span>
        <Named text={pairSentence(c, c.r, lag)} names={[calledOf(c.a), calledOf(c.b)]} />
        {doubt ? <span className="hint">{doubt}</span> : null}
      </span>
      <StrengthMarks r={c.r} />
    </button>
  );
}

const MARKS: Record<Strength, number> = { no: 0, weak: 1, moderate: 2, strong: 3, 'very strong': 4 };

/** Four small marks, as many full as the link is strong, and its word. */
export function StrengthMarks({ r }: { r: number }) {
  const s = strength(r);
  return (
    <span className="lk-strength">
      <span aria-hidden="true">
        {[1, 2, 3, 4].map((k) => (
          <i key={k} data-full={k <= MARKS[s] || undefined} />
        ))}
      </span>
      {s === 'no' ? t('corr.noLink') : capital(strengthText(r))}
    </span>
  );
}
