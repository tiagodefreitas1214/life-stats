// The two repositories the contract tests run on, each with what the tests need to look underneath it: the fake (its
// rows checked by checkRows) and LocalRepository on SQLite WASM in memory (checked by checkModel). Both start from
// the test definitions, with each metric's ids derived from its key. No vitest import here: see
// repository/contract.test.ts.
import type { Row } from '../db/driver';
import { checkModel, checkRows, type Problem } from '../model/check';
import { TABLE_NAMES } from '../model/schema';
import type { Repository } from '../repository/types';
import { memoryRepository } from './fixtures';
import { localRepository } from './local';

export interface Subject {
  repo: Repository;
  /** What is wrong with the rows underneath. */
  problems: () => Promise<Problem[]>;
  /** Every value and +1 row as stored, deleted ones too: what no change of a metric may touch. */
  logged: () => Promise<Row[]>;
  /** The tables holding a row, deleted ones too, with `id` in any column: what still names it after an erase. */
  naming: (id: string) => Promise<string[]>;
}

/** The tables of `rows` with a row holding `id` in any column. */
const tablesNaming = (rows: Map<string, readonly Row[]>, id: string) =>
  [...rows].filter(([, list]) => list.some((r) => Object.values(r).includes(id))).map(([table]) => table);

const byId = (a: Row, b: Row) => (String(a.id) < String(b.id) ? -1 : 1);

export const REPOSITORIES: [string, () => Promise<Subject>][] = [
  [
    'MemoryRepository',
    async () => {
      const repo = memoryRepository();
      return {
        repo,
        problems: async () => checkRows(repo.rows()),
        naming: async (id) => tablesNaming(repo.rows(), id),
        logged: async () => {
          const rows = repo.rows();
          return [...rows.get('metric_values')!, ...rows.get('metric_increments')!].sort(byId);
        },
      };
    },
  ],
  [
    'LocalRepository',
    async () => {
      const { repo, db } = await localRepository();
      return {
        repo,
        problems: () => checkModel(db),
        naming: async (id) =>
          tablesNaming(
            new Map(
              await Promise.all(TABLE_NAMES.map(async (t) => [t, await db.query(`SELECT * FROM ${t}`)] as const)),
            ),
            id,
          ),
        logged: async () =>
          [
            ...(await db.query('SELECT * FROM metric_values')),
            ...(await db.query('SELECT * FROM metric_increments')),
          ].sort(byId),
      };
    },
  ],
];
