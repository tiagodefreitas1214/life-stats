// A menu: a button that shows what can be done, each thing with its icon and its word. It is a disclosure (<details>),
// so it works with no script and reads as "expanded"; one is open at a time (they share a name), and it closes with
// Escape, a press outside it, or once something is chosen.
import { useEffect, useRef, type ReactNode } from 'react';
import { UiIcon } from '../icons/UiIcon';
import type { UiIconName } from '../icons/interface';

export interface MenuItem {
  icon: UiIconName;
  text: string;
  /** Its name for a screen reader, when the word alone doesn't say what it acts on. */
  label?: string;
  danger?: boolean;
  onPick: () => void;
}

interface MenuProps {
  /** The name of the button: "Sleep: options". */
  label: string;
  items: readonly MenuItem[];
  /** What the button shows; the three dots when nothing else is said. */
  children?: ReactNode;
}

export function Menu({ label, items, children }: MenuProps) {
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
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !e.currentTarget.open) return;
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <summary ref={button} aria-label={label} title={label} className={children ? undefined : 'btn btn-soft btn-icon'}>
        {children ?? <UiIcon name="ellipsis" />}
      </summary>
      <MenuItems items={items} before={close} />
    </details>
  );
}

/** What a menu holds; `before` runs before what is chosen. */
export function MenuItems({ items, before }: { items: readonly MenuItem[]; before?: () => void }) {
  return (
    <div className="menu-items">
      {items.map((item) => (
        <button
          key={item.text}
          type="button"
          className={item.danger ? 'is-danger' : undefined}
          aria-label={item.label}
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
