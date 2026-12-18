// The Stats panels under the cards: Months at a glance, By weekday, Everything logged in this range, and the export
// links. (How the metrics move together is in correlations/.)
import { CatDot } from '../components/CatDot';
import { catVars, entries, groupedMetrics, repository } from '../data';
import { t } from '../i18n';
import { goDay } from '../log/session';
import { showView } from '../nav';
import { bucketsOf, unitShort } from '../stats';
import type { Metric } from '../types';
import { listDays, longDate, monthShort, shortDate, weekdayAbbr, weekdayShort } from '../util';
import { loggedCell, monthCell } from './tables';
import { weekdays } from './weekdays';

/** Each metric month by month; a click opens that month of that metric in the chart. */
export function MonthsPanel(p: { from: string; to: string; onMonth: (m: Metric, from: string, to: string) => void }) {
  const months = bucketsOf(p.from, p.to, 'month');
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
              {groupedMetrics().flatMap((g) => [
                <tr key={g.cat.key} className="catrow" style={catVars(g.cat)}>
                  <th colSpan={months.length + 1} scope="colgroup" data-user-text>
                    <CatDot />
                    {g.cat.label}
                  </th>
                </tr>,
                ...g.metrics.map((m) => (
                  <tr key={g.cat.key + '|' + m.key}>
                    <th scope="row" data-user-text>
                      {m.short || m.label}
                      <span className="unit">{unitShort(m)}</span>
                    </th>
                    {months.map((b) => {
                      const c = monthCell(m, b);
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
                              onClick={() => p.onMonth(m, b.days[0]!, b.days[b.days.length - 1]!)}
                            >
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
export function WeekdaysPanel(p: { from: string; to: string; onChart: (m: Metric) => void }) {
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
              <li key={n.m.key} style={catVars(n.cat)}>
                <CatDot />
                <span>
                  <b data-user-text>{n.m.label}</b>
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
                {w.order.map((i) => (
                  <th key={i} scope="col" className={i > 4 ? 'wkend' : undefined}>
                    {weekdayAbbr(i)}
                  </th>
                ))}
              </tr>
            </thead>
            {w.groups.map((g) => (
              <tbody key={g.cat.key} style={catVars(g.cat)}>
                <tr className="catrow">
                  <th colSpan={8} scope="colgroup" data-user-text>
                    <CatDot />
                    {g.cat.label}
                  </th>
                </tr>
                {g.rows.map((r) => (
                  <tr key={r.m.key}>
                    <th scope="row">
                      <button
                        type="button"
                        className="linkbtn plain"
                        title={t('stats.showInChart', { name: r.m.label })}
                        onClick={() => p.onChart(r.m)}
                        data-user-text
                      >
                        {r.m.short || r.m.label}
                      </button>
                    </th>
                    {w.order
                      .map((i) => [i, r.cells[i]!] as const)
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
                                    '%, var(--surface))',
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

/** Every day logged in the range, newest first; a click opens the day in the Log. */
export function LoggedPanel({ from, to }: { from: string; to: string }) {
  const days = listDays(from, to)
    .reverse()
    .filter((d) => entries[d]);
  const groups = groupedMetrics();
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
                <th key={g.cat.key} scope="colgroup" colSpan={g.metrics.length} style={catVars(g.cat)} data-user-text>
                  <CatDot />
                  {g.cat.label}
                </th>
              ))}
            </tr>
            <tr>
              <th className="daycol">{t('logged.day')}</th>
              {ms.map((m) => (
                <th key={m.key} data-user-text>
                  {m.short || m.label}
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
                {ms.map((m) => {
                  const c = loggedCell(m, d);
                  return (
                    <td key={m.key} className={c.cls}>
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
}

const EXPORTS = [
  { kind: 'entries.csv', label: 'export.entries' },
  { kind: 'events.csv', label: 'export.events' },
  { kind: 'data.json', label: 'export.all' },
] as const;

/** Everything saved, not just this range, as files. */
export function ExportPanel() {
  return (
    <div className="panel">
      <div className="panelhead">
        <h2>{t('export.heading')}</h2>
        <span className="hint">{t('export.hint')}</span>
      </div>
      <div className="actions">
        {EXPORTS.map((x) => (
          <a key={x.kind} className="textbtn" data-export={x.kind} href={repository().exportUrl(x.kind)} download>
            {t(x.label)}
          </a>
        ))}
      </div>
    </div>
  );
}
