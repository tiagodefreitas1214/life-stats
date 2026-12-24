// "Pause everything…", at the foot of the Log and in Settings → Metrics (step 5.11a). A category's own pause is in the
// menu its name opens on the Log (log/Category.tsx).
import { t } from '../i18n';
import { Button } from '../parts/Button';
import { openPause } from './open';
import { metricsIn, pausedToday, resumeNow, type PauseFor } from './pause';

/** "Pause everything…", or "Resume everything" once every metric in use is paused today. */
export function PauseEverything() {
  const f: PauseFor = { scope: { everything: true }, name: '' };
  const metrics = metricsIn(f.scope);
  if (!metrics.length) return null;
  const all = metrics.every(pausedToday);
  return (
    <Button
      kind="text"
      icon={all ? 'circle-play' : 'circle-pause'}
      onClick={() => (all ? void resumeNow(f) : openPause({ for: f, options: {} }))}
    >
      {t(all ? 'pause.resumeEverything' : 'pause.everything')}
    </Button>
  );
}
