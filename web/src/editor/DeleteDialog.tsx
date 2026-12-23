// The two questions before deleting a metric or a category with something logged (step 5.9b, ADR 0019), in one
// <dialog>. The first says what goes, in numbers, the day it is erased and where to restore it until then; it offers
// the export, and "Archive instead" as the button that stands out (not for what is archived already). The second
// asks for the name typed as shown: only then does Delete work. Neither alone deletes anything; the repository
// refuses a delete without the name too. Once deleted, a message gives the erase day, with Undo (restore). The chains
// it hides are named ("Journal after Coffee", step 5.12): they come back with a restore.
import type { Piece } from './entries';
import { useEffect, useId, useRef, useState } from 'react';
import { t } from '../i18n';
import type { DeleteSummary } from '../repository/types';
import { exportNow } from '../settings/YourData';
import { DEFS } from '../data';
import { changeCategoryNow, changeNow, eraseDay } from './lifecycle';
import { closeEditor, getEditorState, type DeleteOpen } from './open';
import { Words } from './History';
import { named } from '../shell/notice';

/** How many names to list before "…". */
const NAMES_SHOWN = 4;

/** What goes, counted: "5 metrics, 640 values and 12 +1 taps on 134 days". */
export function whatGoes(s: DeleteSummary, category: boolean): string {
  const logged = [
    s.values || !s.taps ? t('deleting.values', { count: s.values }) : '',
    s.taps ? t('deleting.taps', { count: s.taps }) : '',
  ].filter(Boolean);
  const amounts = t('deleting.on', {
    logged: logged.join(t('common.and')),
    days: t('deleting.days', { count: s.days }),
  });
  return category ? t('deleting.metrics', { count: s.metrics }) + ', ' + amounts : amounts;
}

/** The live chains with one of `ids` at either end, in words: "Journal after Coffee, Tea after Journal". */
function chainsOf(ids: readonly string[]): Piece[] {
  const defs = [...(DEFS?.metrics ?? []), ...(DEFS?.deleted.map((d) => d.def) ?? [])];
  const nameOf = (id: string) => defs.find((d) => d.metric.id === id)?.metric.name ?? '';
  const going = new Set(ids);
  return defs
    .flatMap((d) => d.chains.filter((c) => c.deleted_at === null))
    .filter((c) => going.has(c.metric_id) || going.has(c.after_metric_id))
    .flatMap((c, i): Piece[] => [
      ...(i ? [{ text: ', ' }] : []),
      ...chainWords(nameOf(c.metric_id), nameOf(c.after_metric_id)),
    ]);
}

/** "Journal after Coffee": both names the user's own, the words between in the page's language. */
function chainWords(name: string, cue: string): Piece[] {
  const [A, B] = ['{{name}}', '{{cue}}'];
  const words = t('deleting.chainItem', { name: A, cue: B });
  const out: Piece[] = [];
  let rest = words;
  while (rest) {
    const at = [rest.indexOf(A), rest.indexOf(B)].filter((i) => i >= 0);
    const first = at.length ? Math.min(...at) : -1;
    if (first < 0) {
      out.push({ text: rest });
      break;
    }
    if (first > 0) out.push({ text: rest.slice(0, first) });
    const isName = rest.startsWith(A, first);
    out.push({ text: isName ? name : cue, user: true });
    rest = rest.slice(first + (isName ? A : B).length);
  }
  return out;
}

export function DeleteDialog({ open }: { open: DeleteOpen }) {
  const { target, name, archived, summary, options } = open;
  const category = 'category' in target;
  const [step, setStep] = useState<1 | 2>(1);
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useId();
  const day = eraseDay();
  const ok = typed.trim() === name.trim();

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
    heading.current?.focus();
    return () => {
      if (node.open && typeof node.close === 'function') node.close();
    };
  }, []);

  // Each question starts with its heading, so a screen reader hears it first.
  useEffect(() => {
    if (step === 1) heading.current?.focus();
  }, [step]);

  const def = 'metric' in target ? DEFS?.metrics.find((d) => d.metric.id === target.metric) : undefined;
  const categoryId = 'category' in target ? target.category : '';
  const act = async (action: 'archive' | 'delete') => {
    setBusy(true);
    closeEditor();
    const typedName = action === 'delete' ? typed : undefined;
    const done =
      def !== undefined
        ? await changeNow(def, action, { focus: true, ...options }, typedName)
        : await changeCategoryNow(categoryId, action, { focus: true, ...options }, typedName);
    if (!done) setBusy(false);
  };

  const names = summary.names.slice(0, NAMES_SHOWN).join(', ') + (summary.names.length > NAMES_SHOWN ? ', …' : '');
  const chains = chainsOf(
    def
      ? [def.metric.id]
      : (DEFS?.metrics.filter((d) => d.metric.category_id === categoryId) ?? []).map((d) => d.metric.id),
  );
  return (
    <dialog
      ref={dialog}
      className="editor deleting"
      aria-labelledby="del-heading"
      onCancel={(e) => {
        e.preventDefault();
        closeEditor();
      }}
      onClose={(e) => {
        // As the creator's: the late close event of StrictMode's first close must not close it again.
        if (!e.currentTarget.open && getEditorState().deleting) closeEditor();
      }}
    >
      <div className="ed-top">
        <div className="ed-where">
          <span data-user-text>{name}</span>
          <span className="hint">{t('deleting.step', { step })}</span>
        </div>
        <button className="iconbtn" type="button" aria-label={t('editor.close')} onClick={closeEditor}>
          ×
        </button>
      </div>
      {step === 1 ? (
        <div className="ed-body">
          <h2 id="del-heading" tabIndex={-1} ref={heading}>
            <Words pieces={named('deleting.title', name)} />
          </h2>
          <p>{t('deleting.goes', { day })}</p>
          <ul className="del-list">
            <li>
              <Words pieces={named('deleting.item', name, { what: whatGoes(summary, category) })} />
              {category && summary.names.length ? (
                <div className="hint" data-user-text>
                  {names}
                </div>
              ) : null}
            </li>
            <li>{t(category ? 'deleting.theirRows' : 'deleting.itsRows')}</li>
            {summary.lists ? <li>{t('deleting.lists', { count: summary.lists })}</li> : null}
            {summary.chains ? (
              <li>
                {t('deleting.chains', { count: summary.chains })}
                {chains.length ? (
                  <div className="hint">
                    <Words pieces={chains} />
                  </div>
                ) : null}
              </li>
            ) : null}
          </ul>
          {category ? <p>{t('deleting.moveFirst')}</p> : null}
          <p>{t('deleting.restoreUntil', { day })}</p>
          <p className="del-export">
            <button className="textbtn" type="button" onClick={() => void exportNow('json').then(setStatus)}>
              {t('deleting.export')}
            </button>
          </p>
          {archived ? null : (
            <p className="hint">{t(category ? 'deleting.archiveCategoryHint' : 'deleting.archiveHint')}</p>
          )}
          <div className="del-actions">
            {archived ? null : (
              <button className="primary" type="button" disabled={busy} onClick={() => void act('archive')}>
                {t('deleting.archiveInstead')}
              </button>
            )}
            <button className="textbtn danger" type="button" onClick={() => setStep(2)}>
              {t('deleting.continue')}
            </button>
            <button className="textbtn" type="button" onClick={closeEditor}>
              {t('common.cancel')}
            </button>
          </div>
          <p className="hint" role="status">
            {status}
          </p>
        </div>
      ) : (
        <form
          className="ed-body"
          onSubmit={(e) => {
            e.preventDefault();
            if (ok && !busy) void act('delete');
          }}
        >
          <h2 id="del-heading">
            <Words pieces={named('deleting.titleForGood', name)} />
          </h2>
          <label className="ed-field" htmlFor={field}>
            <span>{category ? t('deleting.typeCategory', { count: summary.metrics }) : t('deleting.typeMetric')}</span>
          </label>
          <input
            id={field}
            className="text"
            type="text"
            value={typed}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            aria-describedby={field + '-when'}
            onChange={(e) => setTyped(e.currentTarget.value)}
          />
          <p className="hint" id={field + '-when'}>
            {t('deleting.erasedOn', { day })}
          </p>
          <div className="del-actions">
            <button className="textbtn" type="button" onClick={() => setStep(1)}>
              {t('deleting.back')}
            </button>
            <button className="primary danger" type="submit" disabled={!ok || busy}>
              {t('common.delete')}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
