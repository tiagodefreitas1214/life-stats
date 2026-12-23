// The pause's buttons beside what they pause (step 5.11a): a category's "Pause…" on the Log, and "Pause everything…"
// under the Log's cards and in Settings → Metrics. Each turns into Resume once every metric it is for is paused today.
import type { CategoryWithSlot } from '../data';
import { t } from '../i18n';
import { openPause } from './open';
import { metricsIn, pausedToday, resumeNow, type PauseFor } from './pause';

/**
 * A category's "Pause…" on the Log, or "Resume" once every metric of it in use is paused today. Not there for an
 * "Other" the definitions don't hold.
 */
export function CategoryPause({ cat }: { cat: CategoryWithSlot }) {
  if (cat.id === null) return null;
  const f: PauseFor = { scope: { category: cat.id }, name: cat.label };
  const metrics = metricsIn(f.scope);
  const all = metrics.length > 0 && metrics.every(pausedToday);
  return (
    <button
      className="textbtn catpause"
      type="button"
      aria-label={t(all ? 'pause.resumeCategoryLabel' : 'pause.categoryLabel', { name: cat.label })}
      onClick={() => (all ? void resumeNow(f) : openPause({ for: f, options: {} }))}
    >
      {t(all ? 'pause.resume' : 'pause.menu')}
    </button>
  );
}

/** "Pause everything…" under the cards, or "Resume everything" once every metric in use is paused today. */
export function PauseEverything() {
  const f: PauseFor = { scope: { everything: true }, name: '' };
  const metrics = metricsIn(f.scope);
  if (!metrics.length) return null;
  const all = metrics.every(pausedToday);
  return (
    <button
      className="textbtn pauseall"
      type="button"
      onClick={() => (all ? void resumeNow(f) : openPause({ for: f, options: {} }))}
    >
      {t(all ? 'pause.resumeEverything' : 'pause.everything')}
    </button>
  );
}
