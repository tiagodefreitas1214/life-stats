// What the small forms in a sheet share, a category's and a list's: closing one any way asks first while it holds something
// not saved, and so does leaving the page; one save at a time, which closes it, or says why it couldn't.
import { useEffect, useState } from 'react';
import { ask, discardTyped } from '../parts/ask';
import { closeEditor, getEditorState, setEditorUnsaved } from './open';
import { problemOf } from './say';

export function useFormSheet(typed: boolean) {
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    setEditorUnsaved(typed);
    return () => setEditorUnsaved(false);
  }, [typed]);

  const close = async () => {
    if (saving) return;
    const { opens } = getEditorState();
    if (typed && !(await ask(discardTyped()))) return;
    if (getEditorState().opens === opens) closeEditor(); // only the one that was asked about
  };

  /** `then` runs once it is saved and closed, with what was saved. */
  const save = async <T>(write: () => Promise<T>, then?: (saved: T) => void) => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await write();
      closeEditor();
      then?.(saved);
    } catch (e) {
      setSaving(false);
      setProblem(problemOf(e));
    }
  };
  return { saving, problem, clearProblem: () => setProblem(''), close, save };
}
