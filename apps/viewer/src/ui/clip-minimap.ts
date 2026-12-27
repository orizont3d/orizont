// The corner opposite the GoPro film (the film bottom right, the map bottom left, above the line); in 9:16 the map
// stands over the film. Its geometry is loaded with the clip's pictures (ui/clip-images.ts), so Play and the export
// draw the same.
import { dataUrl } from '@orizont3d/data/data';
import type { Story } from '../core/stories';
import { carAlong, type Follow } from '../core/follow';
import { safeInsets, type Format } from '../core/series-cards';
import { insetBox, IMAGE_INSET, type ImageInset } from '../core/image-step';
import { shortRoom } from './clip-short';
import type { MiniMap } from '../core/story-card-types';
import { text } from '../i18n';
export type { MiniMap };

type LL = [number, number];
const cache = new Map<string, { ride: LL[]; trails: LL[][] }>();

const linesOf = (fc: { features?: { properties?: Record<string, unknown>; geometry?: { type: string; coordinates: unknown } }[] }, area?: string): LL[][] =>
  (fc.features ?? []).filter((f) => !area || f.properties?.area === area).flatMap((f) => {
    const g = f.geometry; if (!g) return [];
    return g.type === 'LineString' ? [g.coordinates as LL[]] : g.type === 'MultiLineString' ? (g.coordinates as LL[][]) : [];
  });

export async function preloadMiniMaps(clip: Story): Promise<void> {
  for (const st of clip.steps) {
    const mm = (st as { miniMap?: MiniMap }).miniMap;
    if (!mm || cache.has(mm.ride)) continue;
    try {
      const ride = linesOf(await (await fetch(dataUrl(mm.ride))).json()).flat();
      const trails = mm.trails ? linesOf(await (await fetch(dataUrl(mm.trails))).json(), mm.trailsArea) : [];
      cache.set(mm.ride, { ride, trails });
    } catch { /* the step shows no small map */ }
  }
}

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

/** The small map's box: bottom left above the line (16:9, 4:5), or over the film's inset (9:16). */
export function miniMapBox(w: number, h: number, format: Format, aspect: number, inset?: ImageInset, filmAspect = 4 / 3) {
  const s = safeInsets(format);
  if (format === '9x16') {
    const film = insetBox(filmAspect * 1000, 1000, w, h, inset);
    const bw = film.w, bh = bw / aspect;
    return { x: film.x, y: film.y - bh - IMAGE_INSET.margin * w * 0.6, w: bw, h: bh };
  }
  const bw = w * (format === '16x9' ? 0.2 : 0.34), bh = bw / aspect;
  return { x: s.left * w, y: shortRoom(w, h, format).bottom - bh, w: bw, h: bh };
}

export function drawMiniMap(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, mm: MiniMap, follow: Follow | undefined, u: number, alpha: number, inset?: ImageInset) {
  const data = cache.get(mm.ride);
  if (!data || alpha <= 0.002) return;
  const [x0, y0, x1, y1] = mm.bbox, lat0 = (y0 + y1) / 2, kx = mLng(lat0), widthM = (x1 - x0) * kx, heightM = (y1 - y0) * M_LAT;
  const box = miniMapBox(w, h, format, widthM / heightM, inset), u1 = Math.min(w, h) / 1080;
  const px = (p: LL): LL => [box.x + ((p[0] - x0) / (x1 - x0)) * box.w, box.y + ((y1 - p[1]) / (y1 - y0)) * box.h];
  const path = (pts: LL[]) => { g.beginPath(); pts.forEach((p, i) => { const [x, y] = px(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); };
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = 'rgba(223,230,236,0.92)'; g.strokeStyle = '#5b6670'; g.lineWidth = Math.max(1, u1);
  g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 8 * u1); g.fill(); g.stroke();
  g.save(); g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 8 * u1); g.clip();
  // The trails, faded red and dotted, as on the 3D map.
  g.strokeStyle = 'rgba(215,38,30,0.45)'; g.lineWidth = Math.max(1, 1.4 * u1); g.setLineDash([3 * u1, 2.5 * u1]);
  for (const l of data.trails) { path(l); g.stroke(); }
  g.setLineDash([]);
  // The ride: all of it faint, the part ridden so far white with a gray outline (a road, never the trails' red).
  const car = follow ? carAlong(follow.line, Math.max(0, u) * (follow.speed ?? 8), follow.lane ?? 0) : null;
  let cut = data.ride.length - 1;
  if (car) { let best = Infinity; data.ride.forEach((p, i) => { const d = ((p[0] - car.lng) * kx) ** 2 + ((p[1] - car.lat) * M_LAT) ** 2; if (d < best) { best = d; cut = i; } }); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  path(data.ride); g.strokeStyle = 'rgba(91,102,112,0.35)'; g.lineWidth = 2 * u1; g.stroke();
  const done = [...data.ride.slice(0, cut + 1), ...(car ? [[car.lng, car.lat] as LL] : [])];
  path(done); g.strokeStyle = '#5b6670'; g.lineWidth = 5 * u1; g.stroke();
  path(done); g.strokeStyle = '#f4f6f8'; g.lineWidth = 2.6 * u1; g.stroke();
  if (car) {
    const [cx, cy] = px([car.lng, car.lat]), a = ((car.bearing - 90) * Math.PI) / 180, r = 16 * u1;
    g.fillStyle = 'rgba(19,32,42,0.28)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a - 0.45, a + 0.45); g.closePath(); g.fill();
    g.fillStyle = '#13202a'; g.strokeStyle = '#ffffff'; g.lineWidth = 2 * u1; g.beginPath(); g.arc(cx, cy, 4.5 * u1, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  g.restore();
  // The scale (a round 1 / 2 / 5 km near a quarter of the box) and the north arrow.
  const target = widthM / 4, step = [500, 1000, 2000, 5000].reduce((b, v) => (Math.abs(v - target) < Math.abs(b - target) ? v : b)), sw = (step / widthM) * box.w;
  const fs = Math.max(11, Math.round(13 * u1)), bx = box.x + 8 * u1, by = box.y + box.h - 8 * u1;
  g.fillStyle = '#13202a'; g.strokeStyle = '#13202a'; g.lineWidth = Math.max(1, 1.5 * u1);
  g.beginPath(); g.moveTo(bx, by - 5 * u1); g.lineTo(bx, by); g.lineTo(bx + sw, by); g.lineTo(bx + sw, by - 5 * u1); g.stroke();
  g.font = `${fs}px "Noto Sans", sans-serif`; g.textBaseline = 'bottom'; g.fillText(step >= 1000 ? `${step / 1000} km` : `${step} m`, bx + sw + 5 * u1, by + 2 * u1);
  const nx = box.x + box.w - 14 * u1, ny = box.y + 10 * u1;
  g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx - 6 * u1, ny + 14 * u1); g.lineTo(nx + 6 * u1, ny + 14 * u1); g.closePath(); g.fill();
  g.textBaseline = 'top'; g.textAlign = 'center'; g.fillText('N', nx, ny + 15 * u1);
  g.restore();
}

// A small tourist map of the region at the top right: the counties' silhouette in warm paper, the big rivers in blue,
// the motorway / trunk / primary roads thin, every marked trail thin in its mark's color, the zones' outlines; the
// zone the camera is on filled in the accent with a thick outline, the camera's frame drawn on it; few labels
// (Cluj-Napoca, Turda, Aiud, the current zone). Hidden on a step with a film. A graphic, not a text zone.
export interface ZoneMap { zones: string; region?: string; lines?: string; trails?: string; protected?: string; admin?: string; city: [number, number]; bbox: [number, number, number, number]; /** landmarks with names (towns, counties). */ marks?: { name: string; at: [number, number]; kind?: 'town' | 'county' }[]; short?: Record<string, string> }
const zoneCache = new Map<string, { id: string; name: string; ring: LL[] }[]>();
const regionCache = new Map<string, LL[][]>();
const linesCache = new Map<string, { kind: string; pts: LL[] }[]>();
const trailsCache = new Map<string, { color: string; pts: LL[]; shape?: string; pilgrim?: boolean }[]>();
const protCache = new Map<string, LL[][]>();
const adminCache = new Map<string, LL[][]>();

export async function preloadZoneMap(clip: Story): Promise<void> {
  const zm = (clip.clip as { zoneMap?: ZoneMap } | undefined)?.zoneMap;
  if (!zm || zoneCache.has(zm.zones)) return;
  try {
    const fc = await (await fetch(dataUrl(zm.zones))).json() as { features: { properties: { id: string; name: string; kind?: string }; geometry: { type: string; coordinates: LL[][] } }[] };
    zoneCache.set(zm.zones, fc.features.filter((f) => f.geometry.type === 'Polygon' && (f.properties.kind ?? 'zone') === 'zone').map((f) => ({ id: f.properties.id, name: f.properties.name, ring: f.geometry.coordinates[0] })));
    if (zm.region) {
      const rg = await (await fetch(dataUrl(zm.region))).json() as { features: { geometry: { type: string; coordinates: unknown } }[] };
      regionCache.set(zm.region, rg.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [(f.geometry.coordinates as LL[][])[0]] : f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as LL[][][]).map((p) => p[0]) : [])));
    }
    if (zm.lines) {
      const lg = await (await fetch(dataUrl(zm.lines))).json() as { features: { properties: { kind: string }; geometry: { coordinates: LL[] } }[] };
      linesCache.set(zm.lines, lg.features.map((f) => ({ kind: f.properties.kind, pts: f.geometry.coordinates })));
    }
    if (zm.trails) {
      const tg = await (await fetch(dataUrl(zm.trails))).json() as { features: { properties: { mark?: string; main?: boolean; mark_shape?: string; name?: string }; geometry: { type: string; coordinates: unknown } }[] };
      // The overview shows the main routes only, in the brick accent.
      trailsCache.set(zm.trails, tg.features.filter((f) => f.properties.main).flatMap((f) => {
        const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates as LL[]] : (f.geometry.coordinates as LL[][]);
        return parts.map((p) => ({ color: f.properties.mark ?? '#6b7682', shape: f.properties.mark_shape, pilgrim: /Via Mariae/.test(f.properties.name ?? ''), pts: p.filter((_, i) => i % 4 === 0 || i === p.length - 1) }));
      }));
    }
    // 16:03: the overview map keeps the big map's conventions: protected areas, county borders
    if (zm.protected) { const pg = await (await fetch(dataUrl(zm.protected))).json() as { features: { geometry: { type: string; coordinates: unknown } }[] }; protCache.set(zm.protected, pg.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [(f.geometry.coordinates as LL[][])[0]] : f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as LL[][][]).map((q) => q[0]) : []))); }
    if (zm.admin) { const ag = await (await fetch(dataUrl(zm.admin))).json() as { features: { properties: { kind: string }; geometry: { coordinates: LL[] } }[] }; adminCache.set(zm.admin, ag.features.filter((f) => f.properties.kind === 'county').map((f) => f.geometry.coordinates)); }
  } catch { /* no overview map */ }
}

const MARK: Record<string, string> = { '#d94b3c': '#e5322d', '#3d7fd9': '#2f7fe0', '#e3b52b': '#f2b705' };

export function drawZoneMap(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, zm: ZoneMap, current: string, alpha: number, accent = '#a8471f', cam?: number[]) {
  const zones = zoneCache.get(zm.zones);
  if (!zones || alpha <= 0.002) return;
  const s = safeInsets(format), u1 = Math.min(w, h) / 1080;
  const [x0, y0, x1, y1] = zm.bbox, kx = mLng((y0 + y1) / 2), widthM = (x1 - x0) * kx, heightM = (y1 - y0) * M_LAT;
  const bw = w * (format === '16x9' ? 0.19 : format === '9x16' ? 0.28 : 0.3), bh = bw * heightM / widthM;
  const box = { x: w * (1 - s.right) - bw, y: s.top * h, w: bw, h: bh };
  const px = (p: LL): LL => [box.x + ((p[0] - x0) / (x1 - x0)) * box.w, box.y + ((y1 - p[1]) / (y1 - y0)) * box.h];
  const path = (pts: LL[], close = false) => { g.beginPath(); pts.forEach((p, i) => { const [x, y] = px(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); if (close) g.closePath(); };
  g.save(); g.globalAlpha = alpha;
  g.shadowColor = 'rgba(74,63,53,0.25)'; g.shadowBlur = 10 * u1;
  g.fillStyle = '#efe8d8'; g.fillRect(box.x, box.y, box.w, box.h); g.shadowColor = 'transparent';
  g.save(); g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip();
  for (const ring of (zm.region ? regionCache.get(zm.region) : undefined) ?? []) { path(ring, true); g.fillStyle = '#f7f2e6'; g.fill(); g.strokeStyle = 'rgba(74,63,53,0.35)'; g.lineWidth = Math.max(0.6, 0.7 * u1); g.setLineDash([4 * u1, 2 * u1]); g.stroke(); g.setLineDash([]); }
  for (const ring of (zm.protected ? protCache.get(zm.protected) : undefined) ?? []) { path(ring, true); g.fillStyle = 'rgba(63,125,58,0.12)'; g.fill(); g.strokeStyle = '#3f7d3a'; g.lineWidth = 0.8 * u1; g.stroke(); }
  for (const l of (zm.admin ? adminCache.get(zm.admin) : undefined) ?? []) { path(l); g.strokeStyle = '#8a8178'; g.lineWidth = 0.8 * u1; g.setLineDash([4 * u1, 1.5 * u1, 1 * u1, 1.5 * u1]); g.stroke(); g.setLineDash([]); }
  const lines = zm.lines ? linesCache.get(zm.lines) ?? [] : [];
  for (const l of lines) if (l.kind === 'river') { path(l.pts); g.strokeStyle = '#a9c3d2'; g.lineWidth = 1.2 * u1; g.stroke(); }
  for (const l of lines) if (l.kind !== 'river') { path(l.pts); g.strokeStyle = l.kind === 'motorway' ? '#9a8c7a' : '#b8ab98'; g.lineWidth = (l.kind === 'motorway' ? 1.3 : 0.9) * u1; g.stroke(); }
  for (const t of (zm.trails ? trailsCache.get(zm.trails) : undefined) ?? []) {
    path(t.pts); g.strokeStyle = '#fbf6ea'; g.globalAlpha = alpha; g.lineWidth = 2.2 * u1; g.setLineDash([]); g.stroke();
    g.strokeStyle = t.pilgrim ? '#9b59b6' : MARK[t.color] ?? t.color; g.lineWidth = (t.shape === 'band' ? 1.2 : 1) * u1;
    g.setLineDash(t.shape === 'triangle' || t.shape === 'dot' ? [3 * u1, 1.5 * u1] : []); g.stroke(); g.setLineDash([]);
  }
  g.globalAlpha = alpha;
  // 15:51: the spotlight in small: the current zone clear, the rest under the cream fog; no outlines.
  const cz = zones.find((z) => z.id === current);
  if (cz) {
    g.beginPath(); g.rect(box.x, box.y, box.w, box.h);
    cz.ring.forEach((p, i) => { const [x, y] = px(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath();
    g.fillStyle = 'rgba(253,251,246,0.6)'; g.fill('evenodd');
  }
  void accent;
  // The camera's frame on the overview: the view's width and height at its zoom, turned by its bearing.
  if (cam && cam.length >= 4) {
    const [lng, lat, zoom, bearing] = cam, dw = (360 * w) / (512 * 2 ** zoom), dh = dw * (h / w);
    const hwM = (dw * mLng(lat)) / 2, hhM = (dh * M_LAT) / 2, b = (bearing * Math.PI) / 180;
    const corner = (ex: number, ny: number): LL => [lng + (ex * Math.cos(b) + ny * Math.sin(b)) / mLng(lat), lat + (-ex * Math.sin(b) + ny * Math.cos(b)) / M_LAT];
    path([corner(-hwM, hhM), corner(hwM, hhM), corner(hwM, -hhM), corner(-hwM, -hhM)], true);
    g.strokeStyle = '#8a5a3c'; g.lineWidth = 1.5 * u1; g.setLineDash([3 * u1, 2 * u1]); g.stroke(); g.setLineDash([]);
  }
  g.restore();
  // Few labels, never over each other: the towns, and the current zone's name.
  const fs = Math.max(10, Math.round(11.5 * u1));
  const taken: { x: number; y: number; w: number; h: number }[] = [];
  const label = (text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    g.font = font; const tw = g.measureText(text).width, lx = align === 'center' ? x - tw / 2 : x, r = { x: lx - 2, y: y - fs / 2 - 2, w: tw + 4, h: fs + 4 };
    if (lx < box.x + 2 || lx + tw > box.x + box.w - 2 || taken.some((t) => r.x < t.x + t.w && t.x < r.x + r.w && r.y < t.y + t.h && t.y < r.y + r.h)) return;
    taken.push(r); g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = 3 * u1; g.strokeStyle = 'rgba(247,242,230,0.95)'; g.strokeText(text, lx, y); g.fillStyle = color; g.fillText(text, lx, y);
  };
  const cur = zones.find((z) => z.id === current);
  if (cur) { const xs = cur.ring.map((p) => px(p)); label(zm.short?.[cur.id] ?? cur.name, xs.reduce((a, p) => a + p[0], 0) / xs.length, Math.min(...xs.map((p) => p[1])) - fs * 0.8, `600 ${fs * 1.1}px "Cormorant SC", serif`, '#13202a', 'center'); }
  for (const mk of zm.marks ?? []) {
    if (mk.kind === 'county') continue;
    const [mx, my] = px(mk.at); g.fillStyle = '#4a3f35'; g.beginPath(); g.arc(mx, my, 2.6 * u1, 0, Math.PI * 2); g.fill();
    label(mk.name, mx + 5 * u1, my, `400 ${fs}px Inter, "Noto Sans", sans-serif`, '#4a3f35');
  }
  g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, u1); g.strokeRect(box.x, box.y, box.w, box.h);
  const nx = box.x + box.w - 11 * u1, ny = box.y + 7 * u1;
  void nx; void ny; // 18:26: the frame's north arrow sits on this map's corner; its own triangle out
  const step = 10000, sw = (step / widthM) * box.w, bx = box.x + 7 * u1, by = box.y + box.h - 6 * u1;
  g.fillStyle = '#13202a'; g.fillRect(bx, by - 3 * u1, sw / 2, 3 * u1); g.strokeStyle = '#13202a'; g.lineWidth = Math.max(0.8, 0.8 * u1); g.strokeRect(bx, by - 3 * u1, sw, 3 * u1);
  g.font = `400 ${fs * 0.9}px Inter, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText('10 km', bx + sw + 4 * u1, by + 1 * u1);
  g.restore();
}

// A compact legend in the tourist style at the bottom left, over the scale bar: only what the step shows (the trails
// and their marks, the roads, the ski runs), at most 4 rows.
export interface LegendRow { kind: 'trails' | 'roads' | 'ski' | 'pilgrim' | 'talked' | 'main' | 'ride' | 'marked' }
export function drawTourLegend(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, rows: LegendRow['kind'][], bottom: number, lang: 'en' | 'ro', alpha = 1, lift = true) {
  if (!rows.length || alpha <= 0.002) return;
  const s = safeInsets(format), u = Math.min(w, h) / 1080, fs = Math.max(11, Math.round(14 * u)), lh = fs * 1.6, pad = 10 * u, sw = 34 * u;
  const T = {
    trails: { en: 'Trails: main (stripe), link (cross), secondary (triangle, dot)', ro: 'Trasee: principal (bandă), legătură (cruce), secundar (triunghi, punct)' },
    roads: { en: 'Roads to ride: paved, unpaved, curvy', ro: 'Drumuri de condus: asfaltat, neasfaltat, curbat' },
    ski: { en: 'Ski runs and lifts', ro: 'Pârtii și instalații' },
    pilgrim: { en: 'Pilgrim route (Via Mariae)', ro: 'Drum de pelerinaj (Via Mariae)' },
    talked: { en: 'The trail or road we are talking about', ro: 'Traseul sau drumul despre care vorbim' },
    main: { en: 'Main marked trails, in the color of their mark', ro: 'Traseele marcate principale, în culoarea marcajului' },
    ride: { en: 'My ride, filmed in October 2024', ro: 'Drumul meu, filmat în octombrie 2024' },
    marked: { en: 'Marked trails, in the color of their mark', ro: 'Trasee marcate, în culoarea marcajului' },
  };
  g.save(); g.globalAlpha = alpha;
  g.font = `300 ${fs}px Inter, "Noto Sans", sans-serif`;
  const tw = Math.max(...rows.map((r) => g.measureText(T[r][lang]).width));
  const bw = pad * 2 + sw + 8 * u + tw, bh = pad * 2 + lh * rows.length + fs * 1.3;
  const x = s.left * w, y = bottom - (lift ? 62 * u : 0) - bh; // 16 px clear of the scale bar
  g.fillStyle = 'rgba(251,246,234,0.94)'; g.fillRect(x, y, bw, bh); g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, u); g.strokeRect(x, y, bw, bh);
  g.fillStyle = '#4a3f35'; g.font = `600 ${fs * 1.05}px "Cormorant SC", serif`; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillText(text(lang, 'clipDraw.legend'), x + pad, y + pad * 0.7);
  rows.forEach((r, i) => {
    const cy = y + pad + fs * 1.3 + lh * (i + 0.5), sx = x + pad;
    if (r === 'trails') { const a = sw / 3; [[5, []], [3.4, []], [4, [4 * u * 4 / 4, 2 * u * 4 / 4]]].forEach(([lw, dash], k) => { g.strokeStyle = '#fbf6ea'; g.setLineDash([]); g.lineWidth = (lw as number) * u + 3 * u; g.beginPath(); g.moveTo(sx + k * a, cy); g.lineTo(sx + (k + 1) * a - 2 * u, cy); g.stroke(); g.strokeStyle = '#e5322d'; g.lineWidth = (lw as number) * u; g.setLineDash((dash as number[]).map((d) => d * 4)); g.stroke(); }); g.setLineDash([]); }
    if (r === 'roads') { const a = sw / 3; g.lineCap = 'round'; g.strokeStyle = '#fbf6ea'; g.lineWidth = 5 * u; g.beginPath(); g.moveTo(sx, cy); g.lineTo(sx + a - 2 * u, cy); g.stroke(); g.strokeStyle = '#4a3f35'; g.lineWidth = 2.2 * u; g.stroke();
      g.setLineDash([3 * 1.8 * u, 1.5 * 1.8 * u]); g.lineWidth = 1.8 * u; g.beginPath(); g.moveTo(sx + a + 1 * u, cy); g.lineTo(sx + 2 * a - 2 * u, cy); g.stroke(); g.setLineDash([]);
      g.strokeStyle = 'rgba(192,138,62,0.22)'; g.lineWidth = 5 * u; g.beginPath(); g.moveTo(sx + 2 * a + 1 * u, cy); g.lineTo(sx + sw, cy); g.stroke(); g.strokeStyle = '#4a3f35'; g.lineWidth = 2.2 * u; g.stroke(); g.lineCap = 'butt'; }
    if (r === 'ski') { g.strokeStyle = '#3d4650'; g.lineWidth = 5 * u; g.beginPath(); g.moveTo(sx, cy); g.lineTo(sx + sw, cy); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 2.4 * u; g.stroke(); }
    if (r === 'main') ['#e5322d', '#2f7fe0', '#f2b705'].forEach((c, k) => { const a = sw / 3, q = sx + k * a; g.strokeStyle = '#fbf6ea'; g.lineWidth = 3.1 * u; g.beginPath(); g.moveTo(q, cy); g.lineTo(q + a - 2 * u, cy); g.stroke(); g.strokeStyle = c; g.lineWidth = 1.5 * u; g.stroke(); });
    if (r === 'ride') { g.strokeStyle = '#fbf6ea'; g.lineWidth = 6 * u; g.beginPath(); g.moveTo(sx, cy); g.lineTo(sx + sw * 0.8, cy); g.stroke(); g.strokeStyle = '#00b8d9'; g.lineWidth = 3.5 * u; g.stroke(); g.fillStyle = '#ffffff'; g.strokeStyle = '#4a3f35'; g.lineWidth = 1.5 * u; g.beginPath(); g.arc(sx + sw * 0.85, cy, 4 * u, 0, Math.PI * 2); g.fill(); g.stroke(); }
    if (r === 'marked') ['#e5322d', '#2f7fe0', '#f2b705'].forEach((c, k) => { const a = sw / 3, q = sx + k * a; g.strokeStyle = '#fbf6ea'; g.lineWidth = 4.6 * u; g.beginPath(); g.moveTo(q, cy); g.lineTo(q + a - 2 * u, cy); g.stroke(); g.strokeStyle = c; g.lineWidth = 2.6 * u; g.stroke(); });
    if (r === 'talked') { g.strokeStyle = '#fbf6ea'; g.lineWidth = 7 * u; g.beginPath(); g.moveTo(sx, cy); g.lineTo(sx + sw, cy); g.stroke(); g.strokeStyle = '#00b8d9'; g.lineWidth = 4 * u; g.stroke(); }
    if (r === 'pilgrim') { g.strokeStyle = '#9b59b6'; g.lineWidth = 2.6 * u; g.beginPath(); g.moveTo(sx, cy); g.lineTo(sx + sw, cy); g.stroke(); }
    g.fillStyle = '#4a3f35'; g.font = `300 ${fs}px Inter, "Noto Sans", sans-serif`; g.textBaseline = 'middle'; g.fillText(T[r][lang], sx + sw + 8 * u, cy);
  });
  g.restore();
}

// On the steps with no zone (overview, the walk, the end) the small map is the country: its outline, the counties
// faint, Cluj county lightly filled, the city a dot, the main frame's rectangle from the camera, "ROMÂNIA" in
// Cormorant SC. ANCPI counties (CC BY 4.0), simplified.
const countryCache = new Map<string, { kind: string; name: string; rings: LL[][] }[]>();
export async function preloadCountry(clip: Story): Promise<void> {
  const zm = (clip.clip as { zoneMap?: ZoneMap & { country?: string } } | undefined)?.zoneMap;
  if (!zm?.country || countryCache.has(zm.country)) return;
  try {
    const fc = await (await fetch(dataUrl(zm.country))).json() as { features: { properties: { kind: string; name: string }; geometry: { type: string; coordinates: unknown } }[] };
    countryCache.set(zm.country, fc.features.map((f) => ({ kind: f.properties.kind, name: f.properties.name,
      rings: f.geometry.type === 'Polygon' ? [(f.geometry.coordinates as LL[][])[0]] : (f.geometry.coordinates as LL[][][]).map((p) => p[0]) })));
  } catch { /* no country map */ }
}

export function drawCountryMap(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, zm: ZoneMap & { country?: string }, cam?: number[]) {
  const parts = zm.country ? countryCache.get(zm.country) : undefined;
  if (!parts) return;
  const s = safeInsets(format), u1 = Math.min(w, h) / 1080;
  const [x0, y0, x1, y1] = [20.1, 43.5, 29.9, 48.4], kx = mLng(46), widthM = (x1 - x0) * kx, heightM = (y1 - y0) * M_LAT;
  const bw = w * (format === '16x9' ? 0.19 : format === '9x16' ? 0.28 : 0.3), bh = bw * heightM / widthM;
  const box = { x: w * (1 - s.right) - bw, y: s.top * h, w: bw, h: bh };
  const px = (p: LL): LL => [box.x + ((p[0] - x0) / (x1 - x0)) * box.w, box.y + ((y1 - p[1]) / (y1 - y0)) * box.h];
  const path = (ring: LL[]) => { g.beginPath(); ring.forEach((p, i) => { const [x, y] = px(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
  g.save();
  g.fillStyle = '#efe8d8'; g.fillRect(box.x, box.y, box.w, box.h);
  for (const c of parts.filter((p) => p.kind === 'country')) for (const r of c.rings) { path(r); g.fillStyle = '#f7f2e6'; g.fill(); }
  for (const c of parts.filter((p) => p.kind === 'county')) for (const r of c.rings) {
    path(r); if (c.name === 'Cluj') { g.fillStyle = 'rgba(92,74,58,0.15)'; g.fill(); }
    g.strokeStyle = '#c9bfb2'; g.lineWidth = Math.max(0.5, 0.5 * u1); g.stroke();
  }
  for (const c of parts.filter((p) => p.kind === 'country')) for (const r of c.rings) { path(r); g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, u1); g.stroke(); }
  if (cam && cam.length >= 4) {
    const [lng, lat, zoom] = cam, dw = (360 * w) / (512 * 2 ** zoom), dh = dw * (h / w) / Math.cos((lat * Math.PI) / 180);
    const [ax, ay] = px([lng - dw / 2, lat + dh / 2]), [bx2, by2] = px([lng + dw / 2, lat - dh / 2]);
    g.strokeStyle = '#8a5a3c'; g.lineWidth = 1.5 * u1; g.strokeRect(ax, ay, bx2 - ax, by2 - ay);
  }
  const [cx, cy] = px(zm.city); g.fillStyle = '#4a3f35'; g.beginPath(); g.arc(cx, cy, 2.5 * u1, 0, Math.PI * 2); g.fill();
  // 15:47: the name in the frame's top right, 8 px in, on the paper, clear of the outline
  g.font = `600 ${Math.round(14 * u1)}px "Cormorant SC", serif`; g.textAlign = 'right'; g.textBaseline = 'top';
  { const tw = g.measureText('ROMÂNIA').width; g.fillStyle = '#efe8d8'; g.fillRect(box.x + box.w - 8 * u1 - tw - 3 * u1, box.y + 6 * u1, tw + 6 * u1, 16 * u1); g.fillStyle = '#4a3f35'; g.fillText('ROMÂNIA', box.x + box.w - 8 * u1, box.y + 8 * u1); }
  g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, u1); g.strokeRect(box.x, box.y, box.w, box.h);
  g.restore();
}

// The legend from the step's own list (fx.legend, computed from what the step shows), at most 7 rows; marks as a
// small shield and a line sample of their shape.
export type LegendSpec = { t: 'title'; label: { en: string; ro: string } } | { t: 'swatch'; color: string; label: { en: string; ro: string } } | { t: 'mark'; color: 'red' | 'blue' | 'yellow'; shapes: string[] } | { t: 'ride' | 'talked' | 'paved' | 'unpaved' | 'curvy' | 'protected' | 'county' | 'shapes' | 'limits2011' } | { t: 'icons'; kinds: string[] };
// 15:46: the pictograms' own drawings for the legend (the tourist set's SVGs), loaded once.
const iconImgs = new Map<string, HTMLImageElement>();
/** The legend's pictograms loaded before the clip's first frame (not on the frame that first needs them). */
export async function preloadLegendIcons(clip: Story): Promise<void> {
  if (typeof Image === 'undefined') return;
  const kinds = new Set<string>(['castle']);
  for (const st of clip.steps) for (const r of ((st.fx as { legend?: LegendSpec[] } | undefined)?.legend ?? [])) if (r.t === 'icons') r.kinds.forEach((k) => kinds.add(k));
  await Promise.all([...kinds].map((k) => new Promise<void>((ok) => { let im = iconImgs.get(k); if (!im) { im = new Image(); im.src = `${import.meta.env?.BASE_URL ?? '/'}icons/turistic/${k}.svg`; iconImgs.set(k, im); } if (im.complete && im.naturalWidth) return ok(); im.onload = () => ok(); im.onerror = () => ok(); })));
}
export function legendIcon(kind: string): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  let im = iconImgs.get(kind);
  if (!im) { im = new Image(); im.src = `${import.meta.env?.BASE_URL ?? '/'}icons/turistic/${kind}.svg`; iconImgs.set(kind, im); }
  return im.complete && im.naturalWidth ? im : undefined;
}
const MCOL = { red: '#e5322d', blue: '#2f7fe0', yellow: '#f2b705' } as const;
const NAMES: Record<string, { en: string; ro: string }> = {
  red: { en: 'Red mark', ro: 'Marcaj roșu' }, blue: { en: 'Blue mark', ro: 'Marcaj albastru' }, yellow: { en: 'Yellow mark', ro: 'Marcaj galben' },
  band: { en: 'stripe, main trail', ro: 'bandă, traseu principal' }, cross: { en: 'cross, link trail', ro: 'cruce, legătură' }, triangle: { en: 'triangle, secondary', ro: 'triunghi, secundar' }, dot: { en: 'dot, secondary', ro: 'punct, secundar' },
  ride: { en: 'My ride, October 2024', ro: 'Drumul meu, octombrie 2024' }, talked: { en: 'The trail we are talking about', ro: 'Traseul despre care vorbim' },
  paved: { en: 'Paved road', ro: 'Drum asfaltat' }, unpaved: { en: 'Unpaved road', ro: 'Drum neasfaltat' }, curvy: { en: 'Curvy road', ro: 'Drum cu multe curbe' },
  protected: { en: 'Protected area', ro: 'Arie protejată' }, county: { en: 'County border', ro: 'Limită de județ' },
  limits2011: { en: 'Reserve and buffer zone, my 2011 map', ro: 'Rezervația și zona tampon, harta mea din 2011' },
  shapes: { en: 'Stripe = main, cross = link, triangle / dot = secondary', ro: 'Bandă = principal, cruce = legătură, triunghi / punct = secundar' },
  cave: { en: 'Cave', ro: 'Peșteră' }, waterfall: { en: 'Waterfall', ro: 'Cascadă' }, castle: { en: 'Fortress', ro: 'Cetate' }, viewpoint: { en: 'Viewpoint', ro: 'Belvedere' },
  ferrata: { en: 'Via ferrata', ro: 'Via ferrata' }, climb: { en: 'Climbing', ro: 'Cățărare' }, ski: { en: 'Ski', ro: 'Schi' }, camp: { en: 'Camping', ro: 'Camping' },
  hut: { en: 'Hut', ro: 'Cabană' }, paraglide: { en: 'Paragliding', ro: 'Parapantă' }, reserve: { en: 'Reserve', ro: 'Rezervație' }, peak: { en: 'Peak', ro: 'Vârf' }, spring: { en: 'Spring', ro: 'Izvor' }, museum: { en: 'Museum', ro: 'Muzeu' },
};

/** The spec legend's lines (color, width and dash in px at 1080, the dash in px too), read by drawSpecLegend and by
 *  specLegendRows: the Video's look and the page's legend the same. */
export const SPEC_LINES: Record<string, { color: string; width: number; dash?: number[] }> = {
  ride: { color: '#00b8d9', width: 3.5 }, talked: { color: '#00b8d9', width: 3.5 },
  paved: { color: '#4a3f35', width: 2.2 }, unpaved: { color: '#4a3f35', width: 1.8, dash: [5.4, 2.7] },
  curvy: { color: '#4a3f35', width: 2.2 }, protected: { color: '#3f7d3a', width: 2 },
  county: { color: '#8a8178', width: 1.2, dash: [6, 2, 1, 2] }, limits2011: { color: '#3f7d3a', width: 2 },
};
const MARK_WIDTH: Record<string, number> = { band: 2.6, cross: 2.2 };
/** A row of the step's legend as words and a symbol, for a legend drawn beside the map (the story page's "Layers and
 *  legend"): the same words, colors, widths and dashes as drawSpecLegend draws in the Video. `dash` in line widths. */
export interface SpecLegendRow { kind: 'title' | 'line' | 'dashed' | 'fill' | 'icons' | 'text'; label: string; color?: string; width?: number; dash?: number[]; icons?: string[] }
export function specLegendRows(specs: LegendSpec[] | undefined, lang: 'en' | 'ro'): SpecLegendRow[] {
  const base = `${import.meta.env?.BASE_URL ?? '/'}icons/turistic/`;
  return (specs ?? []).map((r): SpecLegendRow | null => {
    if (r.t === 'title') return { kind: 'title', label: r.label[lang] };
    if (r.t === 'swatch') return { kind: 'fill', label: r.label[lang], color: r.color };
    if (r.t === 'mark') { const sh = r.shapes[0] ?? 'band', w = MARK_WIDTH[sh] ?? 2, dashed = sh === 'triangle' || sh === 'dot'; return { kind: dashed ? 'dashed' : 'line', label: NAMES[r.color][lang], color: MCOL[r.color], width: w, ...(dashed ? { dash: [8 / w, 4 / w] } : {}) }; }
    if (r.t === 'icons') return { kind: 'icons', label: r.kinds.map((k) => NAMES[k]?.[lang] ?? k).join(' · '), icons: r.kinds.slice(0, 3).map((k) => `${base}${k}.svg`) };
    if (r.t === 'shapes') return { kind: 'text', label: NAMES.shapes[lang] };
    const l = SPEC_LINES[r.t];
    return l ? { kind: l.dash ? 'dashed' : 'line', label: NAMES[r.t][lang], color: l.color, width: l.width, ...(l.dash ? { dash: l.dash.map((d) => d / l.width) } : {}) } : null;
  }).filter((x): x is SpecLegendRow => !!x);
}

export function drawSpecLegend(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, specs: LegendSpec[], top: number, lang: 'en' | 'ro', alpha = 1, width?: number, left?: number, bottom?: number): { x: number; y: number; w: number; h: number } | null {
  const rows = specs.slice(0, format === '9x16' ? 5 : 8);
  if (!rows.length || alpha <= 0.002) return null;
  void drawInlineLegend; // 18:10: on 9:16 too, the legend a column in the top left corner
  // 15:47: a narrow column at the top left, under the cartouche (same left edge), one row per element.
  const s = safeInsets(format), u = Math.min(w, h) / 1080, fs = Math.round(14 * u), pad = 9 * u, sw = 30 * u;
  const label = (r: LegendSpec) => r.t === 'title' || r.t === 'swatch' ? r.label[lang] : r.t === 'mark' ? NAMES[r.color][lang] : r.t === 'icons' ? r.kinds.map((k) => NAMES[k]?.[lang] ?? k).join(' · ') : NAMES[r.t][lang];
  g.save(); g.globalAlpha = alpha; g.font = `400 ${fs}px Inter, "Noto Sans", sans-serif`;
  // 17:30: the box as wide as its longest row, at most 17 % (16:9) / 45 % of the width
  const maxW = Math.min(width ?? Infinity, w * (format === '16x9' ? 0.12 : 0.23));
  // 17:55: the title measured in its own (bold, larger) font
  const measure = (r: LegendSpec) => { if (r.t === 'shapes') return Math.max(...(lang === 'ro' ? ['Bandă = principal, cruce = legătură', 'Triunghi, punct = secundar'] : ['Stripe = main, cross = link', 'Triangle, dot = secondary']).map((t) => g.measureText(t).width)) + sw + 8 * u; if (r.t !== 'title') return g.measureText(label(r)).width + sw + 8 * u; const f0 = g.font; g.font = `600 ${Math.round(fs * 1.05)}px Inter, "Noto Sans", sans-serif`; const m0 = g.measureText(label(r)).width; g.font = f0; return m0; };
  const longest = Math.max(...rows.map(measure));
  const bw = Math.min(maxW, longest + pad * 2 + 2 * u), tw = bw - pad * 2 - sw - 8 * u;
  const wrapTitle = (t: string): string[] => { const f0 = g.font; g.font = `600 ${Math.round(fs * 1.05)}px Inter, "Noto Sans", sans-serif`; const words = t.split(' '), out: string[] = []; let cur = ''; for (const wd of words) { const tr = cur ? `${cur} ${wd}` : wd; if (g.measureText(tr).width > bw - pad * 2 && cur) { out.push(cur); cur = wd; } else cur = tr; } if (cur) out.push(cur); g.font = f0; return out.slice(0, 2); };
  const wrap = (t: string): string[] => { const words = t.split(' '), out: string[] = []; let cur = ''; for (const wd of words) { const tr = cur ? `${cur} ${wd}` : wd; if (g.measureText(tr).width > tw && cur) { out.push(cur); cur = wd; } else cur = tr; } if (cur) out.push(cur); if (out.length > 2) { out.length = 2; let l = out[1]; while (l.length > 4 && g.measureText(`${l}…`).width > tw) l = l.slice(0, -1); out[1] = `${l.trimEnd()}…`; } return out; };
  const lines = rows.map((r) => (r.t === 'title' ? (measure(r) > bw - pad * 2 ? wrapTitle(label(r)) : [label(r)]) : r.t === 'shapes' ? (lang === 'ro' ? ['Bandă = principal, cruce = legătură', 'Triunghi, punct = secundar'] : ['Stripe = main, cross = link', 'Triangle, dot = secondary']) : r.t === 'icons' ? [wrap(label(r))[0]] : wrap(label(r)))) /* 18:48: the shapes on two short rows, the icons on one */, lineH = fs * 1.25, rowH = lines.map((l) => Math.max(26 * u, l.length * lineH + 6 * u));
  const bh = pad * 2 + rowH.reduce((a, b) => a + b, 0);
  // 17:33: centered on 4:5 and 9:16 18:30: anchored by its foot (over the scale bar) when `bottom`
  // is given
  const x = left !== undefined ? left : format === '16x9' ? s.left * w : (w - bw) / 2, y = bottom !== undefined ? bottom - bh : top;
  g.fillStyle = '#fbf6ea'; g.fillRect(x, y, bw, bh); g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, u); g.strokeRect(x, y, bw, bh);
  const line = (sx: number, cy: number, color: string, lw: number, dash: number[] = [], halo = true, len = sw) => { if (halo) { g.setLineDash([]); g.strokeStyle = '#fbf6ea'; g.lineWidth = lw + 2.4 * u; g.beginPath(); g.moveTo(sx, cy); g.lineTo(sx + len, cy); g.stroke(); } g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = lw; g.beginPath(); g.moveTo(sx, cy); g.lineTo(sx + len, cy); g.stroke(); g.setLineDash([]); };
  let yy = y + pad;
  rows.forEach((r, i) => {
    const cy = yy + rowH[i] / 2, sx = x + pad; yy += rowH[i];
    if (r.t === 'title') { g.fillStyle = '#2b2420'; g.font = `600 ${Math.round(fs * 1.05)}px Inter, "Noto Sans", sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; lines[i].forEach((l, k) => g.fillText(l, sx, cy + (k - (lines[i].length - 1) / 2) * lineH)); return; }
    if (r.t === 'swatch') { g.fillStyle = r.color; g.globalAlpha = alpha * ([0.35, 0.28, 0.22, 0.16][['#0f5e66', '#2f7d84', '#6fa9ab', '#b5d3d2'].indexOf(r.color)] ?? 0.5); g.fillRect(sx + 4 * u, cy - 8 * u, 16 * u, 16 * u); g.globalAlpha = alpha; }
    else if (r.t === 'mark') {
      const c = MCOL[r.color], sh = r.shapes[0] ?? 'band', q = 14 * u;
      g.fillStyle = '#ffffff'; g.strokeStyle = '#4a3f35'; g.lineWidth = 0.8 * u; g.fillRect(sx, cy - q / 2, q, q); g.strokeRect(sx, cy - q / 2, q, q); g.fillStyle = c;
      if (sh === 'band') g.fillRect(sx, cy - q * 0.18, q, q * 0.36);
      else if (sh === 'cross') { g.fillRect(sx + q * 0.4, cy - q * 0.4, q * 0.2, q * 0.8); g.fillRect(sx + q * 0.1, cy - q * 0.1, q * 0.8, q * 0.2); }
      else if (sh === 'triangle') { g.beginPath(); g.moveTo(sx + q / 2, cy - q * 0.32); g.lineTo(sx + q * 0.82, cy + q * 0.3); g.lineTo(sx + q * 0.18, cy + q * 0.3); g.closePath(); g.fill(); }
      else { g.beginPath(); g.arc(sx + q / 2, cy, q * 0.3, 0, Math.PI * 2); g.fill(); }
      if (r.color === 'yellow') line(sx + q + 4 * u, cy, '#4a3f35', (sh === 'band' ? 2.6 : sh === 'cross' ? 2.2 : 2) * u + 1.2 * u, sh === 'triangle' || sh === 'dot' ? [8 * u, 4 * u] : [], true, sw - q - 4 * u);
      line(sx + q + 4 * u, cy, c, (sh === 'band' ? 2.6 : sh === 'cross' ? 2.2 : 2) * u, sh === 'triangle' || sh === 'dot' ? [8 * u, 4 * u] : [], true, sw - q - 4 * u);
    } else if (r.t === 'ride' || r.t === 'talked' || r.t === 'paved' || r.t === 'unpaved') { const l = SPEC_LINES[r.t]; line(sx, cy, l.color, l.width * u, (l.dash ?? []).map((d) => d * u)); }
    else if (r.t === 'curvy') { line(sx, cy, 'rgba(192,138,62,0.22)', 6 * u, [], false); line(sx, cy, SPEC_LINES.curvy.color, SPEC_LINES.curvy.width * u, [], false); }
    // 19:11: a line, as on the map
    else if (r.t === 'protected' || r.t === 'county' || r.t === 'limits2011') { const l = SPEC_LINES[r.t]; line(sx, cy, l.color, l.width * u, (l.dash ?? []).map((d) => d * u), false); }
    else if (r.t === 'icons') { r.kinds.slice(0, 3).forEach((k, i) => { const im = legendIcon(k); if (im) g.drawImage(im, sx + i * 12 * u, cy - 9 * u, 18 * u, 18 * u); }); }
    else if (r.t === 'shapes') { const q = 10 * u; (['band', 'cross', 'triangle'] as const).forEach((sh, i) => { const x0 = sx + i * (q + 2 * u); g.fillStyle = '#ffffff'; g.strokeStyle = '#4a3f35'; g.lineWidth = 0.7 * u; g.fillRect(x0, cy - q / 2, q, q); g.strokeRect(x0, cy - q / 2, q, q); g.fillStyle = '#4a3f35'; if (sh === 'band') g.fillRect(x0, cy - q * 0.15, q, q * 0.3); else if (sh === 'cross') { g.fillRect(x0 + q * 0.42, cy - q * 0.38, q * 0.16, q * 0.76); g.fillRect(x0 + q * 0.12, cy - q * 0.08, q * 0.76, q * 0.16); } else { g.beginPath(); g.moveTo(x0 + q / 2, cy - q * 0.3); g.lineTo(x0 + q * 0.82, cy + q * 0.28); g.lineTo(x0 + q * 0.18, cy + q * 0.28); g.closePath(); g.fill(); } }); }
    g.fillStyle = '#4a3f35'; g.font = `400 ${fs}px Inter, "Noto Sans", sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
    lines[i].forEach((l, k) => g.fillText(l, sx + sw + 8 * u, cy + (k - (lines[i].length - 1) / 2) * lineH));
  });
  g.restore();
  return { x, y, w: bw, h: bh };
}

/** 17:30: the overview map's box at the top right (the compass sits under it). */
export function zoneMapRect(w: number, h: number, format: Format, zm: ZoneMap, country = false): { x: number; y: number; w: number; h: number } | null {
  if (!zm.bbox) return null;
  // 18:18: on a step without a zone the overview map is Romania's (its own box)
  const s = safeInsets(format), [x0, y0, x1, y1] = country ? [20.1, 43.5, 29.9, 48.4] : zm.bbox, kx = mLng(country ? 46 : (y0 + y1) / 2), widthM = (x1 - x0) * kx, heightM = (y1 - y0) * M_LAT;
  const bw = w * (format === '16x9' ? 0.19 : format === '9x16' ? 0.28 : 0.3);
  return { x: w * (1 - s.right) - bw, y: s.top * h, w: bw, h: bw * heightM / widthM };
}
// At the right, under the overview map, its width: the zone's longest trails, each with its mark's shield, the short
// OSM name, km, climb and the estimated walking time.
export interface TrailList { title: Record<string, string>; more: number; rows: { color?: string; shape?: string; name: string; km: number; climb: number; time: string }[] }
export function drawTrailList(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, zm: ZoneMap, list0: TrailList, lang: 'en' | 'ro', alpha = 1, at?: { x: number; y: number; w: number; maxY?: number }) {
  // 18:30: the list loses its last rows rather than touching the legend under it
  const rowGuess = 30 * (Math.min(w, h) / 1080), fit = at?.maxY ? Math.max(1, Math.floor((at.maxY - at.y - 80 * (Math.min(w, h) / 1080)) / rowGuess)) : 99;
  const list = { ...list0, rows: list0.rows.slice(0, fit) };
  if (alpha <= 0.002 || !list.rows.length) return;
  const s = safeInsets(format), u = Math.min(w, h) / 1080;
  const [x0, y0, x1, y1] = zm.bbox, kx = mLng((y0 + y1) / 2), widthM = (x1 - x0) * kx, heightM = (y1 - y0) * M_LAT;
  const bw = at ? Math.max(at.w, w * (format === '16x9' ? 0.17 : 0.45)) : w * (format === '16x9' ? 0.19 : format === '9x16' ? 0.28 : 0.3), mapH = bw * heightM / widthM;
  const rows = list.rows.slice(0, format === '9x16' ? 3 : 5), fs = Math.round(15 * u), rh = 24 * u, pad = 9 * u, head = 26 * u;
  // 17:35: with a legend, the list goes under it, the same column
  const x = at ? at.x : w * (1 - s.right) - bw, y = at ? at.y : s.top * h + mapH + 10 * u, bh = pad * 2 + head + rows.length * rh + (list.more ? 18 * u : 0);
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = '#fbf6ea'; g.fillRect(x, y, bw, bh); g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, u); g.strokeRect(x, y, bw, bh);
  g.fillStyle = '#4a3f35'; g.font = `600 ${Math.round(17 * u)}px "Cormorant SC", serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(list.title[lang], x + pad, y + pad);
  const C: Record<string, string> = { red: '#e5322d', blue: '#2f7fe0', yellow: '#f2b705' };
  rows.forEach((r, i) => {
    const cy = y + pad + head + rh * (i + 0.5), q = 12 * u, sx = x + pad;
    g.fillStyle = '#ffffff'; g.strokeStyle = '#4a3f35'; g.lineWidth = 0.7 * u; g.fillRect(sx, cy - q / 2, q, q); g.strokeRect(sx, cy - q / 2, q, q);
    g.fillStyle = C[r.color ?? ''] ?? '#6b7682';
    if (r.shape === 'band') g.fillRect(sx, cy - q * 0.17, q, q * 0.34);
    else if (r.shape === 'cross') { g.fillRect(sx + q * 0.4, cy - q * 0.38, q * 0.2, q * 0.76); g.fillRect(sx + q * 0.12, cy - q * 0.1, q * 0.76, q * 0.2); }
    else if (r.shape === 'triangle') { g.beginPath(); g.moveTo(sx + q / 2, cy - q * 0.3); g.lineTo(sx + q * 0.82, cy + q * 0.28); g.lineTo(sx + q * 0.18, cy + q * 0.28); g.closePath(); g.fill(); }
    else { g.beginPath(); g.arc(sx + q / 2, cy, q * 0.28, 0, Math.PI * 2); g.fill(); }
    // 15:56: the name runs the full width up to the figures (right-aligned columns), cut at the last whole word
    // that fits, then "…"; no fixed character limit.
    g.font = `300 ${Math.round(12.5 * u)}px Inter, "Noto Sans", sans-serif`;
    const km = lang === 'ro' ? String(r.km).replace('.', ',') : String(r.km);
    const stats = `${km} km +${r.climb.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')} m ${r.time}`; // 18:31: narrower figure columns
    const statW = Math.max(...rows.map((q) => g.measureText(`${lang === 'ro' ? String(q.km).replace('.', ',') : q.km} km +${q.climb.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')} m ${q.time}`).width));
    g.fillStyle = '#6b6258'; g.textBaseline = 'middle'; g.textAlign = 'right'; g.fillText(stats, x + bw - pad, cy);
    g.font = `400 ${fs}px Inter, "Noto Sans", sans-serif`; g.fillStyle = '#4a3f35'; g.textAlign = 'left';
    const nameW = bw - pad * 2 - q - 6 * u - statW - 10 * u;
    let nm = r.name;
    if (g.measureText(nm).width > nameW) { const ws = nm.split(' '); while (ws.length > 1 && g.measureText(`${ws.join(' ')}…`).width > nameW) ws.pop(); nm = `${ws.join(' ').replace(/[\s,-]+$/, '')}…`; }
    g.fillText(nm, sx + q + 6 * u, cy);
  });
  if (list.more) { g.font = `300 ${Math.round(12.5 * u)}px Inter, sans-serif`; g.fillStyle = '#6b6258'; g.textBaseline = 'bottom'; g.fillText(text(lang, 'clipDraw.more', { n: list.more }), x + pad, y + bh - 5 * u); }
  g.restore();
}

// The step's essential names over the spotlight's mask, in the topo colors (places warm black, waters blue italic,
// relief brown), drawn on the clip's canvas from the map's projection: the same in Play and the export. And the
// zone's edge lifted by a soft shadow cast outward (no outline).
const labelCache = new Map<string, { name: string; kind: string; ele?: string | null; at: LL }[]>();
export async function preloadTourLabels(clip: Story): Promise<void> {
  const src = (clip.clip as { zoneMap?: { labels?: string } } | undefined)?.zoneMap?.labels;
  if (!src || labelCache.has(src)) return;
  try {
    const fc = await (await fetch(dataUrl(src))).json() as { features: { properties: { name: string; kind: string; ele?: string | null }; geometry: { type: string; coordinates: unknown } }[] };
    labelCache.set(src, fc.features.map((f) => {
      const c = f.geometry.coordinates as LL | LL[];
      const at = f.geometry.type === 'Point' ? (c as LL) : (c as LL[])[Math.floor((c as LL[]).length / 2)];
      return { name: f.properties.name, kind: f.properties.kind, ele: f.properties.ele, at };
    }));
  } catch { /* no names */ }
}
type Proj = (p: [number, number]) => [number, number] | null;
export type ExtraLabel = { lines: string[]; at: LL; alpha: number };
// 18:26: the towns in 22 px; every other settlement a village, 18 px
const TOWNS = new Set(['Turda', 'Aiud', 'Câmpia Turzii', 'Gherla', 'Dej', 'Huedin']);
export type MinorLabel = { name: string; at: LL; kind: 'peak' | 'water' | 'place' };
export function drawCanvasLabels(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, src: string, names: string[], project: Proj, extra: ExtraLabel[] = [], blocked: { x: number; y: number; w: number; h: number }[] = [], minor: MinorLabel[] = []) {
  const all = labelCache.get(src) ?? [];
  const u = Math.min(w, h) / 1080, taken: { x: number; y: number; w: number; h: number }[] = [...blocked];
  // 17:30: the step's own labels first (the walk's minutes); a town that would touch one is left out
  g.save(); g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const e of extra) {
    const s0 = project(e.at); if (!s0) continue;
    const y = s0[1] * h, fs = Math.round(19 * u), lh = fs * 1.2;
    const tw = Math.max(...e.lines.map((l, k) => { g.font = `${k ? 400 : 600} ${fs}px Inter, sans-serif`; return g.measureText(l).width; }));
    const hit = (r: { x: number; y: number; w: number; h: number }) => taken.some((t) => r.x < t.x + t.w && t.x < r.x + r.w && r.y < t.y + t.h && t.y < r.y + r.h) || r.x < 0 || r.x + r.w > w;
    // right of the point, else left of it (17:27: the compass and the frame's edge)
    let x = s0[0] * w + 9 * u, r = { x: x - 3, y: y - lh * e.lines.length / 2 - 3, w: tw + 6, h: lh * e.lines.length + 6 };
    if (hit(r)) { x = s0[0] * w - 9 * u - tw; r = { ...r, x: x - 3 }; }
    if (hit(r)) continue;
    taken.push(r);
    if (e.alpha <= 0.002) continue;
    g.globalAlpha = e.alpha;
    e.lines.forEach((l, k) => { const yy = y + (k - (e.lines.length - 1) / 2) * lh; g.font = `${k ? 400 : 600} ${fs}px Inter, sans-serif`; g.strokeStyle = '#fbf6ea'; g.lineWidth = 5 * u; g.strokeText(l, x, yy); g.fillStyle = '#2b2420'; g.fillText(l, x, yy); });
  }
  g.restore();
  if (!names.length) return;
  const order = ['city', 'town', 'village', 'river', 'peak'];
  const items = all.filter((l) => names.includes(l.name)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const seen = new Set<string>();
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const l of items) {
    if (seen.has(l.name)) continue;
    const s = project(l.at); if (!s) continue;
    const x = s[0] * w, y = s[1] * h; if (x < 0 || y < 0 || x > w || y > h) continue;
    const [font, color, text] = l.kind === 'city' && l.name === 'Cluj-Napoca' ? [`600 ${Math.round(32 * u)}px "Cormorant SC", serif`, '#2b2420', l.name]
      : (l.kind === 'town' || l.kind === 'city') && TOWNS.has(l.name) ? [`400 ${Math.round(22 * u)}px Inter, sans-serif`, '#2b2420', l.name]
      : l.kind === 'village' || l.kind === 'town' || l.kind === 'city' ? [`400 ${Math.round(18 * u)}px Inter, sans-serif`, '#2b2420', l.name]
      : l.kind === 'river' ? [`600 italic ${Math.round(18 * u)}px Cormorant, serif`, '#2f6f9f', l.name]
      : [`400 ${Math.round(14 * u)}px Inter, sans-serif`, '#7a4e2d', `▲ ${l.name}${l.ele ? ` ${Math.round(Number(l.ele))} m` : ''}`];
    g.font = font; const tw = g.measureText(text).width, th = 24 * u, r = { x: x - tw / 2 - 6 * u, y: y - th / 2 - 6 * u, w: tw + 12 * u, h: th + 12 * u };
    if (taken.some((t) => r.x < t.x + t.w && t.x < r.x + r.w && r.y < t.y + t.h && t.y < r.y + r.h)) continue;
    taken.push(r); seen.add(l.name);
    g.strokeStyle = '#fbf6ea'; g.lineWidth = 4 * u; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y);
  }
  // 17:58: a second, smaller level on the overview, under the towns and the tour's zones in priority: Inter 15.5 px
  // ink at 85 %, peaks brown with a triangle, waters blue italic; no figures.
  for (const m of minor) {
    const s0 = project(m.at); if (!s0) continue;
    const x = s0[0] * w, y = s0[1] * h; if (x < 0 || y < 0 || x > w || y > h) continue;
    const text = m.kind === 'peak' ? `▲ ${m.name}` : m.name;
    g.font = m.kind === 'water' ? `600 italic ${Math.round(17 * u)}px Cormorant, serif` : `400 ${Math.round(15.5 * u)}px Inter, sans-serif`;
    const tw = g.measureText(text).width, th = 20 * u, r = { x: x - tw / 2 - 6 * u, y: y - th / 2 - 6 * u, w: tw + 12 * u, h: th + 12 * u };
    if (taken.some((t) => r.x < t.x + t.w && t.x < r.x + r.w && r.y < t.y + t.h && t.y < r.y + r.h)) continue;
    taken.push(r);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#fbf6ea'; g.lineWidth = 3.5 * u; g.strokeText(text, x, y);
    g.fillStyle = m.kind === 'peak' ? '#7a4e2d' : m.kind === 'water' ? '#2f6f9f' : 'rgba(74,63,53,0.85)'; g.fillText(text, x, y);
  }
  g.restore();
}
export function zoneRing(zm: ZoneMap, id: string): LL[] | undefined { return zoneCache.get(zm.zones)?.find((z) => z.id === id)?.ring; }
export function drawZoneShadow(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, ring: LL[], project: Proj, alpha: number) {
  if (alpha <= 0.002) return;
  const pts = ring.map((p) => project(p)).filter((p): p is [number, number] => !!p);
  if (pts.length < 3) return;
  const u = Math.min(w, h) / 1080, zone = new Path2D();
  pts.forEach(([sx, sy], i) => (i ? zone.lineTo(sx * w, sy * h) : zone.moveTo(sx * w, sy * h))); zone.closePath();
  const outside = new Path2D(); outside.rect(0, 0, w, h); outside.addPath(zone);
  g.save(); g.clip(outside, 'evenodd'); g.globalAlpha = alpha;
  g.shadowColor = 'rgba(43,36,32,0.30)'; g.shadowBlur = 14 * u; g.strokeStyle = 'rgba(43,36,32,0.18)'; g.lineWidth = 3 * u; g.stroke(zone);
  g.restore();
}

const photoCache = new Map<string, { id: string; name: string; nameRo?: string; credit?: string; nature?: boolean; at: LL; img: ImageBitmap | HTMLImageElement | null }[]>();
export async function preloadPhotos(clip: Story): Promise<void> {
  const src = (clip.clip as { zoneMap?: { photos?: string } } | undefined)?.zoneMap?.photos;
  if (!src || photoCache.has(src)) return;
  try {
    const fc = await (await fetch(dataUrl(src))).json() as { features: { properties: { id: string; name?: string; caption?: string; caption_ro?: string; credit?: string; frame?: string; photo: string }; geometry: { coordinates: LL } }[] };
    const list = await Promise.all(fc.features.map(async (f) => {
      let img: ImageBitmap | null = null;
      try { img = await createImageBitmap(await (await fetch(dataUrl(f.properties.photo))).blob()); } catch { /* a missing photo is left out */ }
      return { id: f.properties.id, name: f.properties.caption ?? f.properties.name ?? '', nameRo: f.properties.caption_ro, credit: f.properties.credit, nature: f.properties.frame === 'nature', at: f.geometry.coordinates, img };
    }));
    photoCache.set(src, list);
  } catch { /* no photos */ }
}
type Rect = { x0: number; y0: number; x1: number; y1: number };
const layouts = new Map<string, { id: string; r: Rect; k: number }[]>();
const over = (a: Rect, b: Rect, pad = 0) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
/** An axis-aligned segment against a box (the stems are horizontal or vertical). */
const segHits = (x0: number, y0: number, x1: number, y1: number, r: Rect) => over({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) }, r, -0.5);
/** Two axis-aligned segments crossing or overlapping. */
const segSeg = (a: number[], b: number[]) => over({ x0: Math.min(a[0], a[2]) - 0.5, y0: Math.min(a[1], a[3]) - 0.5, x1: Math.max(a[0], a[2]) + 0.5, y1: Math.max(a[1], a[3]) + 0.5 },
  { x0: Math.min(b[0], b[2]) - 0.5, y0: Math.min(b[1], b[3]) - 0.5, x1: Math.max(b[0], b[2]) + 0.5, y1: Math.max(b[1], b[3]) + 0.5 });
/** The clip's furniture a print may not cover, as shares of the frame per format (the cartouche, the mini-map, the chart, the caption). */
function furnitureBoxes(w: number, h: number): Rect[] {
  const r = (a: number, b: number, c: number, d: number): Rect => ({ x0: a * w, y0: b * h, x1: c * w, y1: d * h });
  // (the chart is gone while the prints are up: 17:20)
  if (h > w * 1.4) return [r(0, 0, 1, 0.2), r(0, 0.56, 1, 1)];
  if (h > w) return [r(0, 0, 1, 0.28), r(0, 0.6, 1, 1)];
  return [r(0, 0, 0.35, 0.25), r(0.76, 0, 1, 0.36), r(0.18, 0.75, 0.82, 1), r(0, 0.86, 1, 1)];
}
// 17:10: tourist-map callouts. Each print tries 8 directions x 2 distances around its pin; its stem leaves the middle
// of the side facing the pin, one horizontal and one vertical run (a single elbow), ink 1 px, a 4 px dot on the pin. A
// place is taken only when the print stays clear of the furniture, the other prints and pins, and its stem crosses no
// print, no furniture and no other stem; of those the shortest stem wins. A print with no such place is left out (the
// list's tail first).
export function drawPhotoBubbles(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, src: string, ids: string[], project: Proj, alpha: number | ((nature: boolean, k: number) => number), lang: 'en' | 'ro' = 'en', avoid: [number, number][] = []) {
  const all = photoCache.get(src);
  if (!all || !ids.length) return;
  const aOf = typeof alpha === 'number' ? () => alpha : alpha;
  const u = Math.min(w, h) / 1080, tall = h > w * 1.2, PW0 = h > w * 1.4 ? w * 0.36 : (tall ? 100 : 120) * u, // 17:40: 3 prints, larger
    M = 5 * u, CAP = 17 * u;
  const items = ids.map((id) => all.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p && !!p.img)
    .map((p) => ({ p: lang === 'ro' && p.nameRo ? { ...p, name: p.nameRo } : p, s: project(p.at) }))
    .filter((q): q is { p: typeof q.p; s: [number, number] } => !!q.s)
    .map((q) => ({ ...q, x: q.s[0] * w, y: q.s[1] * h })).filter((q) => q.x > 0 && q.x < w && q.y > 0 && q.y < h);
  const furn = furnitureBoxes(w, h), edge: Rect = { x0: 8 * u, y0: 8 * u, x1: w - 8 * u, y1: h - 8 * u };
  const pins: Rect[] = items.map((it) => ({ x0: it.x - 6 * u, y0: it.y - 6 * u, x1: it.x + 6 * u, y1: it.y + 6 * u }));
  const keep: Rect[] = avoid.map((a) => project(a)).filter((q): q is [number, number] => !!q).map(([x, y]) => ({ x0: x * w - 26 * u, y0: y * h - 30 * u, x1: x * w + 26 * u, y1: y * h + 8 * u }));
  // 17:22: the prints' places are worked out ONCE, when the first one shows, and stay put on the screen until the step
  // ends; only the stems follow the pins. 40 px at least between prints.
  const key = `${src}|${ids.join()}|${w}x${h}|${lang}`;
  const anyOn = items.some((_, k) => aOf(false, k) > 0.002);
  if (!anyOn) { layouts.delete(key); return; }
  let fixed = layouts.get(key);
  const boxes: Rect[] = [], stems: number[][] = [];
  const plan: { it: typeof items[number]; r: Rect; segs: number[][]; k: number }[] = [];
  if (fixed) {
    for (const f of fixed) {
      const it = items.find((q) => q.p.id === f.id); if (!it) continue;
      const r = f.r, segs: number[][] = [];
      if (it.x < r.x0 || it.x > r.x1) { const sx = it.x < r.x0 ? r.x0 : r.x1, sy = (r.y0 + r.y1) / 2; segs.push([sx, sy, it.x, sy], [it.x, sy, it.x, it.y]); }
      else { const sy = it.y < r.y0 ? r.y0 : r.y1; segs.push([it.x, sy, it.x, it.y]); }
      plan.push({ it, r, segs, k: f.k });
    }
  } else items.forEach((it, i) => {
    const k8 = it.p.nature ? 0.8 : 1, BW = (PW0 + 2 * M) * k8, BH = (PW0 * 0.75 + 2 * M + CAP) * k8;
    let best: { r: Rect; segs: number[][]; len: number } | null = null;
    for (const d of [70 * u, 150 * u]) for (let a = 0; a < 8; a++) {
      const dx = Math.round(Math.cos((a * Math.PI) / 4)), dy = Math.round(Math.sin((a * Math.PI) / 4));
      const cx = it.x + dx * (d + BW / 2), cy = it.y + dy * (d + BH / 2);
      const r: Rect = { x0: cx - BW / 2, y0: cy - BH / 2, x1: cx + BW / 2, y1: cy + BH / 2 };
      if (r.x0 < edge.x0 || r.y0 < edge.y0 || r.x1 > edge.x1 || r.y1 > edge.y1) continue;
      if (furn.some((f) => over(r, f)) || boxes.some((b) => over(r, b, 24 * u)) || keep.some((b) => over(r, b)) || pins.some((p, j) => j !== i && over(r, p))) continue;
      // the stem: from the side facing the pin; a print beside the pin starts at its side's middle and turns down / up
      const segs: number[][] = [];
      if (it.x < r.x0 || it.x > r.x1) { const sx = it.x < r.x0 ? r.x0 : r.x1, sy = (r.y0 + r.y1) / 2; segs.push([sx, sy, it.x, sy], [it.x, sy, it.x, it.y]); }
      else { const sy = it.y < r.y0 ? r.y0 : r.y1; segs.push([it.x, sy, it.x, it.y]); }
      const clean = segs.every((sg) => !furn.some((f) => segHits(sg[0], sg[1], sg[2], sg[3], f)) && !boxes.some((b) => segHits(sg[0], sg[1], sg[2], sg[3], b))
        && !stems.some((o) => segSeg(sg, o)));
      if (!clean) continue;
      const len = segs.reduce((t, sg) => t + Math.abs(sg[2] - sg[0]) + Math.abs(sg[3] - sg[1]), 0);
      if (!best || len < best.len) best = { r, segs, len };
    }
    if (!best) return;
    boxes.push({ x0: best.r.x0 - 16 * u, y0: best.r.y0 - 16 * u, x1: best.r.x1 + 16 * u, y1: best.r.y1 + 16 * u }); stems.push(...best.segs.filter((sg) => Math.abs(sg[2] - sg[0]) + Math.abs(sg[3] - sg[1]) > 0.5));
    plan.push({ it, r: best.r, segs: best.segs, k: plan.length });
  });
  if (!fixed) { fixed = plan.map((q) => ({ id: q.it.p.id, r: q.r, k: q.k })); layouts.set(key, fixed); }
  g.save(); g.lineJoin = 'miter';
  for (const { it, r, segs, k } of plan) {
    g.globalAlpha = Math.max(0, Math.min(1, aOf(!!it.p.nature, k)));
    if (g.globalAlpha <= 0.002) continue;
    const k8 = it.p.nature ? 0.8 : 1, PW = PW0 * k8, PH = PW * 0.75, m = M * k8, cap = CAP * k8, BW = r.x1 - r.x0, BH = r.y1 - r.y0;
    g.strokeStyle = '#4a3f35'; g.lineWidth = 1 * u; g.beginPath(); segs.forEach((sg, i) => { if (!i) g.moveTo(sg[0], sg[1]); g.lineTo(sg[2], sg[3]); }); g.stroke();
    g.fillStyle = '#4a3f35'; g.beginPath(); g.arc(it.x, it.y, 2 * u, 0, Math.PI * 2); g.fill();
    g.save(); g.translate((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2);
    g.shadowColor = 'rgba(43,36,32,0.22)'; g.shadowBlur = 5 * u; g.shadowOffsetY = 1.5 * u;
    g.fillStyle = '#fbf6ea'; g.fillRect(-BW / 2, -BH / 2, BW, BH); g.shadowColor = 'transparent';
    g.strokeStyle = '#4a3f35'; g.lineWidth = 1 * u; g.strokeRect(-BW / 2, -BH / 2, BW, BH);
    const im = it.p.img!, iw = im.width, ih = im.height, q = Math.min(iw / 4, ih / 3), sw = q * 4, sh = q * 3;
    g.drawImage(im, (iw - sw) / 2, (ih - sh) / 2, sw, sh, -PW / 2, -BH / 2 + m, PW, PH);
    if (it.p.nature) { g.strokeStyle = '#2f5e2b'; g.lineWidth = 1.2 * u; g.strokeRect(-PW / 2 - 1.5 * u, -BH / 2 + m - 1.5 * u, PW + 3 * u, PH + 3 * u); }
    g.textBaseline = 'middle'; g.fillStyle = '#2b2420';
    const ty = -BH / 2 + m + PH + cap / 2 + 1 * u, fs = Math.round(12.5 * u * Math.max(0.9, k8));
    if (it.p.credit && it.p.nature) {
      g.font = `400 ${fs}px Inter, sans-serif`; g.textAlign = 'left'; g.fillText(it.p.name, -PW / 2, ty, PW * 0.6);
      g.font = `400 ${Math.round(9.5 * u)}px Inter, sans-serif`; g.textAlign = 'right'; g.fillStyle = '#6b5f54'; g.fillText(it.p.credit.replace(/,.*$/, ''), PW / 2, ty, PW * 0.38);
    } else if (it.p.name) { g.font = `400 ${fs}px Inter, sans-serif`; g.textAlign = 'center'; g.fillText(it.p.name, 0, ty, PW); }
    g.restore();
  }
  g.restore();
}

// A place of the step outside the frame shown by a small arrow at the frame's edge, pointing to it, with its name and
// distance; inside the frame, its pictogram (rounded square, built family) and its name. Drawn on the clip's canvas,
// over the mask, the same in Play and the export.
export interface PointTo { name: string; at: LL; kind: string; km: number }
export function drawPointTo(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, p: PointTo, project: Proj, alpha: number, margin = { top: 0.16, bottom: 0.2, side: 0.06 }) {
  if (alpha <= 0.002) return;
  const s = project(p.at), u = Math.min(w, h) / 1080;
  g.save(); g.globalAlpha = alpha; g.lineJoin = 'round';
  const x0 = w * margin.side, x1 = w * (1 - margin.side), y0 = h * margin.top, y1 = h * (1 - margin.bottom);
  const inside = s && s[0] * w >= x0 && s[0] * w <= x1 && s[1] * h >= y0 && s[1] * h <= y1;
  g.font = `400 ${Math.round(19 * u)}px Inter, sans-serif`; g.textBaseline = 'middle';
  if (inside) {
    const x = s![0] * w, y = s![1] * h, b = 26 * u, im = legendIcon(p.kind);
    g.fillStyle = '#fbf6ea'; g.strokeStyle = '#4a3f35'; g.lineWidth = 1.5 * u; g.beginPath(); g.roundRect(x - b / 2, y - b / 2, b, b, 5 * u); g.fill(); g.stroke();
    if (im) g.drawImage(im, x - b * 0.38, y - b * 0.38, b * 0.76, b * 0.76);
    g.textAlign = 'left'; g.strokeStyle = '#fbf6ea'; g.lineWidth = 4 * u; g.strokeText(p.name, x + b * 0.75, y); g.fillStyle = '#2b2420'; g.fillText(p.name, x + b * 0.75, y);
  } else {
    // the direction from the frame's centre to the place (its projection, or behind the camera: the far edge)
    const cx = w / 2, cy = (y0 + y1) / 2;
    let dx = s ? s[0] * w - cx : 0, dy = s ? s[1] * h - cy : -1;
    if (!s || (s[1] * h < 0 && !Number.isFinite(s[1]))) { dx = 0; dy = -1; }
    const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const t = Math.min(dx ? ((dx > 0 ? x1 : x0) - cx) / dx : Infinity, dy ? ((dy > 0 ? y1 : y0) - cy) / dy : Infinity);
    const ax = cx + dx * t, ay = cy + dy * t, a = Math.atan2(dy, dx), len = 14 * u;
    g.translate(ax, ay); g.rotate(a);
    g.fillStyle = '#2b2420'; g.strokeStyle = '#fbf6ea'; g.lineWidth = 3 * u;
    g.beginPath(); g.moveTo(len, 0); g.lineTo(-len * 0.6, -len * 0.7); g.lineTo(-len * 0.25, 0); g.lineTo(-len * 0.6, len * 0.7); g.closePath(); g.stroke(); g.fill();
    g.rotate(-a);
    const text = `${p.name} ${Math.round(p.km)} km`, tw = g.measureText(text).width;
    let tx = -dx * (tw / 2 + 26 * u), ty = -dy * 26 * u;
    tx = Math.max(-ax + 8 * u + tw / 2, Math.min(w - ax - 8 * u - tw / 2, tx));
    g.textAlign = 'center'; g.strokeStyle = '#fbf6ea'; g.lineWidth = 4 * u; g.strokeText(text, tx, ty); g.fillText(text, tx, ty);
  }
  g.restore();
}

// The trail the chart is about, tied to it on the map: a START disc ("S", white with an ink ring) at its 0 km and its
// name once along the line, in the dark cyan.
export interface Circuit { line: LL[]; name: string; km: number }
export function drawCircuitMarks(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, c: Circuit, project: Proj, alpha: number) {
  if (alpha <= 0.002 || c.line.length < 2) return;
  const u = Math.min(w, h) / 1080, P = c.line.map((p) => project(p)).map((s) => (s ? [s[0] * w, s[1] * h] as [number, number] : null));
  g.save(); g.globalAlpha = alpha; g.lineJoin = 'round';
  // the name: on the line's longest straight-ish run on screen, upright
  let best = -1, bi = 0;
  for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1]; if (!a || !b) continue; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > best && a[0] > 0.1 * w && a[0] < 0.75 * w && a[1] > 0.2 * h && a[1] < 0.75 * h) { best = d; bi = i; } }
  const a = P[bi], b = P[bi + 1];
  if (a && b) {
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
    const text = `${c.name}, ${Math.round(c.km)} km`;
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.rotate(ang);
    g.font = `italic 400 ${Math.round(17 * u)}px Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.strokeStyle = '#fbf6ea'; g.lineWidth = 4 * u; g.strokeText(text, 0, -6 * u); g.fillStyle = '#0e7c8c'; g.fillText(text, 0, -6 * u);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  const s0 = P[0];
  if (s0) {
    const r = 11 * u;
    g.fillStyle = '#ffffff'; g.strokeStyle = '#2b2420'; g.lineWidth = 2 * u; g.beginPath(); g.arc(s0[0], s0[1], r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#2b2420'; g.font = `600 ${Math.round(14 * u)}px Inter, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('S', s0[0], s0[1] + 0.5 * u);
  }
  g.restore();
}

export function drawRideLine(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, line: LL[], metres: number, project: Proj, alpha: number, film?: LL[]) {
  if (alpha <= 0.002 || line.length < 2) return;
  const u = Math.min(w, h) / 1080, R = 6371000, rad = Math.PI / 180;
  const d = (a: LL, b: LL) => { const x = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad), y = (b[1] - a[1]) * rad; return Math.hypot(x, y) * R; };
  const pts: LL[] = [line[0]]; let left = Math.max(0.5, metres);
  for (let i = 1; i < line.length && left > 0; i++) {
    const s0 = d(line[i - 1], line[i]);
    if (s0 <= left) { pts.push(line[i]); left -= s0; continue; }
    const k = left / s0; pts.push([line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k]); left = 0;
  }
  const P = pts.map((p) => project(p)).filter((q): q is [number, number] => !!q).map(([x, y]) => [x * w, y * h] as const);
  if (P.length < 2) return;
  g.save(); g.globalAlpha = alpha; g.lineCap = 'round'; g.lineJoin = 'round';
  const path = () => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
  path(); g.strokeStyle = '#fbf6ea'; g.lineWidth = 8.5 * u; g.stroke();
  path(); g.strokeStyle = '#00b8d9'; g.lineWidth = 4.5 * u; g.stroke();
  const [hx, hy] = P[P.length - 1];
  g.fillStyle = '#ffffff'; g.strokeStyle = '#2b2420'; g.lineWidth = 1.5 * u; g.beginPath(); g.arc(hx, hy, 6 * u, 0, Math.PI * 2); g.fill(); g.stroke();
  // 17:30: where the film was shot: a small camera on the filmed stretch
  const fm = film && film.length ? project(film[Math.floor(film.length / 2)]) : null;
  if (fm) {
    const cx = fm[0] * w, cy = fm[1] * h - 22 * u, bw = 22 * u, bh = 15 * u;
    g.strokeStyle = '#2b2420'; g.lineWidth = 1 * u; g.beginPath(); g.moveTo(fm[0] * w, fm[1] * h); g.lineTo(cx, cy + bh / 2); g.stroke();
    g.fillStyle = '#fbf6ea'; g.lineWidth = 1.5 * u; g.beginPath(); g.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 3 * u); g.fill(); g.stroke();
    g.beginPath(); g.arc(cx, cy, 4.2 * u, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#2b2420'; g.fillRect(cx + bw / 2 - 6 * u, cy - bh / 2 - 3 * u, 4 * u, 3 * u);
  }
  g.restore();
}

/** A step's ride (fx.rideReveal, fx.rideLine, fx.rideSpeed m/s, fx.rideFilm), drawn `u` seconds into the step: as much
 *  of the GPS line as the film has ridden by then; the whole line when `whole` (reduced motion in the reading). The same
 *  drawing in the Video (draw-clip-frame.ts) and in the reading (packages/story-scene story-overlay.ts). */
export type RideFx = { rideReveal?: boolean; rideLine?: LL[]; rideSpeed?: number; rideFilm?: LL[] };
export const rideMetres = (fx: RideFx | undefined, u: number, whole = false): number => (whole ? Infinity : Math.max(0, u) * (fx?.rideSpeed ?? 8.7));
export function drawStepRide(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, fx: RideFx | undefined, u: number, project: Proj, whole = false): boolean {
  if (!fx?.rideReveal || !fx.rideLine || fx.rideLine.length < 2) return false;
  drawRideLine(g, w, h, fx.rideLine, rideMetres(fx, u, whole), project, 1, fx.rideFilm);
  return true;
}

// The legend on one centered row (two at most) under the zone's name: each element a small sample and its word,
// inline.
function drawInlineLegend(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, _h: number, specs: LegendSpec[], top: number, lang: 'en' | 'ro', alpha: number) {
  const u = w / 1080, fs = Math.round(22 * u), sw = 26 * u, gap = 22 * u, pad = 12 * u, maxW = w * 0.88;
  const items = specs.filter((r) => r.t !== 'icons' && r.t !== 'shapes' && r.t !== 'county').slice(0, 6);
  if (!items.length || alpha <= 0.002) return null;
  const word = (r: LegendSpec): string => {
    if (r.t === 'title' || r.t === 'swatch') return r.label[lang];
    if (r.t === 'mark') return ({ red: { en: 'Red', ro: 'Roșu' }, blue: { en: 'Blue', ro: 'Albastru' }, yellow: { en: 'Yellow', ro: 'Galben' } } as const)[r.color][lang];
    if (r.t === 'ride') return text(lang, 'clipDraw.ride');
    if (r.t === 'talked') return text(lang, 'clipDraw.trail');
    if (r.t === 'paved') return text(lang, 'clipDraw.paved');
    if (r.t === 'unpaved') return text(lang, 'clipDraw.unpaved');
    if (r.t === 'curvy') return text(lang, 'clipDraw.curvy');
    if (r.t === 'protected') return text(lang, 'clipDraw.protected');
    return '';
  };
  g.save(); g.globalAlpha = alpha; g.font = `400 ${fs}px Inter, "Noto Sans", sans-serif`; g.textBaseline = 'middle';
  const wOf = (r: LegendSpec) => g.measureText(word(r)).width + (r.t === 'title' ? 0 : sw + 8 * u);
  const lines: LegendSpec[][] = [[]]; let cur = 0;
  for (const r of items) { const iw = wOf(r); if (cur && cur + gap + iw > maxW - 2 * pad) { lines.push([]); cur = 0; } if (lines.length > 2) break; lines[lines.length - 1].push(r); cur += (cur ? gap : 0) + iw; }
  const rowsL = lines.slice(0, 2).filter((l) => l.length), lh = 38 * u;
  const lw = rowsL.map((l) => l.reduce((a, r, i) => a + wOf(r) + (i ? gap : 0), 0)), bw = Math.max(...lw) + 2 * pad, bh = rowsL.length * lh + 2 * pad * 0.6;
  const x = (w - bw) / 2, y = top;
  g.fillStyle = '#fbf6ea'; g.fillRect(x, y, bw, bh); g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, u); g.strokeRect(x, y, bw, bh);
  rowsL.forEach((l, k) => {
    let xx = (w - lw[k]) / 2; const cy = y + pad * 0.6 + lh * (k + 0.5);
    for (const r of l) {
      const line = (c: string, lwid: number, dash: number[] = []) => { g.setLineDash(dash); g.strokeStyle = c; g.lineWidth = lwid; g.beginPath(); g.moveTo(xx, cy); g.lineTo(xx + sw, cy); g.stroke(); g.setLineDash([]); };
      if (r.t === 'swatch') { g.save(); g.globalAlpha = alpha * ([0.35, 0.28, 0.22, 0.16][['#0f5e66', '#2f7d84', '#6fa9ab', '#b5d3d2'].indexOf(r.color)] ?? 0.5); g.fillStyle = r.color; g.fillRect(xx + 4 * u, cy - 9 * u, 18 * u, 18 * u); g.restore(); }
      else if (r.t === 'mark') line(MCOL[r.color], 3.2 * u, r.shapes[0] === 'triangle' || r.shapes[0] === 'dot' ? [7 * u, 3.5 * u] : []);
      else if (r.t === 'ride' || r.t === 'talked') line('#00b8d9', 4 * u);
      else if (r.t === 'paved') line('#4a3f35', 2.4 * u);
      else if (r.t === 'unpaved') line('#4a3f35', 2 * u, [6 * u, 3 * u]);
      else if (r.t === 'curvy') { line('rgba(192,138,62,0.4)', 7 * u); line('#4a3f35', 2.2 * u); }
      else if (r.t === 'protected') line('#3f7d3a', 2 * u);
      const tx = r.t === 'title' ? xx : xx + sw + 8 * u;
      g.fillStyle = '#2b2420'; g.font = `${r.t === 'title' ? 600 : 400} ${fs}px Inter, "Noto Sans", sans-serif`; g.textAlign = 'left'; g.fillText(word(r), tx, cy);
      xx += wOf(r) + gap;
    }
  });
  g.restore();
  return { x, y, w: bw, h: bh };
}
