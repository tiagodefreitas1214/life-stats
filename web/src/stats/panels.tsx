// The Stats panels under the cards: Months at a glance, By weekday, Everything logged in this range, and the export
// links. (How the metrics move together is in correlations/.)
import { memo } from 'react';
import { CatDot } from '../components/CatDot';
import { StatusSign } from '../components/StatusMark';
import { catVars, groupedDefs, loggedDay, shortName } from '../data';
import { t, type Language } from '../i18n';
import { goDay } from '../log/session';
import type { MetricDef } from '../metrics/defs';
import { showView } from '../nav';
import { bucketsOf, dayValues, shownOf, startIn, unitShort, type Shown } from '../stats';
import { WEEKDAYS, listDays, longDate, monthShort, shortDate, weekdayAbbr, weekdayShort } from '../util';
import { loggedCell, monthCell } from './tables';
import { weekdays } from './weekdays';
import { ArchivedMark } from '../components/ArchivedMark';

/** Each metric month by month; a click opens that month of that metric in the chart. */
export function MonthsPanel(p: {
  from: string;
  to: string;
  onMonth: (def: MetricDef, from: string, to: string) => void;
}) {
  const months = bucketsOf(p.from, p.to, 'month');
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
        {months.length < 2 ? (
          <p className="muted">{t('months.needTwo')}</p>
        ) : (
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
                                onClick={() => p.onMonth(s.def, b.days[0]!, b.days[b.days.length - 1]!)}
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
        )}
      </div>
    </div>
  );
}

/** Each metric's average on each day of the week, and the weekdays that stand out. */
export function WeekdaysPanel(p: { from: string; to: string; onChart: (def: MetricDef) => void }) {
  const w = weekdays(p.from, p.to);
  return (
    <div className="panel">
      <div className="panelhead">
        <h2>{t('weekdays.heading')}</h2>
        <span className="hint">{t('weekdays.hint')}</span>
      </div>
      <div id="weekday-notes" className="stack tight">
        {w && w.notes.length > 0 && (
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
        {w && <p className="hint">{w.hint}</p>}
      </div>
      <div className="scroll" id="weekdays">
        {!w ? (
          <p className="muted">{t('weekdays.nothing')}</p>
        ) : (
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
                                    'color-mix(in oklab, var(--cat) ' +
                                    Math.round(6 + 38 * c.shade) +
                                    '%, var(--card))',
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
        )}
      </div>
    </div>
  );
}

/**
 * Every day logged in the range, newest first; a click opens the day in the Log. It reads every metric on every
 * logged day (40,000 cells in five years), so it is drawn again only when what it shows can change: the range, the
 * store (`version`: the log, the definitions, a skip, the week start) or the language. A new grouping or charted
 * metric leaves it as it is.
 */
export const LoggedPanel = memo(function LoggedPanel({
  from,
  to,
}: {
  from: string;
  to: string;
  version: number;
  language: Language;
}) {
  const days = listDays(from, to)
    .reverse()
    .filter((d) => loggedDay(d) !== undefined);
  // Each column as measured at the range's end; the cells show each day as it was logged.
  const groups = groupedDefs()
    .map((g) => ({ cat: g.cat, metrics: g.metrics.map((def) => shownOf(def, to)).filter((s): s is Shown => !!s) }))
    .filter((g) => g.metrics.length);
  const ms = groups.flatMap((g) => g.metrics);
  return (
    <div className="panel">
      <div className="panelhead">
        <h2>{t('logged.heading')}</h2>
        <span className="hint">{t('logged.hint')}</span>
      </div>
      <div className="scroll">
        <table className="log" id="log">
          <thead>
            <tr className="catrow">
              <th className="daycol" />
              {groups.map((g) => (
                <th
                  key={g.cat.key}
                  scope="colgroup"
                  colSpan={g.metrics.length}
                  style={catVars(g.cat)}
                  data-user-text={g.cat.own || undefined}
                >
                  <CatDot />
                  {g.cat.label}
                </th>
              ))}
            </tr>
            <tr>
              <th className="daycol">{t('logged.day')}</th>
              {ms.map((s) => (
                <th key={s.key}>
                  <span data-user-text>{shortName(s.def)}</span>
                  <ArchivedMark def={s.def} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!days.length && (
              <tr>
                <td colSpan={ms.length + 1} className="none">
                  {t('logged.nothing')}
                </td>
              </tr>
            )}
            {days.map((d) => (
              <tr
                key={d}
                className="row"
                title={t('logged.edit', { date: longDate(d) })}
                onClick={() => {
                  void showView('today');
                  void goDay(d);
                }}
              >
                <td className="daycol">{weekdayShort(d) + ' ' + shortDate(d)}</td>
                {ms.map((s) => {
                  const c = loggedCell(s, d);
                  return (
                    <td key={s.key} className={c.cls} data-user-text={c.name}>
                      {c.text}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});
