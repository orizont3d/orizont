// One Orizont module on a plain MapLibre GL JS map, with the same names the viewer gives: the source of a place
// becomes `<place>/<source>` and a module's layer becomes `od:<layer>`. Pure: it returns what to add, the page adds it.
import type { LayerSpecification, SourceSpecification } from 'maplibre-gl';
import type { OdModule } from '../../apps/viewer/src/core/module.ts';
import type { Lang, Place, Theme } from '../../apps/viewer/src/core/types.ts';
import { attributionOf } from '../../apps/viewer/src/core/attribution.ts';

/** The source kinds this example can add. The viewer handles more (PMTiles, rasters, live layers); see map/style-layers.ts. */
export const SUPPORTED_KINDS = ['raster-dem', 'geojson'] as const;

export interface ModuleOnMap {
  sources: Record<string, SourceSpecification>;
  layers: LayerSpecification[];
  /** The legend rows, in one language. */
  legend: { label: string; color: string }[];
  /** The credits of the module's data, as plain text, in the order the module gives them. */
  credits: string[];
}

/** What a page must add to a MapLibre map to draw `mod` on `place` with `theme`. Throws when the place lacks a required
 *  source, or when a source is of a kind this example does not handle. */
export function moduleOnMap(place: Place, mod: OdModule, theme: Theme, lang: Lang = 'en'): ModuleOnMap {
  const missing = mod.requires.filter((id) => !place.sources[id]);
  if (missing.length) throw new Error(`${place.id} has no source ${missing.join(', ')}, which ${mod.id} requires`);
  const sources: Record<string, SourceSpecification> = {};
  const layers: LayerSpecification[] = [];
  for (const layer of mod.layers(theme)) {
    const id = 'source' in layer && typeof layer.source === 'string' ? layer.source : undefined;
    if (!id) { layers.push({ ...layer, id: `od:${layer.id}` }); continue; }
    const src = place.sources[id];
    if (!src) continue;   // an optional source the place does not have: the layer is skipped, as in the viewer
    const key = `${place.id}/${id}`;
    const attribution = attributionOf(place, id);
    if (src.kind === 'raster-dem') sources[key] = { type: 'raster-dem', tiles: [src.url], encoding: 'terrarium', tileSize: src.tileSize ?? 256, maxzoom: src.maxzoom ?? 15, attribution };
    else if (src.kind === 'geojson') sources[key] = { type: 'geojson', data: src.url, attribution };
    else throw new Error(`source ${id} is of kind ${src.kind}; this example handles ${SUPPORTED_KINDS.join(' and ')}`);
    layers.push({ ...layer, source: key, id: `od:${layer.id}` } as LayerSpecification);
  }
  const legend = mod.legend(theme, undefined, place).map((item) => ({ label: item.label[lang], color: item.color }));
  const credits = mod.credits(place).map((k) => place.credits[k]?.text).filter((t): t is string => !!t);
  return { sources, layers, legend, credits };
}
