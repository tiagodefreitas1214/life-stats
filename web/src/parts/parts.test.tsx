// @vitest-environment jsdom
// What the parts do, one by one; how they look is on the developers' page (e2e/parts.spec.ts).
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { setLanguage } from '../i18n';
import type { MetricVersionRow } from '../model/types';
import { TestMetric } from '../testing/metric';
import { Bar } from './Bar';
import { Button } from './Button';
import { Chip, Choice, Switch, Tick } from './choices';
import { Field } from './Field';
import { Menu } from './Menu';
import { RowButton, rowAsk } from './RowButton';
import { Sheet } from './Sheet';
import { Message } from './surfaces';

const version = (p: Partial<MetricVersionRow>) => new TestMetric().version('2026-01-01', p);
const iconOf = (el: Element) => el.querySelector('[data-icon]')?.getAttribute('data-icon') ?? null;

describe('the button at the end of a row', () => {
  const amount = version({ type: 'number', unit: 'km' });
  const steps = version({ type: 'number', input: 'increment', increment: 250, unit: 'ml' });

  test('its words come from how the metric is answered, and a tap says what it adds', () => {
    expect(rowAsk(amount)).toBe('Add');
    expect(rowAsk(version({ type: 'number', unit: 'h', time_format: 'hm' }))).toBe('Add');
    expect(rowAsk(version({ type: 'scale', min: 0, max: 10, step: 1 }))).toBe('Rate');
    expect(rowAsk(version({ type: 'level' }))).toBe('Pick');
    expect(rowAsk(version({ type: 'number', input: 'increment', increment: 1 }))).toBe('1');
    expect(rowAsk(steps)).toBe('250 ml');
    expect(rowAsk(version({ type: 'number', input: 'increment', increment: 0.25, unit: 'h', time_format: 'hm' }))).toBe(
      '15 min',
    );
    expect(rowAsk(version({ type: 'number', input: 'increment', increment: 0.5, unit: 'kg', decimals: 1 }))).toBe(
      '0.5 kg',
    );
    setLanguage('es');
    expect(rowAsk(amount)).toBe('Añadir');
  });

  test('with an answer it shows it with a pen; a +1 keeps its plus, whatever its total', () => {
    const { rerender } = render(<RowButton metric="Run" version={amount} answer={null} />);
    const button = screen.getByRole('button');
    expect([button.textContent, iconOf(button), button.getAttribute('aria-label')]).toEqual([
      'Add',
      'plus',
      'Add: Run',
    ]);
    rerender(<RowButton metric="Run" version={amount} answer="6.5 km" />);
    expect([button.textContent, iconOf(button)]).toEqual(['6.5 km', 'square-pen']);
    expect(button.getAttribute('aria-label')).toBe('6.5 km, change it: Run');
    rerender(<RowButton metric="Water" version={steps} answer="1,250 ml" />);
    expect([button.textContent, iconOf(button)]).toEqual(['250 ml', 'plus']);
    expect(button.getAttribute('aria-label')).toBe('Add 250 ml: Water');
  });
});

test('a button that is saving shows it, and a press does nothing until it is done', () => {
  const press = vi.fn();
  const { rerender } = render(
    <Button saving onClick={press}>
      Saving
    </Button>,
  );
  const button = screen.getByRole('button');
  fireEvent.click(button);
  expect(press).not.toHaveBeenCalled();
  expect(button.getAttribute('aria-disabled')).toBe('true');
  expect(iconOf(button)).toBe('loader-circle');
  rerender(<Button onClick={press}>Save</Button>);
  fireEvent.click(button);
  expect(press).toHaveBeenCalledOnce();
});

test('a field says what is wrong in words, tied to its box', () => {
  const { rerender } = render(<Field label="Highest" defaultValue="300" problem="Between 0 and 100" hint="In km" />);
  const box = screen.getByRole('textbox', { name: 'Highest' });
  expect(box.getAttribute('aria-invalid')).toBe('true');
  const said = box.getAttribute('aria-describedby')!.split(' ');
  expect(said.map((id) => document.getElementById(id)!.textContent)).toEqual(['In km', 'Between 0 and 100']);
  rerender(<Field label="Highest" defaultValue="300" />);
  expect([box.getAttribute('aria-invalid'), box.getAttribute('aria-describedby')]).toEqual([null, null]);
});

test('a tick, a switch and a chip say whether they are on, and a choice has one of its options', () => {
  const changed = vi.fn();
  function All() {
    const [on, setOn] = useState(false);
    const [period, setPeriod] = useState('week');
    return (
      <>
        <Tick on={on} onChange={setOn} label="Exercise: Done" />
        <Switch on={on} onChange={setOn} label="Required" />
        <Chip on={on} onClick={changed}>
          Morning
        </Chip>
        <Choice
          label="Period"
          options={[
            { value: 'week', text: 'Week' },
            { value: 'month', text: 'Month' },
          ]}
          value={period}
          onChange={setPeriod}
        />
      </>
    );
  }
  render(<All />);
  const tick = screen.getByRole('button', { name: 'Exercise: Done' });
  fireEvent.click(tick);
  expect(tick.getAttribute('aria-pressed')).toBe('true');
  const toggle = screen.getByRole('switch', { name: 'Required' });
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  fireEvent.click(toggle);
  expect(tick.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(screen.getByRole('button', { name: 'Morning' }));
  expect(changed).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Month' }).checked).toBe(true);
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Week' }).checked).toBe(false);
});

test('a bar waits in the middle with nothing said; pressed where it is, that is the answer', () => {
  const change = vi.fn();
  const bar = (value: number | null) => (
    <Bar label="Stress" min={0} max={10} step={1} value={value} start={5} onChange={change} say={(n) => n + ' of 10'} />
  );
  const { rerender } = render(bar(null));
  const slider = screen.getByRole<HTMLInputElement>('slider', { name: 'Stress' });
  expect(slider.value).toBe('5');
  expect(document.querySelector('.slide.is-untouched')).toBeTruthy();
  fireEvent.click(slider);
  expect(change).toHaveBeenLastCalledWith(5);
  rerender(bar(5));
  expect(document.querySelector('.slide.is-untouched')).toBeNull();
  expect(slider.getAttribute('aria-valuetext')).toBe('5 of 10');
  change.mockClear();
  fireEvent.click(slider); // answered already: only a move changes it
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(slider, { target: { value: '8' } });
  expect(change).toHaveBeenCalledWith(8);
});

test('a bar whose lowest and highest are the same divides by nothing', () => {
  render(<Bar label="One" min={3} max={3} step={1} value={3} start={3} onChange={() => {}} say={String} />);
  expect(document.querySelector<HTMLElement>('.slide')!.style.getPropertyValue('--at')).toBe('0');
});

describe('a menu', () => {
  const pick = vi.fn(() => expect(document.activeElement?.tagName).toBe('SUMMARY'));
  const draw = () => {
    pick.mockClear();
    render(
      <>
        <Menu
          label="Sleep: options"
          items={[
            { icon: 'square-pen', text: 'Edit', onPick: pick },
            { icon: 'trash', text: 'Delete', danger: true, onPick: () => {} },
          ]}
        />
        <p>Outside</p>
      </>,
    );
    const menu = document.querySelector('details')!;
    menu.open = true;
    return menu;
  };

  test('choosing closes it and gives the focus back to its button first, for a dialog to return to', () => {
    const menu = draw();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(pick).toHaveBeenCalledOnce();
    expect(menu.open).toBe(false);
  });

  test('Escape closes it, and so does a press outside; one inside doesn’t', () => {
    const menu = draw();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Edit' }), { key: 'Escape' });
    expect([menu.open, document.activeElement?.tagName]).toEqual([false, 'SUMMARY']);
    menu.open = true;
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Edit' }));
    expect(menu.open).toBe(true);
    fireEvent.pointerDown(screen.getByText('Outside'));
    expect(menu.open).toBe(false);
  });
});

test('a sheet closes with its cross and with Escape, and the page takes it out', () => {
  const close = vi.fn();
  render(
    <Sheet title="Pause" onClose={close}>
      Until when?
    </Sheet>,
  );
  const sheet = screen.getByRole('dialog', { name: 'Pause' });
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Pause' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  const esc = new Event('cancel', { cancelable: true });
  sheet.dispatchEvent(esc);
  expect(esc.defaultPrevented).toBe(true);
  expect(close).toHaveBeenCalledTimes(2);
});

test('each tone of a message has its own sign', () => {
  render(
    <>
      {(['notice', 'done', 'undo', 'wrong'] as const).map((tone) => (
        <Message key={tone} tone={tone}>
          {tone}
        </Message>
      ))}
    </>,
  );
  const signs = [...document.querySelectorAll('.message')].map(iconOf);
  expect(new Set(signs).size).toBe(4);
});
