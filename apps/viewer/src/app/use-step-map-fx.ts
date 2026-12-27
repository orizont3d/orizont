import { useEffect, useMemo, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { type Story } from '../core/stories';
import { storyFx } from '../core/story-fx';
import { loadCulture } from '../core/culture-sky';
import { setDistortedLook, type DistortedLook } from '../core/distorted-pixels';
import { ensureDistortedPixels, prefetchPassageImage } from '../map/distorted-pixels-layer';
import { ensureWindGl, prefetchWindGrid, setWindGlLook, type WindGlLook } from '../map/windgl-layer';
import { ensureWorldLines, setWorldLines } from '../map/world-lines-layer';
import { ensureDay25, setDay25Look, type Day25Look } from '../map/day25-static';
import { ensureDayLayers, styleUsable } from '../map/day-layers';
import { ensureSkySparkle, prefetchSparkles, setSkySparkleLook, type SkySparkleLook } from '../map/sky-sparkle-layer';
import { ensureSkyImage, setSkyImageLook, type SkyImageLook } from '../map/sky-image-layer';
import { fillNumbers } from '@orizont3d/data/manifest';
import type { Lang, Place } from '../core/types';
import type { Manifest } from '@orizont3d/data/manifest';


interface StepMapFxArgs {
  story: Story | null | undefined;
  /** The step on screen: Play's step, else the first. */
  stepIndex: number;
  mapInst: MLMap | null;
  place: Place;
  lang: Lang;
  manifest: Manifest | null;
  exportOpen: boolean;
  /** The opacity set by hand in the layer panel, per module id. */
  opacity: Record<string, number>;
}

/** The marks and the layers a story step draws on the map by itself (`step.fx`): the wind, the sky image, the
 *  sparkles, the pixel passage, the static outlines, the old view beside the map, and the step's module opacity.
 *  While an export runs they follow the step the export is drawing. */
export function useStepMapFx({ story, stepIndex, mapInst, place, lang, manifest, exportOpen, opacity }: StepMapFxArgs) {
  // The planet's low-zoom tiles cached as soon as a story opens, so the ending never lands on a bare globe
  useEffect(() => {
    if (!mapInst || !story) return;
    const go = () => { void import('../map/globe-prefetch').then((x) => x.prefetchGlobeTiles(mapInst)); };
    if (mapInst.isStyleLoaded()) go(); else mapInst.once('idle', go);
  }, [mapInst, story?.id]);
  // An old view with this step: the engraving beside the map, its landmarks numbered on both.
  const veduta = useMemo(() => { const id = story?.steps[stepIndex]?.veduta; return id ? place.vedute?.find((v) => v.id === id) : undefined; }, [story, stepIndex, place]);
  // The export sets each step through `applyStep` (its look), not through `stepIndex`, so the step's marks
  // (fx.trafficNodes,...) followed the step the export started on. While the export runs, the marks follow the step it
  // is drawing.
  const [exportStep, setExportStep] = useState<NonNullable<typeof story>['steps'][number] | null>(null);
  const [stepsDriven, setStepsDriven] = useState(false);
  const fxStep = (exportOpen || stepsDriven) && exportStep ? exportStep : story?.steps[stepIndex];
  // the step shown (Play's, the export's or the scroll's), not state.step: in Play the clip's step is play.step
  const stepOpacity = (fxStep as { opacity?: Record<string, number> } | undefined)?.opacity;
  const mapOpacity = useMemo(() => (stepOpacity ? { ...opacity, ...stepOpacity } : opacity), [opacity, stepOpacity]);
  // The cultural sky's files (core/culture-sky.ts), loaded once when the story asks for them; the marks redrawn then
  const [cultureTick, setCultureTick] = useState(0);
  useEffect(() => { if (story?.steps.some((st) => (st.fx as { cultureSky?: unknown } | undefined)?.cultureSky)) void loadCulture(place.id).then((d) => { if (d) setCultureTick((t) => t + 1); }); }, [story, place.id]);
  const fx = useMemo(() => storyFx(fxStep, lang, (text) => fillNumbers(text, manifest, lang), veduta), [fxStep, lang, manifest, veduta, cultureTick]);
  // The pixel-block passage of the step drawn (core/distorted-pixels.ts), on top of the map while it runs
  useEffect(() => {
    const look = (fxStep?.fx as { distortedPixels?: DistortedLook } | undefined)?.distortedPixels ?? null;
    setDistortedLook(look);
    if (look && mapInst) ensureDistortedPixels(mapInst);
  }, [fxStep, mapInst]);
  // Every wind grid of the story fetched ahead (its first step has none), so each wind step draws on its first frame
  useEffect(() => {
    for (const st of story?.steps ?? []) { const w = (st.fx as { windGL?: WindGlLook } | undefined)?.windGL; if (w) prefetchWindGrid(place.id, w.grid, w.hour); }
    for (const st of story?.steps ?? []) { const im = (st.fx as { distortedPixels?: DistortedLook } | undefined)?.distortedPixels?.image; if (im) prefetchPassageImage(im.file); }
    for (const st of story?.steps ?? []) { const sp = (st.fx as { skySparkle?: SkySparkleLook } | undefined)?.skySparkle; if (sp) prefetchSparkles(sp.file); }
  }, [story, place.id]);
  useEffect(() => {
    const wl0 = (fxStep?.fx as { windGL?: WindGlLook } | undefined)?.windGL ?? null;
    const set = new URLSearchParams(window.location.search).get('windset');
    const wl1 = wl0 && set && /^[a-z0-9-]+$/.test(set) && !wl0.grid.startsWith('gfs-') ? { ...wl0, grid: set } : wl0;   // the global ending keeps GFS
    const v = new URLSearchParams(window.location.search).get('windv');
    const wl = wl1 && v === 'a' ? { ...wl1, particles: 65536, fade: 0.998, dropRate: 0.0015, cluster: 0 } : wl1 && v === 'b' ? { ...wl1, particles: 131072, fade: 0.998, dropRate: 0.0015, cluster: 48 } : wl1;
    setWindGlLook(wl);
    if (wl && mapInst) ensureWindGl(mapInst, place.id);
  }, [fxStep, mapInst, place.id]);
  // The city's outline, the world's lines, the trajectory and the labels from small static sources
  // (map/day25-static.ts), shown or hidden per step (`fx.day25`)
  useEffect(() => {
    const d = (fxStep?.fx as { day25?: Omit<Day25Look, 'labels'> & { labels?: { label: string; at: [number, number]; tl?: Record<'en' | 'ro', string> }[] } } | undefined)?.day25 ?? null;
    const lastLook = (story?.steps.at(-1)?.fx as { day25?: Day25Look & { holdThroughEnding?: boolean } } | undefined)?.day25;
    if (!fxStep && lastLook?.holdThroughEnding) { const { holdThroughEnding: _hold, ...last } = lastLook; setDay25Look({ ...last, labels: [] }); if (mapInst) ensureDay25(mapInst, place.id); return; }
    setDay25Look(d ? { ...d, labels: d.labels?.map((x) => ({ label: x.tl ? x.tl[lang] : x.label, at: x.at })) } : null);
    if (mapInst && (d || mapInst.getSource('d25-world'))) ensureDay25(mapInst, place.id);
  }, [fxStep, mapInst, place.id, lang, story]);
  // The world's outlines outside Europe, a source of their own (map/world-lines-layer.ts), on the steps with the
  // world's lines
  useEffect(() => {
    const w = false;   // replaced by map/day25-static.ts (the whole world's lines in one static source)
    setWorldLines(w);
    if (mapInst) ensureWorldLines(mapInst, place.id);
  }, [fxStep, mapInst, place.id]);
  useEffect(() => {
    const sp = (fxStep?.fx as { skySparkle?: SkySparkleLook } | undefined)?.skySparkle ?? null;
    setSkySparkleLook(sp);
    if (mapInst) ensureSkySparkle(mapInst);
  }, [fxStep, mapInst]);
  // The day's layers and the step's projection put back on every step change and on every style reload, which drops
  // them (map/day-layers.ts); only for a step that carries the day's own effects
  useEffect(() => {
    const m = mapInst; if (!m) return;
    const fx = (fxStep?.fx ?? {}) as { windGL?: unknown; skyImage?: unknown; skySparkle?: unknown; distortedPixels?: unknown; cultureSky?: { world?: boolean }; day25?: unknown };
    const day = !!(fx.windGL || fx.skyImage || fx.skySparkle || fx.distortedPixels || fx.day25);
    if (!day) return;
    const proj = (fxStep as { projection?: 'globe' | 'mercator' } | null)?.projection;
    // the step's projection once, at the step's start; on idle / style reload only the missing layers
    let first = true;
    const run = () => { if (!styleUsable(m)) return; const pj = first ? proj : undefined; first = false; ensureDayLayers(m as never, [
      { id: 'fx:sky-image', wanted: !!fx.skyImage, add: () => ensureSkyImage(m) },
      { id: 'fx:windgl', wanted: !!fx.windGL, add: () => ensureWindGl(m, place.id) },
      { id: 'fx:sky-sparkle', wanted: !!fx.skySparkle, add: () => ensureSkySparkle(m) },
      { id: 'fx:distorted-pixels', wanted: !!fx.distortedPixels, add: () => ensureDistortedPixels(m) },
      { id: 'fx:d25-city', wanted: !!(fx as { day25?: unknown }).day25, add: () => ensureDay25(m, place.id) },
    ], pj); };
    run();
    // a style reload resets the projection to the style's: the step's comes back
    const onLoad = () => window.setTimeout(() => { first = true; run(); }, 0);
    m.on('style.load', onLoad); m.on('idle', run);
    return () => { m.off('style.load', onLoad); m.off('idle', run); };
  }, [fxStep, mapInst, place.id]);
  // The real sky as an image from above (map/sky-image-layer.ts)
  useEffect(() => {
    const sk = (fxStep?.fx as { skyImage?: SkyImageLook } | undefined)?.skyImage ?? null;
    setSkyImageLook(sk ? { ...sk, file: sk.file.replace('{lang}', lang) } : null);   // the chart's names and date in the clip's language
    if (mapInst) ensureSkyImage(mapInst);
  }, [fxStep, mapInst, lang]);
  return { veduta, setExportStep, setStepsDriven, mapOpacity, fx };
}
