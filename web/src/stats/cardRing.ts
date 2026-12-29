// The ring of a card in Stats, with no DOM (docs/specs/design/stats-cards.md, "The cards follow the range"): the Log's
// own ring while the range lies inside one period of the goal; anything longer is what was reached against what was
// asked, in the colour of its result. It reads what goalSummary says of the range and judges nothing: a ring is closed
// exactly when the card says that the goal was met.
import { judgedOf, readingsOf, today } from '../data';
import { leftOf, ringOf, shareOf, type Ring, type RingDrawing, type RingState } from '../metrics/ring';
import type { Day } from '../model/types';
import type { GoalSummary, Reached, Shown, Status } from '../stats';

/** The colour of each result, as the ring names them: below the goal is the amber of "behind". */
const STATES: Record<Status, RingState | null> = {
  good: 'ideal',
  ok: 'met',
  low: 'behind',
  far: 'far',
  missed: 'missed',
  neutral: null,
  empty: null,
};

export interface CardRing {
  ring: RingDrawing;
  /** The goal's period still running, as the Log has it: it says how it is going, in the Log's words. */
  running: Ring | null;
}

export function cardRing(s: Shown, goal: GoalSummary, to: Day): CardRing {
  const now = today();
  if (goal.period) {
    const day = to < now ? to : now;
    const ring = ringOf(s.def, day, now, { readings: readingsOf(s.def), slips: judgedOf(s.def).slips?.slips });
    if (ring) return { ring, running: goal.period.end >= now && !ring.closed ? ring : null };
  }
  const closed = goal.status === 'ok' || goal.status === 'good';
  const ring: RingDrawing = {
    shape: goal.reached?.limit ? 'drain' : 'fill',
    state: STATES[goal.status],
    fill: closed ? 1 : goal.reached ? fillOf(goal.reached) : 0,
    closed,
    ideal: goal.goal.ideal === null ? null : idealOf(goal),
    parts: [],
    needle: null,
  };
  return { ring, running: null };
}

/** How far it got, or what is left of a limit: both from the lowest a day can be, never from 0 on "−5 to 5". */
function fillOf({ value, asked, limit, from }: Reached): number {
  return limit ? leftOf(asked - from, value - from) : shareOf(value, asked, Math.min(from, asked));
}

/** The second ring: how far the ideal is. A limit's is only there once it is reached. */
function idealOf({ status, reached }: GoalSummary): { fill: number; closed: boolean } {
  if (status === 'good') return { fill: 1, closed: true };
  if (!reached || reached.ideal === null || reached.limit) return { fill: 0, closed: false };
  return { fill: shareOf(reached.value, reached.ideal, Math.min(reached.from, reached.ideal)), closed: false };
}
