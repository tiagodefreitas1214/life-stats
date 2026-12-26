// How a goal did: its sign and its word, always together, never the colour alone (design.md).
import { UiIcon } from '../icons/UiIcon';
import { statusIcon, statusWord, type Side, type Status } from '../stats';

interface Props {
  status: Status;
  open?: boolean;
  /** Which way it fell short: below its goal, or past its limit. */
  side: Side;
}

export function StatusMark({ status, open, side }: Props) {
  return (
    <>
      <StatusSign status={status} open={open} side={side} />
      {statusWord(status, open, side)}
    </>
  );
}

/** The sign alone, for a place whose own name says the word (a month's cell). */
export function StatusSign({ status, open = false, side }: Props) {
  const icon = statusIcon(status, open, side);
  return icon ? <UiIcon name={icon} lead /> : null;
}
