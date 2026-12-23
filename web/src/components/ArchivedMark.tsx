// The small "Archived" beside an archived metric's name in Stats, Records and the Timeline: it is no longer asked for
// on the Log, but its days still count where they are shown.
import { isArchived } from '../data';
import { t } from '../i18n';
import type { MetricDef } from '../metrics/defs';

export function ArchivedMark({ def }: { def: MetricDef }) {
  return isArchived(def) ? <span className="statemark">{t('lifecycle.archived')}</span> : null;
}
