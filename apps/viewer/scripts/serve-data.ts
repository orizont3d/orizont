// Vite plugin (dev only): serves ../../data at /data, with HTTP range requests, which PMTiles needs.
// In production the data folder is published next to the app as plain static files.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

export function serveData(dir: string): Plugin {
  const root = resolve(dir);
  return {
    name: 'serve-data',
    apply: 'serve',
    configureServer(server) {
      const music = resolve(root, '..', '..', 'music');
      server.middlewares.use('/__music', (req, res, next) => {
        const file = resolve(join(music, decodeURIComponent((req.url ?? '').split('?')[0])));
        if (!file.startsWith(music + sep) || !existsSync(file) || !statSync(file).isFile()) return next();
        const size = statSync(file).size;
        res.setHeader('Content-Type', file.endsWith('.mp3') ? 'audio/mpeg' : 'application/octet-stream');
        res.setHeader('Accept-Ranges', 'bytes');
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
        if (!range) { res.setHeader('Content-Length', size); createReadStream(file).pipe(res); return; }
        const start = Number(range[1]), end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
        if (start > end) { res.statusCode = 416; res.end(); return; }
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        res.setHeader('Content-Length', end - start + 1);
        createReadStream(file, { start, end }).pipe(res);
      });
      server.middlewares.use('/data', (req, res, next) => {
        const file = resolve(join(root, decodeURIComponent((req.url ?? '').split('?')[0])));
        if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) return next();
        const size = statSync(file).size;
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
        res.setHeader('Accept-Ranges', 'bytes');
        if (!range) {
          res.setHeader('Content-Length', size);
          createReadStream(file).pipe(res);
          return;
        }
        const start = Number(range[1]);
        const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
        if (start > end) { res.statusCode = 416; res.end(); return; }
        res.statusCode = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
        res.setHeader('Content-Length', end - start + 1);
        createReadStream(file, { start, end }).pipe(res);
      });
    },
  };
}
