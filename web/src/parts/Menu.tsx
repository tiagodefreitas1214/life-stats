// A menu (design.md, "Menus"): what can be done with one thing, each choice with its icon and its word, under a title that
// says whose it is. It opens from the name of the thing, from a "⋯" beside it, or from either, under the one pressed, and
// never over the name. One is open at a time. It closes with Escape, a press outside, the focus going elsewhere, or once
// something is chosen, and it is taken out of the page at once: one that left slowly would still take the press meant for
// what is under it. It opens upwards where the page ends, or the bottom bar begins, before all of it fits.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';

export interface MenuItem {
  icon: UiIconName;
  text: string;
  /** What it does, where the word isn't enough: a tooltip. */
  hint?: string;
  danger?: boolean;
  onPick: () => void;
}

/** Whose a menu is, above its choices: what draws it, its name, how it stands, and what it is about. */
export interface MenuTitle {
  /** The metric's ring or drawing, the category's dot. */
  mark?: ReactNode;
  name: string;
  /** The name is the user's own words. */
  own?: boolean;
  line?: ReactNode;
  /** The user's description of it. */
  about?: string | null;
}

export interface MenuSpec {
  /** The name of what opens it: "Options for Sleep". */
  label: string;
  title: MenuTitle;
  /** Its choices, worked out as it opens. */
  items: () => readonly MenuItem[];
}

/** Between the menu and what opened it, and between it and the window's edge, in px. */
const GAP = 6;
const EDGE = 8;

/** The menu that is open, to close it when another one opens. */
let closeOpen: (() => void) | null = null;

/**
 * Puts an open menu under what opened it, or over it where there is more room, without covering `about`, the name of what
 * it is for; inside the window from side to side, and scrolling inside when neither side has room for all of it.
 */
function place(panel: HTMLElement, opener: HTMLElement, about: HTMLElement | null, fromName: boolean) {
  const button = opener.getBoundingClientRect();
  const name = (about ?? opener).getBoundingClientRect();
  const top = Math.min(button.top, name.top);
  const bottom = Math.max(button.bottom, name.bottom);
  // What the bars cover at each edge is what the page already leaves free when it scrolls to something.
  const bars = getComputedStyle(document.documentElement);
  const covered = (css: string) => parseFloat(css) || 0;
  const above = Math.floor(top - covered(bars.scrollPaddingTop) - GAP);
  const below = Math.floor(window.innerHeight - covered(bars.scrollPaddingBottom) - bottom - GAP);
  panel.style.maxHeight = '';
  const up = panel.offsetHeight > below && above > below;
  panel.toggleAttribute('data-up', up);
  panel.style.maxHeight = `${up ? above : below}px`;
  // Its own size as laid out: it is still growing into place, and its box on screen would be smaller.
  const { offsetWidth: width, offsetHeight: height } = panel;
  const widest = document.documentElement.clientWidth - EDGE - width;
  const left = Math.max(EDGE, Math.min(fromName ? button.left : button.right - width, widest));
  const from = panel.offsetParent?.getBoundingClientRect() ?? new DOMRect();
  panel.style.left = `${left - from.left}px`;
  panel.style.top = `${(up ? top - GAP - height : bottom + GAP) - from.top}px`;
}

/** Which of its two openers a menu was opened from. */
type Way = 'name' | 'dots';

/**
 * A menu with up to two ways in, each drawn where its place is: `name`, the name itself as a button, and `dots`, the "⋯".
 * `about` is what the open menu must not cover. Beside a name that opens it too, the "⋯" is for the mouse alone: the
 * keyboard and a screen reader already have the name, and would meet the same menu twice.
 */
export function useMenu(spec: MenuSpec | undefined, about: RefObject<HTMLElement | null>) {
  const [way, setWay] = useState<Way | null>(null);
  const name = useRef<HTMLButtonElement>(null);
  const dots = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const open = spec ? way : null;

  useLayoutEffect(() => {
    const opener = open === 'name' ? name.current : dots.current;
    if (!open || !opener || !panel.current) return;
    const put = () => {
      if (panel.current) place(panel.current, opener, about.current, open === 'name');
    };
    put();
    window.addEventListener('resize', put);
    return () => window.removeEventListener('resize', put);
  }, [open, about]);

  useEffect(() => {
    if (!open) return;
    const close = () => setWay(null);
    closeOpen?.();
    closeOpen = close;
    const elsewhere = (e: Event) => {
      const inside = [name, dots, panel].some((r) => r.current?.contains(e.target as Node));
      if (!inside) close();
    };
    // Heard before anything else on the page: with a menu open Escape closes it, and not the row or the dialog around it.
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
      (name.current ?? dots.current)?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', elsewhere, true);
    document.addEventListener('focusin', elsewhere);
    document.addEventListener('keydown', escape, true);
    return () => {
      if (closeOpen === close) closeOpen = null;
      document.removeEventListener('pointerdown', elsewhere, true);
      document.removeEventListener('focusin', elsewhere);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  // The opener has the focus before anything happens: a dialog the choice opens gives it back there when it closes.
  const choose = () => {
    setWay(null);
    (name.current ?? dots.current)?.focus({ preventScroll: true });
  };
  const press = (from: Way) => setWay((was) => (was === from ? null : from));
  const drawn = (from: Way) =>
    spec && open === from ? <MenuItems ref={panel} title={spec.title} items={spec.items()} before={choose} /> : null;

  return {
    open: open !== null,
    name: (children: ReactNode) =>
      spec ? (
        <>
          <button
            ref={name}
            type="button"
            className="namebtn"
            data-menu=""
            aria-label={spec.label}
            aria-expanded={open !== null}
            title={spec.label}
            onClick={() => press('name')}
          >
            {children}
          </button>
          {drawn('name')}
        </>
      ) : null,
    /** `alone`: nothing else opens it now, so everyone reaches it by the "⋯". */
    dots: (alone = true) =>
      spec ? (
        <>
          <Dots
            ref={dots}
            label={spec.label}
            open={open !== null}
            alone={alone}
            name={name}
            onPress={() => press('dots')}
          />
          {drawn('dots')}
        </>
      ) : null,
  };
}

interface DotsProps {
  ref: RefObject<HTMLButtonElement | null>;
  label: string;
  open: boolean;
  alone: boolean;
  /** The name that opens the same menu, which has the focus in its place. */
  name: RefObject<HTMLButtonElement | null>;
  onPress: () => void;
}

function Dots({ ref, label, open, alone, name, onPress }: DotsProps) {
  // Its row closed around it: the focus it had goes to the name, which opens the menu again.
  useLayoutEffect(() => {
    if (!alone && document.activeElement === ref.current) name.current?.focus({ preventScroll: true });
  }, [alone, name, ref]);
  return (
    <button
      ref={ref}
      type="button"
      className="btn btn-soft btn-icon menu-dots"
      title={label}
      onClick={onPress}
      aria-hidden={!alone || undefined}
      tabIndex={alone ? undefined : -1}
      aria-label={alone ? label : undefined}
      aria-expanded={open}
      data-menu={alone ? '' : undefined}
      onPointerDown={(e) => {
        if (alone) return;
        e.preventDefault();
        name.current?.focus({ preventScroll: true, focusVisible: false }); // by a mouse: no ring around it
      }}
    >
      <UiIcon name="ellipsis" />
    </button>
  );
}

/** A menu whose only way in is its "⋯": the day's, on the Log. */
export function Menu(spec: MenuSpec) {
  const root = useRef<HTMLSpanElement>(null);
  const menu = useMenu(spec, root);
  return (
    <span className="menu" ref={root}>
      {menu.dots()}
    </span>
  );
}

/** The focus on what opens the menu of a row or a category: its name, or its "⋯" where the name doesn't. */
export const focusMenu = (of: ParentNode | null) => of?.querySelector<HTMLElement>('[data-menu]')?.focus();

interface MenuItemsProps {
  ref?: RefObject<HTMLDivElement | null>;
  title: MenuTitle;
  items: readonly MenuItem[];
  /** Runs before what is chosen. */
  before?: () => void;
}

/** What a menu holds: its title, then its choices. */
export function MenuItems({ ref, title, items, before }: MenuItemsProps) {
  const heading = useId();
  return (
    <div className="menu-items" ref={ref} role="group" aria-labelledby={heading}>
      <div className="menu-title">
        {title.mark ? <span className="menu-mark">{title.mark}</span> : null}
        <div className="menu-whose">
          <b id={heading} data-user-text={title.own || undefined}>
            {title.name}
          </b>
          {title.line ? <p>{title.line}</p> : null}
          {title.about ? <p data-user-text>{title.about}</p> : null}
        </div>
      </div>
      {items.map((item) => (
        <button
          key={item.text}
          type="button"
          className={item.danger ? 'is-danger' : undefined}
          title={item.hint}
          onClick={() => {
            before?.();
            item.onPick();
          }}
        >
          <UiIcon name={item.icon} />
          {item.text}
        </button>
      ))}
    </div>
  );
}
