// Vitest global setup: a real Life Stats server for the HttpRepository tests (src/repository/*.test.ts). It runs
// lifestats.py on a new temporary data folder holding the tests' config, on a port the system picks, the way the
// desktop app starts it (--port 0 --port-file --parent-pid). --data names that folder, so it can never open data/ or
// %APPDATA%\LifeStats. The tests read its address with inject('apiBase'); at the end it is stopped and deleted.
//
// Plain JavaScript on purpose: it needs Node's own modules, and the page's TypeScript settings don't declare them.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEST_CONFIG } from '../src/repository/fixtures.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PYTHON = process.env.LIFESTATS_PYTHON || (process.platform === 'win32' ? 'py' : 'python3');

export default async function setup({ provide }) {
  const tmp = mkdtempSync(join(tmpdir(), 'life-stats-vitest-'));
  const data = join(tmp, 'data');
  mkdirSync(data);
  writeFileSync(join(data, 'config.json'), JSON.stringify(TEST_CONFIG, null, 2));
  const portFile = join(tmp, 'server.json');
  const args = [join(ROOT, 'lifestats.py'), '--data', data, '--port', '0', '--port-file', portFile];
  const server = spawn(PYTHON, [...args, '--parent-pid', String(process.pid), '--no-browser'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let errors = '';
  server.stderr.on('data', (chunk) => (errors += chunk));

  const port = await new Promise((resolve, reject) => {
    const started = Date.now();
    const wait = () => {
      if (server.exitCode !== null)
        return reject(new Error('the test server stopped before it was listening:\n' + errors));
      if (Date.now() - started > 20000)
        return reject(new Error('the test server wrote no port file in 20 s:\n' + errors));
      if (!existsSync(portFile)) return setTimeout(wait, 50);
      try {
        resolve(JSON.parse(readFileSync(portFile, 'utf8')).port);
      } catch {
        setTimeout(wait, 50); // caught it half-written
      }
    };
    server.once('error', (e) => reject(new Error(`can't start ${PYTHON} for the test server: ${e.message}`)));
    wait();
  });
  provide('apiBase', `http://127.0.0.1:${port}/api`);

  return async () => {
    const stopped = new Promise((resolve) => (server.exitCode !== null ? resolve() : server.once('exit', resolve)));
    await fetch(`http://127.0.0.1:${port}/api/shutdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => server.kill());
    await Promise.race([stopped, new Promise((resolve) => setTimeout(resolve, 5000))]);
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
}
