// @vitest-environment jsdom
// The templates on the creator's first screen (step 5.13a), on the fake repository: the four groups with nothing
// typed, narrowed by a word in either language; Choose fills every screen and opens screen 4, and Save makes the
// metric in its group's category, following the template's words; a template already the user's is offered back. And
// the risk the step names: a name the user changed stays theirs through a change of language and back, while one
// left as the template's follows the language, on the page, in the editor (saving it changes nothing) and in the CSV.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { daysCsv } from '../backup/csv';
import { DEFS, putMetric } from '../data';
import { setLanguage, t } from '../i18n';
import { registerNav } from '../nav';
import type { MemoryRepository } from '../repository/memory';
import { setDayUi } from '../log/session';
import { fakeToday } from '../testing/clock';
import { defOf, memoryRepository, seedStore } from '../testing/fixtures';
import { answering } from '../testing/questions';
import { EditorHost } from './EditorHost';
import { closeEditor, openCreator, openEditor } from './open';

const TODAY = '2026-12-08';
let repo: MemoryRepository;

beforeEach(() => {
  fakeToday(TODAY);
  repo = memoryRepository();
  seedStore({ repository: repo });
  registerNav({ showView: vi.fn(), saveHash: () => {} });
  setDayUi({ present: (apply) => apply() });
  answering();
  render(<EditorHost />);
});

afterEach(() => {
  act(() => closeEditor());
  act(() => setLanguage('en'));
});

/** A step's button, in the page's language. */
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const nameBox = () => screen.getByRole('textbox', { name: t('editor.name.label') }) as HTMLInputElement;
const type = (text: string) => fireEvent.change(nameBox(), { target: { value: text } });
/** The cards of the templates, as they read. */
const cards = () => [...document.querySelectorAll('.cr-card')].map((c) => c.textContent);
const heading = () => screen.getByRole('heading', { level: 2 }).textContent;
/** The main button of the last step: a new metric's, or an edit's. */
const save = () => act(async () => press(new RegExp(`^(${t('editor.createMetric')}|${t('common.save')})$`)));
const byName = async (name: string) => (await repo.getDefinitions()).metrics.find((d) => d.metric.name === name)!;
const shownName = (id: string) => DEFS?.metrics.find((d) => d.metric.id === id)?.metric.name;

/** A template chosen on screen 1 and saved as it comes. */
async function make(word: string, template: string) {
  await act(() => openCreator());
  type(word);
  press(new RegExp('^' + template));
  await save();
  expect(screen.queryByRole('dialog')).toBeNull();
}

test('with nothing typed, the four groups and their sixteen templates; a word in either language narrows them', async () => {
  await act(() => openCreator());
  for (const group of ['Body', 'Mind', 'Habits', 'Cut down'])
    expect(screen.getByRole('group', { name: group })).toBeTruthy();
  expect(cards()).toEqual([
    'Sleep Hours',
    'Exercise Yes or no',
    'Steps Amount',
    'Water Litres',
    'Weight Kilos',
    'Mood 1 to 10',
    'Energy 1 to 10',
    'Stress 1 to 10',
    'Meditation Minutes',
    'Reading Yes or no',
    'Study Hours',
    'Time outdoors Hours',
    'Screen time Hours',
    'Alcohol Levels',
    'Smoking Cigarettes',
    'Coffee Cups',
  ]);
  // What is already the user's with that word comes first.
  type('gym');
  expect(cards()).toEqual(['Gym Open it', 'Exercise Yes or no']);
  type('Gimnasio');
  expect(cards()).toEqual(['Exercise Yes or no']);
  // The foot's button still makes one of the user's own with the word.
  type('Juggling');
  expect(cards()).toEqual([]);
  expect(screen.getByText(t('editor.name.noTemplate'))).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Create “Juggling”' })).toBeTruthy();
});

test('Choose fills every screen and opens screen 4; Save makes it in its group’s category, following its words', async () => {
  await act(() => openCreator());
  type('meditate');
  press('Meditation Minutes');
  expect(heading()).toBe('Preview');
  for (const n of ['Step 1: Name', 'Step 2: Answer', 'Step 3: Goal'])
    expect((screen.getByRole('button', { name: n }) as HTMLButtonElement).disabled).toBe(false);
  const preview = within(screen.getByRole('region', { name: 'Preview' }));
  expect(preview.getAllByText('Meditation').length).toBeGreaterThan(0);
  // "Mind" is no category yet: offered by its name, made with the metric.
  const category = screen.getByRole('combobox', { name: 'Category' }) as HTMLSelectElement;
  expect(category.selectedOptions[0]!.textContent).toBe('Mind');
  await save();

  const { metrics, categories } = await repo.getDefinitions();
  const made = metrics.find((d) => d.metric.template_key === 'meditation')!;
  expect(made.metric).toMatchObject({ name: 'Meditation', name_from_template: 1, hint_from_template: 1, icon: 'leaf' });
  expect(made.versions[0]).toMatchObject({ type: 'number', unit: 'min', required: 0 });
  expect(made.goals).toEqual([]);
  expect(categories.find((c) => c.id === made.metric.category_id)).toMatchObject({ key: 'mind', name: '' });
});

test('Mood opens with the bar, 1 to 10 in 0.25s; its range and step can still change before saving', async () => {
  await act(() => openCreator());
  type('mood');
  press('Mood 1 to 10');
  const preview = () => within(screen.getByRole('region', { name: 'Preview' }));
  const rate = () => fireEvent.click(preview().getByRole('button', { name: 'Rate: Mood' }));
  rate();
  const slider = preview().getByRole('slider', { name: 'Mood' }) as HTMLInputElement;
  expect([slider.min, slider.max, slider.step]).toEqual(['1', '10', '0.25']);
  fireEvent.click(preview().getByRole('button', { name: 'Increase Mood' })); // from the middle, 5.5
  expect((preview().getByRole('textbox', { name: 'Mood' }) as HTMLInputElement).value).toBe('5.75');

  press('Step 2: Answer');
  press('Limits and step');
  const box = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement;
  fireEvent.change(box('Highest'), { target: { value: '5' } });
  fireEvent.change(box('Step'), { target: { value: '1' } });
  press('Step 4: Save');
  rate();
  expect(preview().queryByRole('slider')).toBeNull();
  expect(preview().getAllByRole('button', { name: /^[1-5]$/ })).toHaveLength(5);
  await save();
  const made = (await repo.getDefinitions()).metrics.find((d) => d.metric.template_key === 'mood')!;
  expect(made.versions[0]).toMatchObject({ type: 'scale', min: 1, max: 5, step: 1 });
});

test('in Spanish a new rating starts with its step written as there: “0,25”', async () => {
  act(() => setLanguage('es'));
  await act(() => openCreator());
  type('Calma');
  press('Crear «Calma»');
  fireEvent.click(screen.getByRole('radio', { name: /^Valoración/ }));
  expect(screen.getByText('Del 0 al 10, de 0,25 en 0,25')).toBeTruthy();
});

test('a template already the user’s is offered back: Open opens it to be edited', async () => {
  const sleep = defOf('sleep');
  putMetric({ ...sleep, metric: { ...sleep.metric, template_key: 'sleep' } });
  await act(() => openCreator());
  type('sleep');
  expect(cards()).toEqual(['Sleep Already yours: open it']);
  await act(async () => press('Sleep Already yours: open it'));
  expect(screen.getByRole('dialog', { name: 'Edit Sleep' })).toBeTruthy();
});

test('a name the user changed stays theirs through a change of language and back; one left as it came follows it', async () => {
  await make('water', 'Water');
  await make('steps', 'Steps');
  await make('alcohol', 'Alcohol');
  const water = (await byName('Water')).metric.id;
  const steps = (await byName('Steps')).metric.id;
  const alcohol = (await byName('Alcohol')).metric.id;
  await act(() => repo.saveValues('2026-12-07', { [steps]: { value: 4000 } }).then(() => undefined));

  act(() => setLanguage('es'));
  expect([shownName(water), shownName(steps)]).toEqual(['Agua', 'Pasos']);
  expect(DEFS?.metrics.find((d) => d.metric.id === alcohol)?.levels.map((l) => l.name)).toEqual([
    'Nada',
    'Bajo',
    'Moderado',
    'Alto',
  ]);
  // The unit was written once, in English, and is the user's (Decision 4).
  expect((await repo.getDefinitions()).metrics.find((d) => d.metric.id === steps)?.versions[0]?.unit).toBe('steps');
  // The CSV writes the name shown.
  expect(daysCsv(await repo.getDefinitions(), await repo.getLog()).split('\r\n')[0]).toContain(',Pasos,');

  // The editor shows the words in Spanish, and saving them as they are changes nothing.
  await act(() => openEditor(steps));
  fireEvent.click(document.getElementById('edit-name')!);
  expect(nameBox().value).toBe('Pasos');
  press('Atrás');
  await act(async () => press('Descartar'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect((await repo.getHistory(steps)).map((c) => c.kind)).toEqual(['create']);

  // Renamed in Spanish, the name is the user's: it stays through English and back.
  await act(() => openEditor(water));
  fireEvent.click(document.getElementById('edit-name')!);
  type('Agua del grifo');
  press('Atrás');
  await act(async () => press('Guardar 1 cambio'));
  const [renamed] = await repo.getHistory(water);
  expect(renamed!.fields).toEqual([
    { field: 'name', before: 'Water', after: 'Agua del grifo' },
    { field: 'name_from_template', before: 1, after: 0 },
  ]);
  act(() => setLanguage('en'));
  expect([shownName(water), shownName(steps)]).toEqual(['Agua del grifo', 'Steps']);
  act(() => setLanguage('es'));
  expect([shownName(water), shownName(steps)]).toEqual(['Agua del grifo', 'Pasos']);
});
