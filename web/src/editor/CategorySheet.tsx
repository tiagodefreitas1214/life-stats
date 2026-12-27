// A category's name and colour, from its menu on the Log: Save (or Enter) writes both, Cancel, ✕ and Escape leave them.
import { useId, useState, type FormEvent } from 'react';
import { ColorChoice } from '../components/ColorChoice';
import { categoryOfId, DEFS, isOther } from '../data';
import { t } from '../i18n';
import { MAX_NAME } from '../metrics/validate';
import { Button } from '../parts/Button';
import { Field } from '../parts/Field';
import { Sheet } from '../parts/Sheet';
import { MetricRefused } from '../repository/edit';
import { saveCategory } from '../settings/categories';
import { closeEditor } from './open';
import { issueText } from './say';

export function CategorySheet({ id }: { id: string }) {
  const form = useId();
  const [row] = useState(() => DEFS?.categories.find((c) => c.id === id));
  const [draft, setDraft] = useState({ name: row?.name ?? '', color: row?.color ?? null });
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  if (!row) return null;
  const other = isOther(row);
  const { slot } = categoryOfId(id);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    saveCategory(id, draft)
      .then(closeEditor)
      .catch((err: unknown) => {
        setSaving(false);
        setProblem(
          err instanceof MetricRefused
            ? err.issues.map(issueText).join(' ')
            : t('common.notSaved', { message: err instanceof Error ? err.message : String(err) }),
        );
      });
  };
  return (
    <Sheet
      title={t('menu.nameAndColour')}
      onClose={closeEditor}
      foot={
        <>
          <Button kind="text" onClick={closeEditor}>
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
          onChange={(e) => {
            setProblem('');
            setDraft({ ...draft, name: e.currentTarget.value });
          }}
        />
        <ColorChoice
          name={form + '-colour'}
          legend={t('settings.categories.color')}
          value={draft.color}
          onChange={(color) => setDraft({ ...draft, color })}
          none={{ label: t('settings.categories.autoColor'), color: slot ? `var(--cat-${slot})` : 'var(--quiet)' }}
        />
      </form>
    </Sheet>
  );
}
