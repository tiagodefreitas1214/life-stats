// The "★ Important" beside an important metric's name on the Log and in Missing data (step 5.10): a word, not only
// a colour, so a screen reader says it too; the star itself is hidden from it.
import { t } from '../i18n';

export function ImportantMark({ on }: { on: boolean }) {
  return on ? (
    <span className="statemark importantmark">
      <span aria-hidden="true">★</span> {t('common.important')}
    </span>
  ) : null;
}
