// Kerbs and sidewalks with volume: from the place's blocks.pmtiles (pipeline blocks_osm: the blocks between the
// at-grade streets, a 0.3 m kerb band inside each, the sidewalks only along streets OSM tags with one), extruded 15
// cm as the map's own layers, under the buildings. Nothing inside a block is drawn.
import type { Map as MLMap } from 'maplibre-gl';
import { fxOf } from '../core/fx';
import { discFilter, discFromFx } from '../core/disc-clip';
import type { Place, Theme } from '../core/types';
import { addSource } from './style-layers';
import { thinLayerType } from '../core/drape';
import { DRAPE_FLAG } from '../core/drape-flag';

const KERBS = 'fx:kerbs', WALKS = 'fx:sidewalks';

// On the 3D terrain a fill-extrusion stands at its centroid's height (core/drape.ts), so a sidewalk running down a
// street is a slab: a grey wall along the street downhill, under the ground uphill. With a terrain the two layers are
// plain fills, draped on it (15 cm do not show at the terrain's scale); without one, the extrusions as before. When
// the terrain comes or goes the layers are made again with the last place and theme.
const last = new WeakMap<MLMap, { place: Place; theme: Theme }>();
const watched = new WeakSet<MLMap>();

export function setKerbs(m: MLMap, place: Place, theme: Theme) {
  for (const id of [KERBS, WALKS]) if (m.getLayer(id)) m.removeLayer(id);
  const look = fxOf(theme).kerbs;
  if (!look.enabled || !place.sources.blocks) { last.delete(m); return; }
  last.set(m, { place, theme });
  // (behind core/drape-flag.ts: off, no watcher, the extrusions as before)
  if (DRAPE_FLAG.enabled && !watched.has(m)) {
    watched.add(m);
    // only when the kind must change (a clip's lift sets the terrain on every frame, the layers stay)
    m.on('terrain', () => { const l = last.get(m); if (l && m.getStyle() && m.getLayer(WALKS)?.type !== thinLayerType(!!m.getTerrain())) setKerbs(m, l.place, l.theme); });
  }
  addSource(m, place, 'blocks');
  const src = `${place.id}/blocks`;
  const before = m.getLayer('od:cladiri-3d-contact') ? 'od:cladiri-3d-contact' : m.getLayer('od:cladiri-3d') ? 'od:cladiri-3d' : undefined;
  const dark = theme.mode === 'dark';
  const kerb = look.color || (dark ? '#5a5e66' : '#b4b7bd'), walk = look.sidewalkColor || (dark ? '#3a3d44' : '#d9dadd');
  const disc = discFromFx(fxOf(theme));
  const only = disc ? { filter: discFilter(disc) as never } : {};
  if (DRAPE_FLAG.enabled && thinLayerType(!!m.getTerrain()) === 'fill') {
    // Draped fills on the terrain; the disc too (a fill outside it would show on the globe's flat mask)
    m.addLayer({ id: WALKS, type: 'fill', source: src, 'source-layer': 'sidewalks', minzoom: 15, ...only, paint: { 'fill-color': walk, 'fill-opacity': 1 } }, before);
    m.addLayer({ id: KERBS, type: 'fill', source: src, 'source-layer': 'kerbs', minzoom: 15, ...only, paint: { 'fill-color': kerb, 'fill-opacity': 1 } }, before);
    return;
  }
  m.addLayer({ id: WALKS, type: 'fill-extrusion', source: src, 'source-layer': 'sidewalks', minzoom: 15, ...only,
    paint: { 'fill-extrusion-color': walk, 'fill-extrusion-height': look.height, 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false } }, before);
  // The kerb a hair above the sidewalk, so its edge reads where the two overlap.
  m.addLayer({ id: KERBS, type: 'fill-extrusion', source: src, 'source-layer': 'kerbs', minzoom: 15, ...only,
    paint: { 'fill-extrusion-color': kerb, 'fill-extrusion-height': look.height + 0.02, 'fill-extrusion-opacity': 1, 'fill-extrusion-vertical-gradient': false } }, before);
}
