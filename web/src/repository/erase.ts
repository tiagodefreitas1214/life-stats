// Erasing a deleted metric or category (steps 5.6b and 5.9b, ADR 0019), the rules both repositories share. Deleting
// asks for the erase in the same transaction (lifecycle.ts); it waits ERASE_WAIT_DAYS, and restoring cancels it. Once
// due, every row that names the metric goes for good: the tables are read from the model's own links, so a table
// added later can't be forgotten. Events that mention it keep their text and lose the link; the request stays, marked
// done. An erased category only takes its own row: whatever still names it loses the link (a metric lands in "Other").
// No I/O.
import { LINKS, type Link } from '../model/schema';
import type { EraseRequestRow, Instant } from '../model/types';

export const ERASE_WAIT_DAYS = 7;
const WAIT_MS = ERASE_WAIT_DAYS * 86_400_000;

/** Links to a metric that only lose it: the row stays (an event keeps its text). */
export const UNLINKED: readonly string[] = ['events.metric_id'];

/** Every column that names a metric and whose row goes with it. */
export const ERASED: readonly Link[] = LINKS.filter(
  (l) => l.to === 'metrics' && !UNLINKED.includes(l.table + '.' + l.column),
);

/** Every column that names a category: an erased category only loses its links (a metric lands in "Other"). */
export const CATEGORY_LINKS: readonly Link[] = LINKS.filter((l) => l.to === 'categories');

/** What this version erases: a metric or a category. */
export const ERASABLE: readonly EraseRequestRow['target'][] = ['metric', 'category'];

/** A request still waiting: not cancelled, not done. */
export const isWaiting = (r: EraseRequestRow): boolean =>
  ERASABLE.includes(r.target) && r.cancelled_at === null && r.done_at === null;

/** When a request asked for at `requestedAt` is carried out. */
export const dueAt = (requestedAt: Instant): Instant => new Date(Date.parse(requestedAt) + WAIT_MS).toISOString();

/** A waiting request whose wait is over by `now`. */
export const isDue = (r: EraseRequestRow, now: Date): boolean =>
  isWaiting(r) && Date.parse(r.requested_at) + WAIT_MS <= now.getTime();
