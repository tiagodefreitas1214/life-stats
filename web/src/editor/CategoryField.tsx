// The category a metric is in, chosen from a list whose last line makes a new one, with its name and colour under it.
import type { CSSProperties } from 'react';
import { colorVar, isColor } from '../colors';
import { CatDot } from '../components/CatDot';
import { ColorChoice } from '../components/ColorChoice';
import { categoryColor, categoryLabel, DEFS, isOther, nextCategoryColor, nextSlotColor, ownLabel } from '../data';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { MAX_NAME } from '../metrics/validate';
import { newId } from '../model/ids';
import { Option, Select } from '../parts/Select';
import { Field, inputId, TextBox } from './fields';
import type { ScreenProps } from './screen';

/** The colour of a category's dot in a list. */
const dotVars = (color: string) => ({ '--cat': color }) as CSSProperties;

/** The choice for a category made here: not a category's id. */
const NEW = 'new-category';

/**
 * The category: each live one in use in its order, "Other" where it was put (a metric in it has none), then "New category…",
 * which shows a name box and a colour. That category is saved with the metric, so cancelling leaves none behind.
 */
export function CategoryField({ form, change, problems }: Pick<ScreenProps, 'form' | 'change' | 'problems'>) {
  // An archived category only for the metric already in it (an archived one, being edited).
  const categories = DEFS?.categories.filter((c) => c.archived_at === null || c.id === form.categoryId) ?? [];
  const made = form.newCategory && form.categoryId === form.newCategory.id ? form.newCategory : null;
  // A template's group not among the categories yet (step 5.13a): offered by its name, made with the metric.
  const group = form.newCategory?.key ? form.newCategory : null;
  const pick = (value: string) => {
    if (value !== NEW) return change({ categoryId: value || null });
    const next =
      form.newCategory && !form.newCategory.key
        ? form.newCategory
        : { id: newId(), name: '', color: nextCategoryColor() };
    change({ categoryId: next.id, newCategory: next });
    requestAnimationFrame(() => document.getElementById(inputId('new_category'))?.focus());
  };
  const edit = (p: Partial<NonNullable<typeof made>>) => change({ newCategory: { ...made!, ...p } });
  return (
    <>
      <Field field="categoryId" label={t('editor.save.category')} problems={problems}>
        <Select id={inputId('categoryId')} value={made && !made.key ? NEW : (form.categoryId ?? '')} onChange={pick}>
          {categories.map((c) => (
            <Option
              key={c.id}
              value={isOther(c) ? '' : c.id}
              text={categoryLabel(c)}
              mark={<CatDot />}
              style={dotVars(categoryColor(c.id))}
              userText={ownLabel(c)}
            />
          ))}
          {categories.some(isOther) ? null : <Option value="" text={t('common.other')} />}
          {group ? (
            <Option
              value={group.id}
              text={categoryLabel({ ...group, key: group.key ?? null })}
              mark={<CatDot />}
              style={dotVars(isColor(group.color) ? colorVar(group.color) : nextSlotColor())}
            />
          ) : null}
          <Option value={NEW} text={t('editor.save.newCategory')} mark={<UiIcon name="plus" />} />
        </Select>
      </Field>
      {made && !made.key ? (
        <div className="ed-newcat">
          <Field
            field="new_category"
            label={t('editor.save.newCategoryName')}
            hint={t('editor.save.newCategoryHint')}
            problems={problems}
          >
            <TextBox
              field="new_category"
              value={made.name}
              maxLength={MAX_NAME}
              userText
              problems={problems}
              onChange={(name) => edit({ name })}
            />
          </Field>
          <ColorChoice
            name="ed-newcat-color"
            legend={t('editor.save.newCategoryColor')}
            value={made.color}
            onChange={(color) => edit({ color })}
            none={{ label: t('settings.categories.autoColor'), color: nextSlotColor() }}
          />
        </div>
      ) : null}
    </>
  );
}
