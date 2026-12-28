// A row of a list in Settings: its handle where its order can change, its icon, its name with a line under it, and at its
// end its buttons and its "⋯". The head of a category's card is one too.
import type { ComponentProps, ReactNode } from 'react';
import type { HandleProps } from '../components/useDragOrder';
import type { Lifecycle } from '../editor/lifecycle';
import { t } from '../i18n';
import { Button } from '../parts/Button';
import { DragHandle } from './DragHandle';

interface RowProps extends Omit<ComponentProps<'li'>, 'name'> {
  handle?: HandleProps;
  /** Its icon, or a category's dot. */
  mark?: ReactNode;
  name: string;
  /** The line under its name; the user's own words, when `own`. */
  line?: ReactNode;
  own?: boolean;
  children?: ReactNode;
}

export function Row({ handle, mark, name, line, own, children, ...li }: RowProps) {
  return (
    <li className="set-row" data-moves={li.id} {...li}>
      {handle ? <DragHandle props={handle} /> : null}
      {mark}
      <div className="set-words" data-about="">
        <b data-user-text data-name="">
          {name}
        </b>
        {line ? <span data-user-text={own || undefined}>{line}</span> : null}
      </div>
      <div className="set-ends">{children}</div>
    </li>
  );
}

interface HeadProps {
  id: string;
  mark?: ReactNode;
  handle?: HandleProps;
  name: string;
  /** False for "Other", and for a template's group without a name of the user's. */
  own: boolean;
  count?: number;
  line?: ReactNode;
  children?: ReactNode;
}

/** What names a category's card: its head's name, where the page marks it as the user's own words. */
export const namedBy = (head: string) => ({ 'aria-labelledby': head + '-name' });

/** The first line of a category's card: its name, and how many metrics it has. */
export function CardHead({ id, mark, handle, name, own, count, line, children }: HeadProps) {
  return (
    <div className="set-row set-cathead" id={id}>
      {handle ? <DragHandle props={handle} /> : null}
      {mark}
      <div className="set-words" data-about="">
        <span className="set-catname">
          <h3 id={id + '-name'} data-user-text={own || undefined} data-name="">
            {name}
          </h3>
          {count === undefined ? null : <span>{count}</span>}
        </span>
        {line ? <span>{line}</span> : null}
      </div>
      <div className="set-ends">{children}</div>
    </div>
  );
}

/** "Use again" and "Restore": the button that brings one back, at once and with Undo in the message. */
export const BackButton = ({ action, label, onClick }: { action: Lifecycle; label: string; onClick: () => void }) => (
  <Button data-state={action} aria-label={label} onClick={onClick}>
    {t('lifecycle.' + action)}
  </Button>
);
