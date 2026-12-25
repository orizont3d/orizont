import { dataUrl } from '@orizont3d/data/data';
import { preloadConvergenceField } from './clip-overlay/convergence-field';
import { preloadClujSlide } from './clip-overlay/cluj-slide';
import { preloadLocal } from './clip-overlay/projection-explorer-draw';
import { preloadRelief } from './clip-overlay/relief-gl';
import type { Story } from '../core/stories';
import { exporting } from '../core/anim-clock';
import { preloadCountry, preloadLegendIcons, preloadMiniMaps, preloadPhotos, preloadTourLabels, preloadZoneMap } from './clip-minimap';
import { preloadProfiles } from './clip-profile';

export type ClipPic = ImageBitmap | HTMLVideoElement;
export const isFilm = (src: string) => /\.(mp4|webm)$/i.test(src);

function loadFilm(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    v.onloadeddata = () => { v.width = v.videoWidth; v.height = v.videoHeight; resolve(v); };
    v.onerror = () => reject(new Error(`film ${url}`));
    v.src = url;
  });
}

/** The film's frame for `u` seconds into its step. In Play the film plays at its own pace and is only corrected when
 *  it drifts more than 0.3 s (a seek on every frame stalled it); the export seeks every frame and waits for it
 *  (settleFilms) before the frame is taken. */
export function filmAt(v: HTMLVideoElement, u: number): void {
  const t = Math.min(Math.max(0, u), Math.max(0, (v.duration || 0) - 0.05));
  if (exporting()) { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - t) > 1 / 120) v.currentTime = t; return; }
  if (u < 0 || t >= (v.duration || 0) - 0.06) { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - t) > 0.3) v.currentTime = t; return; }
  if (Math.abs(v.currentTime - t) > 0.3) v.currentTime = t;
  if (v.paused) void v.play().catch(() => {});
}

/** The export: the step's film at its frame for clip time `t`, seeked and decoded before the frame is drawn. */
export async function settleFilms(images: Map<string, ClipPic> | undefined, clip?: Story, t?: number): Promise<void> {
  if (clip && t !== undefined && images) {
    let start = 0;
    for (const st of clip.steps) {
      if (t < start + st.duration) { const v = st.image?.src ? images.get(st.image.src) : undefined; if (v instanceof HTMLVideoElement) filmAt(v, t - start); break; }
      start += st.duration;
    }
  }
  for (const v of images?.values() ?? []) {
    if (!(v instanceof HTMLVideoElement) || !v.seeking) continue;
    await new Promise<void>((ok) => { const done = () => { v.removeEventListener('seeked', done); ok(); }; v.addEventListener('seeked', done); setTimeout(done, 2000); });
  }
}

export async function clipImages(clip: Story): Promise<Map<string, ClipPic> | null> {
  // The small orientation maps' geometry, loaded with the pictures (ui/clip-minimap.ts).
  await preloadMiniMaps(clip);
  await preloadZoneMap(clip);
  await preloadCountry(clip);
  await preloadTourLabels(clip);
  await preloadPhotos(clip);
  await preloadLegendIcons(clip);
  await preloadProfiles(clip);
  // The convergence field's points and the city's outline for the slide, read before the first frame.
  for (const st of clip.steps) { const x = st.fx as { convergenceField?: { src?: string }; clujSlide?: { src?: string } } | undefined; await preloadConvergenceField(x?.convergenceField?.src); await preloadClujSlide(x?.clujSlide?.src); await preloadClujSlide((st.fx as { areaSquares?: { outline?: string } } | undefined)?.areaSquares?.outline); const ex = (st.fx as { projectionExplorer?: { mode?: string; local?: string } } | undefined)?.projectionExplorer; if (ex?.mode === 'city') await preloadLocal(ex.local); }
  // The world's shaded relief for the projection morph's mesh, decoded before the first frame (the export never draws
  // a frame without it).
  for (const st of clip.steps) { const x = st.fx as { projectionMorph?: { relief?: { src?: string } }; projectionExplorer?: { look?: { relief?: { src?: string } } } } | undefined; await preloadRelief(x?.projectionMorph?.relief?.src); await preloadRelief(x?.projectionExplorer?.look?.relief?.src); }
  // The tourist map's faces on the canvas before any frame (no frame in a fallback font).
  await (await import('../map/turistic/glyphs')).loadTuristicFaces();
  await (await import('../map/harta1918/glyphs')).loadHarta1918Faces();
  await (await import('../map/harta1918/glyphs')).loadHarta1918Faces();
  // The photo cards' pictures too (step.photoCard.src), decoded before the first frame like the steps' own pictures
  const srcs = [...new Set(clip.steps.flatMap((st) => [st.image?.src, st.photoCard?.storyOnly ? undefined : st.photoCard?.src]).filter((s): s is string => !!s))];
  if (!srcs.length) return null;
  const out = new Map<string, ClipPic>();
  for (const src of srcs) {
    try {
      if (isFilm(src)) { out.set(src, await loadFilm(dataUrl(src))); continue; }
      const r = await fetch(dataUrl(src)); if (r.ok) out.set(src, await createImageBitmap(await r.blob()));
    } catch { /* the step shows the map alone */ }
  }
  return out;
}
