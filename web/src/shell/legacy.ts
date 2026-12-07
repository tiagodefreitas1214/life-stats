// The views not yet ported to React (plan step 3.6 ports them one by one): their markup, what each draws when its
// tab opens, and how they start. Each port removes its lines here.
import { initCorr } from '../corrview.js';
import { initLog } from '../log.js';
import { renderMissing, renderReminder } from '../missing.js';
import { renderRecords } from '../recordsview.js';
import { initStats, renderStats } from '../statsview.js';
import { initTimeline, renderTimeline } from '../timeline.js';
import missing from '../legacy/missing.html?raw';
import records from '../legacy/records.html?raw';
import stats from '../legacy/stats.html?raw';
import timeline from '../legacy/timeline.html?raw';
import today from '../legacy/today.html?raw';
import type { Place } from './hash';
import type { View } from './views';

/** What is inside each section until its view is ported. */
export const MARKUP: Partial<Record<View, string>> = { today, stats, records, timeline, missing };

/** What each old view draws when its tab opens. */
export const RENDER: Partial<Record<View, () => void>> = {
  today: renderReminder,
  stats: renderStats,
  records: renderRecords,
  timeline: renderTimeline,
  missing: renderMissing,
};

/** Start the old views once the data is loaded; Stats and correlations pick up their place from the address. */
export function startLegacyViews(at: Place) {
  initStats(at);
  initCorr(at);
  initLog();
  initTimeline();
}
