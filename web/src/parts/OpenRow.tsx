// A line that opens something: its icon in a circle, its name with what it holds now under it, and the arrow that says
// it opens. Several stand in one card (OpenRows), a line between each two. The cards that edit a metric or a year goal are
// made of them, and so is the first page of Settings. One that only says something (StillRow) has no arrow.
import type { ComponentProps, ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';

export const OpenRows = ({ children, ...rest }: ComponentProps<'div'>) => (
  <div className="surface openrows" {...rest}>
    {children}
  </div>
);

interface RowSaid {
  icon: UiIconName;
  name: ReactNode;
  /** What it holds now, or what changes. */
  children?: ReactNode;
}
type OpenRowProps = Omit<ComponentProps<'button'>, 'name'> & RowSaid;

export function OpenRow({ icon, name, children, ...rest }: OpenRowProps) {
  return (
    <button type="button" className="openrow" {...rest}>
      <RowWords icon={icon} name={name}>
        {children}
      </RowWords>
      <UiIcon name="chevron-right" />
    </button>
  );
}

/** A line that opens nothing: what it says can't be changed there. */
export const StillRow = (said: RowSaid) => (
  <div className="openrow is-still">
    <RowWords {...said} />
  </div>
);

const RowWords = ({ icon, name, children }: RowSaid) => (
  <>
    <span className="openrow-icon">
      <UiIcon name={icon} />
    </span>
    <span className="openrow-words">
      <b>{name}</b> {children}
    </span>
  </>
);
