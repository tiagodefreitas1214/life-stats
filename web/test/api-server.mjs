// Vitest global setup: a real Life Stats server for the HttpRepository tests (src/repository/*.test.ts). It runs
// lifestats.py on a new temporary data folder holding the tests' config (test/server.mjs starts it). The tests read
// its address with inject('apiBase'); at the end it is stopped and the folder deleted.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TEST_CONFIG } from '../src/repository/fixtures.ts';
import { startServer } from './server.mjs';

export default async function setup({ provide }) {
  const tmp = mkdtempSync(join(tmpdir(), 'life-stats-vitest-'));
  const data = join(tmp, 'data');
  mkdirSync(data);
  writeFileSync(join(data, 'config.json'), JSON.stringify(TEST_CONFIG, null, 2));
  const server = await startServer(['--data', data], { name: 'the test server', tmp });
  provide('apiBase', server.api);
  return server.stop;
}
