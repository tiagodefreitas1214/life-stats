// A month's numbers next to the month before, per metric (the same numbers as Stats), under "The month in numbers".
import { CatDot } from '../components/CatDot';
import { CONFIG, catVars, entries, groupedMetrics, today, valueOf } from '../data';
import { computeStat } from '../stats';
import type { Metric } from '../types';
import { fmt, listDays, monthShort } from '../util';
import { monthBefore, monthSpan } from './events';

export function MonthNumbers({ month }: { month: string }) {
  const t = today();
  const [from, to] = monthSpan(month, CONFIG?.startDate, t);
  if (!listDays(from, to).some((d) => entries[d])) return <p className="muted">Nothing logged this month.</p>;
  const prev = monthBefore(month);
  const [pf, pt] = monthSpan(prev, CONFIG?.startDate, t);
  return (
    <div className="scroll">
      <table className="months monthsum">
        <thead>
          <tr>
            <th />
            <th scope="col">{monthShort(month)}</th>
            <th scope="col">{monthShort(prev)}</th>
          </tr>
        </thead>
        <tbody>
          {groupedMetrics().flatMap((g) => [
            <tr key={'cat-' + g.cat.key} className="catrow" style={catVars(g.cat)}>
              <th colSpan={3} scope="colgroup" data-user-text>
                <CatDot />
                {g.cat.label}
              </th>
            </tr>,
            ...g.metrics.map((m) => (
              <tr key={m.key}>
                <th scope="row" data-user-text>
                  {m.label}
                </th>
                <Cell m={m} from={from} to={to} />
                <Cell m={m} from={pf} to={pt} />
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}

/** One metric over one month: its main figure, and for a sum the daily average under it. */
function Cell({ m, from, to }: { m: Metric; from: string; to: string }) {
  const s = computeStat(m, from, to, valueOf);
  if (!s.logged) return <td className="none">—</td>;
  return (
    <td>
      {s.main}
      {m.stat === 'sum' ? (
        <span className="unit">{fmt((s.value ?? 0) / s.logged) + (m.unit ? ' ' + m.unit : '') + ' per day'}</span>
      ) : null}
    </td>
  );
}
