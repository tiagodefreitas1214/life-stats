// The line on every tab while the page shows the demo (step 5.13b): it says so, with "Start my own". That asks once,
// in a dialog that also offers the export (someone may have used the demo as their real log), then removes the demo
// below the Repository (repository/start.ts, which refuses on anything but the demo) and reloads on the welcome screen.
import { useEffect, useRef, useState } from 'react';
import { dataFiles } from '../backup/files';
import { t } from '../i18n';
import { exportNow } from '../settings/YourData';

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function DemoLine({ reload = () => location.reload() }: { reload?: () => void }) {
  const [asking, setAsking] = useState(false);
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

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (typeof node.showModal === 'function') node.showModal();
    else node.setAttribute('open', '');
    return () => {
      if (node.open && typeof node.close === 'function') node.close();
    };
  }, []);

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
      className="editor deleting"
      aria-labelledby="demo-question"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="ed-body">
        <h2 id="demo-question">{t('demo.question')}</h2>
        <p>{t('demo.questionText')}</p>
        <p className="del-export">
          <button
            type="button"
            className="textbtn"
            disabled={busy}
            onClick={() => void exportNow('json').then(setStatus)}
          >
            {t('demo.exportFirst')}
          </button>
        </p>
        <p className="hint">{t('demo.exportHint')}</p>
        <p className="hint" role="status">
          {status}
        </p>
      </div>
      <div className="ed-foot">
        <button type="button" disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </button>
        <span className="spacer" />
        <button type="button" className="danger" disabled={busy} onClick={() => void start()}>
          {t('demo.confirm')}
        </button>
      </div>
    </dialog>
  );
}
