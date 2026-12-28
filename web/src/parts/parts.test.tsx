// @vitest-environment jsdom
// What the parts do, one by one; how they look is on the developers' page (e2e/parts.spec.ts).
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { setLanguage } from '../i18n';
import { Icon } from '../icons/Icon';
import type { MetricVersionRow } from '../model/types';
import { TestMetric } from '../testing/metric';
import { Bar } from './Bar';
import { Button } from './Button';
import { Chip, Choice, Options, Switch, Tick, TickLine } from './choices';
import { Field } from './Field';
import { Menu, type MenuItem } from './Menu';
import { RowButton, rowAsk, stepShown, TapButtons } from './RowButton';
import { Option, Select } from './Select';
import { Sheet } from './Sheet';
import { Message } from './surfaces';
import { Tile } from './Tile';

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

  test('in the pill, what one press adds is a number and its sign, a time in its own form', () => {
    const adds = (increment: number | null, p: Partial<MetricVersionRow> = {}) =>
      stepShown(version({ type: 'number', input: 'increment', increment, ...p }));
    expect([adds(null), adds(1, { unit: 'cups' }), adds(250, { unit: 'ml' }), adds(0.25, { unit: 'h' })]).toEqual([
      '+1',
      '+1',
      '+250',
      '+0.25',
    ]);
    expect([adds(0.5, { time_format: 'hm', unit: 'h' }), adds(1.5, { time_format: 'hm', unit: 'h' })]).toEqual([
      '+30 min',
      '+1 h 30',
    ]);
    expect(adds(0.125, { decimals: 3 })).toBe('+0.125');
    setLanguage('es');
    expect(adds(0.25)).toBe('+0,25');
  });

  test('with an answer it shows it with a pen; a default alone, in quiet text; open, it only closes', () => {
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
    expect(button.getAttribute('aria-expanded')).toBe('false');
    rerender(<RowButton metric="Run" version={amount} answer={null} shows="5 km" />);
    expect([button.textContent, iconOf(button), button.classList.contains('is-default')]).toEqual(['5 km', null, true]);
    expect(button.getAttribute('aria-label')).toBe('5 km unless you answer: Run');
    // The same words whatever it holds: it stores nothing, so it never says an answer.
    for (const [answer, shows] of [['6.5 km'], [null, '5 km'], [null]] as const) {
      rerender(<RowButton metric="Run" version={amount} answer={answer} shows={shows} open />);
      expect([button.textContent, iconOf(button)]).toEqual(['Close', 'chevron-down']);
      expect(button.getAttribute('aria-label')).toBe('Close: Run');
    }
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  test('a +1 metric has its total and what one tap adds, each a button; at its highest a tap does nothing more', () => {
    const add = vi.fn();
    const total = vi.fn();
    const pair = (p: Partial<Parameters<typeof TapButtons>[0]>) => (
      <TapButtons
        metric="Water"
        version={steps}
        total="1,250"
        logged
        widest={['8,888']}
        onTotal={total}
        onAdd={add}
        {...p}
      />
    );
    const { rerender } = render(pair({}));
    const [sum, plus] = screen.getAllByRole('button') as [HTMLElement, HTMLElement];
    expect([sum.textContent, plus.textContent, iconOf(plus)]).toEqual(['1,250', '+250', null]);
    expect([sum, plus].map((b) => b.getAttribute('aria-label'))).toEqual([
      '1,250, change it: Water',
      'Add 250 ml: Water',
    ]);
    fireEvent.click(sum);
    fireEvent.click(plus);
    expect([total.mock.calls.length, add.mock.calls.length]).toEqual([1, 1]);
    rerender(pair({ total: '0', logged: false }));
    expect(sum.classList.contains('is-default')).toBe(true);
    rerender(pair({ full: 'At its highest' }));
    expect([plus.getAttribute('aria-disabled'), plus.title]).toEqual(['true', 'At its highest']);
    // While its taps are being saved the circle turns inside the piece, and its words stay in the page: the same width.
    rerender(pair({ saving: 'Saving' }));
    expect([plus.textContent, iconOf(plus), plus.getAttribute('aria-disabled')]).toEqual([
      '+250',
      'loader-circle',
      null,
    ]);
  });
});

test('a level fills its circle from the floor: nothing for the first, all of it for the last, a slip marked', () => {
  const drawn = (fill: number, slip?: boolean) => {
    const { container, unmount } = render(<Tile sign={{ fill, slip }} name="Low" on={false} onPick={() => {}} />);
    const svg = container.querySelector('svg')!;
    const found = [svg.querySelector('path')?.getAttribute('d') ?? null, svg.getAttribute('data-slip')];
    unmount();
    return found;
  };
  expect(drawn(0)).toEqual([null, null]);
  expect(drawn(0.5)).toEqual(['M3 17A14 14 0 0 0 31 17Z', null]);
  expect(drawn(1, true)).toEqual(['M3 17a14 14 0 1 0 28 0a14 14 0 1 0 -28 0Z', 'true']);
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

test('one of a few with a line each: a group with what is asked, each named alone and explained by its line', () => {
  const changed = vi.fn();
  render(
    <>
      <h3 id="asked">What if?</h3>
      <Options
        labelledBy="asked"
        describedBy="why"
        value="zero"
        onChange={changed}
        options={[
          { value: 'zero', name: 'Counts as 0', line: 'It fills itself in.' },
          { value: 'blank', name: 'Stays blank', line: 'It shows no information.' },
        ]}
      />
      <p id="why">Chosen for you.</p>
    </>,
  );
  const group = screen.getByRole('radiogroup', { name: 'What if?' });
  expect(group.getAttribute('aria-describedby')).toBe('why');
  const [zero, blank] = within(group).getAllByRole<HTMLInputElement>('radio');
  expect(zero!.checked).toBe(true);
  expect(zero!.name).toBe(blank!.name); // one group, so the arrow keys move between them
  expect(within(group).getByRole('radio', { name: 'Stays blank' })).toBe(blank);
  expect(document.getElementById(blank!.getAttribute('aria-describedby')!)!.textContent).toBe(
    'It shows no information.',
  );
  fireEvent.click(screen.getByText('It shows no information.')); // the whole box presses it
  expect(changed).toHaveBeenCalledExactlyOnceWith('blank');
});

test('a tick in a list is pressed by its whole line, and a switch by its own label', () => {
  const [ticked, switched] = [vi.fn(), vi.fn()];
  render(
    <>
      <TickLine on={false} onChange={ticked}>
        <span>Sleep</span>
      </TickLine>
      <Switch id="important" on onChange={switched} describedBy="why" />
      <label htmlFor="important">Important</label>
    </>,
  );
  const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Sleep' });
  expect(box.checked).toBe(false);
  fireEvent.click(screen.getByText('Sleep'));
  expect(ticked).toHaveBeenCalledExactlyOnceWith(true);
  expect(screen.getByRole('switch', { name: 'Important' }).getAttribute('aria-describedby')).toBe('why');
  fireEvent.click(screen.getByText('Important'));
  expect(switched).toHaveBeenCalledExactlyOnceWith(false);
});

test('a list is a real select: its options in their groups, each with its sign, the chosen one’s beside its name', () => {
  const change = vi.fn();
  const { container } = render(
    <Select label="Metric" value="sleep" onChange={change} mark={<Icon name="moon" />}>
      <Option value="" text="All metrics" />
      <optgroup label="Body">
        <Option value="sleep" text="Sleep" mark={<Icon name="moon" />} userText />
      </optgroup>
    </Select>,
  );
  const list = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Metric' });
  expect([...list.options].map((o) => o.text)).toEqual(['All metrics', 'Sleep']);
  expect(list.selectedOptions[0]!.hasAttribute('data-user-text')).toBe(true);
  expect(container.querySelector('.pick > .icon')).not.toBeNull();
  fireEvent.change(list, { target: { value: '' } });
  expect(change).toHaveBeenCalledExactlyOnceWith('');
});

test('no list, tick, calendar or question of the page is the browser’s own: each is one of these parts', () => {
  const code = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}', '!../testing/**'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  const found = Object.entries(code)
    .filter(([file, text]) => {
      const bare = text.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
      // No part draws the browser's calendar either: ours is Calendar.tsx.
      if (/type="(date|month|week|datetime-local)"/.test(bare)) return true;
      // Nor its questions: ours is QuestionSheet.tsx. Only closing the window or the tab keeps the browser's.
      if (/(?<![\w.])(window\.|globalThis\.)?(confirm|alert|prompt)\(/.test(bare)) return true;
      return !file.startsWith('./') && /<(select|option)\b|type="checkbox"/.test(bare);
    })
    .map(([file]) => file);
  expect(Object.keys(code).length).toBeGreaterThan(80);
  expect(found).toEqual([]);
});

test('a choice with nothing chosen, and one that means something when it is pressed again', () => {
  const change = vi.fn();
  const again = vi.fn();
  const options = [
    { value: 'week', text: 'Week' },
    { value: 'all', text: 'All', disabled: true },
  ];
  const choice = (value: string | null) => (
    <Choice label="Range" options={options} value={value} onChange={change} onAgain={again} />
  );
  const { rerender } = render(choice(null)); // two dates picked by hand: none of the named ones
  const week = screen.getByRole<HTMLInputElement>('radio', { name: 'Week' });
  expect(week.checked).toBe(false);
  fireEvent.click(week);
  expect([change.mock.calls, again.mock.calls]).toEqual([[['week']], []]);
  rerender(choice('week'));
  fireEvent.click(week);
  expect([change.mock.calls.length, again.mock.calls]).toEqual([1, [['week']]]);
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'All' }).disabled).toBe(true);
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

test('a bar says its two ends and where the goal is; a screen reader hears only the value', () => {
  const goal = { marks: [4, 6], words: 'goal 4 to 6', low: 'free', high: 'tight' } as const;
  const bar = (g: typeof goal | null) => (
    <Bar label="Mood" min={0} max={10} step={1} value={5} start={5} onChange={() => {}} say={String} goal={g} />
  );
  const { rerender } = render(bar(goal));
  const at = (sel: string) =>
    [...document.querySelectorAll<HTMLElement>(sel)].map((e) => e.style.getPropertyValue('--at'));
  expect(at('.slide-goal i')).toEqual(['0.4', '0.6']);
  expect(at('.slide-goal span')).toEqual(['0.5']);
  const ends = [...document.querySelectorAll<HTMLElement>('.slide-end')];
  expect(ends.map((e) => [e.textContent, e.dataset.room])).toEqual([
    ['0', 'free'],
    ['10', 'tight'],
  ]);
  expect(document.querySelector('.slide-under')!.getAttribute('aria-hidden')).toBe('true');
  rerender(bar(null));
  expect(document.querySelector('.slide-goal')).toBeNull();
});

test('a bar whose lowest and highest are the same divides by nothing', () => {
  render(<Bar label="One" min={3} max={3} step={1} value={3} start={3} onChange={() => {}} say={String} />);
  expect(document.querySelector<HTMLElement>('.slide')!.style.getPropertyValue('--at')).toBe('0');
});

describe('a menu', () => {
  const opener = () => screen.getByRole('button', { name: 'Options for Sleep' });
  const pick = vi.fn(() => expect(document.activeElement).toBe(opener()));
  const items = vi.fn((): MenuItem[] => [
    { icon: 'square-pen', text: 'Edit', onPick: pick },
    { icon: 'trash', text: 'Delete…', danger: true, onPick: () => {} },
  ]);
  /** The choices of the menus that are open: none is in the page otherwise. */
  const choices = () => [...document.querySelectorAll('.menu-items button')].map((x) => x.textContent);
  const draw = () => {
    pick.mockClear();
    items.mockClear();
    render(
      <>
        <Menu label="Options for Sleep" title={{ name: 'Sleep', own: true, line: '7 of 8 h' }} items={items} />
        <Menu label="Options for Mood" title={{ name: 'Mood' }} items={() => []} />
        <p>Outside</p>
      </>,
    );
  };

  /** What the browser would measure, for every element. */
  const measured = ({ ofBox = {}, inside = {} }: Record<string, Record<string, number>>) => {
    for (const [key, value] of Object.entries(ofBox))
      vi.spyOn(HTMLElement.prototype, key as 'offsetWidth', 'get').mockReturnValue(value);
    for (const [key, value] of Object.entries(inside))
      vi.spyOn(Element.prototype, key as 'scrollHeight', 'get').mockReturnValue(value);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
  };

  test('says whose it is, and works out its choices only once it opens', () => {
    draw();
    expect([choices(), items.mock.calls.length, opener().getAttribute('aria-expanded')]).toEqual([[], 0, 'false']);
    fireEvent.click(opener());
    const group = screen.getByRole('group', { name: 'Sleep' });
    expect(group.querySelector('.menu-title')!.textContent).toBe('Sleep7 of 8 h');
    expect([choices(), opener().getAttribute('aria-expanded')]).toEqual([['Edit', 'Delete…'], 'true']);
  });

  test('choosing closes it and gives the focus back to its button first, for a dialog to return to', () => {
    draw();
    fireEvent.click(opener());
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(pick).toHaveBeenCalledOnce();
    expect(choices()).toEqual([]);
  });

  test('its button, Escape, a press outside, the focus elsewhere and another menu all take it out of the page', () => {
    draw();
    const inside = () => screen.getByRole('button', { name: 'Edit' });
    const ways: [string, () => void][] = [
      ['its button', () => fireEvent.click(opener())],
      ['Escape', () => fireEvent.keyDown(inside(), { key: 'Escape' })],
      ['a press outside', () => fireEvent.pointerDown(screen.getByText('Outside'))],
      ['the focus elsewhere', () => fireEvent.focusIn(screen.getByRole('button', { name: 'Options for Mood' }))],
      ['another menu', () => fireEvent.click(screen.getByRole('button', { name: 'Options for Mood' }))],
    ];
    for (const [way, close] of ways) {
      fireEvent.click(opener());
      fireEvent.pointerDown(inside());
      fireEvent.focusIn(inside());
      expect(choices(), way).toEqual(['Edit', 'Delete…']);
      close();
      expect(choices(), way).toEqual([]);
      if (way === 'Escape') expect(document.activeElement).toBe(opener());
    }
  });

  test('Escape closes the menu alone: nothing around it hears it', () => {
    draw();
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    fireEvent.click(opener());
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect([choices(), heard.mock.calls.length]).toEqual([[], 0]);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(heard).toHaveBeenCalledOnce();
    document.removeEventListener('keydown', heard);
  });

  // A window 1024 by 768 px (jsdom's) and a menu of 260 by 300 px, its button at each place. Every other place it can have:
  // menuPlace.test.ts, and in the real page e2e/menus-whole.spec.ts.
  test.each([
    { at: [500, 100], side: 'under', top: 150, left: 284 },
    { at: [500, 600], side: 'over', top: 294, left: 284 },
    { at: [500, 420], side: 'over', top: 114, left: 284 },
    { at: [10, 100], side: 'under', top: 150, left: 8 },
  ])('its button at $at: $side it, whole inside the window', ({ at, ...place }) => {
    measured({ ofBox: { offsetHeight: 300, offsetWidth: 260 } });
    draw();
    opener().getBoundingClientRect = () => new DOMRect(at[0], at[1], 44, 44);
    fireEvent.click(opener());
    const { style, dataset } = document.querySelector<HTMLElement>('.menu-items')!;
    expect([dataset.side, style.maxHeight, style.top, style.left]).toEqual([
      place.side,
      '',
      `${place.top}px`,
      `${place.left}px`,
    ]);
  });

  test('in a window lower than the menu it ends in the middle of a choice', () => {
    measured({ ofBox: { offsetHeight: 900, offsetWidth: 260 }, inside: { scrollHeight: 900, clientHeight: 900 } });
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return this.textContent === 'Edit' ? 0 : 500; // each choice as tall as the mock says: 900
    });
    draw();
    fireEvent.click(opener());
    expect(document.querySelector<HTMLElement>('.menu-items')!.style.maxHeight).toBe('450px');
  });

  test('on a phone it is a sheet with the same title; what is chosen happens with the sheet gone, and beside it or Escape closes it', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width') }));
    draw();
    const sheet = () => screen.queryByRole('dialog', { name: 'Options for Sleep' });
    opener().focus();
    fireEvent.click(opener());
    expect(sheet()!.querySelector('.menu-title')!.textContent).toBe('Sleep7 of 8 h');
    expect(document.activeElement).toBe(sheet()!.querySelector('.menu-title'));
    pick.mockImplementationOnce(() => {
      expect(sheet()).toBeNull();
      expect(document.activeElement).toBe(opener());
    });
    fireEvent.click(within(sheet()!).getByRole('button', { name: 'Edit' }));
    expect(pick).toHaveBeenCalledOnce();

    fireEvent.click(opener());
    fireEvent.keyDown(sheet()!, { key: 'Escape' });
    expect(sheet()).toBeNull();
    expect(document.activeElement).toBe(opener());
    fireEvent.click(opener());
    sheet()!.getBoundingClientRect = () => new DOMRect(0, 400, 390, 444);
    fireEvent.pointerDown(sheet()!, { clientX: 100, clientY: 100 });
    fireEvent.click(sheet()!, { clientX: 100, clientY: 100 });
    expect(sheet()).toBeNull();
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
