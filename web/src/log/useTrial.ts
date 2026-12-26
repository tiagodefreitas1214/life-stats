// A metric's row that can be tried and stores nothing: the creator's preview, how its question looks on screen 2, and the
// developers' page. It behaves as on the Log ("Done" keeps, closing any other way doesn't), and only the page knows.
import { useState } from 'react';
import type { Answer } from '../repository/types';
import type { RowActs } from './answers';
import { isAnswered, keptOf, shownOf, type Card, type Shown } from './model';

export interface Trial {
  shown: Shown;
  touched: boolean;
  /** What the row holds, kept or not; undefined while nothing was touched. */
  answer: Answer | undefined;
  open: boolean;
  clearable: boolean;
  acts: RowActs;
}

export function useTrial(card: Card | null, startsOpen = false): Trial | null {
  const [kept, setKept] = useState<Answer | undefined>(undefined);
  const [change, setChange] = useState<Answer | undefined>(undefined);
  const [toggled, setOpen] = useState<boolean | null>(null);
  if (!card) return null;
  const { id } = card.def.metric;
  const open = toggled ?? startsOpen;
  const answer = open && change !== undefined ? change : kept;
  const drafted = (a: Answer | undefined) => shownOf(card, a === undefined ? {} : { [id]: a });
  const turn = (to: boolean) => {
    setChange(undefined);
    setOpen(to);
  };
  const keep = (a: Answer) => {
    setKept(a);
    turn(false);
  };
  return {
    shown: drafted(answer),
    touched: answer !== undefined,
    answer,
    open,
    clearable: isAnswered(drafted(kept)),
    acts: {
      open: () => turn(true),
      close: () => turn(false),
      change: setChange,
      done: () => {
        const done = keptOf(drafted(kept), change);
        if (done === undefined) turn(false);
        else keep(done);
      },
      pick: keep,
      clear: () => keep(null),
    },
  };
}
