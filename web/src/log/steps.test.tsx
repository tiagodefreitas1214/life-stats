// @vitest-environment jsdom
// An amount's step on the Log, through the creator as the user meets it: a metric made from a template keeps the
// template's step and time format (one press of + on Sleep is 0.5 h; Screen time takes "3:45"), in English and in
// Spanish; the step never limits what is typed; the creator's previews use it; screen 2's Step field, hidden with +1,
// raises Decimals when left; and a metric with 3 decimals shows its third in its row and in the line under its name.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { loggedDay } from '../data';
import { EditorHost } from '../editor/EditorHost';
import { closeEditor, openCreator } from '../editor/open';
import { setLanguage, t } from '../i18n';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { fakeToday } from '../testing/clock';
import type { TestDefs } from '../testing/definitions';
import { memoryRepository, seedStore } from '../testing/fixtures';
import { answering } from '../testing/questions';
import { box, finish, lineOf, openRow, says } from '../testing/rows';
import { LogView } from './LogView';
import { flushSave, loadDay, setDayUi } from './session';

const TODAY = '2026-12-08';
let repo: MemoryRepository;

/** A log with no metrics yet but `metrics`: the templates' names are free. */
function start(metrics: TestDefs['metrics'] = []) {
  repo = memoryRepository({ metrics });
  seedStore({ defs: { metrics }, repository: repo });
  loadDay(TODAY);
  render(
    <>
      <LogView />
      <EditorHost />
    </>,
  );
}

beforeEach(() => {
  fakeToday(TODAY);
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList); // jsdom has none: less motion
  registerNav({ showView: vi.fn(), saveHash: () => {} });
  setDayUi({ present: (apply) => apply() });
  answering();
});

afterEach(async () => {
  await act(() => flushSave());
  act(() => closeEditor());
  act(() => setLanguage('en'));
});

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** The stored value of the metric named `name` today. */
const held = async (name: string) => {
  const made = (await repo.getDefinitions()).metrics.find((d) => d.metric.name === name)!;
  return loggedDay(TODAY)?.values[made.metric.id]?.value;
};

/** A template found by a word and chosen in the step Name: the creator opens on Save, filled in. */
async function choose(word: string, template: string) {
  await act(() => openCreator());
  fireEvent.change(screen.getByRole('textbox', { name: t('editor.name.label') }), { target: { value: word } });
  press(new RegExp('^' + template + ' (Hours|Horas|Amount|Cantidad)$'));
}
const save = () => act(async () => press(t('editor.createMetric')));

for (const lang of ['en', 'es'] as const) {
  test(`a template's step and time format reach the Log: + on Sleep is half an hour, Screen time takes 3:45 (${lang})`, async () => {
    start();
    act(() => setLanguage(lang));
    const sleep = lang === 'en' ? 'Sleep' : 'Sueño';
    const screenTime = lang === 'en' ? 'Screen time' : 'Tiempo de pantalla';
    const half = lang === 'en' ? '0.5' : '0,5';

    await choose(lang === 'en' ? 'sleep' : 'sueño', sleep);
    // The row previewed on screen 4 uses the step too.
    const preview = within(screen.getByRole('region', { name: t('editor.save.preview') }));
    fireEvent.click(preview.getByRole('button', { expanded: false, name: new RegExp(t('row.add')) }));
    fireEvent.click(preview.getByRole('button', { name: t('log.increase', { name: sleep }) }));
    expect((preview.getByRole('textbox', { name: sleep }) as HTMLInputElement).value).toBe(half);
    await save();
    openRow(sleep);
    press(t('log.increase', { name: sleep }));
    expect(box(sleep).value).toBe(half);
    finish(sleep);
    await act(() => flushSave());
    expect(await held(sleep)).toBe(0.5);
    // The step never limits what is typed.
    fireEvent.change(box(sleep), { target: { value: lang === 'en' ? '7.3' : '7,3' } });
    finish(sleep);
    await act(() => flushSave());
    expect(await held(sleep)).toBe(7.3);

    await choose(lang === 'en' ? 'screen' : 'pantalla', screenTime);
    await save();
    fireEvent.change(box(screenTime), { target: { value: '3:45' } });
    finish(screenTime);
    await act(() => flushSave());
    expect(await held(screenTime)).toBe(3.75);
    expect(box(screenTime).value).toBe('3 h 45');
    press(t('log.increase', { name: screenTime }));
    expect(box(screenTime).value).toBe('4 h');
  });
}

test('screen 2: a Step beside Decimals for a typed amount, hidden with +1; leaving it raises Decimals to fit', async () => {
  start();
  await choose('steps', 'Steps');
  press('Step 2: Answer');
  press('Limits and step');
  const step = () => screen.queryByRole('textbox', { name: 'Step' }) as HTMLInputElement | null;
  const decimals = () => screen.getByRole('combobox', { name: 'Decimals' }) as HTMLSelectElement;
  expect(step()!.value).toBe('500');
  expect(screen.getByText('How much − and + change it. You can still type any number.')).toBeTruthy();
  expect(decimals().value).toBe('0');
  fireEvent.change(step()!, { target: { value: '0.25' } });
  fireEvent.blur(step()!);
  expect(decimals().value).toBe('2');
  // Lowered below the step's decimals: said at the field once Next is pressed, and not saved.
  fireEvent.change(decimals(), { target: { value: '1' } });
  press(t('editor.next'));
  expect(screen.getByText('The step has 2 decimals: allow at least 2 here, or change the step.')).toBeTruthy();
  fireEvent.click(screen.getByRole('radio', { name: '+1 button' }));
  expect(step()).toBeNull();
  const each = screen.getByRole('textbox', { name: 'Each +1 adds' });
  fireEvent.change(each, { target: { value: '0.125' } });
  fireEvent.blur(each);
  expect(decimals().value).toBe('3');
});

test('a metric with 3 decimals shows its third in its row and in the line under its name', async () => {
  start([
    {
      key: 'dose',
      metric: { name: 'Dose', summary: 'total' },
      version: { type: 'number', unit: 'g', decimals: 3, step: 0.125, min: 0 },
      goal: { measure: 'total', direction: 'at_least', target: 2, period: 'week' },
    },
  ]);
  openRow('Dose');
  for (let i = 0; i < 3; i++) press('Increase Dose');
  expect(box('Dose').value).toBe('0.375');
  expect(lineOf('Dose')).toBe('0.375 of 2 g, going well'); // under its number while it is open
  finish('Dose');
  expect(says('Dose')).toBe('0.375 g');
  expect(lineOf('Dose')).toBe('0.375 of 2 g, going well');
});
