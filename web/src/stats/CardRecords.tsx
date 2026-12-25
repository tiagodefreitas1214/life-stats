// The back of a card: a metric's records over all time, or the days fully logged. Small, it has the first few; "All 9"
// widens the card with every one of them and, once there are two years, a choice of one; "Chart it" sends the metric to
// the main chart.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Summary } from '../components/Summary';
import { dataStartDay, everLogged, today } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { firstDay, versionOn, type MetricDef } from '../metrics/defs';
import { Button } from '../parts/Button';
import { Choice } from '../parts/choices';
import {
  backRows,
  loggingRows,
  metricRows,
  rangeOf,
  spanText,
  weekNeeds,
  yearsLogged,
  type RecordRow,
} from '../records/rows';
import { named } from '../shell/notice';

interface SideProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The most records the card has while it is small… */
  room: number;
  /** …and how tall it was before it turned: it has fewer, down to one, where long words would make it taller. */
  tall: number;
}

export function MetricRecords({ def, onChart, ...side }: SideProps & { def: MetricDef; onChart: () => void }) {
  const [chosen, setChosen] = useState('all');
  const years = side.open ? yearsLogged().reverse() : [];
  // One year is only a choice on the open card; small again, it is all time.
  const scope = years.includes(chosen) ? chosen : 'all';
  const rows = metricRows(def, rangeOf(scope, dataStartDay(), today()));
  const first = firstDay(def);
  const needs = side.open && scope === 'all' ? weekNeeds(def) : null;
  const choice =
    years.length > 1 ? (
      <Choice
        label={t('records.period')}
        value={scope}
        options={['all', ...years].map((y) => ({ value: y, text: y === 'all' ? t('records.allTime') : y }))}
        onChange={setChosen}
      />
    ) : null;
  return (
    <Side
      {...side}
      title={named('records.of', def.metric.name).map((p, i) => (
        <span key={i} data-user-text={p.user}>
          {p.text}
        </span>
      ))}
      rows={rows}
      empty={scope === 'all' ? firstNeeds(def) : t('records.nothingIn', { year: scope })}
      choice={choice}
      notes={
        <>
          {needs === null ? null : <p>{t('records.weekNeeds', { count: needs })}</p>}
          {first && scope === 'all' ? <p>{t('records.sinceDay', { span: spanText(first, first) })}</p> : null}
          <details className="tableview">
            <Summary>{t('records.how')}</Summary>
            <p>{t('records.note')}</p>
          </details>
        </>
      }
      onChart={onChart}
    />
  );
}

/** What the first record still needs: always one day, logged at all or, for a yes or no with only a no, done. */
const firstNeeds = (def: MetricDef): string =>
  t(everLogged(def.metric.id) && versionOn(def, today()) ? 'records.needsDone' : 'records.needsDay', { count: 1 });

export function LoggingRecords(side: SideProps) {
  return (
    <Side
      {...side}
      title={t('records.ofLogging')}
      rows={loggingRows(dataStartDay(), today())}
      empty={t('records.needsFull', { count: 1 })}
      hint={t('records.loggingHint')}
    />
  );
}

interface Props extends SideProps {
  title: ReactNode;
  rows: readonly RecordRow[];
  /** In place of the records while there is none. */
  empty: string;
  choice?: ReactNode;
  /** Under the list, small or open. */
  hint?: string;
  /** Under the list of the open card. */
  notes?: ReactNode;
  onChart?: () => void;
}

function Side({ title, rows, empty, choice, hint, notes, onChart, open, setOpen, room, tall }: Props) {
  const [fits, setFits] = useState(room);
  const end = useRef<HTMLDivElement>(null);
  const shown = open ? rows : backRows(rows, Math.min(room, fits));
  useLayoutEffect(() => {
    const side = end.current?.parentElement;
    if (!open && tall && shown.length > 1 && side && side.offsetHeight > tall + 1) setFits(shown.length - 1);
  }, [open, tall, shown.length]);
  const more = rows.length > shown.length;
  return (
    <>
      <h3 className="sc-title">
        <UiIcon name="medal" />
        <span>{title}</span>
      </h3>
      {choice}
      {shown.length ? (
        <dl className="sc-records">
          {shown.map((r, i) => (
            <div key={i}>
              <dt>{r.label}</dt>
              <dd>
                <b>{r.value}</b>
                {r.when ? <span data-user-text={r.named}>{r.when}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="sc-none">{empty}</p>
      )}
      {hint || (open && notes) ? (
        <div className="sc-notes">
          {hint ? <p>{hint}</p> : null}
          {open ? notes : null}
        </div>
      ) : null}
      <div ref={end} className="sc-actions">
        {/* With no more records than fit, there is still what the notes and the years say. */}
        {open || more || (rows.length && notes) ? (
          <Button aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t('records.less') : more ? t('records.all', { count: rows.length }) : t('records.more')}
          </Button>
        ) : null}
        {onChart ? <Button onClick={onChart}>{t('records.chartIt')}</Button> : null}
      </div>
    </>
  );
}
