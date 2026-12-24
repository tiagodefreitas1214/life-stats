// A category's row in Settings → Metrics (steps 5.9a, 5.9b): its name in its colour's edge, ↑ ↓, Edit (its name and
// colour, in place), Archive (with its metrics, at once, with Undo) and Delete (with its metrics; the two questions
// first when something is logged in it); "Other" has neither. Also the form "+ New category" opens. A move keeps the
// focus on the button that moved it; an archive or a delete puts it on the message's Undo.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ColorChoice } from '../components/ColorChoice';
import { catVars, DEFS, isOther, nextCategoryColor, nextSlotColor, type CategoryWithSlot } from '../data';
import { issueText } from '../editor/say';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { MAX_NAME } from '../metrics/validate';
import { MetricRefused } from '../repository/edit';
import type { CategoryDraft } from '../repository/categories';
import { askDelete, changeCategoryNow } from '../editor/lifecycle';
import { saveCategory } from './categories';
import { moveCategoryBy } from './moves';
import { DragHandle } from './DragHandle';
import type { HandleProps } from '../components/useDragOrder';

const rowId = (cat: CategoryWithSlot) => 'set-cat-' + cat.key;

/**
 * Where the focus should go once a row is drawn: a save, a move or an Undo asks before React has drawn the row again
 * (under `npm run dev` the next frame can come first, while the form is still there). Kept for a second at most, so a
 * row drawn much later never takes the focus.
 */
let wanted: { key: string; which: string; until: number } | null = null;

/** The focus on a button of a category's row, by what it does; else its first button. */
function focusOn(key: string, which: string) {
  wanted = { key, which, until: performance.now() + 1000 };
  requestAnimationFrame(applyFocus);
}

/** Gives the focus asked for by `focusOn` once its row is on the page: after the next frame, or after React draws it. */
function applyFocus() {
  if (!wanted) return;
  if (performance.now() > wanted.until) {
    wanted = null;
    return;
  }
  const row = document.getElementById('set-cat-' + wanted.key);
  const button =
    row?.querySelector<HTMLButtonElement>(`[data-cat="${wanted.which}"]:not(:disabled)`) ??
    row?.querySelector<HTMLButtonElement>('button:not(:disabled)');
  if (!button) return;
  wanted = null;
  button.focus();
}

interface RowProps {
  list: readonly CategoryWithSlot[];
  index: number;
  onFailed: (message: string) => void;
  /** Its drag handle's props (step 5.9d), for the mouse and touch; none for a row that can't move. */
  handle?: HandleProps;
}

export function CategoryRow({ list, index, onFailed, handle }: RowProps) {
  const cat = list[index]!;
  const [editing, setEditing] = useState(false);
  const name = cat.label;
  const row = DEFS?.categories.find((c) => c.id === cat.id);
  const other = row ? isOther(row) : false;
  // Each time a row is drawn: the focus a save, a move or an Undo asked for, if this is its row.
  useEffect(applyFocus);
  const move = (by: -1 | 1) => {
    onFailed('');
    moveCategoryBy(cat.id!, by)
      .then(() => focusOn(cat.key, String(by)))
      .catch((e: unknown) => onFailed(t('common.notSaved', { message: e instanceof Error ? e.message : String(e) })));
  };
  if (editing && row) {
    return (
      <CategoryForm
        id={row.id}
        initial={{ name: row.name, color: row.color }}
        other={other}
        legend={t('settings.categories.editTitle', { name })}
        slotColor={cat.slot ? `var(--cat-${cat.slot})` : 'var(--quiet)'}
        onDone={() => {
          setEditing(false);
          focusOn(cat.key, 'edit');
        }}
      />
    );
  }
  return (
    <div className="cathead-set" id={rowId(cat)} style={catVars(cat)}>
      {handle ? <DragHandle props={handle} /> : null}
      <div className="grow">
        <b data-user-text={cat.own || undefined}>{name}</b>
        {other ? <span className="hint">{t('settings.categories.otherHint')}</span> : null}
      </div>
      <span className="metricbtns">
        <button
          className="iconbtn"
          type="button"
          data-cat="-1"
          aria-label={t('settings.categories.up', { name })}
          title={t('settings.categories.up', { name })}
          disabled={index === 0 || !cat.id}
          onClick={() => move(-1)}
        >
          <UiIcon name="arrow-up" />
        </button>
        <button
          className="iconbtn"
          type="button"
          data-cat="1"
          aria-label={t('settings.categories.down', { name })}
          title={t('settings.categories.down', { name })}
          disabled={index === list.length - 1 || !cat.id}
          onClick={() => move(1)}
        >
          <UiIcon name="arrow-down" />
        </button>
        <button
          className="textbtn"
          type="button"
          data-cat="edit"
          aria-label={t('settings.categories.editLabel', { name })}
          disabled={!row}
          onClick={() => setEditing(true)}
        >
          {t('common.edit')}
        </button>
        {row && !other ? (
          <>
            <button
              className="textbtn"
              type="button"
              data-cat="archive"
              aria-label={t('settings.categories.archiveLabel', { name })}
              onClick={() =>
                void changeCategoryNow(row.id, 'archive', {
                  focus: true,
                  focusAfterUndo: () => focusOn(cat.key, 'archive'),
                })
              }
            >
              {t('lifecycle.archive')}
            </button>
            <button
              className="textbtn danger"
              type="button"
              data-cat="delete"
              aria-label={t('settings.categories.deleteLabel', { name })}
              onClick={() => void askDelete({ category: row.id }, { focusAfterUndo: () => focusOn(cat.key, 'edit') })}
            >
              {t('common.delete')}
            </button>
          </>
        ) : null}
      </span>
    </div>
  );
}

interface FormProps {
  /** The category's id; null for a new one. */
  id: string | null;
  initial: CategoryDraft;
  /** "Other": an empty name gives back the page's word for it. */
  other?: boolean;
  legend: string;
  /** Its colour by its place, as CSS: what "Automatic" gives. */
  slotColor: string;
  onDone: (saved: string | null) => void;
}

/** A category's name and colour, in place: Save (or Enter) writes them, Cancel (or Escape) leaves them. */
export function CategoryForm({ id, initial, other = false, legend, slotColor, onDone }: FormProps) {
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const field = 'cat-name-' + (id ?? 'new');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    saveCategory(id, draft)
      .then((row) => onDone(row.id))
      .catch((err: unknown) => {
        setSaving(false);
        setProblem(
          err instanceof MetricRefused
            ? err.issues.map(issueText).join(' ')
            : t('common.notSaved', { message: err instanceof Error ? err.message : String(err) }),
        );
      });
  };
  const escape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    onDone(null);
  };
  return (
    <form className="catform" onSubmit={submit} onKeyDown={escape} aria-label={legend}>
      <div className="ed-field">
        <label htmlFor={field}>{t('settings.categories.name')}</label>
        <input
          className="text"
          id={field}
          type="text"
          value={draft.name}
          maxLength={MAX_NAME}
          placeholder={other ? t('common.other') : undefined}
          data-user-text
          autoFocus
          autoComplete="off"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? field + '-problem' : undefined}
          onChange={(e) => {
            setProblem('');
            setDraft({ ...draft, name: e.currentTarget.value });
          }}
        />
        {other ? <div className="hint">{t('settings.categories.otherNameHint')}</div> : null}
      </div>
      <ColorChoice
        name={'cat-color-' + (id ?? 'new')}
        legend={t('settings.categories.color')}
        value={draft.color}
        onChange={(color) => setDraft({ ...draft, color })}
        none={{ label: t('settings.categories.autoColor'), color: slotColor }}
      />
      {problem ? (
        <div className="ed-problem" id={field + '-problem'} role="alert">
          {problem}
        </div>
      ) : null}
      <div className="catform-buttons">
        <button className="primary" type="submit" disabled={saving}>
          {t('common.save')}
        </button>
        <button className="textbtn" type="button" onClick={() => onDone(null)}>
          {t('common.cancel')}
        </button>
      </div>
    </form>
  );
}

/** "+ New category", then its form in place; once saved, the focus goes to the new row's Edit. */
export function NewCategory() {
  const [open, setOpen] = useState(false);
  // Cancelled: the focus back on the button, once it is drawn again.
  const back = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    back.current?.focus();
  });
  if (!open) {
    return (
      <button
        ref={back}
        className="textbtn"
        type="button"
        disabled={!DEFS}
        id="new-category"
        onClick={() => setOpen(true)}
      >
        <UiIcon name="plus" lead />
        {t('settings.categories.new')}
      </button>
    );
  }
  return (
    <CategoryForm
      id={null}
      initial={{ name: '', color: nextCategoryColor() }}
      legend={t('settings.categories.newTitle')}
      slotColor={nextSlotColor()}
      onDone={(saved) => {
        setOpen(false);
        if (saved) focusOn(saved, 'edit');
        else refocus.current = true;
      }}
    />
  );
}
