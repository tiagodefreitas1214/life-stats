// The spreadsheet exports (step 4.6): a cell that a spreadsheet would run as a formula is escaped, a number the export
// writes stays a number, and the days and the timeline come out as the page names them.
import { describe, expect, test } from 'vitest';
import { definitionsOf } from '../repository/definitions';
import { logged, testRows, versionOf, type EditableRows } from '../testing/fixtures';
import { metricId } from '../testing/local';
import type { TestDefs } from '../testing/definitions';
import { csvCell, csvText, daysCsv, timelineCsv } from './csv';

describe('a cell', () => {
  test.each([
    ['=HYPERLINK("http://x")', `"'=HYPERLINK(""http://x"")"`],
    ['+1+1', "'+1+1"],
    ['-2+3', "'-2+3"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['\tTab', "'\tTab"],
    ['\rReturn', `"'\rReturn"`],
    ['a = b', 'a = b'],
  ])('text that starts a formula gets an apostrophe: %j', (text, cell) => {
    expect(csvCell(text)).toBe(cell);
  });

  test('a number the export writes stays a number, a negative one too', () => {
    expect(csvCell(-3)).toBe('-3');
    expect(csvCell(7.25)).toBe('7.25');
    expect(csvCell(0)).toBe('0');
    expect(csvCell('-3'), 'the same as text is escaped').toBe("'-3");
  });

  test('nothing is an empty cell, and a number that is not one is too', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(Number.NaN)).toBe('');
  });

  test('a comma, a quote or a line break is quoted, quotes doubled', () => {
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('one\ntwo')).toBe('"one\ntwo"');
    expect(csvCell('Ñandú 📚')).toBe('Ñandú 📚');
  });

  test('a file starts with the byte order mark Excel needs for accents, and ends each line with CRLF', () => {
    expect(
      csvText([
        ['a', 1],
        [null, '=b'],
      ]),
    ).toBe("\uFEFFa,1\r\n,'=b\r\n");
  });
});

const DEFS: TestDefs = {
  start: '2026-11-01',
  metrics: [
    { key: 'sleep', metric: { name: 'Sleep' }, version: { type: 'number' } },
    { key: 'gym', metric: { name: '=Gym' }, version: { type: 'bool' } },
    { key: 'mood', metric: { name: 'Mood, overall' }, version: { type: 'scale', min: 1, max: 10 } },
    {
      key: 'anger',
      metric: { name: 'Anger' },
      version: { type: 'level', when_blank: 'default' },
      levels: [
        ['None', null],
        ['Low', null],
        ['High', null],
      ],
    },
    {
      key: 'coffee',
      metric: { name: 'Coffee', summary: 'total' },
      version: { type: 'number', when_blank: 'default', empty_value: 0 },
    },
  ],
};

test('the days: a column per metric, its name escaped, yes or no, a level by name, taps summed, defaults empty', () => {
  const defs = definitionsOf(
    testRows(DEFS, (rows) => Object.assign(versionOf(rows, 'coffee'), { input: 'increment', increment: 1 })),
  );
  const text = daysCsv(defs, [
    {
      ...logged('2026-12-01', { sleep: -1.5, gym: 1, anger: 'Low' }, { coffee: 3 }),
      createdAt: '2026-12-01T22:00:00',
      updatedAt: '2026-12-02T08:00:00',
    },
    logged('2026-12-02', { gym: 0 }),
  ]);
  expect(text.split('\r\n')).toEqual([
    '\uFEFFDay,Sleep,\'=Gym,"Mood, overall",Anger,Coffee,Created,Updated',
    '2026-12-01,-1.5,yes,,Low,3,2026-12-01T22:00:00,2026-12-02T08:00:00',
    '2026-12-02,,no,,,,,',
    '',
  ]);
});

test('the days: an archived metric among the others, and a column for each deleted one, named so', () => {
  const metric = (rows: EditableRows, key: string) => rows.metrics.find((m) => m.id === metricId(key))!;
  const defs = definitionsOf(
    testRows(DEFS, (rows) => {
      Object.assign(metric(rows, 'anger'), { state: 'archived', archived_at: '2026-12-03T10:00:00.000Z' });
      Object.assign(metric(rows, 'sleep'), { deleted_at: '2026-12-04T10:00:00.000Z' });
    }),
  );
  const text = daysCsv(defs, [logged('2026-12-01', { sleep: 7, gym: 1, anger: 'Low' })]);
  expect(text.split('\r\n')).toEqual([
    '\uFEFFDay,\'=Gym,"Mood, overall",Anger,Coffee,Sleep (deleted),Created,Updated',
    '2026-12-01,yes,,Low,,7,,',
    '',
  ]);
});

test('the days: a level named only with an emoji is written as it is named', () => {
  const faces: TestDefs = {
    start: '2026-11-01',
    metrics: [
      {
        key: 'face',
        metric: { name: 'Face' },
        version: { type: 'level' },
        levels: [
          ['😞', 'Bad'],
          ['😀', 'Good'],
        ],
      },
    ],
  };
  const text = daysCsv(definitionsOf(testRows(faces)), [logged('2026-12-01', { face: '😀' })]);
  expect(text.split('\r\n')[1]).toBe('2026-12-01,😀,,');
});

test('the timeline: one event a line, its tags by name, its words escaped', () => {
  const names: Record<string, string> = { health: 'Health', work: '+Work' };
  const text = timelineCsv(
    [
      {
        id: 'a',
        day: '2026-12-01',
        title: '=cmd',
        text: 'Line one\nline two',
        tags: ['health', 'work'],
        kind: 'note',
        goal: null,
      },
      {
        id: 'b',
        day: '2026-12-02',
        title: 'Trip',
        text: '',
        tags: [],
        kind: 'note',
        goal: null,
        createdAt: '2026-12-02T09:00:00',
      },
    ],
    (key) => names[key] ?? key,
  );
  expect(text).toBe(
    '\uFEFFDay,Title,Tags,Description,Created,Updated\r\n' +
      `2026-12-01,'=cmd,Health; +Work,"Line one\nline two",,\r\n` +
      '2026-12-02,Trip,,,2026-12-02T09:00:00,\r\n',
  );
});
