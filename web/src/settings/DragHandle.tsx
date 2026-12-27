// The handles rows are put in order by, with the mouse or a finger (components/useDragOrder.ts).
import type { KeyboardEvent } from 'react';
import type { HandleProps } from '../components/useDragOrder';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';

/**
 * Of a row with a "⋯", whose Move up and Move down do the same for the keyboard: so it is hidden from screen readers, and
 * out of the Tab order.
 */
export const DragHandle = ({ props }: { props: HandleProps }) => (
  <span className="draghandle" aria-hidden="true" title={t('settings.metrics.drag')} {...props}>
    <UiIcon name="grip-vertical" />
  </span>
);

interface PlaceHandleProps {
  props: HandleProps;
  name: string;
  /** From 0. */
  place: number;
  count: number;
  onMove: (place: number) => void;
}

/** Of a row without a menu: the arrow keys move it, and as a slider its new place is read out each time. */
export function PlaceHandle({ props, name, place, count, onMove }: PlaceHandleProps) {
  const last = count - 1;
  const onKeyDown = (e: KeyboardEvent) => {
    const to = {
      ArrowUp: place - 1,
      ArrowLeft: place - 1,
      ArrowDown: place + 1,
      ArrowRight: place + 1,
      Home: 0,
      End: last,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to >= 0 && to <= last && to !== place) onMove(to);
  };
  return (
    <span
      className="draghandle"
      role="slider"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t('settings.lists.place', { name })}
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={place + 1}
      aria-valuetext={t('settings.lists.placeOf', { place: place + 1, count })}
      title={t('settings.lists.drag')}
      onKeyDown={onKeyDown}
      {...props}
    >
      <UiIcon name="grip-vertical" />
    </span>
  );
}
