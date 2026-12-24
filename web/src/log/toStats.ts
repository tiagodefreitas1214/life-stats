// From a metric's ring on the Log to that metric in Stats (design.md, "From the ring to Stats"). It never logs a value:
// what is being typed is saved first, and while it can't be, the Log stays open and says so, with Retry.
import { today } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';
import { showView } from '../nav';
import { closeNotice, showNotice } from '../shell/notice';
import { openAround } from '../stats/place';
import { flushSave, getDayState } from './session';

let going = false;

export async function openInStats(def: MetricDef): Promise<void> {
  if (going) return; // a second press while the first one saves would be a second step back
  going = true;
  try {
    const { metric } = def;
    const place = { y: window.scrollY, metric: metric.id };
    if (!(await flushSave())) {
      const { status } = getDayState();
      const why = status.kind === 'failed' ? status.message : '';
      showNotice([{ text: t('common.notSaved', { message: why }) }], {
        label: t('log.retry'),
        word: t('log.retry'),
        run: () => openInStats(def),
      });
      return;
    }
    closeNotice();
    const day = getDayState().day ?? today();
    openAround(def, day);
    await showView('stats', { from: { ...place, day } });
    // The ring that had the focus is hidden now. The chart takes it, and comes into view where it starts lower down.
    document.getElementById('chart-panel')?.focus();
  } finally {
    going = false;
  }
}
