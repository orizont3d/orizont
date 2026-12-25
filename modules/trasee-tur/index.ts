// The trails around Cluj-Napoca on a terrain map, as hiking maps draw them (Komoot, Waymarked Trails): every marked
// route thick, in the color of its mark on the ground (OSM osmc:symbol / colour, the pipeline's `mark`), a white
// casing, its ref or name along it. On a tour step `fx.trailZone` names the zone the camera is on: its routes
// (hiking-around `zones`, the same rule as its card: at least half the route in the zone) stand out, thicker with a
// soft glow; the others fade. The zone's outline and its name in spaced capitals (tour-zones-outline).
import type { OdModule } from '../../apps/viewer/src/core/module.ts';

const NO_MARK = '#6b7682';
// The marks' colors saturated for the terrain map (pipeline outdoor_osm.py mark colors -> stronger tones).
const zoneOf = (t: { fx?: unknown }) => ((t.fx as { trailZone?: string } | undefined)?.trailZone ?? '');
const inZone = (z: string) => ['in', `"${z}"`, ['to-string', ['coalesce', ['get', 'zones'], ['literal', []]]]];
const w = (a: number, b: number) => ['interpolate', ['linear'], ['zoom'], 9, a, 12, (a + b) / 2, 15, b];

const traseeTur: OdModule = {
  id: 'trasee-tur',
  engine: 'g5-people',
  title: { ro: 'Traseele marcate din jurul Clujului-Napoca', en: 'The marked trails around Cluj-Napoca' },
  question: { ro: 'Ce trasee marcate sunt în jurul orașului și unde?', en: 'Which marked trails are around the city, and where?' },
  appliesTo: ['oras', 'zona'],
  requires: ['hiking'],
  optional: ['tour-zones-outline'],
  credits: () => ['osm'],
  terrain: 1.3,
  limits: {
    ro: 'Traseele sunt relații OpenStreetMap route=hiking: ce au cartat voluntarii, nu un registru oficial. Culoarea e marcajul etichetat în OSM; gri unde nu e etichetat.',
    en: 'The trails are OpenStreetMap route=hiking relations: what volunteers mapped, not an official register. The color is the mark tagged in OSM; gray where it is not tagged.',
  },
  layers: (t) => {
    const z = zoneOf(t), on = z ? inZone(z) : true, hot = ((t.fx as { highlightTrails?: string[] } | undefined)?.highlightTrails ?? []);
    // With no zone (the overview, the walk), only the main routes (>= 10 km, or a long named route: Via Transilvanica,
    // Via Mariae; OSM `network` is not in our data), in the brick accent; the marks' colors only inside a zone.
    const MAIN = ['==', ['get', 'main'], true];
    const DASHED = ['in', ['coalesce', ['get', 'mark_shape'], ''], ['literal', ['triangle', 'dot']]];
    // px by the mark's shape: in a zone stripe 2.6, cross 2.2, triangle / dot 2.0; the zone's other trails 1.4; from afar 1.5
    const ZW = ['match', ['coalesce', ['get', 'mark_shape'], ''], 'band', 2.6, 'cross', 2.2, 2.0];
    const LW = z ? (['case', inZone(z), ZW, 1.4] as unknown) : 1.5;
    const colorMarks = ['match', ['coalesce', ['get', 'mark'], ''], '#d94b3c', '#e5322d', '#3d7fd9', '#2f7fe0', '#e3b52b', '#f2b705', '', NO_MARK, ['get', 'mark']];
    // 15:21: the main routes from afar in red, not the zone's brick. 15:27: the marks' own colors everywhere, full and
    // opaque, thinner; from afar the main routes only, 1.5 px.
    const color = colorMarks;
    return [
      // The zone stands out: everything outside it dimmed (a spotlight), a thick white outline on a dark casing. the
      // zone's outline is drawn on the clip's clock by map/zone-draw.ts
      { id: 'tur-halo', type: 'line', source: 'hiking', filter: z ? on : false,   // no zone: never drawn (a valid false; ['==', 1, 0] is read as a legacy filter and refused)
        layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': w(10, 18), 'line-blur': 6, 'line-opacity': 0.18 } },
      { id: 'tur-casing', type: 'line', source: 'hiking', ...(z ? {} : { filter: MAIN }), layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#fbf6ea', 'line-width': ['+', LW, z ? 2 : 1.6] as never, 'line-opacity': 1 } },
      { id: 'tur-galben-casing', type: 'line', source: 'hiking', filter: ['all', z ? true : MAIN, ['==', ['get', 'mark'], '#e3b52b']], layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#4a3f35', 'line-width': ['+', LW, 1.2] as never } },
      { id: 'trasee-tur', type: 'line', source: 'hiking', filter: ['all', z ? true : MAIN, ['!', DASHED]], layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': color, 'line-width': LW as never, 'line-opacity': 1 } },
      { id: 'trasee-tur-secundar', type: 'line', source: 'hiking', filter: ['all', z ? true : MAIN, DASHED], layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: { 'line-color': color, 'line-width': LW as never, 'line-dasharray': [4, 2], 'line-opacity': 1 } },
      // 17:00: the trail the step talks about (fx.highlightTrails) in the subject's cyan, solid, over the others, on a
      // cream halo (the 3D lines do the same close in; this is the flat map's).
      ...(hot.length ? [
        { id: 'tur-vorbit-halo', type: 'line', source: 'hiking', filter: ['in', ['get', 'id'], ['literal', hot]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fbf6ea', 'line-width': 7.5 } },
        { id: 'tur-vorbit', type: 'line', source: 'hiking', filter: ['in', ['get', 'id'], ['literal', hot]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#00b8d9', 'line-width': 4.5 } },
      ] : []),
    ] as never;
  },
  legend: () => [
    { label: { ro: 'traseu marcat, în culoarea marcajului (OSM)', en: 'marked trail, in the color of its mark (OSM)' }, color: '#d94b3c', kind: 'line' as const },
    { label: { ro: 'marcaj necartat', en: 'mark not mapped' }, color: NO_MARK, kind: 'line' as const },
  ],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Traseele marcate', en: 'The marked trails' }, columns: [], rows: [] }),
  stats: () => [],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro}: traseele marcate din jur.` : `${p.name.en}: the marked trails around it.`),
};

export default traseeTur;
