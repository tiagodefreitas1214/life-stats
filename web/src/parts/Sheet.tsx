// What opens over the page: from the bottom edge on a phone, in the middle on a wider window. One at a time, never over
// another. Escape closes it, and the focus goes back to what opened it (useModal).
import { useId, useRef, type ReactNode } from 'react';
import { useModal } from '../components/useModal';
import { t } from '../i18n';
import { IconButton } from './Button';

interface SheetProps {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Its buttons, always in view at the bottom. */
  foot?: ReactNode;
}

export function Sheet({ title, onClose, children, foot }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useModal(dialog, heading);
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={heading}
      onCancel={(e) => {
        // React takes it out: closed by the browser alone, it would stay in the page as a closed dialog.
        e.preventDefault();
        onClose();
      }}
    >
      <div className="sheet-head">
        <h2 id={heading} tabIndex={-1}>
          {title}
        </h2>
        <IconButton icon="x" label={t('editor.close')} onClick={onClose} />
      </div>
      <div className="sheet-body">{children}</div>
      {foot ? <div className="sheet-foot">{foot}</div> : null}
    </dialog>
  );
}
