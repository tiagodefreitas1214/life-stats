// An open row keeps its top where it was (design/log.md, "An open row"). Its ring, its name and its button stand in the
// middle of a line as tall as the tallest of them, and as the row opens "Close" takes another room, so the words can need
// one more line of text and everything in it would move. Where they stood is read just before the row changes.
import { Component, type RefObject } from 'react';

interface Props {
  open: boolean;
  row: RefObject<HTMLElement | null>;
}

const PARTS = ['place', 'words', 'answer'] as const;
type Places = Record<(typeof PARTS)[number], DOMRect | undefined>;

/** The three parts at the top of a row, where they are now. */
const placesIn = (row: HTMLElement): Places =>
  Object.fromEntries(PARTS.map((p) => [p, row.querySelector(':scope > .' + p)?.getBoundingClientRect()])) as Places;

/** Drawn as nothing, inside the row. A class, the only kind of component told before the page changes. */
export class KeepTop extends Component<Props> {
  override getSnapshotBeforeUpdate(was: Props): Places | null {
    const row = this.props.row.current;
    return row && this.props.open && !was.open ? placesIn(row) : null;
  }

  override componentDidUpdate(was: Props, _state: unknown, before: Places | null) {
    const row = this.props.row.current;
    if (!row || was.open === this.props.open) return;
    row.toggleAttribute('data-kept', !!before);
    if (!before) return;
    const boxes = PARTS.map((p) => before[p]).filter((b) => b !== undefined);
    const top = Math.min(...boxes.map((b) => b.top)); // the tallest one stands on the line's own top
    row.style.setProperty('--place-top', (before.place?.top ?? top) - top + 'px');
    row.style.setProperty('--words-top', (before.words?.top ?? top) - top + 'px');
    // Its button is another one now, perhaps of another height: its middle stays.
    const high = placesIn(row).answer?.height ?? 0;
    const middle = before.answer ? before.answer.top + before.answer.height / 2 - top : high / 2;
    row.style.setProperty('--answer-top', Math.max(0, middle - high / 2) + 'px');
  }

  override render() {
    return null;
  }
}
