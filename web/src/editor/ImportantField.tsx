// "Important": first in its category on the Log, and in the days to fill in; in a card of its own.
import { DEFS, isArchived } from '../data';
import { t } from '../i18n';
import { isImportant } from '../metrics/defs';
import { SwitchField } from './fields';
import type { ScreenProps } from './screen';

/** From this many other important metrics on, the sentence shows (step 5.10: "from the sixth one"). */
const TOO_MANY_IMPORTANT = 5;

/** How many metrics other than `self` are important and still asked for (not archived). */
const importantOthers = (self: string | null): number =>
  (DEFS?.metrics ?? []).filter((d) => d.metric.id !== self && isImportant(d) && !isArchived(d)).length;

/** The switch, what it does, and, from the sixth important one, a word against making everything important. */
export function ImportantField({ form, change, self }: Pick<ScreenProps, 'form' | 'change'> & { self: string | null }) {
  const others = form.important ? importantOthers(self) : 0;
  return (
    <section className="surface cr-details" aria-label={t('editor.save.important')}>
      <SwitchField
        field="important"
        on={form.important}
        label={t('editor.save.important')}
        hint={
          <>
            {t('editor.save.importantHint')}
            <span role="status">
              {others >= TOO_MANY_IMPORTANT ? ' ' + t('editor.save.tooImportant', { count: others }) : ''}
            </span>
          </>
        }
        onChange={(important) => change({ important })}
      />
    </section>
  );
}
