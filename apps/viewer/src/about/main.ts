// "How it is made": a page of its own, outside the app's bundle. The data chain from raw data to the map, the sources
// by level as a constellation, the 30 days, how to read the map, the credits, the licence. Every number is counted
// from the repository (stories, modules, places' credits) or the data's manifests at load time, never typed in. No
// library: sections rise in as they scroll into view, a light runs along the chain with the scroll, stars drift
// behind; with reduced motion all of it is static. Keyboard: the skip link, the section links, the language link.
import { dataUrl } from '@orizont3d/data/data';
import { COPY, odblOn, type AboutLang } from './copy';

import { text } from '../i18n';
import { withoutGlobfpCredit } from '../core/globfp-flag';
import { START_CREDITS } from '../core/start-credit';
import { PUBLIC } from '../core/public-build';
interface Credit { text: string; license: string; /** Absent for a work cited, not reproduced (no link to give). */ url?: string; tier?: 'A' | 'B' | 'C' | 'D' }
const placeFiles = import.meta.glob<{ id: string; name: Record<AboutLang, string>; credits?: Record<string, Credit> }>('../../../../places/*/place.json', { eager: true, import: 'default' });
const storyNames = Object.keys(import.meta.glob('../../../../stories/*.json')).map((p) => p.split('/').pop()!.replace(/\.json$/, ''));
const moduleCount = Object.keys(import.meta.glob('../../../../modules/*/index.ts')).length;

const lang: AboutLang = new URLSearchParams(location.search).get('lang') === 'ro' ? 'ro' : 'en';
const t = COPY[lang];
const ODBL_FLAG = odblOn(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (n: number) => n.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-GB');
const esc = (s: string | undefined) => (s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// The days and their places, from the stories' file names (NN-theme-place).
const days = new Map<number, Set<string>>();
for (const n of storyNames) {
  const m = /^(\d+)-.*-([a-z]+)$/.exec(n);
  if (!m) continue;
  const d = Number(m[1]);
  if (!days.has(d)) days.set(d, new Set());
  days.get(d)!.add(m[2]);
}
const placesInStories = new Set([...days.values()].flatMap((s) => [...s]));

// The sources: every place's credits, once each, by level.
const credits = new Map<string, Credit>();
for (const p of Object.values(placeFiles).map((f) => withoutGlobfpCredit(f))) for (const c of Object.values(p.credits ?? {})) if (!credits.has(c.text)) credits.set(c.text, c);
// The start globe's imagery too, where the start panel's "Sources" link leads.
for (const c of START_CREDITS) if (!credits.has(c.text)) credits.set(c.text, c);
const byTier: Record<string, Credit[]> = { A: [], B: [], C: [], D: [] };
// The public About never lists a tier D source (not published without a written agreement).
if (PUBLIC) for (const [k, c] of [...credits]) if (c.tier === 'D') credits.delete(k);
for (const c of credits.values()) byTier[c.tier ?? 'C'].push(c);

document.documentElement.lang = lang;
document.title = t.title;
const switcher = document.getElementById('lang-switch') as HTMLAnchorElement;
switcher.href = lang === 'ro' ? '?lang=en' : '?lang=ro';
switcher.textContent = text(lang, 'about.otherLanguage');
switcher.hreflang = lang === 'ro' ? 'en' : 'ro';

const main = document.getElementById('content')!;
main.innerHTML = `
  <section class="reveal" aria-labelledby="h-intro">
    <span class="ghost" aria-hidden="true">OPEN CITY</span>
    <span class="eyebrow">${t.eyebrow}</span>
    <h1 id="h-intro">${text(lang, 'about.openCity')}</h1>
    <p class="subtitle">OpenCity</p>
    <p class="lede">${t.positioning}</p>
    <p class="tally">${days.size} ${t.maps} · ${placesInStories.size} ${t.places} · 1 ${t.engine}</p>
    <div class="earth" aria-hidden="true"></div>
  </section>
  <section id="chain" class="reveal" aria-labelledby="h-chain">
    <span class="eyebrow">${t.chainEyebrow}</span>
    <h2 id="h-chain">${t.chainTitle}</h2>
    <p class="lede">${t.chainLede}</p>
    <div class="chain" role="list">
      ${t.stages.map((s, i) => `<div class="glass stage" role="listitem"><span class="big" data-stat="${i}">-</span><h3>${s.name}</h3><p>${s.text}</p></div>`).join('')}
    </div>
    <div class="flow" aria-hidden="true"></div>
  </section>
  <section id="sources" class="reveal" aria-labelledby="h-sources">
    <span class="eyebrow">${t.sourcesEyebrow}</span>
    <h2 id="h-sources">${t.sourcesTitle}</h2>
    <p class="lede">${t.sourcesLede}</p>
    <div class="sky" aria-hidden="true">${constellation()}</div>
    <div class="tiers">
      ${(['A', 'B', 'C', 'D'] as const).map((k) => `<div class="glass"><h3>${t.tier} ${k}: ${byTier[k].length}</h3><p class="small">${t.tiers[k]}</p>${byTier[k].length ? `<ul>${byTier[k].map((c) => `<li>${esc(c.text)}</li>`).join('')}</ul>` : ''}</div>`).join('')}
    </div>
  </section>
  <section id="days" class="reveal" aria-labelledby="h-days">
    <span class="eyebrow">${t.daysEyebrow}</span>
    <h2 id="h-days">${t.daysTitle}</h2>
    <ol class="days">
      ${Array.from({ length: 30 }, (_, i) => i + 1).map((d) => `<li class="glass"><b>${String(d).padStart(2, '0')}</b>${days.has(d) ? [...days.get(d)!].map((p) => t.placeNames[p] ?? p).join(', ') : t.noStory}</li>`).join('')}
    </ol>
  </section>
  <section id="read" class="reveal" aria-labelledby="h-read">
    <span class="eyebrow">${t.readEyebrow}</span>
    <h2 id="h-read">${t.readTitle}</h2>
    <div class="tiers">${t.reading.map((r) => `<div class="glass"><h3>${r.name}</h3><p>${r.text}</p></div>`).join('')}</div>
  </section>
  <section id="open" class="reveal" aria-labelledby="h-open">
    <span class="eyebrow">${t.openEyebrow}</span>
    <h2 id="h-open">${t.openTitle}</h2>
    <div class="tiers">${t.open.map((r) => `<div class="glass"><h3>${r.name}</h3><p>${r.text}${r.link ? ` <a href="${esc(r.link.href)}">${esc(r.link.label)}</a>.` : ''}</p></div>`).join('')}</div>
    <h3 id="credits" style="margin-top:6vh">${t.creditsTitle}</h3>
    <ul class="credits">${[...credits.values()].map((c) => `<li>${c.url ? `<a href="${esc(c.url)}">${esc(c.text)}</a>` : esc(c.text)}, ${esc(c.license)}</li>`).join('')}</ul>${ODBL_FLAG ? `<p class="odbl" id="odbl">${esc(t.odbl)}</p>` : ''}
  </section>`;
// The legal pages of the app (privacy, accessibility, terms) are one click from here; static HTML, each bilingual.
const LEGAL = lang === 'ro'
  ? [['Confidențialitate', 'privacy.html#ro'], ['Accesibilitate', 'accessibility.html#ro'], ['Termeni', 'terms.html#ro']]
  : [['Privacy', 'privacy.html#en'], ['Accessibility', 'accessibility.html#en'], ['Terms', 'terms.html#en']];
document.getElementById('foot')!.innerHTML = `${esc(t.footer)}<nav aria-label="${text(lang, 'about.legal')}" style="margin-top:8px">${LEGAL.map(([n, h]) => `<a href="${h}">${n}</a>`).join(' · ')}</nav>`;

/** The sources as stars: one per source, brighter for a higher level, placed by a stable hash of its name. */
function constellation(): string {
  const all = [...credits.values()];
  const hash = (s: string, k: number) => { let h = 2166136261 ^ k; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
  const size: Record<string, number> = { A: 5, B: 3.8, C: 2.8, D: 2 };
  const pts = all.map((c) => ({ x: 6 + hash(c.text, 1) * 88, y: 8 + hash(c.text, 2) * 84, r: size[c.tier ?? 'C'] }));
  const lines = pts.slice(1).map((p, i) => `<line x1="${pts[i].x}%" y1="${pts[i].y}%" x2="${p.x}%" y2="${p.y}%" stroke="rgba(143,216,255,0.18)" stroke-width="1"/>`).join('');
  return `<svg role="presentation">${lines}${pts.map((p) => `<circle cx="${p.x}%" cy="${p.y}%" r="${p.r}" fill="#ffffff" opacity="${0.45 + p.r / 10}"/>`).join('')}</svg>`;
}

// The chain's numbers, from the repository and the first city's manifest.
void (async () => {
  const set = (i: number, v: string) => { const el = document.querySelector(`[data-stat="${i}"]`); if (el) el.textContent = v; };
  set(0, fmt(credits.size));
  set(3, fmt(moduleCount));
  set(4, fmt(days.size));
  try {
    const m = await (await fetch(dataUrl('data/cluj-napoca/manifest.json'))).json() as Record<string, { count?: number; files?: Record<string, string> }>;
    const layers = Object.values(m);
    set(1, fmt(layers.reduce((a, l) => a + (l.count ?? 0), 0)));
    set(2, fmt(layers.reduce((a, l) => a + Object.keys(l.files ?? {}).filter((f) => f.endsWith('.pmtiles')).length, 0)));
  } catch { set(1, '-'); set(2, '-'); }
})();

// Sections rise in as they come into view (all at once with reduced motion or without the observer).
const sections = [...document.querySelectorAll<HTMLElement>('.reveal')];
if (reduced || !('IntersectionObserver' in window)) sections.forEach((s) => s.classList.add('is-in'));
else {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { threshold: 0.15 });
  sections.forEach((s) => io.observe(s));
}

// The light along the chain follows the scroll through its section.
const flow = document.querySelector<HTMLElement>('.flow');
const chain = document.getElementById('chain');
const onScroll = () => {
  if (!flow || !chain || reduced) return;
  const r = chain.getBoundingClientRect();
  const p = Math.max(0, Math.min(1, (innerHeight - r.top) / (r.height + innerHeight * 0.5)));
  flow.style.setProperty('--p', p.toFixed(3));
};
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// The stars: a fixed field, drifting a little with the scroll (still with reduced motion).
const canvas = document.getElementById('stars') as HTMLCanvasElement;
const ctx = canvas.getContext('2d');
const stars = Array.from({ length: 260 }, (_, i) => { const h = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }; return { x: h(1), y: h(2), r: 0.3 + h(3) * 1.2, a: 0.3 + h(4) * 0.7, z: 0.2 + h(5) * 0.8 }; });
const draw = () => {
  if (!ctx) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  const shift = reduced ? 0 : scrollY * 0.05;
  for (const s of stars) {
    const y = ((s.y * innerHeight - shift * s.z) % innerHeight + innerHeight) % innerHeight;
    ctx.globalAlpha = s.a; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(s.x * innerWidth, y, s.r, 0, Math.PI * 2); ctx.fill();
  }
};
let queued = false;
const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; draw(); }); };
addEventListener('resize', redraw);
if (!reduced) addEventListener('scroll', redraw, { passive: true });
draw();
