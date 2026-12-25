// Vite plugin: the place files the Map Stories examples' story page reads beside itself, at the paths it asks for
// (packages/story-scene/src/page/card-panels.js, the examples' file as is: `places/<place>/vedute.json`,
// `places/<place>/photos-<day>.json`), made from the app's own place files as the examples' copies were made (the
// vedute of place.json, the photos' captions): the story page's loading, the part the app may do its own way. The data
// files it reads (`data/<place>/...`) are the dev server's /data (serve-data.ts).
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

/** The file's content for a path under places/, or null. */
export function storyPageFile(placesDir: string, url: string): string | null {
  const m = /^\/places\/([a-z0-9-]+)\/(vedute|photos-\d+)\.json$/.exec(url.split('?')[0]);
  if (!m) return null;
  const dir = join(resolve(placesDir), m[1]);
  if (m[2] === 'vedute') {
    const f = join(dir, 'place.json'); if (!existsSync(f)) return null;
    const v = (JSON.parse(readFileSync(f, 'utf8')).vedute ?? []) as Record<string, unknown>[];
    return JSON.stringify({ vedute: v.map(({ id, title, year, author, credit, url }) => ({ id, title, year, author, credit, url })) });
  }
  const f = join(dir, `${m[2]}.json`); if (!existsSync(f)) return null;
  const p = (JSON.parse(readFileSync(f, 'utf8')).photos ?? []) as Record<string, unknown>[];
  return JSON.stringify({ photos: p.map(({ id, caption }) => ({ id, caption })) });
}

export function storyPageFiles(placesDir: string): Plugin {
  return {
    name: 'od-story-page-files',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const body = req.url?.startsWith('/places/') ? storyPageFile(placesDir, req.url) : null;
        if (body === null) return next();
        res.setHeader('Content-Type', 'application/json');
        res.end(body);
      });
    },
  };
}
