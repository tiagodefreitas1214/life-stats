// A number that changes while the user presses or drags, in a box that keeps one width (step 5.14): the widest texts
// it can show are drawn unseen in the same grid cell, in its own font (`.steady` in styles/log-rows.css), so nothing beside it
// moves as it changes. Only the number shown is in the page's text and reaches a screen reader: the widest texts are
// CSS-generated and hidden.
import type { HTMLAttributes, ReactNode } from 'react';

interface SteadyProps extends HTMLAttributes<HTMLSpanElement> {
  /** The widest texts the box can show: one or two (when it can't be known which is wider, as "-1.00" and "10.00"). */
  widest: readonly [string] | readonly [string, string];
  children: ReactNode;
}

export function Steady({ widest, className, children, ...rest }: SteadyProps) {
  return (
    <span
      {...rest}
      className={'steady' + (className ? ' ' + className : '')}
      data-widest={widest[0]}
      data-widest2={widest[1] ?? ''}
    >
      <span>{children}</span>
    </span>
  );
}
