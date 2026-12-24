// What the open day's saving says: "Saving…", "Saved for 8 Dec at 21:40". In the top bar on a laptop, always in view, and
// at the foot of the Log on a phone. A save that failed is a message of its own instead (SaveFailed), which stays in view
// at the bottom of the window with its Retry wherever the page is.
import { useSyncExternalStore } from 'react';
import { StatusLine } from '../components/StatusLine';
import { t } from '../i18n';
import { Button } from '../parts/Button';
import { Message } from '../parts/surfaces';
import { saveOutcome, type SaveState } from './model';
import { flushSave, getDayState, subscribeDay } from './session';

const failed = (s: SaveState) => s.kind === 'failed' || s.kind === 'deleteFailed';

export function SaveStatus() {
  const { day, status } = useSyncExternalStore(subscribeDay, getDayState);
  if (day && failed(status)) return null;
  return <StatusLine id="savestate" outcome={day ? saveOutcome(status) : { text: '', done: false }} />;
}

export function SaveFailed() {
  const { status, retry } = useSyncExternalStore(subscribeDay, getDayState);
  if (!failed(status)) return null;
  return (
    <div className="savefail" role="alert">
      <Message
        tone="wrong"
        actions={
          retry ? (
            <Button kind="text" id="save" onClick={() => void flushSave()}>
              {t('log.retry')}
            </Button>
          ) : null
        }
      >
        {saveOutcome(status).text}
      </Message>
    </div>
  );
}
