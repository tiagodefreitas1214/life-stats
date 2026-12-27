// A line that opens something: its icon in a circle, its name with what it holds now under it, and the arrow that says
// it opens. Several stand in one card (OpenRows), a line between each two. The card that edits a metric is made of
// them, and so is the first page of Settings.
import type { ComponentProps, ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';

export const OpenRows = ({ children, ...rest }: ComponentProps<'div'>) => (
  <div className="surface openrows" {...rest}>
    {children}
  </div>
);

interface OpenRowProps extends Omit<ComponentProps<'button'>, 'name'> {
  icon: UiIconName;
  name: ReactNode;
  /** What it holds now, or what changes. */
  children?: ReactNode;
}

export function OpenRow({ icon, name, children, ...rest }: OpenRowProps) {
  return (
    <button type="button" className="openrow" {...rest}>
      <span className="openrow-icon">
        <UiIcon name={icon} />
      </span>
      <span className="openrow-words">
        <b>{name}</b> {children}
      </span>
      <UiIcon name="chevron-right" />
    </button>
  );
}
