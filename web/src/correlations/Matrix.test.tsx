// @vitest-environment jsdom
// The All pairs grid keeps its squares between drawings: picking a pair draws again only the two squares whose
// "pressed" changes. Each square writes its words, so drawing them all on every pick made a long list slow.
import { render } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { seedStore } from '../testing/fixtures';
import { listDays } from '../util';
import { allShown, corrLog, FROM, pairKey, TO } from './fixtures';
import { PairMatrix } from './Matrix';
import { cellsFor, columnsOf, type Cell } from './pairs';
import { cellTitle } from './words';

beforeEach(() => seedStore(corrLog()));

test('picking a pair draws again only the square picked and the one picked before', () => {
  const ms = allShown();
  const cells = cellsFor(ms, columnsOf(listDays(FROM, TO)), 0);
  const cell = (a: string, b: string): Cell => cells.get(pairKey(a, b))!;
  const drawn = vi.fn(cellTitle); // each square drawn writes its words once
  const pick = vi.fn();
  const grid = (sel: Cell | null) => <PairMatrix ms={ms} cells={cells} lag={0} sel={sel} pick={pick} titleOf={drawn} />;

  const { rerender } = render(grid(cell('sleep', 'happy')));
  expect(drawn).toHaveBeenCalledTimes(cells.size);
  drawn.mockClear();

  rerender(grid(cell('sleep', 'energy')));
  expect(drawn.mock.calls.map(([c]) => c)).toEqual(
    expect.arrayContaining([cell('sleep', 'happy'), cell('sleep', 'energy')]),
  );
  expect(drawn).toHaveBeenCalledTimes(2);
});
