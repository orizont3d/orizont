// The regional analysis page's exports (SPEC O10): "all the data" as CSV (every unit of the level, every indicator the
// page may show, with the provenance columns), a chart as a standalone SVG (the theme variables resolved, a background,
// the sources written in), and the citation line. Pure; the page turns the SVG into a PNG in a canvas.
import type { OutputSource } from '@orizont3d/core/licence/output-gate';
import { indexById, type Level, type LevelFile, type RegionalCatalog, type RegionalIndicator } from './aggregate';
import { fitsYear, usable, type RegionalState } from './route';
import { csvOf, LEVEL_TEXT, levelTierMark, rows } from './view';

type L = 'ro' | 'en';

/** Every unit of the level with every indicator the reader could pick in this state (tier gate and year kept). */
export function csvAll(state: RegionalState, cat: RegionalCatalog, level: LevelFile): string {
  const ind = cat.indicators.filter((i) => usable(i, state.level, state.pending) && fitsYear(i, state.year)).map((i) => i.id);
  const all = { ...state, ind, units: [], filter: null };
  return csvOf(all, cat, rows(all, level, null), state.lang);
}

/** Light-theme values for the CSS variables a chart may use, so the file reads the same outside the page. */
export const SVG_VARS: Record<string, string> = {
  '--ra-outside': 'none', '--ra-plain': '#e9ecef', '--ra-line': '#5b6168', '--text-primary': '#14171a', '--text-secondary': '#4a5058',
  '--border-strong': '#5b6168', '--border-default': '#c9cdd2', '--surface-base': '#ffffff',
};

export function standaloneSvg(markup: string, caption: string, width = 1000): string {
  let s = markup.replace(/var\((--[a-z0-9-]+)(?:,\s*([^)]+))?\)/gi, (_, v: string, fb?: string) => SVG_VARS[v] ?? fb ?? '#000000');
  if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  // a white background under the drawing and the caption (sources, tier, date) as text in the file
  const vb = /viewBox="([\d.\s-]+)"/.exec(s)?.[1].split(/\s+/).map(Number) ?? [0, 0, width, width];
  const [x, y, w, h] = vb;
  const extra = 18 * (w / width) * 2;
  s = s.replace(/viewBox="[\d.\s-]+"/, `viewBox="${x} ${y} ${w} ${h + extra}"`);
  const esc = caption.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  s = s.replace(/(<svg[^>]*>)/, `$1<rect x="${x}" y="${y}" width="${w}" height="${h + extra}" fill="#ffffff"/>`);
  s = s.replace(/<\/svg>\s*$/, `<text x="${x + 4}" y="${y + h + extra * 0.7}" font-family="sans-serif" font-size="${(12 * w) / width}" fill="#14171a">${esc}</text></svg>`);
  return s;
}

/** The citation line: the page, the level, the indicators with their source and tier, the data's date, the link. */
export function citation(state: RegionalState, cat: RegionalCatalog, generated: string | undefined, href: string, lang: L): string {
  const by = indexById(cat);
  const parts = state.ind.map((id) => by[id]).filter(Boolean).map((i) => `${i.label[lang]} (${i.source_name}, ${lang === 'ro' ? 'nivel' : 'tier'} ${i.tier_note ? 'A? (B)' : i.tier})`);
  const title = lang === 'ro' ? 'Analize regionale' : 'Regional analysis';
  const date = (generated ?? '').slice(0, 10);
  const lt = cat.level_tier?.[state.level];
  const bounds = lt ? ` ${lang === 'ro' ? 'Limite' : 'Boundaries'}: ${cat.sources[lt.source]?.name ?? lt.source}, ${levelTierMark(cat, state.level, lang)}.` : '';
  return `${title}, ${LEVEL_TEXT[state.level].on[lang]}${state.year !== null ? `, ${state.year}` : ''}: ${parts.join('; ')}.${bounds} ${lang === 'ro' ? 'Date generate' : 'Data generated'} ${date}. ${href}`;
}

/** C10b: the sources of a chart for the one license gate: each indicator's catalog source with the indicator's own tier,
 *  and the level's boundaries when the catalog gives them a tier of their own (the FUA, tier B). An indicator whose source
 *  the catalog does not name stays a source with no license (the gate withholds it: null over wrong). */
export function chartSources(cat: Pick<RegionalCatalog, 'sources' | 'level_tier'>, inds: (RegionalIndicator | undefined)[], level: Level): OutputSource[] {
  const out: OutputSource[] = inds.filter((i): i is RegionalIndicator => !!i).map((i) => {
    const s = cat.sources[i.source];
    return { id: i.source, text: s?.name ?? i.source_name, license: s?.license ?? null, tier: i.tier };
  });
  const lt = cat.level_tier?.[level], ls = lt ? cat.sources[lt.source] : undefined;
  if (lt) out.push({ id: lt.source, text: ls?.name ?? lt.source, license: ls?.license ?? null, tier: lt.tier });
  return out;
}
