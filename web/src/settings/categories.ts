// What Settings → Metrics does with a category (step 5.9a): save one new or changed, delete an empty one at once and
// say so with Undo, which restores it where it was (its moves are in moves.ts). Each reads the categories again into
// the store; none changes a reading.
import { putCategories, repository, type CategoryWithSlot } from '../data';
import { t } from '../i18n';
import type { CategoryDraft } from '../repository/categories';
import type { CategoryRow } from '../model/types';
import { named, showNotice } from '../shell/notice';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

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

/**
 * Delete an empty category now and say so, with Undo, which restores it where it was. The focus goes to Undo, since
 * the row that had it is gone; `focusAfterUndo` puts it back once Undo brought the category back.
 */
export async function deleteCategoryNow(cat: CategoryWithSlot, focusAfterUndo?: () => void): Promise<boolean> {
  const id = cat.id!;
  const name = cat.label;
  try {
    await repository().deleteCategory(id);
    await refresh();
  } catch (e) {
    showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
    return false;
  }
  showNotice(
    named('settings.categories.did.delete', name),
    {
      label: t('settings.categories.undoLabel', { name }),
      run: async () => {
        try {
          await repository().restoreCategory(id);
          await refresh();
          showNotice(named('settings.categories.did.restore', name));
          if (focusAfterUndo) requestAnimationFrame(focusAfterUndo);
        } catch (e) {
          showNotice([{ text: t('lifecycle.notChanged', { message: messageOf(e) }) }]);
        }
      },
    },
    true,
  );
  return true;
}
