// The words of a change on the page: the user's own marked in them, and what a field said before and says after.
import { Fragment } from 'react';
import type { FieldLine, Piece } from './entries';

/**
 * Pieces of words, the user's own marked so they are never translated. The page's own words are plain text, so the
 * spaces around a name stay in what a screen reader says ("Erase Coffee for good?").
 */
export function Words({ pieces }: { pieces: readonly Piece[] }) {
  return (
    <>
      {pieces.map((p, i) =>
        p.user ? (
          <span key={i} className="hist-theirs" data-user-text>
            {p.text}
          </span>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

/** What a field said before, crossed out, and what it says after; `was` and `is` are read out in place of the arrow. */
export const BeforeAfter = ({ line, was, is }: { line: FieldLine; was: string; is: string }) => (
  <>
    <span className="vh">{was} </span>
    <s>
      <Words pieces={line.before} />
    </s>{' '}
    <span aria-hidden="true">→</span> <span className="vh">{is} </span>
    <strong>
      <Words pieces={line.after} />
    </strong>
  </>
);
