// The line on every tab while the page shows the demo (step 5.13b): it says so, with "Start my own". That asks once,
// in a dialog that also offers the export (someone may have used the demo as their real log), then removes the demo
// below the Repository (repository/start.ts, which refuses on anything but the demo) and reloads on the welcome screen.
// The demo in memory, seen beside data this version can't read, says what happens to its changes and has the way out.
import { useRef, useState } from 'react';
import { dataFiles, hasDataFiles } from '../backup/files';
import { t } from '../i18n';
import { Button } from '../parts/Button';
import { exportNow } from '../settings/YourData';
import { useModal } from '../components/useModal';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function DemoLine({ reload = () => location.reload() }: { reload?: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!hasDataFiles())
    return (
      <div className="demoline" role="note">
        <span>{t('demo.inMemory')}</span>
        <button type="button" className="textbtn" onClick={reload}>
          {t('demo.leave')}
        </button>
      </div>
    );
  return (
    <div className="demoline" role="note">
      <span>{t('demo.line')}</span>
      <button type="button" className="textbtn" onClick={() => setAsking(true)}>
        {t('demo.start')}
      </button>
      {asking ? <StartOwnDialog onClose={() => setAsking(false)} reload={reload} /> : null}
    </div>
  );
}

function StartOwnDialog({ onClose, reload }: { onClose: () => void; reload: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useModal(dialog);

  async function start() {
    setBusy(true);
    try {
      await dataFiles().startOwn();
      reload();
    } catch (e) {
      setStatus(t('demo.failed', { message: messageOf(e) }));
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="editor asking"
      aria-labelledby="demo-question"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="ed-body">
        <h2 id="demo-question">{t('demo.question')}</h2>
        <p>{t('demo.questionText')}</p>
        <div className="copybox">
          <p>{t('demo.exportHint')}</p>
          <Button disabled={busy} onClick={() => void exportNow('json').then(setStatus)}>
            {t('demo.exportFirst')}
          </Button>
        </div>
        <p className="hint" role="status">
          {status}
        </p>
      </div>
      <div className="ed-foot">
        <Button disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button kind="danger" saving={busy} onClick={() => void start()}>
          {t('demo.confirm')}
        </Button>
      </div>
    </dialog>
  );
}
