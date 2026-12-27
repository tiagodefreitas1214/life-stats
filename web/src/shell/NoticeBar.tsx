// The message bar at the bottom of the page (notice.ts): drawn once by App, always there and empty when there is no
// message, so a screen reader hears each new one (a polite live region; each view's own status is its "status"). Undo runs
// what the message offers; the cross closes it. It goes on its own after a while, but never while the pointer or the
// focus is on it.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Words } from '../editor/History';
import { t } from '../i18n';
import { UiIcon } from '../icons/UiIcon';
import { isAsking, subscribeOver } from '../parts/over';
import { closeNotice, getNotice, NOTICE_MS, subscribeNotice } from './notice';

export function NoticeBar() {
  const n = useSyncExternalStore(subscribeNotice, getNotice);
  const [held, setHeld] = useState(false);
  const [busy, setBusy] = useState(false);
  // Behind a question nobody can press Undo: its time doesn't run.
  const asking = useSyncExternalStore(subscribeOver, isAsking);
  const undo = useRef<HTMLButtonElement>(null);
  const id = n?.id;
  const focus = n?.focus ?? false;

  useEffect(() => {
    if (id !== undefined && focus) undo.current?.focus();
  }, [id, focus]);
  useEffect(() => {
    if (id === undefined || held || busy || asking) return;
    const timer = setTimeout(() => closeNotice(id), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [id, held, busy, asking]);

  return (
    <div
      className="noticebar"
      aria-live="polite"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
    >
      {n ? (
        <div className="noticebar-box" key={n.id}>
          <span className="grow">
            <Words pieces={n.words} />
          </span>
          {n.undo ? (
            <button
              ref={undo}
              className="textbtn"
              type="button"
              aria-label={n.undo.label}
              disabled={busy}
              onClick={() => {
                const run = n.undo!.run;
                setBusy(true);
                void run().finally(() => setBusy(false));
              }}
            >
              {n.undo.word ?? t('lifecycle.undo')}
            </button>
          ) : null}
          <button
            className="iconbtn"
            type="button"
            aria-label={t('lifecycle.close')}
            title={t('lifecycle.close')}
            onClick={() => closeNotice(n.id)}
          >
            <UiIcon name="x" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
