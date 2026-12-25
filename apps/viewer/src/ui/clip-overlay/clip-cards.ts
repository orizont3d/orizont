import { stories, type Story } from '../../core/stories';
import { type Manifest } from '@orizont3d/data/manifest';
import { type Lang } from '../../core/types';
import { type CardKind, type Cards } from '../../core/series-cards';
import { dataUrl } from '@orizont3d/data/data';
import { cardsFor } from '../../core/series-cards-build';
import { modules } from '../../core/modules';
import { places } from '../../core/config';
import { legendItems, legendShowsMap } from './legend-items';

/** Where the story's step `i` starts on its clip's clock (the steps marked `clip: false` take no time in the clip). */
export const clipStartOf = (story: Story, i: number) => story.steps.slice(0, i).reduce((a, st) => a + (st.clip === false ? 0 : st.duration), 0);

/** A module's legend for the clip card, never a throw. A live paint that cannot be read (or a reader that throws)
 *  falls back to the module's own legend, the colours the story declares; a legend that cannot be made at all is
 *  left out, and the clip's other cards are drawn as before. */
export function clipLegendOf(id: string, story: Story, paint?: (layerId: string, prop: string) => unknown) {
  try {
    return legendShowsMap(id, story, paint) ? legendItems(id, story, paint) : undefined;
  } catch (e) {
    if (import.meta.env.DEV) console.warn(`clip legend: the live paint of ${id} not read, its own legend instead`, e);
    try { return legendShowsMap(id, story) ? legendItems(id, story) : undefined; } catch { return undefined; }
  }
}

/** The clip's cards, read from the manifests (the comparison fetches the other city's). */
export async function clipCards(story: Story, manifest: Manifest | null, lang: Lang, asked: CardKind[], opts: { drawnBy?: string; realClouds?: boolean; fxSources?: import('../../core/fx-sources').FxSource[]; /** The live map's paint (`od:<layer>`, a paint property), for the legend's swatches. */ paint?: (layerId: string, prop: string) => unknown }): Promise<Cards> {
  const twin = stories.find((s) => s.day === story.day && s.place !== story.place);
  const twinManifest: Manifest | null = twin && asked.includes('compare') ? await fetch(dataUrl(`data/${twin.place}/manifest.json`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
  return cardsFor(story, {
    lang, drawnBy: opts.drawnBy, layerOf: (id) => modules[id]?.requires[0], tierOf: (pid, key) => { const pl = places[pid]; const c = pl?.sources[key]?.credit; return c ? pl.credits[c]?.tier : undefined; }, moduleTitle: (id) => modules[id]?.title, placeName: (id) => places[id]?.name[lang] ?? id,
    manifests: { [story.place]: manifest, ...(twin && twinManifest ? { [twin.place]: twinManifest } : {}) }, stories, realClouds: opts.realClouds, fxSources: opts.fxSources,
    legendOf: (id) => clipLegendOf(id, story, opts.paint),
    noteOf: (id) => modules[id]?.cartoucheNote,
    placeOf: (id) => places[id], creditsOf: (id, place) => modules[id]?.credits(place) ?? [],
  });
}
