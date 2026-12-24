// What a view says about the last thing it did ("Saving…", "Saved", "Not saved: …"), read out as it changes. A thing
// that went through has a check before its words.
import { UiIcon } from '../icons/UiIcon';

export interface Outcome {
  text: string;
  done: boolean;
}
/** Words with no check: still going, or it failed. */
export const said = (text: string): Outcome => ({ text, done: false });
/** It went through. */
export const wentThrough = (text: string): Outcome => ({ text, done: true });

export function StatusLine({ outcome, id }: { outcome: Outcome; id?: string }) {
  return (
    <span className="savestate" id={id} role="status">
      {outcome.done ? <UiIcon name="check" lead /> : null}
      {outcome.text}
    </span>
  );
}
