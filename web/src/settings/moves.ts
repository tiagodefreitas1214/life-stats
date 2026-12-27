// Move up and Move down in Settings, for a category, a metric in its category and a list, and the drops of a drag
// (step 5.9d). Moves go one at a time: a second press made before the first move is saved waits for it, then reads
// the order as it is by then, so two quick presses move a row two places (a press that read the list it was drawn
// with would move it to where it already is).
import { activeGroups, categoryList, listsOf, putCategories, putLists, repository, setDefinitions } from '../data';

let last: Promise<unknown> = Promise.resolve();

/** Runs `work` once every move asked for before it has finished, failed or not. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work, work);
  last = next.catch(() => undefined);
  return next;
}

/** Of `ids` in their order, what to put `id` before to move it one place: the one above, or two below (null: the end). */
function beforeOf(ids: readonly (string | null)[], id: string, by: -1 | 1): string | null | undefined {
  const i = ids.indexOf(id);
  const to = i + by;
  if (i < 0 || to < 0 || to >= ids.length) return undefined;
  return by < 0 ? ids[to] : (ids[i + 2] ?? null);
}

/** The category one place up or down among every live one, "Other" included. False when it can't go further. */
export const moveCategoryBy = (id: string, by: -1 | 1): Promise<boolean> =>
  inTurn(async () => {
    const before = beforeOf(
      categoryList().map((c) => c.id),
      id,
      by,
    );
    if (before === undefined) return false;
    const r = repository();
    await r.moveCategory(id, before);
    putCategories((await r.getDefinitions()).categories);
    return true;
  });

/** The metric one place up or down among its category's metrics in use. False when it can't go further. */
export const moveMetricBy = (id: string, by: -1 | 1): Promise<boolean> =>
  inTurn(async () => {
    const group = activeGroups().find((g) => g.metrics.some((d) => d.metric.id === id));
    const before = beforeOf(group?.metrics.map((d) => d.metric.id) ?? [], id, by);
    if (before === undefined) return false;
    const r = repository();
    await r.moveMetric(id, before);
    setDefinitions(await r.getDefinitions());
    return true;
  });

/** The list one place up or down among the live lists. False when it can't go further. */
export const moveListBy = (id: string, by: -1 | 1): Promise<boolean> =>
  inTurn(async () => {
    const before = beforeOf(
      listsOf().map((l) => l.list.id),
      id,
      by,
    );
    if (before === undefined) return false;
    const r = repository();
    await r.moveList(id, before);
    putLists((await r.getDefinitions()).lists);
    return true;
  });

/** A metric dropped by a drag: before `before` (null: at the end) of `category`, its own or another (step 5.9d). */
export const dropMetric = (id: string, before: string | null, category: string) =>
  inTurn(async () => {
    const r = repository();
    await r.moveMetric(id, before, category);
    setDefinitions(await r.getDefinitions());
  });

/** A list dropped by a drag before `before` (null: at the end). */
export const dropList = (id: string, before: string | null) =>
  inTurn(async () => {
    const r = repository();
    await r.moveList(id, before);
    putLists((await r.getDefinitions()).lists);
  });

/** A category dropped by a drag before `before` (null: at the end). */
export const dropCategory = (id: string, before: string | null) =>
  inTurn(async () => {
    const r = repository();
    await r.moveCategory(id, before);
    putCategories((await r.getDefinitions()).categories);
  });
