// Vitest global setup: the demo's whole log as today's formats, for the new data model's round trip
// (src/model-0011/roundtrip.test.ts). It starts `lifestats.py --demo` (made-up data in its own temporary folder, deleted when
// it stops), reads the JSON export, the config and the settings, and stops it again. The test reads them with
// inject('demoLegacy').
import { startServer } from '../../test/server.mjs';

export default async function setup({ provide }) {
  const server = await startServer(['--demo'], { name: 'the demo server' });
  try {
    const read = async (path) => {
      const response = await fetch(server.api + path);
      if (!response.ok) throw new Error(`the demo server answered ${response.status} to ${path}`);
      return response.json();
    };
    provide('demoLegacy', {
      export: await read('/export/data.json'),
      config: await read('/config'),
      settings: await read('/settings'),
    });
  } finally {
    await server.stop();
  }
}
