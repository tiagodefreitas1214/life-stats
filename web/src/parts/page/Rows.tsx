// A metric's row on the developers' page: the "extremes" profile, where names, units, words and numbers are at their
// longest, each row as the Log draws it from its own made-up days, opened and answered as there. Nothing is stored.
import { useState } from 'react';
import { COLORS, colorVar } from '../../colors';
import { eachDay } from '../../metrics/calendar';
import { readDays } from '../../metrics/reading';
import type { Day } from '../../model/types';
import type { Answer } from '../../repository/types';
import { extremes, type Extreme } from '../../testing/extremes';
import { logSource, rowLine } from '../../log/line';
import { MetricRow } from '../../log/MetricRow';
import { cardOf, shownOf } from '../../log/model';
import { quickValues } from '../../log/quick';

const [TODAY] = eachDay('2026-10-16', '2026-10-16') as [Day]; // a Friday

function ExtremeRow({ x, i, open, onOpen }: { x: Extreme; i: number; open: boolean; onOpen: (open: boolean) => void }) {
  const [answer, setAnswer] = useState<Answer | undefined>(undefined);
  const { def } = x.m;
  const src = logSource(x.log, TODAY);
  const card = cardOf(def, TODAY, readDays(def, TODAY, TODAY, x.log, TODAY)[0]);
  if (!card) return null;
  return (
    <MetricRow
      card={card}
      shown={shownOf(card, answer === undefined ? {} : { [def.metric.id]: answer })}
      touched={answer !== undefined}
      line={rowLine(def, TODAY, answer, src)}
      open={open}
      onOpen={onOpen}
      onChange={setAnswer}
      quick={open ? quickValues(def, src.all(def), TODAY, TODAY) : undefined}
      color={colorVar(COLORS[i % COLORS.length]!)}
    />
  );
}

export function Rows() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section className="group" aria-label="A metric's row: extremes">
      <h2>A metric&#39;s row: extremes</h2>
      <div className="surface rows">
        {extremes(TODAY).map((x, i) => (
          <ExtremeRow key={i} x={x} i={i} open={open === i} onOpen={(to) => setOpen(to ? i : null)} />
        ))}
      </div>
    </section>
  );
}
