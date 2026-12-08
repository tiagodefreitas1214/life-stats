// The Stats panels under the cards: Months at a glance, By weekday, the correlation panel (still drawn by
// corrview.js until plan step 3.6.7), Everything logged in this range, and the export links.
import { useEffect } from 'react';
import { CatDot } from '../components/CatDot';
import { bindCorr, renderCorrelations } from '../corrview.js';
import { catVars, entries, groupedMetrics, repository } from '../data';
import corrMarkup from '../legacy/corr.html?raw';
import { goDay } from '../log/session';
import { showView } from '../nav';
import { bucketsOf, unitShort } from '../stats';
import type { Metric } from '../types';
import { listDays, longDate, monthShort, shortDate, weekdayShort, WEEKDAYS } from '../util';
import { loggedCell, monthCell } from './tables';
import { weekdays } from './weekdays';

/** Each metric month by month; a click opens that month of that metric in the chart. */
export function MonthsPanel(p: { from: string; to: string; onMonth: (m: Metric, from: string, to: string) => void }) {
  const months = bucketsOf(p.from, p.to, 'month');
  return (
    <div className="panel">
      <div className="panelhead">
        <h2>Months at a glance</h2>
        <span className="hint">Click a month to open it in the chart</span>
      </div>
      <div className="scroll" id="months">
        {months.length < 2 ? (
          <p className="muted">
            Pick a range that covers two or more months (3 months, 6 months or All time) to compare months side by side.
          </p>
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
        <h2>By weekday</h2>
        <span className="hint">Each metric's average on each day of the week</span>
      </div>
      <div id="weekday-notes" className="stack tight">
        {w && w.notes.length > 0 && (
          <ul className="notes">
            {w.notes.map((n) => (
              <li key={n.m.key} style={catVars(n.cat)}>
                <CatDot />
                <span>
                  <b data-user-text>{n.m.label}</b>
                  {n.text}
                </span>
              </li>
            ))}
          </ul>
        )}
        {w && <p className="hint">{w.hint}</p>}
      </div>
      <div className="scroll" id="weekdays">
        {!w ? (
          <p className="muted">Nothing logged in this range yet.</p>
        ) : (
          <table className="months weekdays">
            <thead>
              <tr>
                <th />
                {WEEKDAYS.map((d, i) => (
                  <th key={d} scope="col" className={i > 4 ? 'wkend' : undefined}>
                    {d.slice(0, 3)}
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
                        title={'Show ' + r.m.label + ' in the chart'}
                        onClick={() => p.onChart(r.m)}
                        data-user-text
                      >
                        {r.m.short || r.m.label}
                      </button>
                    </th>
                    {r.cells.map((c, i) => (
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

/** How the metrics move together: drawn by corrview.js into its own markup, which React sets once and leaves. */
export function LegacyCorrPanel({ from, to, version }: { from: string; to: string; version: number }) {
  useEffect(() => bindCorr(), []);
  useEffect(() => {
    renderCorrelations(from, to);
  }, [from, to, version]);
  return <div className="panel" id="corr-panel" dangerouslySetInnerHTML={{ __html: corrMarkup }} />;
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
        <h2>Everything logged in this range</h2>
        <span className="hint">Click a day to edit it</span>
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
              <th className="daycol">Day</th>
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
                  Nothing logged in this range yet.
                </td>
              </tr>
            )}
            {days.map((d) => (
              <tr
                key={d}
                className="row"
                title={'Edit ' + longDate(d)}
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
  { kind: 'entries.csv', label: 'Daily entries (CSV)' },
  { kind: 'events.csv', label: 'Timeline events (CSV)' },
  { kind: 'data.json', label: 'Everything (JSON)' },
] as const;

/** Everything saved, not just this range, as files. */
export function ExportPanel() {
  return (
    <div className="panel">
      <div className="panelhead">
        <h2>Export your data</h2>
        <span className="hint">Everything you've saved, not just this range</span>
      </div>
      <div className="actions">
        {EXPORTS.map((x) => (
          <a key={x.kind} className="textbtn" data-export={x.kind} href={repository().exportUrl(x.kind)} download>
            {x.label}
          </a>
        ))}
      </div>
    </div>
  );
}
