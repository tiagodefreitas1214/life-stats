// What the creator and the card that edits do alike with a form: leaving it, which asks first when something would be
// lost, and saving it.
import { useEffect, useState } from 'react';
import { putCategories, putMetric, repository } from '../data';
import { t } from '../i18n';
import { showCard } from '../log/showCard';
import type { MetricDef } from '../metrics/defs';
import { ask, type Question } from '../parts/ask';
import { useOver } from '../parts/useOver';
import { MetricRefused } from '../repository/edit';
import type { MetricDraft } from '../repository/types';
import { closeEditor, getEditorState, setEditorUnsaved } from './open';
import { issueText } from './say';

/** Closing with something typed. */
const discardTyped = (): Question => ({
  title: t('editor.discard.title'),
  text: t('editor.discard.text'),
  action: t('editor.discard.action'),
  safe: t('editor.discard.keep'),
});

/**
 * `typed`: there is something to lose. `escape`: what Esc and the browser's Back do in place of closing it all, while
 * that is one step back.
 */
export function useMetricForm({ typed, escape }: { typed: boolean; escape?: (() => void) | null }) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');
  useEffect(() => setEditorUnsaved(typed), [typed]);

  /** Whether what was typed may go: at once when there is nothing, else asked. Not while it is being saved. */
  const mayDiscard = async (question = discardTyped()): Promise<boolean> => {
    if (saving) return false;
    if (!typed) return true;
    const { opens } = getEditorState();
    const yes = await ask(question);
    // Only the form that was asked about.
    return yes && getEditorState().open && getEditorState().opens === opens;
  };
  const close = async () => {
    if (await mayDiscard()) closeEditor();
  };
  const back = escape ?? (() => void close());
  useOver(back);

  const save = async (draft: MetricDraft, write: () => Promise<MetricDef>) => {
    setSaving(true);
    try {
      const def = await write();
      // A category made with it is in the store too, before the metric lands in it.
      if (draft.newCategory) putCategories((await repository().getDefinitions()).categories);
      putMetric(def);
      closeEditor();
      showCard(def.metric.id);
    } catch (e) {
      setSaving(false);
      setFailed(
        e instanceof MetricRefused
          ? e.issues.map(issueText).join(' ')
          : t('common.notSaved', { message: e instanceof Error ? e.message : String(e) }),
      );
    }
  };
  return { saving, failed, setFailed, mayDiscard, close, back, save };
}
