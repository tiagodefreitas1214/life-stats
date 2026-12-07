// The views not yet ported to React (plan step 3.6 ports them one by one): their markup, what each draws when its
// tab opens, and how they start. Each port removes its lines here.
import { initCorr } from '../corrview.js';
import { initLog } from '../log.js';
import { renderMissing, renderReminder } from '../missing.js';
import { renderRecords } from '../recordsview.js';
import { renderSettings } from '../settings.js';
import { initStats, renderStats } from '../statsview.js';
import { initTimeline, renderTimeline } from '../timeline.js';
import missing from '../legacy/missing.html?raw';
import records from '../legacy/records.html?raw';
import settings from '../legacy/settings.html?raw';
import stats from '../legacy/stats.html?raw';
import timeline from '../legacy/timeline.html?raw';
import today from '../legacy/today.html?raw';
import type { Place } from './hash';
import type { View } from './views';

/** What is inside each section until its view is ported. */
export const MARKUP: Record<View, string> = { today, stats, records, timeline, missing, settings };

/** What each view draws when its tab opens. */
export const RENDER: Record<View, () => void> = {
  today: renderReminder,
  stats: renderStats,
  records: renderRecords,
  timeline: renderTimeline,
  missing: renderMissing,
  settings: renderSettings,
};

/** Start the old views once the data is loaded; Stats and correlations pick up their place from the address. */
export function startLegacyViews(at: Place) {
  initStats(at);
  initCorr(at);
  initLog();
  initTimeline();
}
