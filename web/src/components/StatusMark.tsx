// How a goal did: its sign and its word, always together, never the colour alone (design.md).
import { UiIcon } from '../icons/UiIcon';
import { statusIcon, statusWord, type Status } from '../stats';

interface Props {
  status: Status;
  open?: boolean;
}

export function StatusMark({ status, open }: Props) {
  return (
    <>
      <StatusSign status={status} open={open} />
      {statusWord(status, open)}
    </>
  );
}

/** The sign alone, for a place whose own name says the word (a month's cell). */
export function StatusSign({ status, open }: Props) {
  const icon = statusIcon(status, open);
  return icon ? <UiIcon name={icon} lead /> : null;
}
