// What Settings → Metrics does with a category (step 5.9a): save one new or changed, then read the categories again
// into the store; it changes no reading. Its moves are in moves.ts; archiving and deleting one, with its metrics, in
// editor/lifecycle.ts.
import { putCategories, repository } from '../data';
import type { CategoryDraft } from '../repository/categories';
import type { CategoryRow } from '../model/types';

async function refresh() {
  putCategories((await repository().getDefinitions()).categories);
}

/** A category created (no id) or changed; then the store. */
export async function saveCategory(id: string | null, draft: CategoryDraft): Promise<CategoryRow> {
  const r = repository();
  const row = id ? await r.editCategory(id, draft) : await r.createCategory(draft);
  await refresh();
  return row;
}
