// The Stats panels under the cards: Months at a glance and By weekday. (How the metrics move together is in
// correlations/.)
import { CatDot } from '../components/CatDot';
import { StatusSign } from '../components/StatusMark';
import { catVars, groupedDefs } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { bucketsOf, dayValues, shownOf, startIn, unitShort } from '../stats';
import { WEEKDAYS, monthShort, weekdayAbbr } from '../util';
import { monthCell } from './tables';
import { MIN_WEEKS, weekdays } from './weekdays';
import { ArchivedMark } from '../components/ArchivedMark';
import { NeedsMore } from './NeedsMore';

/** Each metric month by month; a click opens that month of that metric in the chart. */
export function MonthsPanel(p: { from: string; to: string; onMonth: (def: MetricDef, day: string) => void }) {
  const months = bucketsOf(p.from, p.to, 'month');
  if (months.length < 2) return <NeedsMore>{t('months.needTwo', { part: t('months.heading') })}</NeedsMore>;
  // Each metric as measured at the range's end, its values read once for every month.
  const rowOf = (def: MetricDef) => {
    const s = shownOf(def, p.to);
    if (!s) return null;
    const start = startIn(def, p.from, p.to);
    return { s, dv: start ? dayValues(s, start, p.to) : null };
  };
  return (
    <div className="panel">
      <div className="panelhead">
        <h2>{t('months.heading')}</h2>
        <span className="hint">{t('months.hint')}</span>
      </div>
      <div className="scroll" id="months">
        <table className="months">
          <thead>
            <tr>
              <th />
              {months.map((b) => (
                <th key={b.key} scope="col">
                  {monthShort(b.key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groupedDefs().flatMap((g) => [
              <tr key={g.cat.key} className="catrow" style={catVars(g.cat)}>
                <th colSpan={months.length + 1} scope="colgroup" data-user-text={g.cat.own || undefined}>
                  <CatDot />
                  {g.cat.label}
                </th>
              </tr>,
              ...g.metrics
                .map(rowOf)
                .filter((row) => row !== null)
                .map(({ s, dv }) => (
                  <tr key={g.cat.key + '|' + s.key}>
                    <th scope="row">
                      <span data-user-text>{s.short}</span>
                      <span className="unit" data-user-text>
                        {unitShort(s)}
                      </span>
                      <ArchivedMark def={s.def} />
                    </th>
                    {months.map((b) => {
                      const c = monthCell(s, b, dv);
                      return (
                        <td key={b.key}>
                          {c.kind === 'notyet' ? (
                            <span className="mcell notyet" title={c.title}>
                              —
                            </span>
                          ) : (
                            <button
                              type="button"
                              className={'mcell s-' + c.status}
                              title={c.title}
                              aria-label={c.title}
                              onClick={() => p.onMonth(s.def, b.days[0]!)}
                            >
                              {c.status === 'empty' ? null : <StatusSign status={c.status} />}
                              {c.text}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )),
            ])}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Each metric's average on each day of the week, and the weekdays that stand out. */
export function WeekdaysPanel(p: { from: string; to: string; onChart: (def: MetricDef) => void }) {
  const w = weekdays(p.from, p.to);
  const missing = MIN_WEEKS - (w?.weeks ?? 0);
  if (!w || missing > 0)
    return <NeedsMore>{t('weekdays.needMore', { part: t('weekdays.heading'), count: missing })}</NeedsMore>;
  return (
    <div className="panel">
      <div className="panelhead">
        <h2>{t('weekdays.heading')}</h2>
        <span className="hint">{t('weekdays.hint')}</span>
      </div>
      <div id="weekday-notes" className="stack tight">
        {w.notes.length > 0 && (
          <ul className="notes">
            {w.notes.map((n) => (
              <li key={n.s.key} style={catVars(n.cat)}>
                <CatDot />
                <span>
                  <b data-user-text>{n.s.name}</b>
                  {' ' + n.text}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="hint">{w.hint}</p>
      </div>
      <div className="scroll" id="weekdays">
        <table className="months weekdays">
          <thead>
            <tr>
              <th />
              {WEEKDAYS.map((i) => (
                <th key={i} scope="col" className={i > 4 ? 'wkend' : undefined}>
                  {weekdayAbbr(i)}
                </th>
              ))}
            </tr>
          </thead>
          {w.groups.map((g) => (
            <tbody key={g.cat.key} style={catVars(g.cat)}>
              <tr className="catrow">
                <th colSpan={8} scope="colgroup" data-user-text={g.cat.own || undefined}>
                  <CatDot />
                  {g.cat.label}
                </th>
              </tr>
              {g.rows.map((r) => (
                <tr key={r.s.key}>
                  <th scope="row">
                    <button
                      type="button"
                      className="linkbtn plain"
                      title={t('stats.showInChart', { name: r.s.name })}
                      onClick={() => p.onChart(r.s.def)}
                      data-user-text
                    >
                      {r.s.short}
                    </button>
                    <ArchivedMark def={r.s.def} />
                  </th>
                  {WEEKDAYS.map((i) => [i, r.cells[i]!] as const)
                    // A tint of 6% to 44% of the metric's colour under its number: e2e/colors.spec.ts checks
                    // the number's contrast on the strongest, in every look.
                    .map(([i, c]) => (
                      <td
                        key={i}
                        className={'wdcell' + (c.v === null ? ' none' : '')}
                        title={c.title}
                        style={
                          c.v === null
                            ? undefined
                            : {
                                background:
                                  'color-mix(in oklab, var(--cat) ' + Math.round(6 + 38 * c.shade) + '%, var(--card))',
                              }
                        }
                      >
                        {c.text}
                      </td>
                    ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}
