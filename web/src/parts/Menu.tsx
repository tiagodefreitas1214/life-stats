// A menu: a button that shows what can be done, each thing with its icon and its word. It is a disclosure (<details>),
// so it works with no script and reads as "expanded"; one is open at a time (they share a name), and it closes with
// Escape, a press outside it, or once something is chosen. It opens downwards, or upwards where the page ends or the
// bottom bar begins before all of it fits.
import { useEffect, useRef, type ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';

export interface MenuItem {
  icon: UiIconName;
  text: string;
  /** Its name for a screen reader, when the word alone doesn't say what it acts on. */
  label?: string;
  /** What it does, where the word isn't enough: a tooltip. */
  hint?: string;
  danger?: boolean;
  onPick: () => void;
}

interface MenuProps {
  /** The name of the button: "Sleep: options". */
  label: string;
  items: readonly MenuItem[];
  /** What the button shows; the three dots when nothing else is said. */
  children?: ReactNode;
  /** Said above the choices: what the thing is, or how it stands. */
  head?: ReactNode;
  /** Its button's tooltip, in place of the name. */
  title?: string;
}

/** Between the menu and its button, in px, as in parts.css. */
const GAP = 6;

/** Puts an open menu on the side with room for it, and lets it scroll inside when neither side has enough. */
function place(menu: HTMLDetailsElement) {
  const items = menu.querySelector<HTMLElement>('.menu-items');
  if (!menu.open || !items) return;
  // The button, or what a row puts the menu under: its name with the line below it.
  const button = (items.offsetParent ?? menu.querySelector('summary')!).getBoundingClientRect();
  // What the bars cover at each edge is what the page already leaves free when it scrolls to something.
  const bars = getComputedStyle(document.documentElement);
  const covered = (css: string) => parseFloat(css) || 0;
  const above = button.top - covered(bars.scrollPaddingTop) - GAP;
  const below = window.innerHeight - covered(bars.scrollPaddingBottom) - button.bottom - GAP;
  items.style.maxHeight = '';
  const up = items.offsetHeight > below && above > below;
  menu.toggleAttribute('data-up', up);
  items.style.maxHeight = `${Math.floor(up ? above : below)}px`;
}

export function Menu({ label, items, children, head, title = label }: MenuProps) {
  const root = useRef<HTMLDetailsElement>(null);
  const button = useRef<HTMLElement>(null);

  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (root.current?.open && !root.current.contains(e.target as Node)) root.current.open = false;
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);

  // The button has the focus before anything happens: a dialog the choice opens gives it back there when it closes,
  // and a closed menu's own row could not take it.
  const close = () => {
    if (root.current) root.current.open = false;
    button.current?.focus();
  };
  return (
    <details
      className="menu"
      name="menu"
      ref={root}
      onToggle={(e) => place(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !e.currentTarget.open) return;
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <summary ref={button} aria-label={label} title={title} className={children ? undefined : 'btn btn-soft btn-icon'}>
        {children ?? <UiIcon name="ellipsis" />}
      </summary>
      <MenuItems items={items} before={close} head={head} />
    </details>
  );
}

/** What a menu holds; `before` runs before what is chosen. */
export function MenuItems({
  items,
  before,
  head,
}: {
  items: readonly MenuItem[];
  before?: () => void;
  head?: ReactNode;
}) {
  return (
    <div className="menu-items">
      {head ? <div className="menu-head">{head}</div> : null}
      {items.map((item) => (
        <button
          key={item.text}
          type="button"
          className={item.danger ? 'is-danger' : undefined}
          aria-label={item.label}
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
