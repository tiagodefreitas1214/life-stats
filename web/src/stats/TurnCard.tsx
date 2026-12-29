// A card with two sides (docs/specs/design/stats-cards.md, "The card that turns"): its front, and behind it the
// records, drawn only when they are asked for. A press anywhere turns it, and it stays turned until the next one, so
// several can be read at once; Esc turns it back. A new press redirects a turn that is still going: the movement is one
// transition.
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { UiIcon } from '../icons/UiIcon';
import { drawMoving, WIDEN_MS } from '../motion';

/** How long the turn takes (styles/stats-cards.css, .sc-turn), and a little more: only then is the side that left taken away. */
const TURN_MS = 600;
/** What a side has to press besides itself. */
const CONTROLS = 'button:not(.sc-press), summary, label, input';

/**
 * The control of a side at a place of the window, where the side will be once it has turned. While it turns the browser
 * finds what is under a press on the tilted side, or nothing, so a button pressed where it is about to be would be
 * missed, and the press would turn the card back.
 */
function controlAt(side: HTMLElement, card: DOMRect, x: number, y: number): HTMLElement | undefined {
  return [...side.querySelectorAll<HTMLElement>(CONTROLS)].find((control) => {
    let [left, top] = [card.left, card.top];
    for (let at: HTMLElement | null = control; at && at !== side; at = at.offsetParent as HTMLElement | null) {
      left += at.offsetLeft;
      top += at.offsetTop;
    }
    return x >= left && x < left + control.offsetWidth && y >= top && y < top + control.offsetHeight;
  });
}

interface Props {
  /** The metric's key, for the tests and the address. */
  id: string;
  style?: CSSProperties;
  /** What pressing the front does, read out: "Sleep, show records". */
  label: string;
  /** What pressing the back does: "Sleep, back to the range". */
  backLabel: string;
  children: ReactNode;
  /** For a card with nothing behind it: what a press does in place of turning it. */
  instead?: () => void;
  /** The other side. `open` is the card widened, with every record; `tall`, how tall the card was before it turned:
      what is behind keeps to it, so nothing around the card moves. */
  back: (open: boolean, setOpen: (open: boolean) => void, tall: number) => ReactNode;
}

export function TurnCard({ id, style, label, backLabel, children, instead, back }: Props) {
  const [turned, setTurned] = useState(false);
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(0);
  /** True while it turns back: the side that is going is still seen. */
  const [leaving, setLeaving] = useState(false);
  const card = useRef<HTMLElement>(null);
  const pressed = useRef(false);

  /** "All 9", and back: the card widens and its neighbours make room. */
  const widen = (to: boolean, also?: () => void) =>
    drawMoving(() => {
      setOpen(to);
      also?.();
    }, WIDEN_MS);

  const turn = () => {
    if (instead) return instead();
    pressed.current = true;
    if (!turned && !leaving) setTall(card.current!.offsetHeight);
    const flip = () => {
      setLeaving(turned);
      setTurned(!turned);
    };
    if (open) widen(false, flip);
    else flip();
  };

  // The focus goes to the side that comes: the other one can no longer be reached.
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    const side = turned ? '.sc-back' : '.sc-front';
    card.current?.querySelector<HTMLElement>(side + ' .sc-press')?.focus({ preventScroll: true });
  }, [turned]);
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(false), TURN_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !turned) return;
    e.stopPropagation();
    turn();
  };
  // Between the buttons, and on a side still turning, which can't be pressed itself.
  const onClick = (e: MouseEvent) => {
    if (!(e.target as Element).closest('button, summary, label, input')) turn();
  };
  // Before anything else hears it: a press on a button of the side that comes is that button's, at any moment of the
  // turn. Once the card is still the browser finds the button by itself. A key's press has no place (detail 0).
  const onClickCapture = (e: MouseEvent) => {
    if (!e.detail || (e.target as Element).closest(CONTROLS)) return;
    const side = card.current!.querySelector<HTMLElement>(turned ? '.sc-back' : '.sc-front')!;
    const control = controlAt(side, card.current!.getBoundingClientRect(), e.clientX, e.clientY);
    if (!control) return;
    e.preventDefault();
    e.stopPropagation();
    control.focus({ preventScroll: true });
    control.click();
  };

  return (
    <article
      ref={card}
      className="statcard"
      style={style}
      data-key={id}
      data-moves={'card-' + id}
      data-grows=".sc-back"
      data-turned={turned || undefined}
      data-moving={turned || leaving || undefined}
      data-open={open || undefined}
      onKeyDown={onKeyDown}
      onClickCapture={onClickCapture}
      onClick={onClick}
    >
      <div className="sc-turn">
        <div className="sc-face sc-front" inert={turned}>
          <button type="button" className="sc-press" aria-label={label} onClick={turn} />
          {children}
        </div>
        {turned || leaving ? (
          <div className="sc-face sc-back" inert={!turned}>
            <button type="button" className="sc-press" aria-label={backLabel} onClick={turn}>
              <UiIcon name="arrow-left" />
            </button>
            {back(open, widen, tall)}
          </div>
        ) : null}
      </div>
    </article>
  );
}
