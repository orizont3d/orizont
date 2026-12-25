// The check:public rule on indexing. The how-to guides are indexed with their canonical on the launch site; every
// other page is a public one or carries noindex. The pure part here; check-public-dist.mjs runs it on dist-public.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOWTO_ORIGIN, howtoCanonical, howtoIndexing } from './check-public-howto-lib.mjs';

const head = (extra: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8" />${extra}<title>x</title></head><body></body></html>`;
const guide = (f: string) => head(`<link rel="canonical" href="${howtoCanonical(f)}" />`);
const NOINDEX = '<meta name="robots" content="noindex" />';

describe('check:public, the how-to guides are indexed', () => {
  it('the canonical is the guide on the launch site, without .html', () => {
    expect(HOWTO_ORIGIN).toBe('https://stories.maptheclouds.com');
    expect(howtoCanonical('howto.html')).toBe('https://stories.maptheclouds.com/howto');
    expect(howtoCanonical('howto-story.html')).toBe('https://stories.maptheclouds.com/howto-story');
  });
  it('passes on indexed guides, public pages and noindexed internal pages', () => {
    const r = howtoIndexing({ 'howto.html': guide('howto.html'), 'howto-move.html': guide('howto-move.html'), 'index.html': head(''), 'about.html': head(''), 'zi/ziua-1/en/index.html': head(''), 'zi/index.html': head(''), 'clip/index.html': head(''), 'clip/ziua-19/ro.html': head(''), 'healthz.html': head(NOINDEX), 'tiles-bench.html': head('<meta name="robots" content="noindex, nofollow">'), '_headers': '/*\n  X-Content-Type-Options: nosniff\n' });
    expect(r).toEqual({ howto: ['howto-move.html', 'howto.html'], problems: [] });
  });
  it('fails on a guide left noindex, a missing or wrong canonical, or no guide at all', () => {
    expect(howtoIndexing({ 'howto.html': head(`${NOINDEX}<link rel="canonical" href="${howtoCanonical('howto.html')}">`) }).problems).toEqual(['howto.html: robots noindex']);
    expect(howtoIndexing({ 'howto.html': head('') }).problems).toEqual(['howto.html: 0 canonical links, want 1']);
    expect(howtoIndexing({ 'howto-move.html': head('<link rel="canonical" href="https://example.org/howto-move.html">') }).problems).toEqual(['howto-move.html: canonical https://example.org/howto-move.html, want https://stories.maptheclouds.com/howto-move']);
    expect(howtoIndexing({ 'index.html': head('') }).problems).toEqual(['no howto*.html at the root of the build (the rule reads nothing)']);
  });
  it('fails on an internal page without noindex, and on a host header that hides the whole site', () => {
    expect(howtoIndexing({ 'howto.html': guide('howto.html'), 'tiles-bench.html': head(''), 'lab/x.html': head('') }).problems).toEqual(['lab/x.html: an internal page without noindex', 'tiles-bench.html: an internal page without noindex']);
    expect(howtoIndexing({ 'howto.html': guide('howto.html'), '_headers': '/*\n  X-Robots-Tag: noindex, nofollow\n' }).problems).toEqual(['_headers: X-Robots-Tag noindex on /*']);
  });
  it('the guides in public/ already pass the rule', () => {
    const files = Object.fromEntries(readdirSync('public').filter((f) => /^howto.*\.html$/.test(f)).map((f) => [f, readFileSync(`public/${f}`, 'utf8')]));
    const r = howtoIndexing(files);
    expect(r.howto).toHaveLength(6);
    expect(r.problems).toEqual([]);
  });
});
