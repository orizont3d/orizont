// Written after the build, from the stories folder, in both languages (/zi/<id>/ and /zi/<id>/en/). Each page carries
// a unique title (<= 60) and a description (50-160) made from the day's objective, and, when the build knows the
// site's address (SITE_URL), the absolute canonical, the hreflang pair and the Open Graph / Twitter preview with the
// 1200 x 630 card (scripts/seo-app.ts; a preview needs an absolute address, so none without it).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { OG_IMAGE, IMAGE_ALT, attr, dayMeta, readStories, seoTags, type PageSeo } from './seo-app.ts';
import { pageUrl } from '../src/core/seo-files.ts';

const esc = (t: string) => t.replace(/[<>&"]/g, '');

/** A forwarding page: the title, and the preview tags when there is a description (and an absolute image). With `seo` (the build knows the
 *  site's address): the absolute canonical, the hreflang pair, Open Graph with the 1200 x 630 card and the Twitter card. No canonical without it. */
export function page(target: string, title: string, meta: { description?: string; image?: string; seo?: PageSeo } = {}) {
  const t = esc(title), d = meta.description ? esc(meta.description) : '';
  const lang = meta.seo?.lang ?? 'ro';
  const head = meta.seo ? `<meta name="description" content="${attr(meta.seo.description)}">\n${seoTags(meta.seo)}\n`
    : d ? `<meta name="description" content="${d}"><meta property="og:type" content="website"><meta property="og:title" content="${t}"><meta property="og:description" content="${d}">${meta.image ? `<meta property="og:image" content="${meta.image}"><meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">'}` : '';
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${meta.seo ? attr(meta.seo.title) : t}</title>${head}<meta http-equiv="refresh" content="0; url=${attr(target)}"></head><body><p><a href="${attr(target)}">${meta.seo ? attr(meta.seo.title) : t}</a></p></body></html>\n`;
}

/** Where a story's static page forwards to. `up` is the way back to the app from the page. */
export function dayTarget(id: string, lang: 'ro' | 'en', isPublic: boolean = process.env.VITE_PUBLIC === '1'): string {
  const up = lang === 'ro' ? '../../' : '../../../';
  const q = isPublic ? `story=${id}&s=1` : `zi=${id}`;
  return `${up}?${q}${lang === 'en' ? '&l=en' : ''}`;
}

export function dayAddresses(storiesDir: string, site = process.env.SITE_URL, placesDir?: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'day-addresses',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const root = join(outDir, 'zi');
      mkdirSync(root, { recursive: true });
      writeFileSync(join(root, 'index.html'), page('../?zi=all', 'Cele 30 de zile', { description: 'Cele 30 de zile ale MapTheClouds Map Stories: o hartă 3D din date deschise pe zi, cu sursele la vedere.' }));
      // The recap, one figure a day.
      mkdirSync(join(root, 'recap'), { recursive: true });
      writeFileSync(join(root, 'recap', 'index.html'), page('../../?zi=recap', 'Recapitularea celor 30 de zile', { description: 'Recapitularea celor 30 de zile MapTheClouds Map Stories: o cifră pe zi, din date deschise, cu sursele la vedere.' }));
      const stories = readStories(storiesDir, placesDir), meta = { ro: dayMeta(stories, 'ro'), en: dayMeta(stories, 'en') };
      const o = site ? (() => { try { return new URL(site).origin; } catch { return null; } })() : null;
      for (const s of stories) {
        mkdirSync(join(root, s.id, 'en'), { recursive: true });
        for (const lang of ['ro', 'en'] as const) {
          const m = meta[lang].get(s.id)!, target = dayTarget(s.id, lang);
          const dir = lang === 'ro' ? join(root, s.id) : join(root, s.id, 'en');
          if (o) {
            const seo: PageSeo = { lang, title: m.title, description: m.description, canonical: pageUrl(o, s.id, lang), image: o + OG_IMAGE, imageAlt: IMAGE_ALT[lang],
              alternates: [{ hreflang: 'ro', href: pageUrl(o, s.id, 'ro') }, { hreflang: 'en', href: pageUrl(o, s.id, 'en') }, { hreflang: 'x-default', href: pageUrl(o, s.id, 'ro') }] };
            writeFileSync(join(dir, 'index.html'), page(target, m.title, { seo }));
          } else {
            writeFileSync(join(dir, 'index.html'), page(target, m.title, { description: m.description }));
          }
        }
      }
    },
  };
}
