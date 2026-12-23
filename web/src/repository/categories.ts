// Categories (step 5.9a, ADR 0018): what both repositories write to create, change, move, delete and restore one, and
// the checks before. No I/O. "Other" is a row: it can be renamed (an empty name gives back the page's word for it),
// recoloured and moved, never deleted. A category of the user's own needs a name no other live category has, case
// and spaces aside. Deleting one asks for its erase in ERASE_WAIT_DAYS, and is refused while it holds a metric
// (step 5.9b deletes those with it); restoring it cancels that erase. The order is not history.
import { MAX_NAME, tokenName, type Issue } from '../metrics/validate';
import { inOrder, place } from '../model/positions';
import type { RowMaker } from '../model/rows';
import { OTHER_KEY } from '../model/schema';
import type { CategoryRow, EraseRequestRow, Instant, MetricRow } from '../model/types';
import { isWaiting } from './erase';
import { MetricRefused } from './edit';

/** What the page sends to create or change a category. */
export interface CategoryDraft {
  name: string;
  /** A colour's name (colors.ts), or null: by its place in the list. */
  color: string | null;
}

/** A category refused, with every problem at its field ('name', 'color', 'delete'): nothing was written. */
export class CategoryRefused extends MetricRefused {
  constructor(issues: Issue[]) {
    super(issues);
    this.name = 'CategoryRefused';
  }
}

/** One row to write: a new category or erase request whole, or some columns of a row already there. */
export type CategoryWrite =
  | { table: 'categories'; insert: CategoryRow }
  | { table: 'erase_requests'; insert: EraseRequestRow }
  | { table: 'categories' | 'erase_requests'; id: string; set: Record<string, unknown> };

const live = (c: CategoryRow) => c.deleted_at === null;
const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
export const isOtherRow = (c: Pick<CategoryRow, 'key'>) => c.key === OTHER_KEY;

/** A draft cleaned: the name without spaces around it. */
const clean = (draft: CategoryDraft): CategoryDraft => ({ name: draft.name.trim(), color: draft.color });

/**
 * Every problem with a category as `draft` says, among `categories` (every row, deleted ones too). `id` is the row's
 * own, so its own name is no clash. "Other" may have no name of its own.
 */
export function categoryIssues(
  draft: CategoryDraft,
  categories: readonly CategoryRow[],
  id: string,
  other = false,
): Issue[] {
  const issues: Issue[] = [];
  const said = (field: string, code: string, reason: string, values?: Issue['values']): Issue => ({
    field,
    code,
    reason,
    table: 'categories',
    id,
    ...(values ? { values } : {}),
  });
  const name = draft.name.trim();
  if (!name && !other) issues.push(said('name', 'issue.categoryName', 'a category needs a name'));
  if (name.length > MAX_NAME)
    issues.push(said('name', 'issue.nameLength', `a name has at most ${MAX_NAME} characters`, { max: MAX_NAME }));
  const twin = name ? categories.find((c) => live(c) && c.id !== id && sameName(c.name, name)) : undefined;
  if (twin) {
    issues.push(
      said('name', 'issue.categorySameName', `another category is called "${twin.name}"`, { name: twin.name }),
    );
  }
  if (draft.color !== null && !tokenName(draft.color))
    issues.push(said('color', 'issue.colorFormat', 'a colour is named in lower-case letters, digits and dashes'));
  return issues;
}

/**
 * A new category, at the end of the list, but before "Other" when "Other" is last: its row, and the rows to write (the
 * others renumbered too when the gap had no room, which only a long run of moves into one gap makes happen). `id` is
 * the one the page made (a category created with a metric on screen 4), or a new one.
 */
export function planCreateCategory(
  draft: CategoryDraft,
  categories: readonly CategoryRow[],
  rows: RowMaker,
  id?: string,
): { row: CategoryRow; writes: CategoryWrite[] } {
  const d = clean(draft);
  const made = rows.category({ ...(id ? { id } : {}), name: d.name, color: d.color });
  if (categories.some((c) => c.id === made.id)) refuse(made.id, 'id', 'issue.categoryId', 'a category has this id');
  const issues = categoryIssues(d, categories, made.id);
  if (issues.length) throw new CategoryRefused(issues);
  const order = inOrder(categories.filter(live));
  const index = order.length && isOtherRow(order.at(-1)!) ? order.length - 1 : order.length;
  const placed = place(order, index, made.id);
  const row = { ...made, position: placed.find((p) => p.id === made.id)!.position };
  const now = made.created_at;
  return {
    row,
    writes: [
      { table: 'categories', insert: row },
      ...placed
        .filter((p) => p.id !== row.id && order.find((c) => c.id === p.id)?.position !== p.position)
        .map((p): CategoryWrite => ({ table: 'categories', id: p.id, set: { position: p.position, updated_at: now } })),
    ],
  };
}

/** A category renamed or recoloured: only the columns that change. "Other"'s empty name is the page's word again. */
export function planEditCategory(
  row: CategoryRow,
  draft: CategoryDraft,
  categories: readonly CategoryRow[],
  now: Instant,
): CategoryWrite[] {
  if (!live(row)) refuse(row.id, 'name', 'issue.categoryGone', 'this category was deleted; restore it first');
  const d = clean(draft);
  const issues = categoryIssues(d, categories, row.id, isOtherRow(row));
  if (issues.length) throw new CategoryRefused(issues);
  const set: Record<string, unknown> = {};
  if (d.name !== row.name) set.name = d.name;
  if (d.color !== row.color) set.color = d.color;
  return Object.keys(set).length ? [{ table: 'categories', id: row.id, set: { ...set, updated_at: now } }] : [];
}

/** What to write so a category sits just before `before` (null: at the end): one row, or all renumbered. */
export function planMoveCategory(
  categories: readonly CategoryRow[],
  id: string,
  before: string | null,
  now: Instant,
): CategoryWrite[] {
  const row = categories.find((c) => c.id === id && live(c));
  if (!row) throw new Error('no such category');
  const ordered = inOrder(categories.filter((c) => live(c) && c.id !== id));
  const index = before === null ? ordered.length : ordered.findIndex((c) => c.id === before);
  if (index < 0) throw new Error('the category to go before is not there');
  return place(ordered, index, id).flatMap(({ id: rowId, position }) => {
    const found = categories.find((c) => c.id === rowId);
    return found && found.position !== position
      ? [{ table: 'categories' as const, id: rowId, set: { position, updated_at: now } }]
      : [];
  });
}

/**
 * Delete a category with no metric in it (active, archived or paused; deleted ones don't count, and come back in
 * "Other"): hidden at once, and its erase asked for. "Other" is never deleted.
 */
export function planDeleteCategory(row: CategoryRow, metrics: readonly MetricRow[], rows: RowMaker): CategoryWrite[] {
  if (!live(row)) return [];
  if (isOtherRow(row)) refuse(row.id, 'delete', 'issue.otherDelete', '"Other" can\'t be deleted');
  const held = metrics.filter((m) => m.deleted_at === null && m.category_id === row.id).length;
  if (held) {
    refuse(row.id, 'delete', 'issue.categoryHolds', `it still holds ${held} metric(s): move them to another first`, {
      count: held,
    });
  }
  const request = rows.eraseRequest('category', row.id);
  const now = request.requested_at;
  return [
    { table: 'categories', id: row.id, set: { deleted_at: now, updated_at: now } },
    { table: 'erase_requests', insert: request },
  ];
}

/**
 * Restore a deleted category where it was, and cancel the erase it waits for. Refused when a live category took its
 * name since.
 */
export function planRestoreCategory(
  row: CategoryRow,
  categories: readonly CategoryRow[],
  requests: readonly EraseRequestRow[],
  now: Instant,
): CategoryWrite[] {
  if (live(row)) return [];
  const twin = categories.find((c) => live(c) && c.id !== row.id && row.name.trim() && sameName(c.name, row.name));
  if (twin) {
    refuse(row.id, 'name', 'issue.categorySameName', `another category is called "${twin.name}"`, {
      name: twin.name,
    });
  }
  return [
    { table: 'categories', id: row.id, set: { deleted_at: null, updated_at: now } },
    ...requests
      .filter((r) => r.target === 'category' && r.target_id === row.id && isWaiting(r))
      .map((r): CategoryWrite => ({ table: 'erase_requests', id: r.id, set: { cancelled_at: now, updated_at: now } })),
  ];
}

function refuse(id: string, field: string, code: string, reason: string, values?: Issue['values']): never {
  throw new CategoryRefused([{ field, code, reason, table: 'categories', id, ...(values ? { values } : {}) }]);
}

/** A metric's draft, as far as a category made with it goes. */
type WithCategory = { metric: { category_id: string | null }; newCategory?: CategoryDraft & { id: string } };

/**
 * What is wrong with the category a metric's draft makes on screen 4, said at the creator's field for it
 * ('new_category'): its name and colour, and a draft whose category is not the one it makes. None without one.
 */
export function newCategoryIssues(draft: WithCategory, categories: readonly CategoryRow[]): Issue[] {
  const made = draft.newCategory;
  if (!made) return [];
  const issues =
    draft.metric.category_id !== made.id
      ? [
          {
            field: 'name',
            code: 'issue.categoryId',
            reason: 'the new category is not the one the metric is put in',
            table: 'categories' as const,
            id: made.id,
          },
        ]
      : categories.some((c) => c.id === made.id)
        ? []
        : categoryIssues({ name: made.name, color: made.color }, categories, made.id);
  return issues.map((i) => ({ ...i, field: 'new_category' }));
}

/** The category a metric's draft makes on screen 4, as rows to write with the metric: none without one. */
export function planNewCategory(
  draft: WithCategory,
  categories: readonly CategoryRow[],
  rows: RowMaker,
): CategoryWrite[] {
  const made = draft.newCategory;
  if (!made) return [];
  const issues = newCategoryIssues(draft, categories);
  if (issues.length) throw new CategoryRefused(issues);
  try {
    return planCreateCategory({ name: made.name, color: made.color }, categories, rows, made.id).writes;
  } catch (e) {
    if (e instanceof CategoryRefused) throw new CategoryRefused(e.issues.map((i) => ({ ...i, field: 'new_category' })));
    throw e;
  }
}
