// @vitest-environment jsdom
// The "i" of a part of Stats: what it opens, every way it closes, and where the focus goes; on a laptop a panel that
// stays inside the window, on a phone the sheet. What is said of each drawing is in explain.test.ts.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { setLanguage } from '../i18n';
import { explainMonths, TWO, WEEKDAYS_EXPLAINED, type Explained } from './explain';
import { InfoButton } from './InfoButton';

/** A window as wide as a phone, or not. */
const windowOf = (phone: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: phone && query.includes('max-width: 640px') }));

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
});

const LINE: Explained = { kind: 'line', says: ['thickLine', 'shade', 'dayGap'] };

function open(parts: readonly Explained[] = [LINE]) {
  render(
    <>
      <InfoButton about="Main chart" parts={parts} />
      <button type="button">Elsewhere</button>
      <p>Words</p>
    </>,
  );
  const button = screen.getByRole('button', { name: 'How to read it: Main chart' });
  button.focus();
  fireEvent.click(button);
  return button;
}

test('with nothing drawn there is no button', () => {
  render(<InfoButton about="Main chart" parts={[]} />);
  expect(screen.queryByRole('button')).toBeNull();
});

for (const phone of [false, true])
  describe(phone ? 'on a phone' : 'on a laptop', () => {
    test('it opens on its title, with the example hidden from a screen reader and the sentences read', () => {
      windowOf(phone);
      const button = open();
      expect(button.getAttribute('aria-expanded')).toBe('true');
      const panel = screen.getByRole('dialog', { name: 'A line' });
      expect(document.activeElement).toBe(within(panel).getByRole('heading', { name: 'A line' }));
      expect(panel.querySelector('.explain-example')!.getAttribute('aria-hidden')).toBe('true');
      expect([...panel.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
        'The thick line is the average of the last 7 days. It says whether you are going up or down.',
        'The shade is each day on its own.',
        'A gap is a day with nothing logged.',
      ]);
      expect([...panel.querySelectorAll('p b')].map((b) => b.textContent)).toEqual([
        'The thick line',
        'The shade',
        'A gap',
      ]);
    });

    test('its ✕ closes it, and the focus is on its button again', () => {
      windowOf(phone);
      const button = open();
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(button);
      expect(button.getAttribute('aria-expanded')).toBe('false');
    });

    test('for two metrics a button inside says how they are compared, and there is a way back', () => {
      windowOf(phone);
      open([TWO]);
      const title = 'How are they compared if they are measured differently?';
      fireEvent.click(screen.getByRole('button', { name: title }));
      const panel = screen.getByRole('dialog', { name: title });
      expect(document.activeElement).toBe(within(panel).getByRole('heading', { name: title }));
      expect(panel.textContent).toContain('Here, 4 days out of 5 go in opposite ways');
      expect(within(panel).queryByRole('button', { name: title })).toBeNull();
      fireEvent.click(within(panel).getByRole('button', { name: 'Back' }));
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Two metrics over time' }));
      expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    });

    test('with two drawings it explains both, each under its name', () => {
      windowOf(phone);
      open(explainMonths(true, true));
      const panel = screen.getByRole('dialog', { name: 'How to read this chart' });
      expect(
        within(panel)
          .getAllByRole('heading', { level: 3 })
          .map((h) => h.textContent),
      ).toEqual(['Months with a goal', 'Months without a goal']);
      expect(panel.querySelectorAll('.explain-example')).toHaveLength(2);
    });
  });

describe('a panel', () => {
  test('its own button closes it, and so does Escape, wherever the focus is', () => {
    windowOf(false);
    const button = open();
    fireEvent.click(button);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole('dialog')).toBeTruthy();
    act(() => screen.getByText('Elsewhere').focus());
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    // What took the focus meanwhile keeps it.
    expect(document.activeElement).toBe(screen.getByText('Elsewhere'));
  });

  test('a press outside closes it: the focus comes back, unless what was pressed took it', () => {
    windowOf(false);
    const button = open();
    fireEvent.pointerDown(screen.getByText('Words'));
    fireEvent.click(screen.getByText('Words'), { detail: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByText('Elsewhere'));
    act(() => screen.getByText('Elsewhere').focus());
    fireEvent.click(screen.getByText('Elsewhere'), { detail: 1 });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByText('Elsewhere'));
  });

  test('a press inside, on its words, leaves it open', () => {
    windowOf(false);
    open();
    fireEvent.click(screen.getByText('The shade'), { detail: 1 });
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  test('it says what is drawn now: another metric, another text', () => {
    windowOf(false);
    const { rerender } = render(<InfoButton about="By weekday" parts={[LINE]} />);
    fireEvent.click(screen.getByRole('button', { name: 'How to read it: By weekday' }));
    rerender(<InfoButton about="By weekday" parts={[WEEKDAYS_EXPLAINED]} />);
    expect(screen.getByRole('dialog', { name: 'By weekday' })).toBeTruthy();
  });

  /** A button at (900, y) in a window of 1280 × `high`, under a bar of 80 px, and a panel `tall`. */
  function placed(y: number, high: number, tall: number) {
    windowOf(false);
    vi.stubGlobal('innerHeight', high);
    document.documentElement.style.scrollPaddingTop = '80px';
    const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(900, y, 44, 44));
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(tall);
    open();
    const panel = screen.getByRole('dialog');
    const said = {
      top: parseInt(panel.style.top) + y,
      beside: panel.hasAttribute('data-beside'),
      most: parseInt(panel.style.maxHeight),
    };
    box.mockRestore();
    height.mockRestore();
    document.documentElement.style.scrollPaddingTop = '';
    cleanup();
    return said;
  }

  test('it is under its button while it fits, else beside it, and always between the bars of the window', () => {
    expect(placed(200, 900, 400)).toEqual({ top: 252, beside: false, most: 804 });
    // Its foot would be at 1052: it goes up until it is 8 px from the bottom, beside the button.
    expect(placed(600, 900, 400)).toEqual({ top: 492, beside: true, most: 804 });
    // Taller than the window allows: from the bar down, and the rest scrolls.
    expect(placed(400, 520, 700)).toEqual({ top: 88, beside: true, most: 424 });
  });
});

test('on a phone a press beside the sheet closes it, one inside it does not', () => {
  windowOf(true);
  const button = open();
  const sheet = screen.getByRole('dialog');
  vi.spyOn(sheet, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 300, 390, 500));
  const press = (clientY: number, on: Element = sheet) => {
    fireEvent.pointerDown(on, { clientX: 100, clientY });
    fireEvent.click(on, { clientX: 100, clientY });
  };
  press(500);
  press(500, screen.getByText('The shade'));
  // A finger that began on the words and left the sheet pressed nothing outside.
  fireEvent.pointerDown(sheet, { clientX: 100, clientY: 500 });
  fireEvent.click(sheet, { clientX: 100, clientY: 100 });
  expect(screen.getByRole('dialog')).toBeTruthy();
  press(100);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(button);
});

test('in Spanish too', () => {
  setLanguage('es');
  render(<InfoButton about="Meses" parts={explainMonths(false, true)} />);
  fireEvent.click(screen.getByRole('button', { name: 'Cómo se lee: Meses' }));
  expect(screen.getByRole('dialog', { name: 'Meses sin objetivo' }).textContent).toContain(
    'Se llena como agua: vacío es poco',
  );
});
