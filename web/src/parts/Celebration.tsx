// Something worth celebrating, over the page: a year goal just reached (docs/specs/design/goals.md, "A reached goal"), and later
// what the metrics celebrate. What it is, its icon in a full green ring, its name, how it went and what comes after, with the
// confetti behind. It knows nothing of what is celebrated, nor when.
//
// It never holds the user up: its button, Escape, the browser's Back and a press beside it close it from its first frame, and
// no piece of confetti takes a press. Under "reduce motion" there is none.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { UiIconName } from '../icons/interface';
import { UiIcon } from '../icons/UiIcon';
import { isStill } from '../motion';
import { Button } from './Button';
import { burst, CONFETTI, reachOf } from './confetti';
import { Sheet } from './Sheet';

interface CelebrationProps {
  /** What happened, with its sign: "Goal reached". It is read out first, and then the name. */
  what: string;
  sign: UiIconName;
  /** Whose it is, in the user's words. */
  name: string;
  /** Its icon, and its colour as CSS. */
  icon: ReactNode;
  color: string;
  /** How it went. */
  line: string;
  /** Where it is now, or what can be done with it. */
  children?: ReactNode;
  /** What may still come, under its button. */
  after?: string | null;
  /** The word of the button that closes it. */
  done: string;
  onClose: () => void;
}

export function Celebration({ what, sign, name, icon, color, line, children, after, done, onClose }: CelebrationProps) {
  const title = (
    <>
      {what}: <span data-user-text>{name}</span>
    </>
  );
  return (
    <Sheet title={title} bare onClose={onClose} behind={<Confetti />}>
      <div className="party">
        <span className="party-ring" style={{ '--tag': color } as CSSProperties}>
          {icon}
        </span>
        <p className="party-what">
          <UiIcon name={sign} />
          {what}
        </p>
        <p className="party-name" data-user-text>
          {name}
        </p>
        <p className="party-line">{line}</p>
        {children}
        <Button kind="main" className="party-done" data-first="" onClick={onClose}>
          {done}
        </Button>
        {after ? <p className="hint">{after}</p> : null}
      </div>
    </Sheet>
  );
}

/** Where it is now, on a line of its own, and what goes there. */
export function CelebrationLine({
  icon,
  action,
  children,
}: {
  icon: UiIconName;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="party-where">
      <UiIcon name={icon} />
      <span>{children}</span>
      {action}
    </div>
  );
}

/** One burst from behind the ring, as it is drawn; gone from the page once it is over. */
function Confetti() {
  const [pieces] = useState(() =>
    isStill() ? [] : burst(Math.random, reachOf({ width: innerWidth, height: innerHeight })),
  );
  const [over, setOver] = useState(!pieces.length);
  useEffect(() => {
    if (over) return;
    const timer = setTimeout(() => setOver(true), CONFETTI.ms);
    return () => clearTimeout(timer);
  }, [over]);
  if (over) return null;
  return (
    <div className="confetti" aria-hidden="true" style={{ '--ms': `${CONFETTI.ms}ms` } as CSSProperties}>
      {pieces.map(({ shape, tint, isLarge, x, y, turn }, i) => (
        <i
          key={i}
          className={`is-${shape} is-${tint}` + (isLarge ? ' is-large' : '')}
          style={{ '--x': `${x}px`, '--y': `${y}px`, '--turn': `${turn}deg` } as CSSProperties}
        />
      ))}
    </div>
  );
}
