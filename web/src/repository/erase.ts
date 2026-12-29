// Erasing a deleted metric, category or year goal (steps 5.6b, 5.9b and Y1.4, ADR 0019), the rules both repositories
// share. Deleting asks for the erase in the same transaction (lifecycle.ts, yearGoals.ts); it waits ERASE_WAIT_DAYS, and
// restoring cancels it. Once due, every row that names the metric or the goal goes for good: the tables are read from the
// model's own links, so a table added later can't be forgotten. Events that mention it keep their text and lose the link;
// the request stays, marked done. An erased category only takes its own row: whatever still names it loses the link (a
// metric lands in "Other"). No I/O.
import type { RowMaker } from '../model/rows';
import { LINKS, type Link } from '../model/schema';
import type { EraseRequestRow, EraseTarget, Instant, TableName } from '../model/types';
import type { WriteTo } from './writes';

export const ERASE_WAIT_DAYS = 7;
const WAIT_MS = ERASE_WAIT_DAYS * 86_400_000;

/** What this version erases, and the table each one's own row is in. */
const TABLE_OF: Partial<Record<EraseTarget, TableName>> = {
  metric: 'metrics',
  category: 'categories',
  year_goal: 'year_goals',
};
export const ERASABLE = Object.keys(TABLE_OF) as EraseTarget[];

/** Links whose row stays when what it names is erased, without the link: an event has its text, and a metric "Other". */
const onlyLosesIt = (l: Link) => l.table === 'events' || l.to === 'categories';

/** What an erase takes: the table of its own row, the links whose rows go with it, and those that are only cleared. */
export function whatGoes(target: EraseTarget): { table: TableName; gone: Link[]; cleared: Link[] } {
  const table = TABLE_OF[target]!;
  const links = LINKS.filter((l) => l.to === table);
  return { table, gone: links.filter((l) => !onlyLosesIt(l)), cleared: links.filter(onlyLosesIt) };
}

/** A request still waiting: not cancelled, not done. */
export const isWaiting = (r: EraseRequestRow): boolean =>
  ERASABLE.includes(r.target) && r.cancelled_at === null && r.done_at === null;

/** When a request asked for at `requestedAt` is carried out. */
export const dueAt = (requestedAt: Instant): Instant => new Date(Date.parse(requestedAt) + WAIT_MS).toISOString();

/** A waiting request whose wait is over by `now`. */
export const isDue = (r: EraseRequestRow, now: Date): boolean =>
  isWaiting(r) && Date.parse(r.requested_at) + WAIT_MS <= now.getTime();

/** An erase request for the target, unless one already waits: written with its delete. */
export const askErase = (
  requests: readonly EraseRequestRow[],
  rows: RowMaker,
  target: EraseTarget,
  id: string,
): WriteTo<'erase_requests'>[] =>
  requests.some((r) => r.target === target && r.target_id === id && isWaiting(r))
    ? []
    : [{ table: 'erase_requests', insert: rows.eraseRequest(target, id) }];

/** Every erase request of the target still waiting, cancelled: written with its restore. */
export const cancelErase = (
  requests: readonly EraseRequestRow[],
  target: EraseTarget,
  id: string,
  now: Instant,
): WriteTo<'erase_requests'>[] =>
  requests
    .filter((r) => r.target === target && r.target_id === id && isWaiting(r))
    .map((r) => ({ table: 'erase_requests', id: r.id, set: { cancelled_at: now, updated_at: now } }));
