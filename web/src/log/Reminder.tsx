// The quiet line at the top of the Log tab: days of the last week with required values still blank. Empty when they
// are complete.
import { CONFIG, today } from '../data';
import { t } from '../i18n';
import { missingDays } from '../missing/days';
import { showView } from '../nav';
import { addDays, shortDate, weekdayShort } from '../util';
import { goDay } from './session';

export function Reminder() {
  const from = CONFIG ? addDays(today(), -7) : null;
  const recent = from ? missingDays().filter((x) => x.day >= from) : [];
  return (
    <div id="missing-note">
      {recent.length ? (
        <div className="reminder">
          <span>{t('log.missing')}</span>
          {recent.map((x) => (
            <button key={x.day} type="button" className="linkbtn" onClick={() => void goDay(x.day)}>
              {weekdayShort(x.day) + ' ' + shortDate(x.day)}
            </button>
          ))}
          <button type="button" className="linkbtn" onClick={() => void showView('missing')}>
            {t('log.seeAll')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
