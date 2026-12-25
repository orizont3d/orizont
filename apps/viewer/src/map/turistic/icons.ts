// The tourist map's pictograms and trail marks, as SVG text (pure: no DOM). One printed-style linear set: a warm dark
// line (#4a3f35) on a cream disc with a thin ring, drawn on a 24 px grid with one stroke width and round joins. The
// drawings are our own (released CC0 with the project's content), after the conventions of public symbol sets (the US
// National Park Service map symbols, Temaki, Maki: a tent for a campsite, an arch for a cave, a battlement for a
// castle); no path is copied from them. The marks follow HG 77/2003, annex 3: a band, a cross, a triangle or a dot in
// red, yellow or blue on a white (here cream) square.

export const TURISTIC_INK = '#4a3f35';
export const TURISTIC_CREAM = '#fbf6ea';

/** The inner drawing of each pictogram, on a 24 x 24 grid (stroke only; no fill). Keys = the `kind` of the data. */
export const TURISTIC_ICONS: Record<string, string> = {
  hike: '<path d="M12 21V4M12 6h6l2 2-2 2h-6M12 12H6l-2 2 2 2h6"/>',
  climb: '<path d="M9 4h5a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-1a4 4 0 0 1-4-4zM9 9v7"/>',
  cave: '<path d="M3 20h18M5 20c0-9 3-14 7-14s7 5 7 14M10 20c0-4 1-6 2-6s2 2 2 6"/>',
  castle: '<path d="M5 20V7h3v3h2.5V7h3v3H16V7h3v13zM10 20v-4a2 2 0 0 1 4 0v4"/>',
  viewpoint: '<path d="M4 18a8 8 0 0 1 16 0zM2 21h20M12 7V4M6.3 9.3 4.2 7.2M17.7 9.3l2.1-2.1"/>',
  hut: '<path d="M3 12l9-8 9 8M6 10v10h12V10M10 20v-5h4v5"/>',
  camp: '<path d="M2 20h20M12 4 4 20M12 4l8 16M12 12l-3 8M12 12l3 8"/>',
  waterfall: '<path d="M3 5h7v15M13 5v10M16 6v8M19 7v6M11 20c2-1.5 4 1.5 6 0s3-1 4 0"/>',
  reserve: '<path d="M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5"/>',
  peak: '<path d="M3 20l7-13 4 7 2-3 5 9z"/>',
  spring: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
  museum: '<path d="M3 9l9-5 9 5zM5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 20h18"/>',
  monument: '<path d="M10 20l1-14 1-2 1 2 1 14zM7 20h10"/>',
  paraglide: '<path d="M3 9c3-5 15-5 18 0-3-1.5-15-1.5-18 0zM4.5 9.2l6.5 8M19.5 9.2l-6.5 8"/><circle cx="12" cy="19" r="1.4"/>',
  ski: '<path d="M3 6l18-3M12 4.5V9M8 9h8v8a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM8 13h8"/>',
  lake: '<path d="M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-8h5l3 8M10 8l4 8M9 6h3"/>',
  ferrata: '<path d="M8 3v18M16 3v18M8 7h8M8 12h8M8 17h8"/>',
};
export const TURISTIC_KINDS = Object.keys(TURISTIC_ICONS);

/** The bare pictogram (the files in public/icons/turistic/): the line alone, in the ink color. */
export function iconSvg(kind: string, color = TURISTIC_INK): string {
  const inner = TURISTIC_ICONS[kind];
  if (!inner) throw new Error(`No pictogram for "${kind}"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

/** The pictogram on its cream disc with a thin ring: the map image, `px` square (the disc 2 px inside). */
export function iconDiscSvg(kind: string, px = 56): string {
  const inner = TURISTIC_ICONS[kind];
  if (!inner) throw new Error(`No pictogram for "${kind}"`);
  const r = px / 2 - 2, s = (px * 0.56) / 24, o = (px - 24 * s) / 2, sw = px / 40, c = px / 2;
  const fam = ICON_FAMILY[kind] ?? 'nature';
  const box = fam === 'built' ? `<rect x="${3}" y="${3}" width="${px - 6}" height="${px - 6}" rx="${px / 8}" fill="${TURISTIC_CREAM}" stroke="${TURISTIC_INK}" stroke-width="${sw}"/>`
    : fam === 'activity' ? `<path d="M${c} 1.5L${px - 1.5} ${c}L${c} ${px - 1.5}L1.5 ${c}Z" fill="${TURISTIC_CREAM}" stroke="${TURISTIC_INK}" stroke-width="${sw}" stroke-linejoin="round"/>`
    : `<circle cx="${c}" cy="${c}" r="${r}" fill="${TURISTIC_CREAM}" stroke="${TURISTIC_INK}" stroke-width="${sw}"/>`;
  const k = fam === 'activity' ? 0.82 : 1, s2 = s * k, o2 = (px - 24 * s2) / 2;
  void o;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${px} ${px}" width="${px}" height="${px}">${box}<g transform="translate(${o2} ${o2}) scale(${s2})" fill="none" stroke="${TURISTIC_INK}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
}
/** The pictograms' families (their container's shape). */
export const ICON_FAMILY: Record<string, 'nature' | 'built' | 'activity'> = {
  waterfall: 'nature', cave: 'nature', viewpoint: 'nature', spring: 'nature', peak: 'nature', reserve: 'nature', lake: 'nature', gorge: 'nature',
  hut: 'built', camp: 'built', castle: 'built', museum: 'built', monument: 'built',
  climb: 'activity', ferrata: 'activity', paraglide: 'activity', ski: 'activity', bike: 'activity', hike: 'activity',
};

/** The marks' colors on the tourist map: the data colors, used by nothing else. */
export const MARK_COLORS = { red: '#e5322d', blue: '#2f7fe0', yellow: '#f2b705' } as const;
export const MARK_SHAPES = ['band', 'cross', 'triangle', 'dot'] as const;
export type MarkShape = (typeof MARK_SHAPES)[number];
export type MarkColor = keyof typeof MARK_COLORS;

/** A trail mark as painted on the ground, on a 16-unit square: the band 6 wide with 5 of white on each side, the
 *  cross of 3-unit bars, the triangle and the dot 10 across with 3 of white around (HG 77/2003, annex 3). Yellow
 *  carries a thin dark-yellow edge so it holds on the pale ground (3:1 for graphics). */
export function markSvg(shape: MarkShape, color: MarkColor, px = 32): string {
  const c = MARK_COLORS[color], edge = color === 'yellow' ? ' stroke="#8a6d00" stroke-width="0.5"' : '';
  const body = shape === 'band' ? `<rect x="5" y="1.2" width="6" height="13.6" fill="${c}"${edge}/>`
    : shape === 'cross' ? `<path d="M6.5 3h3v3.5H13v3H9.5V13h-3V9.5H3v-3h3.5z" fill="${c}"${edge}/>`
    : shape === 'triangle' ? `<path d="M8 3.4 13 12.1H3z" fill="${c}"${edge}/>`
    : `<circle cx="8" cy="8" r="5" fill="${c}"${edge}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${px}" height="${px}"><rect x="0.4" y="0.4" width="15.2" height="15.2" rx="2" fill="${TURISTIC_CREAM}" stroke="#8c7f70" stroke-width="0.5"/>${body}</svg>`;
}

/** The image id of a mark on the map: `semn-<shape>-<color>`. */
export const markId = (shape: string, color: string) => `semn-${shape}-${color}`;
/** Every map image of the set: id -> SVG text and its pixel ratio. The pictograms take the ids the `activitati`
 *  module already asks for (`act-<kind>`), so the set replaces the default discs without touching the module. */
export function turisticImages(): { id: string; svg: string; px: number; pixelRatio: number }[] {
  const out = TURISTIC_KINDS.map((k) => ({ id: `act-${k}`, svg: iconDiscSvg(k, 56), px: 56, pixelRatio: 2 }));
  for (const s of MARK_SHAPES) for (const c of Object.keys(MARK_COLORS) as MarkColor[]) out.push({ id: markId(s, c), svg: markSvg(s, c, 40), px: 40, pixelRatio: 2 });
  out.push({ id: 'semn-varf', svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="24" height="24"><path d="M8 3.5 13 12.5H3z" fill="${TURISTIC_INK}"/></svg>`, px: 24, pixelRatio: 2 });
  return out;
}
