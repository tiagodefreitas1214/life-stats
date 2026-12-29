// A large answer that says all there is to say in one press (design/log.md, "An open row"): a sign, its word and what
// it means. Levels and the two words of a yes or no are answered with them; the one chosen has the main colour's edge.
import type { ReactNode } from 'react';
import { glassPath } from '../components/glass';
import { Icon } from '../icons/Icon';
import { UiIcon } from '../icons/UiIcon';

/**
 * What a tile has over its word: a check, a dash, the metric's own icon, or a circle that fills like a glass, from 0
 * (empty) to 1 (full), in amber for a slip of "none at all".
 */
export type TileSign = 'check' | 'dash' | { icon: string } | { fill: number; slip?: boolean };

export interface TileProps {
  sign: TileSign;
  /** The user's own word, or the app's: whoever draws the tiles marks which. */
  name: string;
  hint?: string | null;
  /** Read in place of the word, for one that says nothing aloud ("😀"). */
  spoken?: string;
  on: boolean;
  /** What a day with nothing logged counts as, in quiet text. */
  byDefault?: boolean;
  /** Not offered any more. */
  retired?: boolean;
  onPick: () => void;
}

export function Tile({ sign, name, hint, spoken, on, byDefault, retired, onPick }: TileProps) {
  return (
    <button
      type="button"
      className={'btn btn-soft tile' + (byDefault ? ' is-default' : '') + (retired ? ' retired' : '')}
      aria-pressed={on}
      aria-label={spoken}
      onClick={onPick}
    >
      <Sign sign={sign} />
      <span className="tile-name">{name}</span>
      {hint ? <span className="tile-hint">{hint}</span> : null}
    </button>
  );
}

function Sign({ sign }: { sign: TileSign }) {
  if (sign === 'check') return <UiIcon name="check" className="tile-sign" />;
  if (sign === 'dash') return <UiIcon name="minus" className="tile-sign" />;
  if ('icon' in sign) return <Icon name={sign.icon} className="tile-sign" />;
  return (
    <svg className="tile-sign" viewBox="0 0 34 34" data-slip={sign.slip || undefined} aria-hidden="true">
      <circle className="tile-ring" cx="17" cy="17" r="14" />
      {sign.fill > 0 ? <path d={glassPath(17, 17, 14, sign.fill)} /> : null}
    </svg>
  );
}

/** The tiles of one question: as many side by side as there is room for, all of one size. */
export function Tiles({ label, words, children }: { label: string; words?: boolean; children: ReactNode }) {
  return (
    <div className={'picks tiles' + (words ? ' is-words' : '')} role="group" aria-label={label} data-user-text>
      {children}
    </div>
  );
}
