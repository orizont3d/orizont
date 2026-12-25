// A public build made with VITE_BASEMAP_BASE must carry the switch (the base in a chunk, core/basemap-mirror.ts) and
// NO OpenFreeMap tile, glyph, sprite or relief address (the global registry's planet is rewritten at build time,
// scripts/basemap-mirror-plugin.ts), and its CSP must allow our host and no longer OpenFreeMap. The themes keep their
// OpenFreeMap style names in the bundle (`tiles.openfreemap.org/styles/<name>`): the switch maps those at run time, so
// they are not counted. The check reads the same exported VITE_BASEMAP_BASE. A local, non-launch check opts out on
// purpose with OD_LOCAL_CHECK=1 (see localCheck below): then it is a loud SKIP, never a PASS. Used by
// check-public-dist.mjs.

/** The explicit opt-out for a local, non-launch `npm run check:public` (a build without the launch variables). */
export const localCheck = (env = process.env) => env.OD_LOCAL_CHECK === '1';

/** The OpenFreeMap addresses a mirrored build may not carry: the planet (TileJSON and tiles), glyphs, sprites, relief. */
const OFM_FETCH = /https:\/\/tiles\.openfreemap\.org\/(?:planet|fonts|sprites|natural_earth)[^"'`\s)]*/g;
const OFM_ORIGIN = 'https://tiles.openfreemap.org';
const originOf = (u) => { try { return new URL(u).origin; } catch { return null; } };

/** `files`: path inside the build -> text, for every .js / .json / .html file plus `_headers`. `base`: VITE_BASEMAP_BASE
 *  of the build, or empty. `opts.local`: the OD_LOCAL_CHECK=1 opt-out. Returns the OpenFreeMap addresses found (path: url), the
 *  problems (none = PASS) and `skipped` (true only when unset AND opted out: the caller must say SKIP, not PASS). */
export function basemapProblems(files, base, opts = {}) {
  const want = (base ?? '').trim();
  const texts = Object.entries(files).filter(([f]) => f !== '_headers');
  const ofm = [...new Set(texts.flatMap(([f, t]) => (t.match(OFM_FETCH) ?? []).map((u) => `${f}: ${u}`)))].sort();
  if (!want) {
    if (opts.local) return { mirrored: false, skipped: true, ofm, problems: [] };
    return { mirrored: false, ofm, problems: ['VITE_BASEMAP_BASE is unset: the launch build must be made and checked with it (otherwise the map reads OpenFreeMap servers); for a local non-launch check set OD_LOCAL_CHECK=1'] };
  }
  const problems = [];
  const origin = originOf(want);
  if (!origin || !/^https:\/\//.test(want)) problems.push(`VITE_BASEMAP_BASE is not an https url: ${want}`);
  const slash = want.endsWith('/') ? want : `${want}/`;
  if (!texts.some(([f, t]) => f.endsWith('.js') && (t.includes(slash) || t.includes(want)))) problems.push(`VITE_BASEMAP_BASE (${want}) is in no chunk: the switch is not in the build`);
  if (ofm.length) problems.push(`the build still points at the OpenFreeMap tile host: ${ofm.slice(0, 8).join('; ')}${ofm.length > 8 ? ` (+${ofm.length - 8})` : ''}`);
  const csp = (d) => new RegExp(`${d} ([^;\\n]+)`).exec(files._headers ?? '')?.[1]?.split(' ') ?? [];
  for (const d of ['connect-src', 'img-src']) {
    if (origin && !csp(d).includes(origin)) problems.push(`${origin} is not in _headers ${d}`);
    if (csp(d).includes(OFM_ORIGIN)) problems.push(`${OFM_ORIGIN} is still in _headers ${d}`);
  }
  return { mirrored: true, ofm, problems };
}
