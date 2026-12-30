// What is done with a tag of the user's own: made, given another name or colour, and deleted at once, said in a message
// with Undo. The store follows each: events and goals share the tags, so both are read again as one goes or comes back. No DOM.
import { events, putTags, repository, setEvents, setYearGoals, yearGoals } from '../data';
import { problemOf } from '../editor/say';
import { t } from '../i18n';
import type { TagRow } from '../model/types';
import type { TagDraft } from '../repository/tags';
import { named, showNotice } from '../shell/notice';
import { plural } from '../util';

const readTags = async () => putTags((await repository().getDefinitions()).tags);

/** One made (no id) or changed; then the store. */
export async function saveTag(id: string | null, draft: TagDraft): Promise<TagRow> {
  const r = repository();
  const row = id ? await r.editTag(id, draft) : await r.createTag(draft);
  await readTags();
  return row;
}

/** Deleting one takes it off its events and goals, and Undo puts it back on them: what they say is the Repository's. */
async function readAgain() {
  const r = repository();
  const [list, goals] = await Promise.all([r.listEvents(), r.getYearGoals()]);
  await readTags();
  setEvents(list);
  setYearGoals(goals);
}

/** How many have it, in words: "3 events and 1 goal"; nothing when none does. */
export function hasTagSaid(id: string): string {
  const inEvents = events.filter((ev) => ev.tags.includes(id)).length;
  const inGoals = yearGoals().filter((g) => g.tag === id).length;
  const said = [inEvents ? plural(inEvents, 'event') : '', inGoals ? plural(inGoals, 'goal') : ''].filter(Boolean);
  return said.length === 2 ? t('tagSheet.both', { events: said[0], goals: said[1] }) : (said[0] ?? '');
}

/** Deleted at once: the message says from how many events and goals it came off. `afterUndo` runs once it is back. */
export async function deleteTagNow({ id, name }: Pick<TagRow, 'id' | 'name'>, afterUndo: () => void): Promise<void> {
  const failed = (e: unknown) => showNotice([{ text: t('lifecycle.notChanged', { message: problemOf(e) }) }]);
  const what = hasTagSaid(id);
  try {
    await repository().deleteTag(id);
    await readAgain();
  } catch (e) {
    return failed(e);
  }
  const undo = {
    label: t('tagSheet.undoLabel', { name }),
    run: async () => {
      try {
        await repository().restoreTag(id);
        await readAgain();
        showNotice(named('tagSheet.back', name));
        afterUndo();
      } catch (e) {
        failed(e); // another one has its name now
      }
    },
  };
  showNotice(what ? named('tagSheet.didFrom', name, { what }) : named('tagSheet.did', name), undo, true);
}
