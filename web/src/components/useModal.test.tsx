// @vitest-environment jsdom
// A dialog drawn with useModal: its first control takes the focus, and once the dialog is gone the focus is back on
// what had it before, unless that is gone too or something else has taken the focus meanwhile.
import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { expect, test } from 'vitest';
import { useModal } from './useModal';

function Dialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useModal(dialog, heading);
  return (
    <dialog ref={dialog}>
      <h2 ref={heading} tabIndex={-1}>
        Pause Water
      </h2>
      <button type="button">Pause</button>
    </dialog>
  );
}

/** What had the focus (unless `opener` is false: a deleted card's menu), another control, and the dialog if `shown`. */
function Page({ shown, opener = true }: { shown: boolean; opener?: boolean }) {
  return (
    <>
      {opener ? <button type="button">Options for Water</button> : null}
      <button type="button">Undo</button>
      {shown ? <Dialog /> : null}
    </>
  );
}

const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name)!;

test('the focus goes to the dialog’s heading, then back to what opened it once the dialog is gone', () => {
  const { rerender } = render(<Page shown={false} />);
  button('Options for Water').focus();
  act(() => rerender(<Page shown />));
  expect(document.activeElement?.textContent).toBe('Pause Water');
  act(() => rerender(<Page shown={false} />));
  expect(document.activeElement).toBe(button('Options for Water'));
});

test('not when something else took the focus meanwhile, nor when what opened it is gone', () => {
  const { rerender } = render(<Page shown={false} />);
  button('Options for Water').focus();
  act(() => rerender(<Page shown />));
  button('Undo').focus(); // a message's Undo, say
  act(() => rerender(<Page shown={false} />));
  expect(document.activeElement).toBe(button('Undo'));

  button('Options for Water').focus();
  act(() => rerender(<Page shown />));
  act(() => rerender(<Page shown opener={false} />)); // a deleted card's menu
  act(() => rerender(<Page shown={false} opener={false} />));
  expect(document.activeElement).toBe(document.body);
});
