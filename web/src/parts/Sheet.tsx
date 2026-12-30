// What opens over the page: from the bottom edge on a phone, in the middle on a wider window. One at a time: only the
// calendar and a question may stand over another. Escape and the browser's Back close it (over.ts), and the focus goes back
// to what opened it (useModal).
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { closesWith, useModal } from '../components/useModal';
import { t } from '../i18n';
import { useSlide } from '../motion';
import { IconButton } from './Button';
import { useOver } from './useOver';

interface SheetProps {
  title: ReactNode;
  /** A sign before the title: a goal's icon. */
  sign?: ReactNode;
  /** A quiet line under the title: whose it is, or the one thing to know before anything else. */
  sub?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Its buttons, always in view at the bottom. */
  foot?: ReactNode;
  /** A message over its content, just above its foot: the page's own is behind it. */
  message?: ReactNode;
  /** It is a step of its own in the browser's history, and Back leaves it (over.ts). */
  step?: boolean;
  /** The way back from a second page of it, before its title. Escape and the browser's Back take it too. */
  onBack?: () => void;
  /** Which of its pages this is, where it has more than two: the first is 0. */
  page?: number;
  /** A press beside it closes it too: only where there is nothing in it to lose. */
  closesOutside?: boolean;
  /** For something small on a phone, as the calendar: its title is only read out, it has no ✕, and a press beside it
   * closes it. */
  bare?: boolean;
  /** Drawn behind what it holds and never cut by its edge: the confetti of a celebration. */
  behind?: ReactNode;
  /** One of the app's own questions: QuestionSheet.tsx draws it, and says itself that it is open. */
  question?: boolean;
}

/** The focus starts on its title, or where what it holds says with `data-first`. */
export function Sheet({
  title,
  sign,
  sub,
  onClose,
  children,
  foot,
  message,
  step = false,
  onBack,
  page = onBack ? 1 : 0,
  bare = false,
  closesOutside = bare,
  behind,
  question = false,
}: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const body = useId();
  const startedOutside = useRef(false);
  const leave = onBack ?? onClose;
  useOver(leave, { enabled: !question, step: step && !onBack });
  useModal(dialog, heading);
  const held = useRef<HTMLDivElement>(null);
  usePageOf(heading, page, held);
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }, []);
  /** On the page behind it, which the browser gives to the dialog itself. */
  const isOutside = (e: { target: EventTarget; currentTarget: HTMLElement; clientX: number; clientY: number }) => {
    if (e.target !== e.currentTarget) return false;
    const box = e.currentTarget.getBoundingClientRect();
    return e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
  };
  return (
    <dialog
      ref={dialog}
      className={'sheet' + (bare ? ' is-bare' : '') + (question ? ' is-question' : '')}
      role={question ? 'alertdialog' : undefined}
      aria-labelledby={heading}
      aria-describedby={question ? body : sub ? heading + '-sub' : undefined}
      {...closesWith(leave)}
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
        <SheetHead id={heading} title={title} sign={sign} sub={sub} onClose={onClose} onBack={onBack} />
      )}
      {behind}
      <div className="sheet-body" id={body} key={page} ref={held}>
        {children}
      </div>
      {message ? <div className="sheet-message">{message}</div> : null}
      {foot ? <div className="sheet-foot">{foot}</div> : null}
    </dialog>
  );
}

/** Another page of what is open slides in, and is read from its title; so is the one before after going back. */
export function usePageOf(heading: string, page: number, held: RefObject<Element | null>) {
  useSlide(held, page);
  const at = useRef(page);
  useEffect(() => {
    if (at.current === page) return;
    at.current = page;
    document.getElementById(heading)?.focus();
  }, [heading, page]);
}

/** The title and the ✕, and before it the way back: also of a panel that opens over a part of the page. */
export function SheetHead(p: { id: string } & Pick<SheetProps, 'title' | 'sign' | 'sub' | 'onClose' | 'onBack'>) {
  return (
    <div className="sheet-head">
      {p.onBack ? <IconButton icon="arrow-left" label={t('editor.back')} onClick={p.onBack} /> : null}
      {p.sign}
      <div className="sheet-title">
        <h2 id={p.id} tabIndex={-1}>
          {p.title}
        </h2>
        {p.sub ? <p id={p.id + '-sub'}>{p.sub}</p> : null}
      </div>
      <IconButton icon="x" label={t('editor.close')} onClick={p.onClose} />
    </div>
  );
}
