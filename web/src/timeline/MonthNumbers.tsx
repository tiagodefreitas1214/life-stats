// A month's numbers next to the month before, per metric (the same numbers as Stats), under "The month in numbers".
import { CatDot } from '../components/CatDot';
import { catVars, dataStartDay, groupedDefs, loggedDay, metricVars, today } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { shownOf, statOf } from '../stats';
import { listDays, monthShort, numText } from '../util';
import { monthBefore, monthSpan } from './events';
import { ArchivedMark } from '../components/ArchivedMark';
import { Icon } from '../icons/Icon';

export function MonthNumbers({ month }: { month: string }) {
  const now = today();
  const start = dataStartDay();
  const [from, to] = monthSpan(month, start, now);
  if (!listDays(from, to).some((d) => loggedDay(d) !== undefined))
    return <p className="muted">{t('timeline.nothingThisMonth')}</p>;
  const prev = monthBefore(month);
  const [pf, pt] = monthSpan(prev, start, now);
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
          {groupedDefs().flatMap((g) => [
            <tr key={'cat-' + g.cat.key} className="catrow" style={catVars(g.cat)}>
              <th colSpan={3} scope="colgroup" data-user-text={g.cat.own || undefined}>
                <CatDot />
                {g.cat.label}
              </th>
            </tr>,
            ...g.metrics.map((def) => (
              <tr key={def.metric.id}>
                <th scope="row" style={metricVars(def)}>
                  <Icon name={def.metric.icon} />
                  <span data-user-text>{def.metric.name}</span>
                  <ArchivedMark def={def} />
                </th>
                <Cell def={def} from={from} to={to} />
                <Cell def={def} from={pf} to={pt} />
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}

/** One metric over one month, as Stats counts it: its main figure, and for a total the daily average under it. */
function Cell({ def, from, to }: { def: MetricDef; from: string; to: string }) {
  const shown = from <= to ? shownOf(def, to) : null;
  const s = shown ? statOf(shown, from, to) : null;
  if (!s || !s.counted) return <td className="none">—</td>;
  return (
    <td>
      {s.main}
      {s.shown.summary === 'total' ? (
        <span className="unit">
          {t('timeline.perDay', { v: numText(s.shown.version, (s.value ?? 0) / s.counted) })}
        </span>
      ) : null}
    </td>
  );
}
