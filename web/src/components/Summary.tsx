// The line that opens and closes a section (a <details>), with the interface's own chevron in place of the browser's
// triangle: down while closed, up while open.
import type { ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';

export function Summary({ children }: { children: ReactNode }) {
  return (
    <summary className="fold">
      {children}
      <UiIcon name="chevron-down" />
    </summary>
  );
}
