// By weekday, the part of Stats under Months at a glance.
import { CatDot } from '../components/CatDot';
import { catVars } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { WEEKDAYS, weekdayAbbr } from '../util';
import { MIN_WEEKS, weekdays } from './weekdays';
import { ArchivedMark } from '../components/ArchivedMark';
import { NeedsMore } from './NeedsMore';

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
