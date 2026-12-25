//  /: the files' strings, escaped, with hreflang, and null without an absolute origin.
import { describe, expect, it } from 'vitest';
import { headTags, jsonLdApp, jsonLdDataset, robots, sitemap, type Day } from './seo-files';

const d: Day = { id: 'ziua-03', day: 3, title: { ro: 'Poligoane & cartiere', en: 'Polygons & districts' }, description: { ro: 'Cartiere', en: 'Districts' } };
const O = 'https://example.org/some/path';
describe('seo files', () => {
  it('sitemap: the index, each day with both languages, escaped, no stray path', () => {
    const s = sitemap([d], O)!;
    expect(s).toContain('<loc>https://example.org/</loc>'); expect(s).toContain('hreflang="ro" href="https://example.org/zi/ziua-03/"'); expect(s).toContain('hreflang="en" href="https://example.org/zi/ziua-03/en/"'); expect(s).toContain('hreflang="x-default" href="https://example.org/zi/ziua-03/"'); expect(s).not.toMatch(/priority|changefreq|lastmod/);
    expect(sitemap([d], O)).not.toMatch(/\/some\/path/);
  });
  it('robots points to the sitemap', () => { expect(robots(O)).toBe('User-agent: *\nAllow: /\nSitemap: https://example.org/sitemap.xml\n'); });
  it('head tags escape and choose the card by image', () => {
    const h = headTags(d, 'en', O)!;
    expect(h).toContain('Polygons &amp; districts'); expect(h).toContain('rel="canonical" href="https://example.org/zi/ziua-03/en/"'); expect(h).toContain('summary"'); expect(h).not.toContain('og:image');
    expect(headTags(d, 'ro', O, 'https://example.org/og/3.png')).toContain('summary_large_image');
    expect(headTags(d, 'ro', O, 'not-absolute')).not.toContain('og:image');
  });
  it('json-ld: the app and a dataset (only with a licence)', () => {
    expect(JSON.parse(jsonLdApp('Oras Deschis', O, 'x')!)['@type']).toBe('WebApplication');
    const ds = { name: 'Trees', description: 'x', licence: 'https://creativecommons.org/licenses/by/4.0/', source: 'https://data.example/', url: '/data/trees' };
    expect(JSON.parse(jsonLdDataset(ds, O)!).url).toBe('https://example.org/data/trees'); expect(jsonLdDataset({ ...ds, licence: '' }, O)).toBeNull();
  });
  it('no origin or a relative one: null everywhere, no invented domain', () => {
    for (const o of [null, undefined, '', '/zi', 'ftp://x']) { expect(sitemap([d], o)).toBeNull(); expect(robots(o)).toBeNull(); expect(headTags(d, 'ro', o)).toBeNull(); expect(jsonLdApp('a', o, 'b')).toBeNull(); }
  });
});
