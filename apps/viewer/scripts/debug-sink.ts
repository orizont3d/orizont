// Dev server only: POST /__od-debug writes the body (JSON) to apps/viewer/debug/<label>-<time>.json, for the map's layer
// dump (src/map/layer-dump.ts, `&debugLayers=1` in the link). Not in the build.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

export function debugSink(dir: string): Plugin {
  return {
    name: 'od-debug-sink',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__od-debug', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 20e6) req.destroy(); });
        req.on('end', () => {
          try {
            const j = JSON.parse(body) as { label?: string };
            const label = String(j.label ?? 'dump').replace(/[^\w.-]+/g, '_').slice(0, 60);
            mkdirSync(dir, { recursive: true });
            const file = join(dir, `${label}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
            writeFileSync(file, JSON.stringify(j, null, 1));
            res.statusCode = 204; res.end();
          } catch { res.statusCode = 400; res.end(); }
        });
      });
    },
  };
}
