// What opens over the page: from the bottom edge on a phone, in the middle on a wider window. One at a time: only the
// calendar and a question may stand over another. Escape closes it, and the focus goes back to what opened it (useModal).
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useModal } from '../components/useModal';
import { t } from '../i18n';
import { IconButton } from './Button';

interface SheetProps {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Its buttons, always in view at the bottom. */
  foot?: ReactNode;
  /** The way back from a second page of it, before its title. */
  onBack?: () => void;
  /** A press beside it closes it too: only where there is nothing in it to lose. */
  closesOutside?: boolean;
  /** For something small on a phone, as the calendar: its title is only read out, it has no ✕, and a press beside it
   * closes it. The focus starts where its content says with `data-first`. */
  bare?: boolean;
}

export function Sheet({ title, onClose, children, foot, onBack, bare = false, closesOutside = bare }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const startedOutside = useRef(false);
  useModal(dialog, heading);
  usePageOf(heading, !!onBack);
  useEffect(() => {
    if (bare) dialog.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }, [bare]);
  /** On the page behind it, which the browser gives to the dialog itself. */
  const isOutside = (e: { target: EventTarget; currentTarget: HTMLElement; clientX: number; clientY: number }) => {
    if (e.target !== e.currentTarget) return false;
    const box = e.currentTarget.getBoundingClientRect();
    return e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
  };
  return (
    <dialog
      ref={dialog}
      className={'sheet' + (bare ? ' is-bare' : '')}
      aria-labelledby={heading}
      onCancel={(e) => {
        // React takes it out: closed by the browser alone, it would stay in the page as a closed dialog.
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => (startedOutside.current = isOutside(e))}
      onClick={(e) => {
        if (closesOutside && startedOutside.current && isOutside(e)) onClose();
      }}
    >
      {bare ? (
        <h2 id={heading} hidden>
          {title}
        </h2>
      ) : (
        <SheetHead id={heading} title={title} onClose={onClose} onBack={onBack} />
      )}
      <div className="sheet-body" key={String(!!onBack)}>
        {children}
      </div>
      {foot ? <div className="sheet-foot">{foot}</div> : null}
    </dialog>
  );
}

/** A second page of what is open is read from its title, and so is the first one after going back. */
export function usePageOf(heading: string, second: boolean) {
  const at = useRef(second);
  useEffect(() => {
    if (at.current === second) return;
    at.current = second;
    document.getElementById(heading)?.focus();
  }, [heading, second]);
}

/** The title and the ✕, and before it the way back: also of a panel that opens over a part of the page. */
export function SheetHead(p: { id: string } & Pick<SheetProps, 'title' | 'onClose' | 'onBack'>) {
  return (
    <div className="sheet-head">
      {p.onBack ? <IconButton icon="arrow-left" label={t('editor.back')} onClick={p.onBack} /> : null}
      <h2 id={p.id} tabIndex={-1}>
        {p.title}
      </h2>
      <IconButton icon="x" label={t('editor.close')} onClick={p.onClose} />
    </div>
  );
}
