// The built-in tags, as docs/specs/year-goals.md lists them: 28 in six groups, their colours, and their names in both
// languages, which nothing else in the app says.
import { expect, test } from 'vitest';
import { COLORS } from '../colors';
import en from '../locales/en.json';
import es from '../locales/es.json';
import { makeRows } from './rows';
import {
  BUILT_IN_TAGS,
  builtInColor,
  builtInNames,
  MILESTONE,
  OFFERED_TAGS,
  TAG_GROUPS,
  tagKey,
  takenNames,
  whoHas,
} from './tags';

const rows = makeRows('00000000-0000-4000-8000-0000000000aa', '2026-01-01T09:00:00.000Z');

test('the six groups, each with its colour and its tags, in both languages', () => {
  const table = (lng: 0 | 1, groups: Record<string, string>) =>
    TAG_GROUPS.map((g) => [groups[g.key], g.color, g.tags.map((key) => builtInNames(key)[lng]).join(', ')]);
  expect(table(0, en.tagGroups)).toEqual([
    ['Body and health', 'green', 'Health, Sport, Body, Food, Rest'],
    ['Mind', 'violet', 'Well-being, Skills, Languages, Reading, Spirituality'],
    ['Work and money', 'blue', 'Work, Study, Money, Projects, Paperwork'],
    ['People', 'pink', 'Family, Love, Friends, Social life, Pets'],
    ['Free time', 'orange', 'Travel, Entertainment, Music, Art, Nature'],
    ['Life', 'teal', 'Life change, Home, Celebration'],
  ]);
  expect(table(1, es.tagGroups)).toEqual([
    ['Cuerpo y salud', 'green', 'Salud, Deporte, Cuerpo, Comida, Descanso'],
    ['Mente', 'violet', 'Bienestar, Habilidades, Idiomas, Lectura, Espiritualidad'],
    ['Trabajo y dinero', 'blue', 'Trabajo, Estudios, Dinero, Proyectos, Trámites'],
    ['Personas', 'pink', 'Familia, Pareja, Amigos, Vida social, Mascotas'],
    ['Tiempo libre', 'orange', 'Viajes, Entretenimiento, Música, Arte, Naturaleza'],
    ['Vida', 'teal', 'Cambio vital, Hogar, Celebración'],
  ]);
  expect(OFFERED_TAGS).toHaveLength(28);
  expect(new Set(OFFERED_TAGS).size).toBe(28);
});

test('the five of before keep their keys, and Milestone its name and a colour, but it isn’t offered', () => {
  for (const key of ['health', 'travel', 'change', 'work', 'social']) expect(OFFERED_TAGS).toContain(key);
  expect(OFFERED_TAGS).not.toContain(MILESTONE);
  expect(BUILT_IN_TAGS).toContain(MILESTONE);
  expect(builtInNames(MILESTONE)).toEqual(['Milestone', 'Hito']);
  for (const key of BUILT_IN_TAGS) expect(COLORS, key).toContain(builtInColor(key));
  expect(builtInColor('no such tag')).toBeNull();
});

test('no two built-in tags have the same name, in either language or between them', () => {
  const names = takenNames([], []);
  const twins = names.filter((n) => whoHas(n.name, names, n.tag));
  expect(twins).toEqual([]);
});

test('a built-in tag’s row has an id that comes from its key; an own one is named by its id', () => {
  const health = rows.tag({ key: 'health' });
  expect(rows.tag({ key: 'health' }).id).toBe(health.id);
  expect(rows.tag({ key: 'sport' }).id).not.toBe(health.id);
  expect(tagKey(health)).toBe('health');
  const own = rows.tag({ name: 'Climbing' });
  expect(rows.tag({ name: 'Climbing' }).id).not.toBe(own.id);
  expect(tagKey(own)).toBe(own.id);
});

test('Milestone’s names are taken only while something still carries it', () => {
  const milestone = rows.tag({ key: MILESTONE });
  const link = rows.eventTag('00000000-0000-4000-8000-000000000001', milestone.id);
  const taken = (links: (typeof link)[]) => whoHas('hito', takenNames([milestone], links), 'mine')?.tag;
  expect(taken([])).toBeUndefined();
  expect(taken([{ ...link, deleted_at: '2026-01-02T09:00:00.000Z' }])).toBeUndefined();
  expect(taken([link])).toBe(MILESTONE);
});
