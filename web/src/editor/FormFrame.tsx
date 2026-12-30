// The dialog a form is filled in, a creator's steps or the card that edits: one of one size, with what is being made and the ✕
// over it, what is asked now, and the buttons under it. Each place of it starts from its top and says where it is: its
// heading takes the focus. What it opens to choose from is a page of the same dialog, in the place of all that, with its way
// back.
import { useEffect, useRef, type ReactNode } from 'react';
import { closesWith, useModal } from '../components/useModal';
import { t } from '../i18n';
import { useSlide } from '../motion';
import { IconButton } from '../parts/Button';
import { SheetHead } from '../parts/Sheet';

/** A page over the form: from the first one, `page` is 1. */
export interface FramePage {
  page: number;
  title: ReactNode;
  sub: ReactNode;
  onBack: () => void;
  foot: ReactNode;
  children: ReactNode;
}

interface FormFrameProps {
  /** What is being made or changed, over its heading. */
  title: ReactNode;
  /** The user wrote it. */
  own?: boolean;
  /** Said whole, on as many lines as it takes; else cut at the end of one. */
  whole?: boolean;
  /** The dialog is called by its title; else by the heading of the place on screen. */
  named?: boolean;
  /** Beside the title and the ✕: the steps. */
  nav?: ReactNode;
  /** Where in the form this is: a change slides, to the right for a higher one. */
  place: number;
  heading: string;
  /** The heading only says what is under it, or is only read out. */
  headingClass?: string;
  /** The id of what has the focus as it opens. */
  first: string;
  /** The id of what takes the focus in a new place, when it isn't the heading. */
  landsOn?: () => string | null;
  /** The ✕. */
  onClose: () => void;
  /** Escape. */
  onEscape: () => void;
  /** The buttons. */
  foot: ReactNode;
  children: ReactNode;
  over?: FramePage | null;
  /** A message over what it holds: the page's own is behind it. */
  message?: ReactNode;
}

export const HEADING = 'ed-heading';
const TITLE = 'ed-title';
/** After every place of a form, so a page over it always comes from the right. */
const OVER = 10;

export function FormFrame(p: FormFrameProps) {
  const { over = null } = p;
  const dialog = useRef<HTMLDialogElement>(null);
  const held = useRef<HTMLDivElement>(null);
  const place = over ? OVER + over.page : p.place;
  useSlide(held, place);
  // React's autoFocus doesn't write the attribute showModal() looks for.
  useModal(dialog, p.first);
  /** The place whose heading had the focus last; the one it opens on needs none (its first control has it). */
  const focused = useRef(place);
  useEffect(() => {
    // The place last focused is kept, not whether this ran before: StrictMode (npm run dev) runs it twice on opening.
    if (focused.current === place) return;
    focused.current = place;
    document.getElementById((over ? null : p.landsOn?.()) ?? HEADING)?.focus();
  });

  return (
    <dialog
      ref={dialog}
      className="creator"
      aria-labelledby={p.named && !over ? TITLE : HEADING}
      {...closesWith(over?.onBack ?? p.onEscape)}
    >
      {over ? (
        <SheetHead id={HEADING} title={over.title} sub={over.sub} onClose={p.onClose} onBack={over.onBack} />
      ) : (
        <div className="cr-head">
          <div
            className={'cr-title' + (p.whole ? ' is-whole' : '')}
            id={TITLE}
            data-user-text={p.own ? true : undefined}
          >
            {p.title}
          </div>
          <IconButton icon="x" label={t('editor.close')} onClick={p.onClose} />
          {p.nav}
        </div>
      )}
      {/* Each place starts from its top. */}
      <div className="cr-body ed-body" key={place} ref={held}>
        {over ? (
          over.children
        ) : (
          <>
            <h2 id={HEADING} tabIndex={-1} className={p.headingClass}>
              {p.heading}
            </h2>
            {p.children}
          </>
        )}
      </div>
      {p.message ? <div className="sheet-message">{p.message}</div> : null}
      {over && !over.foot ? null : <div className="cr-foot">{over ? over.foot : p.foot}</div>}
    </dialog>
  );
}
