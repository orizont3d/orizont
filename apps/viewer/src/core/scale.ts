import { MAP_FOV } from './camera-presets';
import { GLOBE_BELOW_ZOOM } from './north-arrow';

// The map's scale for a cartouche (M7): a round distance near a target length on screen, at the view's centre (Web
// Mercator stretches it away from there, hence "at centre, approx."). Shared by the app's cartouche and the report.

/** Up to this tilt a scale bar holds over the frame; beyond it the scale changes from the bottom of the frame to the
 *  top, and a bar would lie (the course audit, G3): the bar is not drawn. */
export const SCALE_MAX_PITCH = 15;
export const scaleHolds = (pitch: number) => pitch <= SCALE_MAX_PITCH;

/** Cartography study 5.4: a clip frame carries its scale bar whenever the scale holds across it (pitch <= SCALE_MAX_PITCH)
 *  and the map is not the globe; a step may opt out with `fx.scaleBar: false`. */
export function clipScaleBarShown(fx: unknown, cam: readonly number[] | undefined, projection?: string): boolean {
  if (!cam || cam.length < 3 || projection === 'globe' || cam[2] < GLOBE_BELOW_ZOOM) return false;
  if ((fx as { scaleBar?: boolean } | undefined)?.scaleBar === false) return false;
  return scaleHolds(cam[4] ?? 0);
}

/** Cartography study 5.5: the live scale bar stays on a tilted view, but says it holds at the centre only. */
export const scaleCentreNote = (pitch: number, lang: 'en' | 'ro'): string => (scaleHolds(pitch) ? '' : lang === 'ro' ? 'la centru' : 'at center');

/** A terrain drawn higher than it is says so beside the scale bar ("relief ×1.5"), as a printed map states its
 *  vertical exaggeration; nothing at 1 (or within 5 % of it) or without terrain. */
export function reliefNote(exaggeration: number | null | undefined, lang: 'en' | 'ro'): string {
  if (!exaggeration || !Number.isFinite(exaggeration) || Math.abs(exaggeration - 1) < 0.05) return '';
  const x = exaggeration.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: 1 });
  return `relief ×${x}`;
}

const NICE = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];

/** Metres per CSS pixel at the centre of a MapLibre view (512 px tiles). */
export function metresPerPixel(lat: number, zoom: number): number {
  return (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
}

/** The round distance whose bar is nearest `targetPx` long, its length in px and its label. */
export function scaleBar(lat: number, zoom: number, targetPx = 90): { metres: number; px: number; label: string } {
  const mpp = metresPerPixel(lat, zoom);
  const metres = NICE.reduce((a, b) => (Math.abs(b - targetPx * mpp) < Math.abs(a - targetPx * mpp) ? b : a));
  return { metres, px: metres / mpp, label: metres >= 1000 ? `${metres / 1000} km` : `${metres} m` };
}

// The map's numeric scale "1:N" at the frame's centre, for a counter over the whole descent. N = ground metres per CSS
// pixel / the reference pixel (CSS 96 dpi, 0.2646 mm); a played clip has no single physical scale (it depends on the
// screen), so N is said for that reference pixel (the day's sheet) and written with two significant digits. On a
// tilted view it holds across the frame's centre (MapLibre keeps the zoom's scale there).

/** The reference pixel in metres (CSS 96 dpi: 25.4 mm / 96). */
export const REFERENCE_PX_M = 0.0254 / 96;

/** N of "1:N" at the centre of a view at `zoom` over `lat`. */
export const scaleRatio = (lat: number, zoom: number): number => metresPerPixel(lat, zoom) / REFERENCE_PX_M;

/** N rounded to two significant digits (1:344,519 -> 1:340,000; 1:48 -> 1:48), never below 1. */
export function roundRatio(n: number): number {
  if (!Number.isFinite(n) || n <= 1) return 1;
  const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / p) * p;
}

/** "1:340,000 at the frame's centre" / "1:340.000 în centrul cadrului"; `bare` drops the words. */
export function scaleRatioText(lat: number, zoom: number, lang: 'en' | 'ro', bare = false): string {
  const n = roundRatio(scaleRatio(lat, zoom));
  const digits = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'ro' ? '.' : ',');
  return bare ? `1:${digits}` : lang === 'ro' ? `1:${digits} în centrul cadrului` : `1:${digits} at the frame's centre`;
}

/** The step's counter (fx.scaleCounter): its text for the clip's camera [lng, lat, zoom, bearing, pitch], or '' when off. */
export const SCALE_COUNTER = { enabled: false, bare: false, tiles: false, object: false, rail: false, dataEnds: 0 };

export interface RailMark { z: number; label: string; major: boolean; /** drawn one line under another label at its zoom */ below?: boolean }
// The named levels are the steps'
// own "NN/NN · ..." notes (railNotes), so only the two ends of the planet's side are named here.
const RAIL_LEVELS: [number, string, string][] = [[2, 'Earth', 'Pământul'], [6, 'country', 'țara']];
/** A level note on the rail: "01/05 · boundaries and roads · mapped" at the zoom its step ends on. */
export const LEVEL_NOTE = /^\d{2}\/\d{2} · /;
interface NoteStep { cam: readonly number[]; path?: readonly (readonly number[])[]; fx?: unknown }
/** The level notes of the clip's steps up to step `now` at zoom `z`: a step's note joins the rail once the camera has
 *  reached its zoom (its last view's) in that step, and stays for every step after. */
export function railNotes(steps: readonly NoteStep[], now: number, z: number, note: (fx: unknown) => string): RailMark[] {
  const out: RailMark[] = [];
  steps.forEach((st, i) => {
    const text = note(st.fx);
    if (!text || !LEVEL_NOTE.test(text) || i > now) return;
    const zEnd = (st.path?.length ? st.path[st.path.length - 1] : st.cam)[2];
    if (i < now || z >= zEnd - 0.05) out.push({ z: zEnd, label: text, major: true });
  });
  return out;
}
/** The rail's top zoom (1:1 at `lat`) and its named marks. */
export function railMarks(lat: number, lang: 'en' | 'ro', dataEnds = 0): { top: number; marks: RailMark[] } {
  const top = zoomForRatio(lat, 1);
  const marks: RailMark[] = RAIL_LEVELS.map(([z, en, ro]) => ({ z, label: lang === 'ro' ? ro : en, major: true }));
  if (dataEnds > 1) marks.push({ z: zoomForRatio(lat, dataEnds), label: lang === 'ro' ? `datele hărții se opresc (1:${dataEnds})` : `the map's data ends (1:${dataEnds})`, major: true });
  marks.push({ z: top, label: '1:1', major: true });
  return { top, marks };
}
// The scale bar of Google Maps, ArcGIS
// and QGIS, its round length from 1 cm (1:1) to 5,000 km (the globe), measured at the frame's centre; on a tilted view
// it holds there only (the counter says the same), so it says so.
const NICE_FINE = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000, 2000000, 5000000];
export function scaleBarAt(lat: number, zoom: number, targetPx: number, lang: 'en' | 'ro', pitch = 0): { px: number; label: string } {
  const mpp = metresPerPixel(lat, zoom), want = targetPx * mpp;
  const m = NICE_FINE.reduce((a, b) => (Math.abs(Math.log(b / want)) < Math.abs(Math.log(a / want)) ? b : a));
  const num = (x: number) => String(x).replace('.', lang === 'ro' ? ',' : '.');
  const len = m >= 1000 ? `${num(m / 1000)} km` : m >= 1 ? `${num(m)} m` : `${num(Math.round(m * 100))} cm`;
  return { px: m / mpp, label: pitch > SCALE_MAX_PITCH ? (lang === 'ro' ? `${len} în centrul cadrului` : `${len} at the frame's centre`) : len };
}

// The walk scale that stands with the meter bar on a walking map. `kmh` is the walking model's pace, read from the
// manifest by the caller (never typed): the bar's marks are the ground a walker covers in 5, 10 and 15 minutes at that
// pace, on a flat view (no slopes, as the model). null when the pace is unknown or the view is tilted (the scale would
// vary across the frame).
export const WALK_MINUTES = [5, 10, 15] as const;
export function walkScaleAt(lat: number, zoom: number, kmh: number | null | undefined, pitch = 0): { px: number[]; labels: string[] } | null {
  if (typeof kmh !== 'number' || !(kmh > 0) || pitch >= 1) return null;
  const mpp = metresPerPixel(lat, zoom);
  return { px: WALK_MINUTES.map((m) => ((kmh * 1000) / 60) * m / mpp), labels: WALK_MINUTES.map((m, i) => (i === WALK_MINUTES.length - 1 ? `${m} min` : String(m))) };
}
/** The pace a step's walk scale asks for: `fx.walkScale` names its manifest key ("food-access.walk_kmh"). */
export function walkPaceOf(fx: unknown, manifest: unknown): number | null {
  const key = (fx as { walkScale?: string } | undefined)?.walkScale;
  if (typeof key !== 'string') return null;
  const [layer, stat] = key.split('.');
  const v = (manifest as Record<string, { stats?: Record<string, unknown> }> | null | undefined)?.[layer]?.stats?.[stat];
  return typeof v === 'number' && v > 0 ? v : null;
}

/** The rail for the step's look and camera, or null when off. */
export function railOf(fx: unknown, cam: readonly number[] | undefined, lang: 'en' | 'ro', notes: RailMark[] = []): { top: number; marks: RailMark[]; z: number } | null {
  const look = (fx as { scaleCounter?: Partial<typeof SCALE_COUNTER> } | undefined)?.scaleCounter;
  if (!look?.enabled || !look.rail || !cam || cam.length < 3) return null;
  const r = railMarks(cam[1], lang, look.dataEnds ?? 0);
  // a named level a step's note sits on (05/05 at 1:130 on "the map's data ends") keeps its tick, its label one line
  // under the note's (`below`); the Earth and the country give way
  const marks = r.marks.flatMap((m) => (notes.some((n) => Math.abs(n.z - m.z) < 0.6) ? (m.label === '1:1' || m.label.startsWith('1:') || /1:\d/.test(m.label) ? [{ ...m, below: true }] : []) : [m]));
  return { top: r.top, marks: [...marks, ...notes], z: Math.max(0, Math.min(r.top, cam[2])) };
}

// The basemap's tiles
// in the frame, from the camera: generalised under zoom 12 (OpenFreeMap's OpenMapTiles); from 12 our own buildings and
// streets tiles (data/<place>/buildings.pmtiles, streets.pmtiles, zoom 12 to 16), deeper the zoom-16 tiles overzoomed; `object`: a third line, the objects a step draws on top, which are not the
// basemap's.
export const TILES_MAXZOOM = 16, GENERALISED_BELOW = 12;
export function tilesText(zoom: number, lang: 'en' | 'ro'): string {
  const n = Math.max(0, Math.min(TILES_MAXZOOM, Math.floor(zoom)));
  // Finer from 12, the full detail from 14
  const level = n < GENERALISED_BELOW ? (lang === 'ro' ? 'generalizate' : 'generalised') : n < 14 ? (lang === 'ro' ? 'mai fine' : 'finer') : lang === 'ro' ? 'detaliu complet' : 'full detail';
  return lang === 'ro' ? `tile-uri: zoom ${n} · ${level}` : `tiles: zoom ${n} · ${level}`;
}
export const objectsText = (lang: 'en' | 'ro') => (lang === 'ro' ? 'obiecte: puncte OpenStreetMap + detalii din teren (pozele mele)' : 'objects: OpenStreetMap points + field details (my photos)');
export function objectsLineOf(fx: unknown, lang: 'en' | 'ro'): string {
  const look = (fx as { scaleCounter?: Partial<typeof SCALE_COUNTER> } | undefined)?.scaleCounter;
  return look?.enabled && look.object ? objectsText(lang) : '';
}
export function tilesLineOf(fx: unknown, cam: readonly number[] | undefined, lang: 'en' | 'ro'): string {
  const look = (fx as { scaleCounter?: Partial<typeof SCALE_COUNTER> } | undefined)?.scaleCounter;
  if (!look?.enabled || !look.tiles || !cam || cam.length < 3) return '';
  return tilesText(cam[2], lang);
}
export function scaleCounterOf(fx: unknown, cam: readonly number[] | undefined, lang: 'en' | 'ro'): string {
  const look = (fx as { scaleCounter?: Partial<typeof SCALE_COUNTER> } | undefined)?.scaleCounter;
  if (!look?.enabled || !cam || cam.length < 3) return '';
  return scaleRatioText(cam[1], cam[2], lang, !!look.bare);
}

// The scale past MapLibre's last zoom. The map's camera stands
// (frame height / 2) / tan(fov / 2) CSS pixels from the view's centre, so a zoom is a distance and a distance is a
// scale: the same formula as above read the other way, for the close-up scene that takes over where the map stops
// (core/closeup.ts). The zoom stays the clip's one camera number; past ~24 no map draws it, the counter still reads it.


/** The camera's distance in metres from the view's centre, at `zoom` over `lat`, in a frame `frameH` CSS px tall. */
export const cameraDistance = (lat: number, zoom: number, frameH = 1080, fov = MAP_FOV): number => (metresPerPixel(lat, zoom) * frameH) / 2 / Math.tan(fov / 2);

/** N of "1:N" at the centre of a frame `frameH` CSS px tall whose camera stands `distance` metres from it. */
export const ratioAtDistance = (distance: number, frameH = 1080, fov = MAP_FOV): number => (distance * 2 * Math.tan(fov / 2)) / frameH / REFERENCE_PX_M;

/** The zoom (past the map's own, when it must) whose scale at `lat` is 1:n. */
export const zoomForRatio = (lat: number, n: number): number => Math.log2((40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * n * REFERENCE_PX_M));

/** The frame's width on the ground in metres at the centre's scale (a 1920 px frame at 1:1 is 0.508 m). */
export const frameWidthMetres = (lat: number, zoom: number, frameW = 1920): number => metresPerPixel(lat, zoom) * frameW;
