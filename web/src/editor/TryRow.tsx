// The Log's own row for a metric not saved yet: it opens, moves and is pressed as there, and stores nothing. The creator
// has one, under the answer and again before saving.
import { useEffect, useRef } from 'react';
import { cardOf } from '../log/model';
import { logSource, rowLine } from '../log/line';
import { MetricRow } from '../log/MetricRow';
import { useTrial } from '../log/useTrial';
import type { MetricDef } from '../metrics/defs';
import { readDays, type MetricLog } from '../metrics/reading';
import type { Day } from '../model/types';
import { useLive } from '../motion';

interface TryRowProps {
  /** The metric as it would be saved. */
  def: MetricDef;
  today: Day;
  /** Its days as stored: none for a new one. */
  log?: MetricLog;
  /** Its colour as CSS, in place of the metric's: a category not saved yet. */
  color?: string;
  /** Whether it starts open, and what to call when that changes: drawn again for another answer, it stays as it was. */
  opened?: boolean;
  onOpened?: (open: boolean) => void;
}

const NO_LOG: MetricLog = new Map();

export function TryRow({ def, today, log = NO_LOG, color, opened = false, onOpened }: TryRowProps) {
  const card = cardOf(def, today, readDays(def, today, today, log, today)[0]);
  const trial = useTrial(card, opened);
  const open = !!trial?.open;
  const place = useRef<HTMLDivElement>(null);
  useLive(place);
  useEffect(() => onOpened?.(open), [open, onOpened]);
  if (!card || !trial) return null;
  const { answer, ...row } = trial;
  return (
    <div className="surface rows" ref={place}>
      <MetricRow card={card} {...row} line={rowLine(def, today, answer, logSource(log, today))} color={color} />
    </div>
  );
}
