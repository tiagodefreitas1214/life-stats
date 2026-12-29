// What a new day asks of the data, as the database opens (start.ts) and when a day begins with the page open (App.tsx).
import type { Repository } from './types';

/**
 * First, what has waited long enough is erased; then the event of each year goal that ended reached is written, so a deleted
 * goal never gets one. Answers with what each changed, for a page that has already read it.
 */
export async function beginDay(repo: Repository, now = new Date()): Promise<{ erased: string[]; settled: string[] }> {
  const erased = await repo.eraseDue(now);
  return { erased, settled: await repo.settleYearGoals() };
}
