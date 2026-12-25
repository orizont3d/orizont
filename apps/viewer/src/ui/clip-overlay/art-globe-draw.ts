// It is drawn into the clip's own 2D frame, under the cards and the text and over the map, so Play and the export
// composite it the same way (the export has no layer of its own for a second WebGL scene: the frame's 2D context is
// the one place both paths share). The scene's camera is read from the map's projection on every frame, so its globe
// stands exactly on the map's and the cross-fade has nothing to jump. Without the scene (no WebGL, a file that did
// not load, the map's projection missing) nothing is drawn and the map's own globe with the same pulses
// (fx.quakePulses) is what the frame shows.
import { artCamera, artGlobeAt, artGlobeEnd, farAngle, rimAt, setArtGlobeShown, rippleAt, rippleRing, type ArtGlobeLook, type EdgeView } from '../../core/art-globe';
import { places, resolveTheme } from '../../core/config';
import { dataUrl } from '@orizont3d/data/data';
import { hazardEventPath, type HazardEventFile } from '../../core/hazard-fx-clock';
import type { Story } from '../../core/stories';
import { cameraAt } from '../../core/video-timeline';
import { QUAKE_HISTORY, QUAKE_PULSES, globalEvents, setHistoryWindow, setTodayClock, todayColor, pulseEvents, pulseSchedule, type QuakePulsesLook } from '../../core/quake-pulses';
import type { ArtGlobeScene } from '../../three/art-globe-scene';
import type { Ctx } from './step-at-time';
import { setSafeBottom } from '../../core/series-cards';
import { privateModule } from '../../core/private-slots';

type Clip = { place: string; theme: string; steps: { duration: number; fx?: unknown; theme?: string }[] };

let scene: ArtGlobeScene | null = null;
let sceneKey = '';
let origin: [number, number] | null = null;
let pending: Promise<void> | null = null;

const DEG = Math.PI / 180;
/** The near point that measures the globe's radius: a fifth of a degree toward the equator. */
const DELTA = 0.2 * DEG;

/** True when a step of the clip asks for the Art globe. */
export const wantsArtGlobe = (clip: Pick<Clip, 'steps'>) => clip.steps.some((st) => !!(st.fx as { artGlobe?: { enabled?: boolean } } | undefined)?.artGlobe?.enabled);

export function prepareArtGlobe(clip: Clip, timeoutMs = 20000): Promise<void> {
  if (!wantsArtGlobe(clip) || typeof document === 'undefined') return Promise.resolve();
  const step = clip.steps.find((st) => (st.fx as { artGlobe?: { enabled?: boolean } } | undefined)?.artGlobe?.enabled)!;
  const pulses = { ...QUAKE_PULSES, ...((step.fx as { quakePulses?: Partial<QuakePulsesLook> }).quakePulses ?? {}) };
  const key = `${clip.place}|${step.theme ?? clip.theme}|${JSON.stringify(pulses)}|${JSON.stringify((step.fx as { hazardMarks?: unknown }).hazardMarks ?? null)}`;
  if (scene && sceneKey === key) return Promise.resolve();
  if (pending && sceneKey === key) return pending;
  sceneKey = key;
  const work = (async () => {
    const place = places[clip.place], path = place ? hazardEventPath(place) : null;
    if (!path) return;
    const base = import.meta.env.BASE_URL;
    const [{ ArtGlobeScene, loadArtGlobeAssets }, hazard, file] = await Promise.all([
      import('../../three/art-globe-scene'), privateModule('hazardFx'),
      fetch(dataUrl(path)).then((r) => (r.ok ? (r.json() as Promise<HazardEventFile>) : null)).catch(() => null),
    ]);
    if (!hazard) return;
    const { pulseSparks, clusterSparks } = hazard;
    const { events, last } = pulseEvents(globalEvents(file?.series, pulses), file?.origin, pulses);
    if (!events.length) return;
    const assets = await loadArtGlobeAssets(base);
    if (sceneKey !== key) return;
    const s = pulseSchedule(events, last, pulses);
    const theme = resolveTheme(step.theme ?? clip.theme);
    const { sparks, sl } = pulseSparks(events, s, pulses, theme);
    // last night's event on the opening globe too, as on every map after it: the same cluster of sparks, so the
    // epicenter reads the same from the first frame to the last (the waves round it are drawn by the clip's frame)
    if (pulses.flames && file?.origin && (step.fx as { hazardMarks?: { enabled?: boolean; today?: boolean } }).hazardMarks?.today) {
      const o = file.origin, hex = /^#([0-9a-f]{6})$/i.exec(todayColor(theme))?.[1] ?? 'ff0000', red = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
      sparks.push(...clusterSparks(o.lon, o.lat, o.mag, 0, red));
    }
    scene?.dispose();
    // on the Art globe the sparks are additive, as the original's, whatever the theme
    scene = new ArtGlobeScene(assets, sparks, { ...sl, additive: true });
    origin = file?.origin ? [file.origin.lon, file.origin.lat] : null;
  })().catch((e) => { console.warn('the Art globe could not be prepared; the clip plays on the map\'s globe', e); });
  let timer = 0;
  pending = Promise.race([work, new Promise<void>((resolve) => { timer = window.setTimeout(resolve, timeoutMs); })]).finally(() => { window.clearTimeout(timer); pending = null; });
  return pending;
}

/** The region step's time animation has the step from the second the hand-over's fade BEGINS to this share of the
 *  step before its end. */
export const HISTORY_REST = 0.04;

/** Seconds between the camera's landing and the sweep's first event. */
export const LANDED_GAP = 0.2;
// (the landing itself: core/landing.ts, shared with the short lines)
export { landedAt } from '../../core/landing';
import { landedAt } from '../../core/landing';

/** The length of the hand-over's fade of a clip (the look of its first Art globe step). */
const artGlobeFade = (clip: Clip) => artGlobeAt(clip, 0)?.look.fade ?? 0.5;

/** What else the clip's close clears (the overlay's placed-once labels; set by hazard-fx-draw, which imports nothing from here). */
let placementsOff: (() => void) | null = null;
export function onClipClosed(fn: () => void) { placementsOff = fn; }

/** The scene given back (the clip closed). */
export function dropArtGlobe() { scene?.dispose(); scene = null; sceneKey = ''; origin = null; setHistoryWindow(null); setTodayClock(null); setArtGlobeShown(0); setSafeBottom(undefined); placementsOff?.(); }

export interface ArtGlobeDraw {
  clip: Clip; time: number;
  /** Reduced motion: the scene on its own steps, a cut after them. */
  still: boolean;
  /** The clip's camera (lng, lat, zoom, bearing, pitch) and the map's projection to shares of the frame. */
  cam: readonly number[];
  project?: (p: [number, number]) => [number, number] | null;
  /** The ripple's color (the theme's ink). */
  ink: string;
  /** The map's size in its own (CSS) pixels (none: the frame's), for the hand-over at the frame's edge. */
  mapSize?: [number, number];
}

/** The camera's path and the map's size the hand-over is computed from (core/art-globe.ts edgeFadeStart): the clip's
 *  own camera function, so Play and the export start the fade at the same second. */
export const edgeViewOf = (clip: Clip, w: number, h: number, mapSize?: [number, number]): EdgeView => ({ camAt: (t) => cameraAt(clip as unknown as Story, t), w: mapSize?.[0] || w, h: mapSize?.[1] || h });

/** The Art globe of this frame and, as it hands over to the map, the ripple at the place's event. Returns the
 *  opacity it drew the scene with (0: nothing drawn). */
export function drawArtGlobe(g: Ctx, w: number, h: number, f: ArtGlobeDraw): number {
  const view = f.still ? undefined : edgeViewOf(f.clip, w, h, f.mapSize);
  const st = artGlobeAt(f.clip, f.time, f.still, view);
  // the step after the globe's: its time animation (fx.quakeHistory) starts only once the map has stopped moving:
  // the sweep begins LANDED_GAP seconds after the camera's own landing on that step (read from the clip's camera,
  // whatever the pacing made of the flight), its card coming in over the look's `lead` before that, never before the
  // hand-over's fade; it has the step to a little before its end (core/quake-pulses.ts historyFit)
  const gone = scene ? artGlobeEnd(f.clip, f.still, view) : null;
  let win: { from: number; until: number } | null = null;
  if (gone !== null) {
    let start = 0;
    for (const s of f.clip.steps) {
      if (gone < start + s.duration - 1e-6 || s === f.clip.steps[f.clip.steps.length - 1]) {
        const own = (s.fx as { quakeHistory?: { enabled?: boolean; lead?: number } } | undefined)?.quakeHistory;
        if (own?.enabled) { const fadeAt = Math.max(0, gone - (st?.look.fade ?? artGlobeFade(f.clip)) - start); win = { from: Math.max(fadeAt, landedAt(f.clip, start, s.duration) + LANDED_GAP - (own.lead ?? QUAKE_HISTORY.lead)), until: s.duration * (1 - HISTORY_REST) }; }
        break;
      }
      start += s.duration;
    }
  }
  setHistoryWindow(win);
  let drawn = 0;
  if (st && scene && f.project) drawn = drawScene(g, w, h, f, st.look, st.alpha, f.still ? null : st.clock) ? st.alpha : 0;
  const rp = rippleAt(f.clip, f.time, f.still, view), ring = rp ? rippleRing(rp.share) : null, at = ring && origin && f.project ? f.project(origin) : null;
  if (rp && ring && at) {
    const px = Math.min(w, h) / 1080, R = rp.look.rippleSize * px;
    g.save();
    g.strokeStyle = f.ink; g.globalAlpha = 0.9;
    g.lineWidth = Math.max(0.5, (ring.outer - ring.inner) * R);
    g.beginPath(); g.arc(at[0] * w, at[1] * h, ((ring.inner + ring.outer) / 2) * R, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  setArtGlobeShown(drawn);
  return drawn;
}

function drawScene(g: Ctx, w: number, h: number, f: ArtGlobeDraw, look: ArtGlobeLook, alpha: number, time: number | null): boolean {
  const lng = f.cam[0], lat = f.cam[1], project = f.project!;
  // toward the equator, so neither point passes a pole
  const dir = lat >= 0 ? -1 : 1;
  const c0 = project([lng, lat]), c1 = project([lng, lat + dir * (DELTA / DEG)]);
  if (!c0 || !c1) return false;
  const dx = (c1[0] - c0[0]) * w, dy = (c1[1] - c0[1]) * h, near = Math.hypot(dx, dy);
  if (!(near > 0)) return false;
  const eps = farAngle(near / DELTA, h), c2 = project([lng, lat + dir * (eps / DEG)]);
  const far = c2 ? Math.hypot((c2[0] - c0[0]) * w, (c2[1] - c0[1]) * h) : null;
  const cam = artCamera(near, DELTA, far, eps, h);
  if (!cam || !Number.isFinite(cam.distance) || cam.distance <= 1.0005) return false;
  // where north points on the frame (the map's bearing), as a roll of the scene's camera
  const roll = Math.atan2(dir * dx, -dir * dy);
  let canvas: HTMLCanvasElement;
  try { canvas = scene!.render({ w, h, lng, lat, distance: cam.distance, fovDeg: cam.fovDeg, roll: Math.abs(roll) < 1e-4 ? 0 : roll, time, through: look.through, land: look.land, bg: look.bg, glow: look.edge ? rimAt(f.cam, f.mapSize?.[0] || w, f.mapSize?.[1] || h) : 1 }); } catch (e) { console.warn('the Art globe frame failed', e); return false; }
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = look.bg; g.fillRect(0, 0, w, h);
  // the globe's center where the map's view has its own
  g.drawImage(canvas, c0[0] * w - w / 2, c0[1] * h - h / 2, w, h);
  g.restore();
  return true;
}
