// The handle a row is dragged by in Settings → Metrics (step 5.9d), with the mouse or a finger. Hidden from screen
// readers and out of the Tab order: the ↑ ↓ buttons beside it do the same for the keyboard.
import type { HandleProps } from '../components/useDragOrder';
import { t } from '../i18n';

export function DragHandle({ props }: { props: HandleProps }) {
  return (
    <span className="draghandle" aria-hidden="true" title={t('settings.metrics.drag')} {...props}>
      ⠿
    </span>
  );
}
