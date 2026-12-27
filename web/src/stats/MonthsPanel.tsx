// Months at a glance (docs/specs/design.md): one calendar year, a cell for each month of each metric, whatever range is
// picked above. months.ts says what is in each cell. A row is worked out and drawn when it is about to be seen: with
// 200 metrics a year is 2,400 cells. Its label under the mouse, or on a cell reached with the keyboard, is the same as
// on the cards; a screen reader has all of it in the cell's own name.
import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { wavePath, WAVE } from '../charts/wave';
import { LabelBeside } from '../charts/CardLabel';
import { ArchivedMark } from '../components/ArchivedMark';
import { StatusSign } from '../components/StatusMark';
import { useNear } from '../components/useNear';
import { usePhone } from '../components/useWide';
import { metricVars } from '../data';
import { t } from '../i18n';
import { goalOn, type MetricDef } from '../metrics/defs';
import { isLimit } from '../metrics/ring';
import type { Day } from '../model/types';
import { IconButton } from '../parts/Button';
import { statusWord, type Status } from '../stats';
import { capital, fmtDate } from '../util';
import {
  metricsIn,
  monthLabel,
  monthRow,
  monthsOf,
  MONTHS,
  secondMonth,
  yearsShown,
  type MonthCell,
  type MonthHead,
  type MonthRow,
} from './months';
import { NeedsMore } from './NeedsMore';

interface Props {
  /** The store's version and the day it is drawn on: nothing else changes what is in it. */
  version: number;
  today: Day;
  onMonth: (def: MetricDef, day: Day) => void;
}

/** What the mouse or the keyboard is on. */
interface Here {
  el: HTMLElement;
  cell: MonthCell;
}

export const MonthsPanel = memo(function MonthsPanel({ version, today, onMonth }: Props) {
  const [picked, setPicked] = useState<number | null>(null);
  const [here, setHere] = useState<Here | null>(null);
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const years = yearsShown();
  const year = Math.max(years.first, Math.min(years.last, picked ?? years.last));
  const { months, goals, others } = useMemo(
    () => ({ at: [version, today], months: monthsOf(year), ...metricsIn(year) }),
    [version, today, year],
  );
  const waits = secondMonth();

  // On a phone the year is wider than its box: it opens on the month still running, and any other year on its start.
  useLayoutEffect(() => {
    const box = scroll.current;
    if (!box) return;
    const running = box.querySelector<HTMLElement>('[data-state="running"]');
    box.scrollLeft = running ? running.offsetLeft + running.offsetWidth - box.clientWidth : 0;
  }, [year, waits]);

  if (waits)
    return (
      <NeedsMore>
        {t('months.needSecond', {
          part: t('months.heading'),
          date: fmtDate(waits, { day: 'numeric', month: 'long' }),
        })}
      </NeedsMore>
    );

  const go = (by: number) => {
    setHere(null);
    setPicked(year + by);
  };
  const rows = (list: readonly MetricDef[]) =>
    list.map((def) => (
      <Row key={def.metric.id} def={def} year={year} months={months} onMonth={onMonth} onHere={setHere} />
    ));
  return (
    <div className="panel months-panel" ref={setPanel}>
      <div className="panelhead months-head">
        <div>
          <div className="months-title">
            <h2>
              {t('months.heading')} · {year}
            </h2>
            {years.first < years.last ? (
              <>
                <IconButton
                  icon="chevron-left"
                  label={t('months.before')}
                  disabled={year <= years.first}
                  onClick={() => go(-1)}
                />
                <IconButton
                  icon="chevron-right"
                  label={t('months.after')}
                  disabled={year >= years.last}
                  onClick={() => go(1)}
                />
              </>
            ) : null}
          </div>
          <p className="hint">{t('months.hint')}</p>
        </div>
        {others.length ? <WaterKey of={others[0]!} /> : null}
      </div>
      <div className="scroll" id="months" ref={scroll} onScroll={() => setHere(null)}>
        <table className="months-year">
          <thead>
            <tr>
              <th />
              {months.map((m) => (
                <th key={m.key} scope="col" data-state={m.state}>
                  {capital(fmtDate(m.first, { month: 'short' }))}
                  {m.state === 'running' ? <small>{t('months.soFar')}</small> : null}
                  {m.incomplete ? <small className="is-empty">{t('months.empty', { count: m.empty })}</small> : null}
                </th>
              ))}
            </tr>
          </thead>
          {goals.length ? (
            <tbody className="is-goals">
              <GroupHead>{t('months.goals')}</GroupHead>
              {rows(goals)}
            </tbody>
          ) : null}
          {others.length ? (
            <tbody className="is-others">
              <GroupHead>{t('months.others')}</GroupHead>
              {rows(others)}
            </tbody>
          ) : null}
        </table>
      </div>
      <Legend goals={goals} end={months.at(-1)!.last} incomplete={months.some((m) => m.incomplete)} />
      {others.length ? <p className="hint">{t('months.foot')}</p> : null}
      {here && panel ? <LabelBeside within={panel} marks={() => [here.el]} words={monthLabel(here.cell)} /> : null}
    </div>
  );
});

/** With one group there is nothing to tell apart, but its name still says why its cells look as they do. */
const GroupHead = ({ children }: { children: string }) => (
  <tr className="months-group">
    <th scope="rowgroup" colSpan={13}>
      <span>{children}</span>
    </th>
  </tr>
);

/** What a cell writes: "6 of 13", and on a phone "6/13". */
const writtenIn = ({ text, short }: MonthCell, phone: boolean) => (phone && short) || text;

/** How many characters the longest number of a row has: how much room it takes beside its sign (style.css). */
const lettersOf = ({ cells }: MonthRow, phone: boolean) =>
  Math.max(0, ...cells.map((c) => (c ? writtenIn(c, phone).length : 0)));

const sizeOf = (letters: number) => (letters > 5 ? 'long' : letters > 3 ? 'some' : undefined);

interface RowProps {
  def: MetricDef;
  year: number;
  months: readonly MonthHead[];
  onMonth: Props['onMonth'];
  onHere: (here: Here | null) => void;
}

const Row = memo(function Row({ def, year, months, onMonth, onHere }: RowProps) {
  const [ref, near] = useNear<HTMLTableRowElement>();
  const row = useMemo(() => (near ? monthRow(def, year, months) : null), [near, def, year, months]);
  const phone = usePhone();
  const letters = row ? lettersOf(row, phone) : 0;
  return (
    <tr ref={ref} style={{ ...metricVars(def), '--letters': letters } as CSSProperties} data-letters={sizeOf(letters)}>
      <th scope="row">
        <span className="months-name" data-user-text>
          {def.metric.name}
        </span>
        <span className="unit">{row?.unit ?? ''}</span>
        <ArchivedMark def={def} />
      </th>
      {row ? (
        row.cells.map((cell, i) => (
          <td key={months[i]!.key}>
            {cell ? (
              <Cell cell={cell} phone={phone} onOpen={() => onMonth(def, cell.month.first)} onHere={onHere} />
            ) : (
              <span className="mcell is-none" />
            )}
          </td>
        ))
      ) : (
        <td colSpan={12}>
          <span className="mcell is-none" />
        </td>
      )}
    </tr>
  );
});

function Cell(p: { cell: MonthCell; phone: boolean; onOpen: () => void; onHere: RowProps['onHere'] }) {
  const { cell, phone, onOpen, onHere } = p;
  const { month, status, side, water } = cell;
  const show = (e: { currentTarget: HTMLElement }) => onHere({ el: e.currentTarget, cell });
  return (
    <button
      type="button"
      className={'mcell ' + (water ? 'is-water' : 's-' + status)}
      data-incomplete={month.incomplete || undefined}
      aria-label={cell.says}
      onPointerEnter={(e) => (e.pointerType === 'touch' ? undefined : show(e))}
      onPointerLeave={() => onHere(null)}
      onFocus={(e) => (e.currentTarget.matches(':focus-visible') ? show(e) : undefined)}
      onBlur={() => onHere(null)}
      onClick={() => {
        onHere(null);
        onOpen();
      }}
    >
      {water ? <Water points={water} /> : <StatusSign status={status === 'empty' ? 'neutral' : status} side={side} />}
      <span className="mcell-n">{writtenIn(cell, phone) || '·'}</span>
    </button>
  );
}

/** As high as its days were, with their shape. */
function Water({ points }: { points: readonly number[] }) {
  const { line, area } = wavePath(points);
  return (
    <svg viewBox={`0 0 ${WAVE.width} ${WAVE.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path className="water" d={area} />
      <path className="water-top" d={line} />
    </svg>
  );
}

/** What the height of the water means, in three drawings, in the colour of the first metric that has it. */
function WaterKey({ of }: { of: MetricDef }) {
  const wave = (at: number) => [0, 1, 2, 3, 4, 5].map((i) => at + (at > 0.9 ? 0 : 0.025 * Math.sin(i * 1.7)));
  return (
    <div className="water-key" style={metricVars(of)} aria-hidden="true">
      {(
        [
          ['empty', 1, 0.1],
          ['half', 5, 0.5],
          ['full', 10, 1],
        ] as const
      ).map(([key, v, at]) => (
        <span key={key}>
          <span className="mcell is-water">
            <Water points={wave(at)} />
          </span>
          {t('months.key.' + key, { v })}
        </span>
      ))}
    </div>
  );
}

const STATES: readonly Status[] = ['good', 'ok', 'low', 'far', 'missed'];

interface LegendProps {
  /** The metrics with a goal, as it is at the end of the year. */
  goals: readonly MetricDef[];
  end: Day;
  incomplete: boolean;
}

/** Each sign with its words; a passed limit's only where there is a limit. */
function Legend({ goals, end, incomplete }: LegendProps) {
  if (!goals.length && !incomplete) return null;
  const limits = goals.some((def) => {
    const goal = goalOn(def, end);
    return goal !== null && isLimit(goal);
  });
  return (
    <ul className="months-legend">
      {goals.length
        ? STATES.map((s) => (
            <li key={s}>
              <span className={'mcell s-' + s}>
                <StatusSign status={s} side="below" />
              </span>
              {s === 'good' || s === 'ok' ? statusWord(s) : t('months.legend.' + s)}
            </li>
          ))
        : null}
      {limits ? (
        <li>
          <span className="mcell s-low">
            <StatusSign status="low" side="over" />
          </span>
          {t('months.legend.past')}
        </li>
      ) : null}
      {incomplete ? (
        <li>
          <span className="mcell s-neutral" data-incomplete />
          {t('months.legend.incomplete', { count: MONTHS.empty })}
        </li>
      ) : null}
    </ul>
  );
}
