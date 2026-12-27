// @vitest-environment jsdom
// The app's calendar and the box a date is typed in, as they are used: by the mouse, by the keys and by a screen reader.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { setLanguage } from '../i18n';
import { dayIn, openCalendar, typeDate } from '../testing/dates';
import { Calendar, type CalendarProps } from './Calendar';
import { DateField } from './DateField';

const NOW = '2026-12-27';
const onPick = vi.fn();
beforeEach(() => onPick.mockReset());

const show = (p: Partial<CalendarProps> = {}) =>
  render(<Calendar value="2026-12-22" today={NOW} max={NOW} onPick={onPick} {...p} />);
const title = () => document.querySelector('.cal-title')!.textContent;
const at = () => document.querySelector<HTMLElement>('[data-first]')!;
const press = (key: string, shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key, shiftKey });
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

describe('a month', () => {
  test('opens on the day chosen, with today marked and the days to come off', () => {
    show();
    expect(title()).toBe('December 2026');
    expect(screen.getByRole('grid', { name: 'December 2026' })).toBeTruthy();
    expect(screen.getAllByRole('columnheader').map((h) => h.getAttribute('abbr'))[0]).toBe('Monday');
    expect(screen.getAllByRole('gridcell', { selected: true }).map((c) => c.textContent)).toEqual(['22']);
    expect([dayIn(NOW).getAttribute('aria-current'), dayIn('2026-12-22').getAttribute('aria-current')]).toEqual([
      'date',
      null,
    ]);
    expect([dayIn(NOW).disabled, dayIn('2026-12-28').disabled]).toEqual([false, true]);
    expect(dayIn('2026-12-22').getAttribute('aria-label')).toBe('Tuesday, 22 December 2026');
    // The day before the 1st is there to be seen, not to be pressed nor read.
    expect(screen.queryByRole('button', { name: /30 November/ })).toBeNull();
    // One stop for the keyboard.
    expect([...document.querySelectorAll('.cal-day[tabindex="0"]')].map((d) => d.textContent)).toEqual(['22']);
  });

  test('a press picks a day, and “Today” picks today', () => {
    show();
    fireEvent.click(dayIn('2026-12-09'));
    fireEvent.click(button('Today'));
    expect(onPick.mock.calls).toEqual([['2026-12-09'], [NOW]]);
  });

  test('with no day chosen it opens on today, or on the nearest day that can be chosen, with no “Today”', () => {
    const { unmount } = show({ value: null });
    expect(at().dataset.day).toBe(NOW);
    unmount();
    show({ value: null, max: '2026-03-10' });
    expect([title(), at().dataset.day]).toEqual(['March 2026', '2026-03-10']);
    expect(screen.queryByRole('button', { name: 'Today' })).toBeNull();
  });

  test('the arrows go by month and stop where nothing can be chosen, with the focus on the days', () => {
    show({ min: '2026-10-20' });
    expect(button('Next month').disabled).toBe(true);
    fireEvent.click(button('Previous month'));
    expect([title(), button('Next month').disabled]).toEqual(['November 2026', false]);
    button('Previous month').focus();
    fireEvent.click(button('Previous month'));
    expect([title(), button('Previous month').disabled]).toEqual(['October 2026', true]);
    expect((document.activeElement as HTMLElement).dataset.day).toBe('2026-10-22');
    expect(dayIn('2026-10-19').disabled).toBe(true);
  });

  test('the keys move the day, into other months too, and never past the last one', () => {
    show();
    at().focus();
    const day = () => (document.activeElement as HTMLElement).dataset.day;
    const went = (['ArrowLeft', 'ArrowUp', 'Home', 'End', 'ArrowDown', 'ArrowRight'] as const).map((key) => {
      press(key);
      return day();
    });
    expect(went).toEqual(['2026-12-21', '2026-12-14', '2026-12-14', '2026-12-20', NOW, NOW]);
    press('PageUp');
    expect([day(), title()]).toEqual(['2026-11-27', 'November 2026']);
    press('PageUp', true);
    expect([day(), title()]).toEqual(['2025-11-27', 'November 2025']);
    press('x');
    expect(day()).toBe('2025-11-27');
    fireEvent.click(document.activeElement!);
    expect(onPick).toHaveBeenCalledExactlyOnceWith('2025-11-27');
  });

  test('in Spanish it starts on Monday too, and reads its days in Spanish', () => {
    setLanguage('es');
    show();
    expect(title()).toBe('Diciembre 2026');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D']);
    expect(dayIn('2026-12-22').getAttribute('aria-label')).toBe('martes, 22 de diciembre de 2026');
    expect(button('Hoy')).toBeTruthy();
  });
});

describe('two months side by side', () => {
  const names = () => [...document.querySelectorAll('.cal-title')].map((n) => n.textContent);
  const wide = (p: Partial<CalendarProps> = {}) => show({ value: '2026-11-25', min: '2024-03-10', wide: true, ...p });

  test('go together with their arrows, and the keys cross from one to the other', () => {
    wide();
    expect(names()).toEqual(['November 2026', 'December 2026']);
    expect(button('Next month').disabled).toBe(true);
    fireEvent.click(button('Previous month'));
    expect(names()).toEqual(['October 2026', 'November 2026']);
    fireEvent.click(button('Next month'));
    dayIn('2026-11-25').focus();
    press('PageDown');
    expect([names(), at().dataset.day]).toEqual([['November 2026', 'December 2026'], '2026-12-25']);
    press('PageUp');
    press('PageUp');
    expect([names(), at().dataset.day]).toEqual([['October 2026', 'November 2026'], '2026-10-25']);
    expect(document.querySelectorAll('.cal-day[tabindex="0"]')).toHaveLength(1);
  });

  test('either name opens its year, and the month picked takes its place', () => {
    wide();
    fireEvent.click(button('December 2026, pick another month'));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('December 2026');
    fireEvent.click(button('Previous year'));
    fireEvent.click(button('May 2025'));
    expect(names()).toEqual(['April 2025', 'May 2025']);
    fireEvent.click(button('April 2025, pick another month'));
    fireEvent.click(button('June 2025'));
    expect(names()).toEqual(['June 2025', 'July 2025']);
    // Before the first month there is nothing to choose, so it stays on the left.
    fireEvent.click(button('July 2025, pick another month'));
    fireEvent.click(button('Previous year'));
    fireEvent.click(button('March 2024'));
    expect(names()).toEqual(['March 2024', 'April 2024']);
  });

  test('a day given from outside brings its month, and no other', () => {
    const { rerender } = wide();
    const props = { today: NOW, max: NOW, min: '2024-03-10', wide: true, onPick };
    rerender(<Calendar {...props} value="2026-12-02" />);
    expect(names()).toEqual(['November 2026', 'December 2026']);
    rerender(<Calendar {...props} value="2025-07-14" />);
    expect(names()).toEqual(['July 2025', 'August 2025']);
  });
});

test('two dates: both chosen and said, with the band between them, also at the edges of a month', () => {
  const onPoint = vi.fn();
  const two = {
    from: '2026-11-25',
    to: '2026-12-02',
    band: { from: '2026-11-25', to: '2026-12-02' },
    says: { from: 'From', to: 'To' },
    onPoint,
  };
  show({ value: '2026-12-02', min: '2026-01-01', wide: true, two });
  const chosen = [...document.querySelectorAll('.is-chosen')].map((d) => d.getAttribute('data-day'));
  expect(chosen).toEqual(['2026-11-25', '2026-12-02']);
  expect(dayIn('2026-11-25').getAttribute('aria-label')).toBe('Wednesday, 25 November 2026, From');
  expect(dayIn('2026-12-02').getAttribute('aria-label')).toBe('Wednesday, 2 December 2026, To');
  expect(screen.getAllByRole('gridcell', { selected: true })).toHaveLength(8);
  const shape = (day: string) => dayIn(day).parentElement!.className;
  expect(['2026-11-24', '2026-11-25', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02'].map(shape)).toEqual([
    '',
    'in-band is-start',
    'in-band',
    'in-band is-end',
    'in-band is-start',
    'in-band is-end',
  ]);
  fireEvent.pointerEnter(dayIn('2026-12-09'));
  fireEvent.pointerLeave(document.querySelectorAll('.cal-days')[1]!);
  expect(onPoint.mock.calls.slice(-2)).toEqual([['2026-12-09'], [null]]);
  expect(screen.queryByRole('button', { name: 'Today' })).toBeNull(); // which of the two would it be?
});

test('the month’s name opens the twelve of its year; only those that can be chosen, and one goes to its days', () => {
  show({ min: '2025-06-15' });
  fireEvent.click(button('December 2026, pick another month'));
  const months = within(screen.getByRole('group', { name: '2026' }));
  expect(months.getAllByRole('button').map((b) => b.textContent)).toHaveLength(12);
  expect(document.activeElement?.getAttribute('aria-label')).toBe('December 2026');
  expect(button('December 2026').getAttribute('aria-pressed')).toBe('true');
  expect(button('Next year').disabled).toBe(true);
  press('ArrowUp');
  expect(document.activeElement?.getAttribute('aria-label')).toBe('September 2026');
  fireEvent.click(button('Previous year'));
  expect([button('May 2025').disabled, button('June 2025').disabled, button('Previous year').disabled]).toEqual([
    true,
    false,
    true,
  ]);
  fireEvent.click(button('June 2025'));
  expect(title()).toBe('June 2025');
  expect((document.activeElement as HTMLElement).dataset.day).toBe('2025-06-22');
  expect(onPick).not.toHaveBeenCalled();
});

test('a dot under a day says what it means, under the calendar only while the month has one', () => {
  const on = vi.fn((from: string) => new Set(from === '2026-12-01' ? ['2026-12-09', '2026-12-22'] : []));
  show({ dots: { on, means: 'Something still to fill in' } });
  expect(dayIn('2026-12-09').getAttribute('aria-label')).toBe('Wednesday, 9 December 2026, Something still to fill in');
  expect(document.querySelectorAll('.has-dot')).toHaveLength(2);
  expect(document.querySelector('.cal-foot p')?.textContent).toBe('Something still to fill in');
  expect(new Set(on.mock.calls.map((c) => c.join()))).toEqual(new Set(['2026-12-01,2026-12-31']));
  fireEvent.click(button('Previous month'));
  expect(document.querySelectorAll('.has-dot')).toHaveLength(0);
  expect(document.querySelector('.cal-foot p')).toBeNull();
});

describe('a date in a form', () => {
  const sent = vi.fn();
  function Form({ first = '2026-12-22', min }: { first?: string; min?: string }) {
    const [value, setValue] = useState(first);
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sent(value);
        }}
      >
        <DateField label="Date" value={value} onChange={setValue} today={NOW} max={NOW} min={min} />
        <output>{value}</output>
      </form>
    );
  }
  const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Date' });
  const holds = () => document.querySelector('output')!.textContent;
  beforeEach(() => sent.mockReset());

  test('it says how it can be written, and shows what it understood once it is left', () => {
    render(<Form />);
    expect(box().value).toBe('22 Dec 2026');
    expect(document.getElementById(box().getAttribute('aria-describedby')!)?.textContent).toBe(
      'It also understands “22/12” and “yesterday”.',
    );
    fireEvent.change(box(), { target: { value: '9/12' } });
    expect([box().value, holds()]).toEqual(['9/12', '2026-12-22']); // nothing is read while it is typed
    fireEvent.blur(box());
    expect([box().value, holds()]).toEqual(['9 Dec 2026', '2026-12-09']);
  });

  test('what it can’t use stays as it was typed, with why, and the form around it has it', () => {
    render(<Form min="2026-02-03" />);
    typeDate(box(), 'the 9th');
    expect([box().value, holds(), box().getAttribute('aria-invalid')]).toEqual(['the 9th', 'the 9th', 'true']);
    const said = () => document.querySelector('.field-problem')?.textContent;
    expect(said()).toBe('That isn’t a date yet. Write it like “22 Dec 2026” or “22/12”.');
    expect(box().getAttribute('aria-describedby')).toContain(document.querySelector('.field-problem')!.id);
    typeDate(box(), '28/12/2026');
    expect([box().value, said()]).toEqual(['28/12/2026', 'Choose today or a day before it.']);
    typeDate(box(), '1/2/2026');
    expect(said()).toBe('The first day you can choose is 3 Feb 2026.');
    typeDate(box(), '');
    expect([said(), holds()]).toEqual([undefined, '']);
  });

  test('Enter reads it before the form is sent, and doesn’t send what can’t be used; Escape reads it too', () => {
    render(<Form />);
    fireEvent.change(box(), { target: { value: 'nope' } });
    expect(fireEvent.keyDown(box(), { key: 'Enter' })).toBe(false); // the form isn't sent
    fireEvent.change(box(), { target: { value: 'yesterday' } });
    expect(fireEvent.keyDown(box(), { key: 'Enter' })).toBe(true);
    fireEvent.submit(document.querySelector('form')!);
    expect(sent.mock.calls).toEqual([['2026-12-26']]);
    fireEvent.change(box(), { target: { value: '1/12' } });
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(holds()).toBe('2026-12-01');
  });

  test('its button opens the calendar on that day; a day picked closes it, and the focus is back on the button', () => {
    render(<Form />);
    const opener = screen.getByRole('button', { name: 'Open the calendar' });
    expect(opener.getAttribute('aria-describedby')).toBe(document.querySelector('label')!.id);
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByRole('dialog', { name: 'Open the calendar' })).toBeTruthy();
    expect((document.activeElement as HTMLElement).dataset.day).toBe('2026-12-22');
    fireEvent.click(dayIn('2026-12-03'));
    expect([openCalendar(), holds(), box().value]).toEqual([null, '2026-12-03', '3 Dec 2026']);
    expect(document.activeElement).toBe(opener);
  });

  test('Escape, a press outside and the focus going elsewhere close it and change nothing', () => {
    render(
      <>
        <Form />
        <button type="button">Else</button>
      </>,
    );
    const opener = screen.getByRole('button', { name: 'Open the calendar' });
    const other = screen.getByRole('button', { name: 'Else' });
    const open = () => {
      opener.focus();
      fireEvent.click(opener);
      expect(openCalendar()).toBeTruthy();
    };
    open();
    // Heard before the dialog under it, which would close too.
    const under = vi.fn();
    document.body.addEventListener('keydown', under);
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Escape' })).toBe(false);
    document.body.removeEventListener('keydown', under);
    expect([openCalendar(), document.activeElement, under.mock.calls.length]).toEqual([null, opener, 0]);
    open();
    fireEvent.pointerDown(other);
    expect(openCalendar()).toBeNull();
    open();
    fireEvent.click(opener); // pressed again
    expect(openCalendar()).toBeNull();
    open();
    other.focus();
    fireEvent.focusIn(other);
    expect([openCalendar(), document.activeElement]).toEqual([null, other]);
    expect(holds()).toBe('2026-12-22');
  });
});
