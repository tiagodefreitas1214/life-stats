// A menu (design.md, "Menus"): what can be done with one thing, each choice with its icon and its word, under a title that
// says whose it is. It opens from the name of the thing, from a "⋯" beside it, or from either. It is always seen whole: on
// a laptop under the one pressed, over it or beside it (menuPlace.ts), and never over the name; on a phone it is a sheet
// from the bottom. One is open at a time. It closes with Escape, a press outside, the focus going elsewhere, or once
// something is chosen, and it is taken out of the page at once: one that left slowly would still take the press meant for
// what is under it.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { usePhone } from '../components/useWide';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';
import { EDGE, heightIn, placeMenu, type Box } from './menuPlace';
import { TOP_LAYER } from './Popup';
import { Sheet } from './Sheet';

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

/** The menu that is open, to close it when another one opens. */
let closeOpen: (() => void) | null = null;
export const isMenuOpen = (): boolean => closeOpen !== null;

/** Around every word written in these, as it is on screen. */
function writtenIn(...elements: Element[]): Box | null {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const range = document.createRange();
  for (const element of elements) {
    range.selectNodeContents(element);
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      range.selectNode(text);
      for (const { left, top, right, bottom, width } of range.getClientRects()) {
        if (!width) continue;
        box.left = Math.min(box.left, left);
        box.top = Math.min(box.top, top);
        box.right = Math.max(box.right, right);
        box.bottom = Math.max(box.bottom, bottom);
      }
    }
  }
  return box.left < box.right ? box : null;
}

/** A menu as tall as all it holds or, where `room` is less, cut in the middle of a choice; whatever it is scrolled to. */
function cutTo(room: number, panel: HTMLElement) {
  const whole = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
  const choices = [...panel.querySelectorAll('button')];
  const tall = heightIn(
    room,
    whole,
    choices.map((b) => ({ top: b.offsetTop + panel.clientTop, height: b.offsetHeight })),
  );
  panel.style.maxHeight = tall < whole ? `${tall}px` : '';
}

/** What a "⋯" on its own is for: the nearest thing around it marked `data-about`. */
function aboutOf(opener: HTMLElement): HTMLElement {
  for (let at = opener.parentElement; at; at = at.parentElement) {
    const about = at.querySelector<HTMLElement>('[data-about]');
    if (about) return about;
  }
  return opener;
}

/** Puts an open menu by its `opener`, whole inside the window. `about` holds the words of what it is for. */
function place(panel: HTMLElement, opener: HTMLElement, about: HTMLElement, from: Way) {
  // What the bars cover at each edge is what the page already leaves free when it scrolls to something.
  const bars = getComputedStyle(document.documentElement);
  const covered = (css: string) => parseFloat(css) || 0;
  const [width, height] = [document.documentElement.clientWidth, window.innerHeight];
  const row = about.getBoundingClientRect();
  const words = writtenIn(about) ?? row;
  const names = [...about.querySelectorAll('[data-name]')];
  cutTo(height - 2 * EDGE, panel);
  const at = placeMenu({
    opener: opener.getBoundingClientRect(),
    from,
    row,
    name: writtenIn(...names) ?? words,
    words,
    // Its own size as laid out: it is still growing into place, and its box on screen would be smaller.
    menu: { width: panel.offsetWidth, height: panel.offsetHeight },
    room: { width, height, top: covered(bars.scrollPaddingTop), bottom: height - covered(bars.scrollPaddingBottom) },
  });
  panel.dataset.side = at.side;
  panel.style.left = `${at.left}px`;
  panel.style.top = `${at.top}px`;
}

/** The same in the sheet of a phone, whose own height is the room. */
function fitInSheet(panel: HTMLElement) {
  panel.style.maxHeight = '';
  cutTo(panel.parentElement!.clientHeight, panel);
}

/** Which of its two openers a menu was opened from. */
type Way = 'name' | 'dots';

/**
 * A menu with up to two ways in, each drawn where its place is: `name`, the name itself as a button, and `dots`, the "⋯".
 * `about` holds the words of what it is for, which the open menu doesn't cover, and in it the name, marked `data-name`.
 * Beside a name that opens it too, the "⋯" is for the mouse alone: the keyboard and a screen reader already have the
 * name, and would meet the same menu twice.
 */
export function useMenu(spec: MenuSpec | undefined, about?: RefObject<HTMLElement | null>) {
  const [way, setWay] = useState<Way | null>(null);
  const name = useRef<HTMLButtonElement>(null);
  const dots = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const open = spec ? way : null;
  const beside = open !== null && !phone;
  const sheet = open !== null && phone;

  // Each time it is drawn too: what it opened from may have moved.
  useLayoutEffect(() => {
    const [node, opener] = [panel.current, open === 'name' ? name.current : dots.current];
    if (!beside || !node || !opener) return;
    // Over everything, the bars too, and cut by nothing around it.
    if (TOP_LAYER && !node.matches(':popover-open')) node.showPopover();
    const put = () => place(node, opener, about?.current ?? aboutOf(opener), open!);
    put();
    window.addEventListener('resize', put);
    // Heard of whatever scrolls: in a sheet it is the sheet, not the page.
    window.addEventListener('scroll', put, { passive: true, capture: true });
    return () => {
      window.removeEventListener('resize', put);
      window.removeEventListener('scroll', put, { capture: true });
    };
  });
  // Once the sheet is open, which is after it is drawn.
  useEffect(() => {
    const node = panel.current;
    if (!sheet || !node) return;
    const fit = () => fitInSheet(node);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [sheet]);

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
    // A sheet has the page to itself, and closes by itself on a press beside it.
    if (!phone) {
      document.addEventListener('pointerdown', elsewhere, true);
      document.addEventListener('focusin', elsewhere);
    }
    document.addEventListener('keydown', escape, true);
    return () => {
      if (closeOpen === close) closeOpen = null;
      document.removeEventListener('pointerdown', elsewhere, true);
      document.removeEventListener('focusin', elsewhere);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open, phone]);

  // Gone before anything happens, and the opener has the focus: a dialog the choice opens gives it back there when it
  // closes, and never stands over the menu.
  const choose = () => {
    flushSync(() => setWay(null));
    (name.current ?? dots.current)?.focus({ preventScroll: true });
  };
  const press = (from: Way) => setWay((was) => (was === from ? null : from));
  const drawn = (from: Way) => {
    if (!spec || open !== from) return null;
    const held = { ref: panel, title: spec.title, items: spec.items(), before: choose };
    if (!phone) return <MenuItems {...held} floats />;
    return (
      <Sheet title={spec.label} bare onClose={() => setWay(null)}>
        <MenuItems {...held} inSheet />
      </Sheet>
    );
  };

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

/** A menu whose only way in is its "⋯", as in Settings. What it is for, beside it, is marked `data-about`. */
export function Menu(spec: MenuSpec) {
  const menu = useMenu(spec);
  return <span className="menu">{menu.dots()}</span>;
}

/** The focus on what opens the menu of a row or a category: its name, or its "⋯" where the name doesn't. */
export const focusMenu = (of: ParentNode | null) => of?.querySelector<HTMLElement>('[data-menu]')?.focus();

interface MenuItemsProps {
  ref?: RefObject<HTMLDivElement | null>;
  title: MenuTitle;
  items: readonly MenuItem[];
  /** Runs before what is chosen. */
  before?: () => void;
  /** Over the page, wherever it is put… */
  floats?: boolean;
  /** …or in a phone's sheet, where the focus starts on whose it is. */
  inSheet?: boolean;
}

/** What a menu holds: its title, then its choices. */
export function MenuItems({ ref, title, items, before, floats, inSheet }: MenuItemsProps) {
  const heading = useId();
  return (
    <div
      className="menu-items"
      ref={ref}
      popover={floats && TOP_LAYER ? 'manual' : undefined}
      role="group"
      aria-labelledby={heading}
    >
      <div className="menu-title" {...(inSheet ? { tabIndex: -1, 'data-first': '' } : {})}>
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
