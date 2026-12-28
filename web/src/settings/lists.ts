// What Settings → Lists does with a list (step 5.9c): save one new or changed, and delete one at once, said in a
// message with Undo; then the lists read again into the store. No reading changes, and no metric. Its moves are in
// moves.ts.
import { putLists, repository } from '../data';
import { problemOf } from '../editor/say';
import { t } from '../i18n';
import type { ListDef, ListDraft } from '../repository/lists';
import { named, showNotice } from '../shell/notice';

async function refresh() {
  putLists((await repository().getDefinitions()).lists);
}

/** A list created (no id) or changed, its metrics sent whole; then the store. */
export async function saveList(id: string | null, draft: ListDraft): Promise<ListDef> {
  const r = repository();
  const saved = id ? await r.editList(id, draft) : await r.createList(draft);
  await refresh();
  return saved;
}

/** A list deleted at once, its metrics untouched; the message's Undo brings it back where it was. */
export async function deleteListNow(def: ListDef, focusAfterUndo?: () => void): Promise<void> {
  const { id, name } = def.list;
  try {
    await repository().setListDeleted(id, true);
    await refresh();
  } catch (e) {
    showNotice([{ text: t('lifecycle.notChanged', { message: problemOf(e) }) }]);
    return;
  }
  showNotice(
    named('settings.lists.did', name),
    {
      label: t('settings.lists.undoLabel', { name }),
      run: async () => {
        try {
          await repository().setListDeleted(id, false);
          await refresh();
          showNotice(named('settings.lists.back', name));
          if (focusAfterUndo) requestAnimationFrame(focusAfterUndo);
        } catch (e) {
          showNotice([{ text: t('lifecycle.notChanged', { message: problemOf(e) }) }]);
        }
      },
    },
    true,
  );
}
