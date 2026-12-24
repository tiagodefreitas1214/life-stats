// "Important", with a pin, beside an important metric's name on the Log and in the days to fill in (step 5.10): a word,
// not only a sign, so a screen reader says it too. The star is only for a goal's ideal.
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';

export function ImportantMark({ on }: { on: boolean }) {
  return on ? (
    <span className="statemark importantmark">
      <UiIcon name="pin" lead />
      {t('common.important')}
    </span>
  ) : null;
}
