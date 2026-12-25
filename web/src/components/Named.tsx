// A sentence of the page with names of the user's in it, each marked as theirs, so nothing translates or checks them.
import { Fragment, type ReactNode } from 'react';

/** `names` in the order the sentence has them; one that isn't there is left out. */
export function Named({ text, names }: { text: string; names: readonly string[] }) {
  const out: ReactNode[] = [];
  let from = 0;
  for (const name of names) {
    const at = name ? text.indexOf(name, from) : -1;
    if (at < 0) continue;
    out.push(
      <Fragment key={at}>
        {text.slice(from, at)}
        <span data-user-text>{name}</span>
      </Fragment>,
    );
    from = at + name.length;
  }
  return (
    <>
      {out}
      {text.slice(from)}
    </>
  );
}
