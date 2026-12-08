// Starting a real Life Stats server for the unit tests, the way the desktop app starts it: on a port the system picks
// (--port 0), written to a port file, stopping if this process ends (--parent-pid). The caller's arguments must name
// a temporary folder (--data) or the demo (--demo), so it can never open data/ or %APPDATA%\LifeStats.
//
// Plain JavaScript on purpose: it needs Node's own modules, and the page's TypeScript settings don't declare them.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PYTHON = process.env.LIFESTATS_PYTHON || (process.platform === 'win32' ? 'py' : 'python3');

/**
 * Start lifestats.py with `args` (which must hold --data DIR or --demo) and wait until it listens. Answers with its
 * API's address and how to stop it, which also deletes `tmp` when given.
 */
export async function startServer(args, { name, tmp } = {}) {
  if (!args.includes('--data') && !args.includes('--demo'))
    throw new Error('a test server needs --data or --demo: it must never open your own log');
  const work = mkdtempSync(join(tmpdir(), 'life-stats-port-'));
  const portFile = join(work, 'server.json');
  const server = spawn(
    PYTHON,
    [
      join(ROOT, 'lifestats.py'),
      ...args,
      '--port',
      '0',
      '--port-file',
      portFile,
      '--parent-pid',
      String(process.pid),
      '--no-browser',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let errors = '';
  server.stderr.on('data', (chunk) => (errors += chunk));

  const port = await new Promise((resolve, reject) => {
    const started = Date.now();
    const wait = () => {
      if (server.exitCode !== null) return reject(new Error(`${name} stopped before it was listening:\n` + errors));
      if (Date.now() - started > 20000) return reject(new Error(`${name} wrote no port file in 20 s:\n` + errors));
      if (!existsSync(portFile)) return setTimeout(wait, 50);
      try {
        resolve(JSON.parse(readFileSync(portFile, 'utf8')).port);
      } catch {
        setTimeout(wait, 50); // caught it half-written
      }
    };
    server.once('error', (e) => reject(new Error(`can't start ${PYTHON} for ${name}: ${e.message}`)));
    wait();
  });

  async function stop() {
    const stopped = new Promise((resolve) => (server.exitCode !== null ? resolve() : server.once('exit', resolve)));
    await fetch(`http://127.0.0.1:${port}/api/shutdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => server.kill());
    await Promise.race([stopped, new Promise((resolve) => setTimeout(resolve, 5000))]);
    for (const folder of [work, tmp].filter(Boolean))
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }

  return { api: `http://127.0.0.1:${port}/api`, stop };
}
