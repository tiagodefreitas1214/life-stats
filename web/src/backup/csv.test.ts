// The spreadsheet exports (step 4.6): a cell that a spreadsheet would run as a formula is escaped, a number the export
// writes stays a number, and the days and the timeline come out as the page names them.
import { describe, expect, test } from 'vitest';
import type { Config } from '../types';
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

const CONFIG: Config = {
  metrics: [
    { key: 'sleep', label: 'Sleep', type: 'number', stat: 'avg' },
    { key: 'gym', label: '=Gym', type: 'bool', stat: 'count' },
    { key: 'mood', label: 'Mood, overall', type: 'scale', min: 1, max: 10, stat: 'avg' },
  ],
};

test('the days: a column per metric, its name escaped, yes or no, blanks empty, a metric no longer there at the end', () => {
  const text = daysCsv(CONFIG, [
    {
      day: '2026-12-01',
      values: { sleep: -1.5, gym: true, mood: null },
      createdAt: '2026-12-01T22:00:00',
      updatedAt: '2026-12-02T08:00:00',
    },
    { day: '2026-12-02', values: { gym: false, old: 4 } },
  ]);
  expect(text.split('\r\n')).toEqual([
    '\uFEFFDay,Sleep,\'=Gym,"Mood, overall",old,Created,Updated',
    '2026-12-01,-1.5,yes,,,2026-12-01T22:00:00,2026-12-02T08:00:00',
    '2026-12-02,,no,,4,,',
    '',
  ]);
});

test('the timeline: one event a line, its tags by name, its words escaped', () => {
  const names: Record<string, string> = { health: 'Health', work: '+Work' };
  const text = timelineCsv(
    [
      { id: 'a', day: '2026-12-01', title: '=cmd', text: 'Line one\nline two', tags: ['health', 'work'] },
      { id: 'b', day: '2026-12-02', title: 'Trip', text: '', tags: [], createdAt: '2026-12-02T09:00:00' },
    ],
    (key) => names[key] ?? key,
  );
  expect(text).toBe(
    '\uFEFFDay,Title,Tags,Description,Created,Updated\r\n' +
      `2026-12-01,'=cmd,Health; +Work,"Line one\nline two",,\r\n` +
      '2026-12-02,Trip,,,2026-12-02T09:00:00,\r\n',
  );
});
