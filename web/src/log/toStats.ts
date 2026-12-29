// From a metric's ring on the Log to that metric in Stats (design/log.md, "From the ring to Stats"). It never logs a
// value: an open row closes with nothing stored, and says so. What was answered and isn't written yet is written first,
// and while it can't be, the Log stays open and says so, with Retry.
import { today } from '../data';
import type { MetricDef } from '../metrics/defs';
import { showView } from '../nav';
import { openAround } from '../stats/place';
import { closeRow, flushSave, getDayState } from './session';

let going = false;

export async function openInStats(def: MetricDef): Promise<void> {
  if (going) return; // a second press while the first one saves would be a second step back
  going = true;
  try {
    const { metric } = def;
    const place = { y: window.scrollY, metric: metric.id };
    closeRow();
    if (!(await flushSave())) return; // the Log says "Not saved", with Retry (SaveStatus.tsx)
    const day = getDayState().day ?? today();
    openAround(def, day);
    await showView('stats', { from: { ...place, day } });
    // The ring that had the focus is hidden now. The chart takes it, and comes into view where it starts lower down.
    document.getElementById('chart-panel')?.focus();
  } finally {
    going = false;
  }
}
