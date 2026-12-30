// The frame every creator has, a metric's and a year goal's: one modal dialog of one size from step to step, so "Back" and
// "Next" are always in one place; what is being made and the ✕ over it; a bar for each step, which goes back to it; and the
// buttons under it. Each new step starts from its top and says where it is: its heading takes the focus. What a step opens
// to choose from is a page of the same dialog, in the place of all that, with its way back.
import { useEffect, useRef, type ReactNode } from 'react';
import { closesWith, useModal } from '../components/useModal';
import { t } from '../i18n';
import { useSlide } from '../motion';
import { IconButton } from '../parts/Button';
import { SheetHead } from '../parts/Sheet';
import { inputId } from './fields';
import { STEPS, type Step, type Steps } from './steps';

/** A page over the steps: from the first one, `page` is 1. */
export interface FramePage {
  page: number;
  title: ReactNode;
  sub: ReactNode;
  onBack: () => void;
  foot: ReactNode;
  children: ReactNode;
}

interface CreatorFrameProps {
  /** What is being made: its name, once it has one. */
  title: string;
  /** The user wrote it. */
  own: boolean;
  steps: Pick<Steps, 'at' | 'reached' | 'go'>;
  nameOf: (step: Step) => string;
  heading: string;
  /** The heading only says what is under it. */
  quiet?: boolean;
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

const HEADING = 'ed-heading';

export function CreatorFrame(p: CreatorFrameProps) {
  const { at, reached, go } = p.steps;
  const { over = null } = p;
  const dialog = useRef<HTMLDialogElement>(null);
  const held = useRef<HTMLDivElement>(null);
  /** Where it is, in the order everything slides: the steps, then the pages over them. */
  const place = over ? STEPS.length + over.page : at;
  useSlide(held, place);
  // The name box first: React's autoFocus doesn't write the attribute showModal() looks for.
  useModal(dialog, inputId('name'));
  /** The place whose heading had the focus last; the one it opens on needs none (its first control has it). */
  const focused = useRef(place);
  useEffect(() => {
    // The place last focused is kept, not whether this ran before: StrictMode (npm run dev) runs it twice on opening.
    if (focused.current === place) return;
    focused.current = place;
    document.getElementById(HEADING)?.focus();
  }, [place]);

  return (
    <dialog ref={dialog} className="creator" aria-labelledby={HEADING} {...closesWith(over?.onBack ?? p.onEscape)}>
      {over ? (
        <SheetHead id={HEADING} title={over.title} sub={over.sub} onClose={p.onClose} onBack={over.onBack} />
      ) : (
        <div className="cr-head">
          <div className="cr-title" data-user-text={p.own ? true : undefined}>
            {p.title}
          </div>
          <IconButton icon="x" label={t('editor.close')} onClick={p.onClose} />
          <nav aria-label={t('editor.steps')}>
            <ol className="cr-steps">
              {STEPS.map((n) => (
                <li key={n} data-done={n <= at || undefined}>
                  <button
                    type="button"
                    aria-current={n === at ? 'step' : undefined}
                    aria-label={t('editor.stepN', { n, name: p.nameOf(n) })}
                    disabled={n > reached}
                    onClick={() => go(n)}
                  >
                    {p.nameOf(n)}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      )}
      {/* Each step starts from its top. */}
      <div className="cr-body ed-body" key={place} ref={held}>
        {over ? (
          over.children
        ) : (
          <>
            <h2 id={HEADING} tabIndex={-1} className={p.quiet ? 'is-quiet' : undefined}>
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
