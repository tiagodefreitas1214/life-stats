// A month in numbers, under its events: three metrics with their change from the month before, as one button that opens all
// of them, by category, next to the days they are compared with (month.ts). Each month is worked out as it comes near.
import { useId, useState } from 'react';
import { CardBoundary } from '../components/CardBoundary';
import { CatDot } from '../components/CatDot';
import { useNear } from '../components/useNear';
import { ArchivedMark } from '../components/ArchivedMark';
import { catVars, dataStartDay, groupedDefs, metricVars, shortName, today } from '../data';
import { t } from '../i18n';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';
import type { MetricDef } from '../metrics/defs';
import type { Day } from '../model/types';
import { shownOf, statOf } from '../stats';
import { addDays, monthOf, monthShort, numText } from '../util';
import { anyLogged, daysTitle, inView, monthDays, type InView, type MonthDays } from './month';

export function MonthNumbers({ month }: { month: string }) {
  const [place, near] = useNear<HTMLDivElement>();
  return (
    <div className="ev-numbers" data-moves={'numbers-' + month} ref={place}>
      {near ? <Numbers month={month} /> : null}
    </div>
  );
}

function Numbers({ month }: { month: string }) {
  const [open, setOpen] = useState(false);
  const table = useId();
  const at = monthDays(month, today(), dataStartDay());
  const shown = at && anyLogged(at.days) ? inView(at) : [];
  if (!at || !shown.length) return <p className="ev-strip">{t('timeline.nothingThisMonth')}</p>;
  return (
    <>
      <button
        type="button"
        className="ev-strip"
        aria-expanded={open}
        aria-controls={open ? table : undefined}
        title={t('timeline.inNumbers')}
        onClick={() => setOpen(!open)}
      >
        <span className="vh">{t('timeline.inNumbers')}: </span>
        {shown.map((one) => (
          <Figure key={one.def.metric.id} {...one} />
        ))}
        <UiIcon name="chevron-down" />
      </button>
      {open ? (
        <div className="surface scroll" id={table}>
          <CardBoundary name="month-numbers">
            <AllNumbers month={month} at={at} />
          </CardBoundary>
        </div>
      ) : null}
    </>
  );
}

/** One metric's figure and its change. The arrow stays neutral: up isn't good for every metric. */
function Figure({ def, main, change }: InView) {
  return (
    <span className="ev-figure">
      <span data-user-text>{shortName(def)}</span>{' '}
      <span>
        <b>{main}</b>{' '}
        {change ? (
          <span className="ev-change">
            {change.icon ? <UiIcon name={change.icon} lead /> : null}
            {change.text}
            <span className="vh">{change.against}</span>
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** Every metric, by category, with its figure on the month's days and on the ones before. */
function AllNumbers({ month, at }: { month: string; at: MonthDays }) {
  const before = at.before ? daysTitle(at.before) : monthShort(monthOf(addDays(month + '-01', -1)));
  return (
    <table className="months monthsum">
      <thead>
        <tr>
          <th />
          <th scope="col">{daysTitle(at.days)}</th>
          <th scope="col">{before}</th>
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
              <Cell def={def} days={at.days} />
              <Cell def={def} days={at.before} />
            </tr>
          )),
        ])}
      </tbody>
    </table>
  );
}

/** One metric over some days, as Stats counts it: its main figure, and for a total the daily average under it. */
function Cell({ def, days }: { def: MetricDef; days: readonly [Day, Day] | null }) {
  const shown = days ? shownOf(def, days[1]) : null;
  const s = shown && days ? statOf(shown, ...days) : null;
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
