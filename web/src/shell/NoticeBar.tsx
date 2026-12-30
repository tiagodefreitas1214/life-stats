// The message bar at the bottom of the page (notice.ts): drawn once by App, always there and empty when there is no
// message, so a screen reader hears each new one (a polite live region; each view's own status is its "status"). Undo runs
// what the message offers; the cross closes it. It goes on its own after a while, but never while the pointer or the
// focus is on it, nor behind something open over the page. A sheet that stays open after something is saved in it has one of
// its own, and then the page's is empty.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Words } from '../editor/Words';
import { t } from '../i18n';
import { Button, IconButton } from '../parts/Button';
import { isMenuOpen } from '../parts/Menu';
import { isAsking, isSomethingOpen, subscribeOver } from '../parts/over';
import { closeNotice, getNotice, isInSheet, NOTICE_MS, shownInSheet, subscribeNotice } from './notice';

/**
 * A message comes once the save ends, which on a slow computer is after the next press: a menu opened meanwhile would
 * close as it lost the focus, and what is being typed would go to Undo.
 */
const isBusyElsewhere = (): boolean =>
  isMenuOpen() || (document.activeElement?.matches('input, textarea, select') ?? false);

export function NoticeBar({ inSheet = false }: { inSheet?: boolean }) {
  const n = useSyncExternalStore(subscribeNotice, () => (inSheet || !isInSheet() ? getNotice() : null));
  useEffect(() => (inSheet ? shownInSheet() : undefined), [inSheet]);
  const [held, setHeld] = useState(false);
  const [busy, setBusy] = useState(false);
  // Behind a question or a sheet nobody can press Undo: its time doesn't run.
  const behind = useSyncExternalStore(subscribeOver, inSheet ? isAsking : isSomethingOpen);
  const undo = useRef<HTMLButtonElement>(null);
  const id = n?.id;
  const focus = n?.focus ?? false;

  useEffect(() => {
    if (id !== undefined && focus && !isBusyElsewhere()) undo.current?.focus();
  }, [id, focus]);
  useEffect(() => {
    if (id === undefined || held || busy || behind) return;
    const timer = setTimeout(() => closeNotice(id), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [id, held, busy, behind]);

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
            <Button
              ref={undo}
              aria-label={n.undo.label}
              disabled={busy}
              onClick={() => {
                const run = n.undo!.run;
                setBusy(true);
                void run().finally(() => setBusy(false));
              }}
            >
              {n.undo.word ?? t('lifecycle.undo')}
            </Button>
          ) : null}
          <IconButton icon="x" label={t('lifecycle.close')} onClick={() => closeNotice(n.id)} />
        </div>
      ) : null}
    </div>
  );
}
