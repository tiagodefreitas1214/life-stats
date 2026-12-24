// In place of a part of Stats that has too few days to show anything: one line that says what is missing.
import type { ReactNode } from 'react';

export function NeedsMore({ children }: { children: ReactNode }) {
  return <p className="needsmore">{children}</p>;
}
