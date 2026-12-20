// Fractional positions (ADR 0013): a move writes one row, two devices reordering offline keep both moves, a gap with
// no room left renumbers the group once, and equal positions sort the same everywhere.
import { describe, expect, test } from 'vitest';
import { testModel } from '../testing/model';
import { TABLE_NAMES } from './schema';
import { inOrder, place, positionBetween, type Placed } from './positions';

const ids = (rows: Placed[]) => inOrder(rows).map((r) => r.id);

/** Applies what `place` says to write. */
function apply(rows: Placed[], changes: Placed[]): Placed[] {
  const next = new Map(rows.map((r) => [r.id, r]));
  for (const c of changes) next.set(c.id, c);
  return [...next.values()];
}

describe('positionBetween', () => {
  test('halfway between, one less than the first, one more than the last, 0 when alone', () => {
    expect(positionBetween(1, 2)).toBe(1.5);
    expect(positionBetween(null, 3)).toBe(2);
    expect(positionBetween(3, null)).toBe(4);
    expect(positionBetween(null, null)).toBe(0);
  });

  test('no room between equal neighbours, or once halving can no longer move', () => {
    expect(positionBetween(2, 2)).toBeNull();
    expect(positionBetween(1, 1 + Number.EPSILON)).toBeNull();
  });
});

describe('place', () => {
  const group: Placed[] = [
    { id: 'a', position: 0 },
    { id: 'b', position: 1 },
    { id: 'c', position: 2 },
  ];

  test('a move writes one row: the one that moved', () => {
    const changes = place(group, 0, 'c');
    expect(changes).toEqual([{ id: 'c', position: -1 }]);
    expect(ids(apply(group, changes))).toEqual(['c', 'a', 'b']);
    expect(ids(apply(group, place(group, 1, 'a')))).toEqual(['b', 'a', 'c']);
    expect(ids(apply(group, place(group, 3, 'a')))).toEqual(['b', 'c', 'a']);
  });

  test('two devices reordering offline: each writes its own row, and both moves survive the merge', () => {
    const phone = place(group, 0, 'c'); // c to the top
    const laptop = place(group, 3, 'a'); // a to the bottom
    expect(ids(apply(apply(group, phone), laptop))).toEqual(['c', 'b', 'a']);
    expect(ids(apply(apply(group, laptop), phone))).toEqual(['c', 'b', 'a']);
  });

  test('a gap with no room left renumbers the group once, keeping the order', () => {
    // Away from 0, where floating point is dense: room runs out after about 50 halvings.
    let rows: Placed[] = [
      { id: 'a', position: 1 },
      { id: 'z', position: 2 },
    ];
    // Keep putting a new row just after 'a': each lands halfway into a gap that halves every time.
    let renumbered = 0;
    for (let n = 0; n < 60; n++) {
      const id = `n${String(n).padStart(2, '0')}`;
      const changes = place(rows, 1, id);
      if (changes.length > 1) renumbered++;
      rows = apply(rows, changes);
    }
    expect(renumbered).toBe(1);
    const order = ids(rows);
    expect(order[0]).toBe('a');
    expect(order.at(-1)).toBe('z');
    // Newest first after 'a', since each new one went straight after it.
    expect(order.slice(1, 4)).toEqual(['n59', 'n58', 'n57']);
  });

  test('equal positions (two devices placing into the same gap) sort by id, the same on every device', () => {
    const tied: Placed[] = [
      { id: 'y', position: 0.5 },
      { id: 'x', position: 0.5 },
      { id: 'a', position: 0 },
    ];
    expect(ids(tied)).toEqual(['a', 'x', 'y']);
    // Placing between the two tied rows renumbers, since there's no room between equal positions.
    expect(place(tied, 2, 'new')).toHaveLength(4);
  });
});

test('every position column is REAL', async () => {
  const m = await testModel();
  let found = 0;
  for (const table of TABLE_NAMES) {
    const columns = await m.db.query<{ name: string; type: string }>(`PRAGMA table_info(${table})`);
    for (const c of columns.filter((x) => x.name === 'position')) {
      expect(c.type, table).toBe('REAL');
      found++;
    }
  }
  expect(found).toBe(8);
});
