// A card with two sides (docs/specs/design.md, "The card that turns"): its front, and behind it the records, drawn only
// when they are asked for. A press anywhere turns it, and it stays turned until the next one, so several can be read at
// once; Esc turns it back. A new press redirects a turn that is still going: the movement is one transition.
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

/** How long the turn takes (style.css, .sc-turn), and a little more: only then is the side that left taken away. */
const TURN_MS = 600;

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

  const turn = () => {
    if (instead) return instead();
    pressed.current = true;
    if (!turned && !leaving) setTall(card.current!.offsetHeight);
    setLeaving(turned);
    setTurned(!turned);
    setOpen(false);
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

  return (
    <article
      ref={card}
      className="statcard"
      style={style}
      data-key={id}
      data-turned={turned || undefined}
      data-moving={turned || leaving || undefined}
      data-open={open || undefined}
      onKeyDown={onKeyDown}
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
            {back(open, setOpen, tall)}
          </div>
        ) : null}
      </div>
    </article>
  );
}
