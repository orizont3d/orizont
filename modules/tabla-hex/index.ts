// The hex board (core/hex-board.ts). The module is the FLAT map the board rises from (the analysis's own
// resolution 9 cells, colored by the day's three classes, a cell without residents gray) and the board's
// accessible table. The prisms themselves are the Three layer a step turns on with fx.hexBoard (and
// ?f=zi20-tabla); without it this module is only the flat cells. Not listed in any place.json: it shows only where
// a story names it.
import type { OdModule, Row, Stat } from '@orizont3d/viewer/core/module.ts';
import { BINS, CLASS_COLORS, classOf, CLASS_LABEL } from '@orizont3d/viewer/core/park-access.ts';
import { boardLegend, boardTable, HEX_BOARD, NO_DATA_COLOR, VIOLET_CLASSES } from '@orizont3d/viewer/core/hex-board.ts';
import { HATCH_PREFIX } from '@orizont3d/viewer/core/epoch-new.ts';
import { captionText, day20CaptionNow } from '@orizont3d/viewer/core/day20-caption.ts';

/** The hatch image the map draws on request (core/epoch-new.ts HATCH_PREFIX): diagonal lines in the no-data gray. */
export const NO_DATA_HATCH = `${HATCH_PREFIX}${NO_DATA_COLOR.slice(1)}`;

const SIZE: Record<number, { ro: string; en: string }> = { 9: { ro: '0,11 km2', en: '0.11 km2' }, 8: { ro: '0,74 km2', en: '0.74 km2' }, 7: { ro: '5,2 km2', en: '5.2 km2' } };

const tablaHex: OdModule = {
  id: 'tabla-hex',
  engine: 'g5-people',
  group: 'acces-parc',
  title: { ro: 'Tablă de hexagoane: drumul pe jos până la un parc', en: 'The hex board: the walk to a park' },
  question: { ro: 'Ce spune fiecare hexagon despre drumul pe jos până la un parc, și ce se schimbă când hexagonul crește?', en: 'What does each hexagon say about the walk to a park, and what changes when the hexagon grows?' },
  appliesTo: ['oras'],
  requires: ['play'],
  optional: ['hex', 'terrain'],
  credits: () => ['osm', 'ghsl-pop', 'terrain'],
  certainty: 'likely',
  counted: false,
  simulation: {
    ro: ['Drumul pe jos e un model: rețeaua OSM pe unde se poate merge, 4,5 km/h, fără pante și fără așteptat la treceri.', 'Locuitorii sunt estimați (JRC GHS-POP 2025, celule de 100 m) și sunt aceiași la orice mărime de hexagon: procentul pe oraș nu se schimbă, se schimbă verdictul celulei.', 'Înălțimea prismelor e terenul (media în celulă, exagerată) sau locuitorii pe km2; copacii și casele sunt simboluri desenate, nu obiecte cartate.'],
    en: ['The walk is a model: the OSM network where people may walk, 4.5 km/h, no slopes and no waiting at crossings.', 'Residents are estimated (JRC GHS-POP 2025, 100 m cells) and are the same at every hexagon size: the city\'s share does not change, the cell\'s verdict does.', 'The prisms\' height is the terrain (the mean in the cell, exaggerated) or the residents per km2; the trees and houses are drawn symbols, not mapped objects.'],
  },
  limits: {
    ro: 'Hexagoanele mari (0,74 și 5,2 km2) sunt desenate ca hexagoane regulate așezate pe centrele celulelor H3; conturul H3 adevărat diferă cu câțiva metri până la câteva zeci de metri. Hexagoanele simple din jurul orașului sunt doar teren, fără date despre locuitori. O celulă fără locuitori nu are procent și e hașurată.',
    en: 'The large hexagons (0.74 and 5.2 km2) are drawn as regular hexagons placed on the H3 cells\' centers; the true H3 outline differs by a few meters to a few tens of meters. The plain hexagons around the city are terrain only, with no data on residents. A cell without residents has no share and is hatched.',
  },
  // A cell without residents has no share: the board's neutral tone with the no-data gray hatched over it (the same
  // look as the board's top face, core/hex-board.ts topColor), never a ramp color and never a flat gray.
  layers: () => [{
    id: 'tabla-hex', type: 'fill', source: 'play', 'source-layer': 'cells',
    paint: {
      'fill-color': ['case', ['>', ['coalesce', ['get', 'pop'], 0], 0], ['step', ['coalesce', ['get', 'park_ok_pct'], 0], CLASS_COLORS[0], BINS[0], CLASS_COLORS[1], BINS[1], CLASS_COLORS[2]], HEX_BOARD.sideColor] as never,
      'fill-opacity': 0.9, 'fill-outline-color': HEX_BOARD.sideColor,
    },
  }, {
    id: 'tabla-hex-fara-date', type: 'fill', source: 'play', 'source-layer': 'cells',
    filter: ['<=', ['coalesce', ['get', 'pop'], 0], 0] as never,
    paint: { 'fill-pattern': NO_DATA_HATCH as never, 'fill-opacity': 0.9 },
  }],
  // In the board's own colors, so the list's legend matches the map.
  legend: () => { const v = boardTable()?.palette === 'violet'; return boardLegend(HEX_BOARD).map((r) => { const i = (CLASS_COLORS as readonly string[]).indexOf(r.color); return { label: r.label, color: v && i >= 0 ? VIOLET_CLASSES[i] : r.color, kind: 'fill' as const }; }); },
  rows: (features) => {
    const byId = new Map<string, Row>();
    for (const f of features) {
      const p = f.properties as Record<string, unknown>;
      const id = String(p.id ?? ''), pop = Number(p.pop);
      if (!id || byId.has(id)) continue;
      const share = pop > 0 && Number.isFinite(Number(p.park_ok_pct)) ? Number(p.park_ok_pct) : null;
      byId.set(id, { id, res: 9, pop: Number.isFinite(pop) ? pop : null, share_pct: share, class: classOf(share) === null ? null : CLASS_LABEL.en[classOf(share)!], elev_m: null, height_m: null });
    }
    return [...byId.values()];
  },
  listView: (rows, lang) => {
    // The board on the map knows the size shown, the terrain and the drawn heights: its rows replace the flat cells'.
    const t = boardTable();
    const res = t?.res ?? 9;
    const list: Row[] = t ? t.rows[lang].map((r) => ({ ...r })) : rows.map((r) => ({ ...r, class: r.share_pct == null ? null : CLASS_LABEL[lang][classOf(Number(r.share_pct))!] }));
    // The board's honest caption (core/day20-caption.ts: the MAUP sentence from the manifest's sensitivity table, and what is drawn), when the board is on.
    const honest = t ? day20CaptionNow() : null;
    const tail = (l: 'ro' | 'en') => { const c = captionText(honest, l); return c ? ` ${c}` : ''; };
    return {
      caption: {
        ro: `Celulele de ${SIZE[res].ro}, cele mai locuite întâi: locuitori (estimat), cât la sută ajung pe jos la un parc în 10 minute, înălțimea terenului și înălțimea desenată a prismei${t ? '' : ' (tabla nu e pornită: fără înălțimi)'}.${tail('ro')}`,
        en: `Cells of ${SIZE[res].en}, most residents first: residents (estimated), the share within 10 minutes' walk of a park, the terrain's height and the prism's drawn height${t ? '' : ' (the board is off: no heights)'}.${tail('en')}`,
      },
      columns: [
        { key: 'id', label: { ro: 'Celula H3', en: 'H3 cell' } },
        { key: 'pop', label: { ro: 'Locuitori (estimat)', en: 'Residents (estimated)' }, format: 'number' },
        { key: 'share_pct', label: { ro: '% la 10 min pe jos de un parc', en: '% within 10 min on foot of a park' }, format: 'number' },
        { key: 'class', label: { ro: 'Clasa', en: 'Class' } },
        { key: 'elev_m', label: { ro: 'Teren, media (m)', en: 'Terrain, mean (m)' }, format: 'm' },
        { key: 'height_m', label: { ro: 'Prisma desenată (m)', en: 'Prism as drawn (m)' }, format: 'm' },
      ],
      rows: [...list].sort((a, b) => Number(b.pop ?? 0) - Number(a.pop ?? 0)).slice(0, 40),
    };
  },
  stats: (rows): Stat[] => {
    const t = boardTable();
    const list = t ? t.rows.en : rows;
    const people = list.reduce((a, r) => a + Number(r.pop ?? 0), 0);
    const served = list.reduce((a, r) => a + (r.share_pct == null ? 0 : (Number(r.pop ?? 0) * Number(r.share_pct)) / 100), 0);
    return [
      { label: { ro: 'Celule', en: 'Cells' }, value: list.length },
      { label: { ro: 'Locuitori (estimat)', en: 'Residents (estimated)' }, value: Math.round(people) },
      { label: { ro: 'Din ei, la 10 minute pe jos de un parc', en: 'Of them, within 10 minutes\' walk of a park' }, value: people > 0 ? Math.round((1000 * served) / people) / 10 : null, unit: '%' },
      { label: { ro: 'Celule fără locuitori (fără procent)', en: 'Cells without residents (no share)' }, value: list.filter((r) => r.share_pct == null).length },
    ];
  },
  story: (s, p, lang) => lang === 'ro'
    ? `${p.name.ro}: ${s[0].value} celule, ${s[1].value} locuitori (estimat), ${s[2].value ?? '-'} % la 10 minute pe jos de un parc; ${s[3].value} celule fără locuitori nu au procent.`
    : `${p.name.en}: ${s[0].value} cells, ${s[1].value} residents (estimated), ${s[2].value ?? '-'}% within 10 minutes' walk of a park; ${s[3].value} cells without residents have no share.`,
};

export default tablaHex;
