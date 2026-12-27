// Drawn once by App: the creator, the card that edits a metric, its History, a category's name and colour, a list, or the
// questions of a delete or a pause, while one is open (open.ts). Each opening starts a new form.
import { useSyncExternalStore } from 'react';
import { DEFS, rawDefOf } from '../data';
import { templateOf } from '../templates/templates';
import { ListSheet } from '../settings/ListSheet';
import { CategorySheet } from './CategorySheet';
import { Creator } from './Creator';
import { DeleteDialog } from './DeleteDialog';
import { EditCard } from './EditCard';
import { History } from './History';
import { getEditorState, subscribeEditor } from './open';
import { PauseDialog } from './PauseDialog';

export function EditorHost() {
  const s = useSyncExternalStore(subscribeEditor, getEditorState);
  const defOf = (id: string) => DEFS?.metrics.find((d) => d.metric.id === id);
  if (s.deleting) return <DeleteDialog key={s.opens} open={s.deleting} />;
  if (s.pausing) return <PauseDialog key={s.opens} open={s.pausing} />;
  if (s.naming) return <CategorySheet key={s.opens} {...s.naming} />;
  if (s.listing) return <ListSheet key={s.opens} {...s.listing} />;
  const shown = s.history && defOf(s.history.id);
  if (s.history && shown) return <History key={s.opens} open={s.history} def={shown} />;
  if (!s.open) return null;
  if (!s.editing)
    return <Creator key={s.opens} name={s.name} template={templateOf(s.template) ?? null} category={s.category} />;
  // The card starts from the metric as stored: a template's words as the row has them (form.ts shows them).
  const stored = defOf(s.editing.id) && rawDefOf(s.editing.id);
  return stored ? <EditCard key={s.opens} {...s.editing} def={stored} /> : null;
}
