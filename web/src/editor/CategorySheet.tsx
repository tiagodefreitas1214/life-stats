// A category's name and colour, from its menu on the Log or in Settings, and a new category's: Save (or Enter) writes both.
import { useId, useState, type FormEvent } from 'react';
import { ColorChoice } from '../components/ColorChoice';
import { categoryOfId, DEFS, isOther, nextCategoryColor, nextSlotColor } from '../data';
import { t } from '../i18n';
import { MAX_NAME } from '../metrics/validate';
import { Button } from '../parts/Button';
import { Field } from '../parts/Field';
import { Sheet } from '../parts/Sheet';
import type { CategoryDraft } from '../repository/categories';
import { saveCategory } from '../settings/categories';
import { focusRow } from '../settings/focusRow';
import { useFormSheet } from './useFormSheet';

/** Without an `id`, a new category. */
export function CategorySheet({ id }: { id: string | null }) {
  const form = useId();
  const [row] = useState(() => DEFS?.categories.find((c) => c.id === id));
  const [first] = useState<CategoryDraft>(() =>
    row ? { name: row.name, color: row.color } : { name: '', color: nextCategoryColor() },
  );
  const [draft, setDraft] = useState(first);
  const typed = draft.name !== first.name || draft.color !== first.color;
  const { saving, problem, clearProblem, close, save } = useFormSheet(typed);
  if (id && !row) return null;
  const other = row ? isOther(row) : false;
  const slot = id ? categoryOfId(id).slot : null;
  const byPlace = id ? (slot ? `var(--cat-${slot})` : 'var(--quiet)') : nextSlotColor();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save(
      () => saveCategory(id, draft),
      // A new one's row is where it goes on.
      (saved) => (id ? undefined : focusRow('set-cat-' + saved.id)),
    );
  };
  return (
    <Sheet
      title={t(id ? 'menu.nameAndColour' : 'settings.categories.newTitle')}
      onClose={() => void close()}
      foot={
        <>
          <Button kind="text" onClick={() => void close()}>
            {t('common.cancel')}
          </Button>
          <Button kind="main" type="submit" form={form} saving={saving}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id={form} className="categoryform" onSubmit={submit}>
        <Field
          label={t('settings.categories.name')}
          value={draft.name}
          maxLength={MAX_NAME}
          placeholder={other ? t('common.other') : undefined}
          hint={other ? t('settings.categories.otherNameHint') : undefined}
          problem={problem}
          autoComplete="off"
          data-user-text
          data-first={id ? undefined : ''}
          onChange={(e) => {
            clearProblem();
            setDraft({ ...draft, name: e.currentTarget.value });
          }}
        />
        <ColorChoice
          name={form + '-colour'}
          legend={t('settings.categories.color')}
          value={draft.color}
          onChange={(color) => setDraft({ ...draft, color })}
          none={{ label: t('settings.categories.autoColor'), color: byPlace }}
        />
      </form>
    </Sheet>
  );
}
