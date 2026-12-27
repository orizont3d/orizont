//                                 1200 x 630 card (public/og/opencity-card.png, generated from scripts/og/og-card.svg),
//                                 JSON-LD: WebApplication on the map page, Dataset for the main layers on "How it is made"
//   dist/sitemap.xml, robots.txt  absolute addresses, lastmod from git where it is known, both languages per day
//   the day pages                 (scripts/day-addresses.ts) one title (<= 60) and one description (50-160) each, unique
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { publicLeftOut } from './public-catalog.ts';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { jsonLdApp, jsonLdDataset, robots, sitemap, type Day } from '../src/core/seo-files.ts';

export type Lang = 'ro' | 'en';
export const OG_IMAGE = '/og/opencity-card.png';
export const OG_SIZE = { width: 1200, height: 630 } as const;
export const INDEX_DESCRIPTION: Record<Lang, string> = {
  ro: 'Povești 3D pe hartă despre orașe, din date deschise. Fiecare strat are sursa și licența la vedere.',
  en: 'Open 3D map stories of cities, from open data. Every layer shows its source and its license.',
};
export const INDEX_TITLE: Record<Lang, string> = { ro: 'MapTheClouds Map Stories · OpenCity: hărți 3D deschise', en: 'MapTheClouds Map Stories · OpenCity: open 3D city maps' };

export const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const origin = (site: string | undefined | null): string | null => { try { const u = new URL(site ?? ''); return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : null; } catch { return null; } };

/** `text` cut at a word boundary to at most `max` characters, with an ellipsis when cut. */
export function fit(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const head = t.slice(0, max - 1);
  const cut = (t[max - 1] === ' ' ? head : head.replace(/\s+\S*$/, '')).replace(/[\s,;:.(]+$/, '');
  return `${cut}…`;
}

// ---- the days -----------------------------------------------------------------------------------------------------
export interface StoryMeta { id: string; day: number; place: string; placeName: Record<Lang, string>; title: Record<Lang, string>; objective: Record<Lang, string>; file: string }
type Raw = { id: string; day: number; place?: string; title?: Partial<Record<Lang, string>>; objective?: Partial<Record<Lang, string>> };

export function readStories(storiesDir: string, placesDir = join(storiesDir, '..', 'places')): StoryMeta[] {
  const out: StoryMeta[] = [];
  const names = new Map<string, Record<Lang, string>>();
  const placeName = (id: string): Record<Lang, string> => {
    if (!names.has(id)) {
      let n: Record<Lang, string> = { ro: id, en: id };
      try { const p = JSON.parse(readFileSync(join(placesDir, id, 'place.json'), 'utf8')) as { name?: Partial<Record<Lang, string>> }; n = { ro: p.name?.ro ?? p.name?.en ?? id, en: p.name?.en ?? p.name?.ro ?? id }; } catch { /* no place file: the id */ }
      names.set(id, n);
    }
    return names.get(id)!;
  };
  // The public build (VITE_PUBLIC=1) writes no page for a story it leaves out (scripts/public-catalog.ts)
  const leftOut = process.env.VITE_PUBLIC === '1' ? new Set(publicLeftOut(storiesDir, placesDir)) : new Set<string>();
  for (const f of readdirSync(storiesDir).filter((x) => x.endsWith('.json') && !leftOut.has(x.replace(/\.json$/, ''))).sort()) {
    const s = JSON.parse(readFileSync(join(storiesDir, f), 'utf8')) as Raw;
    if (!(s.day >= 1 && s.day <= 30) || !/^[a-z0-9-]+$/.test(s.id)) continue;
    out.push({
      id: s.id, day: s.day, place: s.place ?? '', placeName: placeName(s.place ?? ''), file: join(storiesDir, f),
      title: { ro: s.title?.ro ?? s.id, en: s.title?.en ?? s.title?.ro ?? s.id },
      objective: { ro: s.objective?.ro ?? '', en: s.objective?.en ?? s.objective?.ro ?? '' },
    });
  }
  return out;
}

const DAY = { ro: 'Ziua', en: 'Day' } as const;
const TAIL: Record<Lang, (place: string) => string> = {
  ro: (p) => `MapTheClouds Map Stories: ${p}, hartă 3D din date deschise, cu sursele la vedere.`,
  en: (p) => `MapTheClouds Map Stories: ${p}, a 3D map from open data, with its sources in sight.`,
};
/** A title (<= 60) and a description (50-160) for each day page; titles that would repeat (the same day in several cities) get the place. */
export function dayMeta(all: StoryMeta[], lang: Lang, campaign: boolean = process.env.VITE_PUBLIC !== '1'): Map<string, { title: string; description: string }> {
  const base = (s: StoryMeta) => (campaign ? `${DAY[lang]} ${s.day}: ${s.title[lang]}` : s.title[lang]);
  const count = new Map<string, number>();
  for (const s of all) count.set(base(s), (count.get(base(s)) ?? 0) + 1);
  const out = new Map<string, { title: string; description: string }>(), used = new Set<string>();
  for (const s of all) {
    const place = s.placeName[lang];
    const suffix = (count.get(base(s)) ?? 0) > 1 ? ` (${place})` : '';
    let title = fit(base(s), 60 - suffix.length) + suffix;
    if (used.has(title)) title = fit(`${title} ${s.id}`, 60);
    used.add(title);
    const tail = TAIL[lang](place), obj = s.objective[lang].replace(/[\s.]+$/, '');
    const head = obj ? `${fit(obj, 160 - tail.length - 2)}. ` : `${fit(s.title[lang], 160 - tail.length - 1)}. `;
    out.set(s.id, { title, description: `${head}${tail}`.replace(/\.\.\s/, '… ').replace(/…\.\s/, '… ') });
  }
  return out;
}

// ---- head tags -----------------------------------------------------------------------------------------------------
export interface PageSeo { lang: Lang; title: string; description: string; canonical: string; alternates: { hreflang: string; href: string }[]; image: string; imageAlt: string }
/** canonical + hreflang + Open Graph (with the image's size) + Twitter card, as the lines of a head. */
export function seoTags(p: PageSeo): string {
  return [
    `<link rel="canonical" href="${attr(p.canonical)}">`,
    ...p.alternates.map((a) => `<link rel="alternate" hreflang="${a.hreflang}" href="${attr(a.href)}">`),
    `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="MapTheClouds Map Stories · OpenCity">`,
    `<meta property="og:locale" content="${p.lang === 'ro' ? 'ro_RO' : 'en_US'}">`,
    `<meta property="og:title" content="${attr(p.title)}">`, `<meta property="og:description" content="${attr(p.description)}">`, `<meta property="og:url" content="${attr(p.canonical)}">`,
    `<meta property="og:image" content="${attr(p.image)}">`, `<meta property="og:image:width" content="${OG_SIZE.width}">`, `<meta property="og:image:height" content="${OG_SIZE.height}">`, `<meta property="og:image:alt" content="${attr(p.imageAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:title" content="${attr(p.title)}">`, `<meta name="twitter:description" content="${attr(p.description)}">`, `<meta name="twitter:image" content="${attr(p.image)}">`,
  ].join('\n    ');
}
export const IMAGE_ALT: Record<Lang, string> = { ro: 'MapTheClouds Map Stories · OpenCity: hărți 3D deschise, MapTheClouds', en: 'MapTheClouds Map Stories · OpenCity: open 3D city maps, MapTheClouds' };
const ld = (json: string) => `<script type="application/ld+json">${json.replace(/</g, '\\u003c')}</script>`;
/** `tags` before `</head>`; a page with no head is returned as it was. */
export const injectHead = (html: string, tags: string): string => (html.includes('</head>') ? html.replace('</head>', `    ${tags}\n  </head>`) : html);

/** The head of the map page: English by default, Romanian one document with it (the app picks its language: `?l=ro`). */
export function indexTags(site: string): string | null {
  const o = origin(site); if (!o) return null;
  // the page is English by default (the visitor's browser language switches it, index.html); `?l=ro` is the Romanian one
  const tags = seoTags({ lang: 'en', title: INDEX_TITLE.en, description: INDEX_DESCRIPTION.en, canonical: `${o}/`, image: o + OG_IMAGE, imageAlt: IMAGE_ALT.en,
    alternates: [{ hreflang: 'en', href: `${o}/` }, { hreflang: 'ro', href: `${o}/?l=ro` }, { hreflang: 'x-default', href: `${o}/` }] });
  return `${tags}\n    ${ld(jsonLdApp('MapTheClouds Map Stories · OpenCity', o, INDEX_DESCRIPTION.en)!)}`;
}

// ---- the datasets --------------------------------------------------------------------------------------------------
const LICENCE_URL: Record<string, string> = { 'ODbL-1.0': 'https://opendatacommons.org/licenses/odbl/1-0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/' };
/** The main layers, named by hand; the rest of each Dataset (licence, source, the places) is read from docs/catalog.csv. */
export const MAIN_LAYERS: Record<string, string> = {
  boundary: 'Place boundaries', buildings: 'Building footprints', pois: 'Points of interest', subunits: 'Neighbourhoods and subunits', transit: 'Public transport stops and lines',
  trees: 'Trees', density: 'Density of services', growth: 'Built-up age (growth of the built-up area)', 'growth-rings': 'Growth rings of the built-up area',
};
/** A small CSV reader (quotes, doubled quotes, commas and newlines inside quotes). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [head, ...rest] = rows;
  return rest.filter((r) => r.length === head!.length).map((r) => Object.fromEntries(head!.map((h, i) => [h, r[i]!])));
}
export interface DatasetMeta { name: string; description: string; licence: string; source: string; url: string; spatialCoverage: string[] }
/** One Dataset per main layer: only the rows whose licence is exactly ODbL-1.0 or CC BY 4.0 and level A (null over wrong: a layer with any other licence is not described here). */
export function datasetsFromCatalog(csv: string, placeNames: (id: string) => string, aboutUrl = '/about.html#sources'): DatasetMeta[] {
  const rows = parseCsv(csv), out: DatasetMeta[] = [];
  for (const [layer, label] of Object.entries(MAIN_LAYERS)) {
    const ok = rows.filter((r) => r.layer === layer && r.tier === 'A' && LICENCE_URL[r.license]);
    if (ok.length < 20) continue;
    const lic = [...new Set(ok.map((r) => r.license))];
    if (lic.length !== 1) continue;
    const source = ok[0]!.source.split(/[;,(]/)[0]!.trim();
    out.push({ name: label, licence: LICENCE_URL[lic[0]!]!, source, url: aboutUrl,
      description: `${label} for ${ok.length} places, derived from ${ok[0]!.source}. Each place file carries its own extraction date and checksum.`,
      spatialCoverage: [...new Set(ok.map((r) => placeNames(r.place)))] });
  }
  return out;
}
export const datasetTags = (sets: DatasetMeta[], site: string): string => sets.map((d) => jsonLdDataset(d, site)).filter((x): x is string => !!x).map(ld).join('\n    ');

// ---- the plugin ----------------------------------------------------------------------------------------------------
const gitDate = (file: string): string | undefined => { try { const d = execFileSync('git', ['log', '-1', '--format=%cI', '--', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); return d ? d.slice(0, 10) : undefined; } catch { return undefined; } };

export function seoApp(storiesDir: string, site = process.env.SITE_URL, publicDir = 'public', catalog = '../../docs/catalog.csv', placesDir = join(resolve(storiesDir), '..', 'places')): Plugin {
  let outDir = 'dist';
  return {
    name: 'seo-app', apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const o = origin(site);
      if (!o) { console.warn('seo-app: no SITE_URL, so no canonical, sitemap, robots or preview tags (the address is not invented)'); return; }
      const read = (f: string) => (existsSync(join(outDir, f)) ? readFileSync(join(outDir, f), 'utf8') : null);
      const index = read('index.html');
      if (index) writeFileSync(join(outDir, 'index.html'), injectHead(index, indexTags(o)!));
      const about = read('about.html');
      if (about) {
        let sets = '';
        try {
          const name = (id: string) => { try { return (JSON.parse(readFileSync(join(placesDir, id, 'place.json'), 'utf8')) as { name?: { en?: string } }).name?.en ?? id; } catch { return id; } };
          sets = datasetTags(datasetsFromCatalog(readFileSync(catalog, 'utf8'), name), o);
        } catch { /* no catalog: no Dataset (null over wrong) */ }
        const desc = /<meta name="description" content="([^"]*)"/.exec(about)?.[1] ?? INDEX_DESCRIPTION.en;
        const tags = seoTags({ lang: 'en', title: /<title>([^<]*)<\/title>/.exec(about)?.[1] ?? 'How MapTheClouds Map Stories is made', description: desc, canonical: `${o}/about.html`, image: o + OG_IMAGE, imageAlt: IMAGE_ALT.en,
          alternates: [{ hreflang: 'en', href: `${o}/about.html` }, { hreflang: 'ro', href: `${o}/about.html?lang=ro` }, { hreflang: 'x-default', href: `${o}/about.html` }] });
        writeFileSync(join(outDir, 'about.html'), injectHead(about, `${tags}${sets ? `\n    ${sets}` : ''}`));
      }
      const stories = readStories(storiesDir, placesDir), ro = dayMeta(stories, 'ro'), en = dayMeta(stories, 'en');
      const days: Day[] = stories.map((s) => ({ id: s.id, day: s.day, title: { ro: ro.get(s.id)!.title, en: en.get(s.id)!.title }, lastmod: gitDate(s.file) }));
      const pub = (f: string) => gitDate(join(publicDir, f));
      const extra = [{ path: '/about.html', lastmod: pub('../about.html'), en: undefined as string | undefined }, ...['privacy', 'accessibility', 'terms'].map((n) => ({ path: `/${n}.html`, lastmod: pub(`${n}.html`), en: undefined }))];
      writeFileSync(join(outDir, 'sitemap.xml'), sitemap(days, o, extra)!);
      writeFileSync(join(outDir, 'robots.txt'), robots(o)!);
    },
  };
}
