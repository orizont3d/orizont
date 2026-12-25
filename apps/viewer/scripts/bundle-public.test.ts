// The public bundle's limits. The pure parts here; the check itself runs on dist-public (`node
// scripts/bundle-public.mjs dist-public`, in `npm run check:public`).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { firstScreen, htmlAssets, limitOf, notFirstHits, NOT_FIRST, overLimits, staleRules, staticImports } from './bundle-public-lib.mjs';

describe('public bundle', () => {
  it('reads what index.html loads first', () => {
    const html = '<script type="module" crossorigin src="/assets/index-abc.js"></script><link rel="modulepreload" crossorigin href="/assets/vendor-x.js"><link rel="stylesheet" crossorigin href="/assets/index-abc.css"><link rel="stylesheet" href="https://fonts.example/x.css">';
    expect(htmlAssets(html)).toEqual(['assets/index-abc.js', 'assets/vendor-x.js', 'assets/index-abc.css']);
  });

  it('follows the static imports, not the dynamic ones', () => {
    expect(staticImports('import{a}from"./a-1.js";import"./b-2.js";const c=()=>import("./lazy-3.js")')).toEqual(['assets/a-1.js', 'assets/b-2.js']);
    const files: Record<string, string> = { 'assets/index.js': 'import"./a.js";import("./lazy.js")', 'assets/a.js': 'export{}', 'assets/content.js': 'import{x}from"./c.js"', 'assets/c.js': '' };
    const read = (f: string) => files[f] ?? null;
    expect(firstScreen('<script type="module" src="/assets/index.js"></script>', read, ['assets/content.js'])).toEqual(['assets/a.js', 'assets/c.js', 'assets/content.js', 'assets/index.js']);
  });

  it('sets a limit at the measure + 5 % and reports what goes over', () => {
    expect(limitOf(100 * 1024)).toBe(105 * 1024);
    expect(overLimits({ a: 10, b: 200 * 1024 }, { a: 1024, b: 100 * 1024 })).toEqual(['b: 200 KB gzip > 100 KB']);
  });

  it('names the chunks kept off the first screen, and a rule that names nothing fails', () => {
    expect(notFirstHits(['assets/index-a.js', 'assets/three.module-b.js', 'assets/clip-fx-c.js', 'assets/maplibre-gl-d.js'])).toEqual(['assets/three.module-b.js', 'assets/clip-fx-c.js']);
    const all = ['assets/three.module-b.js', 'assets/clip-fx-c.js', 'assets/end-silhouette-draw-e.js', 'assets/draw-walk-f.js', 'assets/server.browser-g.js', 'assets/WalkOverlay-h.js', 'assets/WatercolourPaper-i.js'];
    expect(staleRules(all)).toEqual([]);
    expect(staleRules(all.slice(1))).toEqual([String(NOT_FIRST[0])]);
  });

  it('keeps the committed limits at most 5 % over the committed measure', () => {
    const saved = JSON.parse(readFileSync(new URL('./bundle-public.json', import.meta.url), 'utf8')) as { measured: Record<string, number>; limits: Record<string, number> };
    expect(Object.keys(saved.limits).sort()).toEqual(['allJs', 'firstScreenCss', 'firstScreenJs', 'largestLazy']);
    for (const [k, v] of Object.entries(saved.limits)) expect(v, k).toBe(limitOf(saved.measured[k]));
  });
});
