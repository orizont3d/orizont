// The line in the trail's mark color. Drawn on the clip's frame from the step's own time (the walker's distance along
// the same line as its `follow`), so Play and the export agree.
import { dataUrl } from '@orizont3d/data/data';
import type { Story } from '../core/stories';
import { safeInsets, type Format } from '../core/series-cards';
import { shortRoom } from './clip-short';
import type { StepProfile } from '../core/story-card-types';
import { text } from '../i18n';
export type { StepProfile };

interface Trail { id: string; name: string; mark?: string; profile: [number, number][] }
const cache = new Map<string, Trail[]>();

export async function preloadProfiles(clip: Story): Promise<void> {
  for (const st of clip.steps) {
    const pr = (st as { elevation?: StepProfile }).elevation;
    if (!pr || cache.has(pr.src)) continue;
    try { cache.set(pr.src, ((await (await fetch(dataUrl(pr.src))).json()) as { trails: Trail[] }).trails); } catch { /* no chart */ }
  }
}

/** d3's tick step (d3-array tickIncrement): 1, 2 or 5 times a power of ten, about `count` ticks over [a, b]. */
export function niceTicks(a: number, b: number, count = 5): number[] {
  const raw = (b - a) / count, p = Math.pow(10, Math.floor(Math.log10(raw))), e = raw / p;
  const step = (e >= Math.sqrt(50) ? 10 : e >= Math.sqrt(10) ? 5 : e >= Math.sqrt(2) ? 2 : 1) * p;
  const out: number[] = [];
  for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

export function drawProfile(g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, w: number, h: number, format: Format, pr: StepProfile, km: number, alpha: number, lang: 'ro' | 'en', at?: { y: number; w: number; x?: number }) {
  const t = cache.get(pr.src)?.find((x) => x.id === pr.trail);
  if (!t || t.profile.length < 2 || alpha <= 0.002) return;
  const s = safeInsets(format), u = Math.min(w, h) / 1080;
  // 15:32: smaller and in the tourist map's tone: ~22 % wide, ~170 px at 1080 (wider on the tall formats).
  const bw = format === '16x9' ? w * 0.22 : w * 0.6, bh = 170 * (Math.min(w, h) / 1080);
  // 17:00 (the test export): on 9:16 the chart sat under the 3-line caption: lifted over it
  const bottom = shortRoom(w, h, format).bottom - 8 * u - (format === '9x16' ? 240 * u : format === '4x5' ? 140 * u : 0);
  // The chart at the bottom left, over the line, under the card. 17:25: with a legend on the step, the chart
  // right under it, the same column and width (one text zone)
  const box = at ? { x: at.x ?? s.left * w, y: at.y, w: Math.max(at.w, format === '16x9' ? w * 0.17 : at.w), h: bh } : { x: s.left * w, y: bottom - bh, w: bw, h: bh };
  const m = { l: 54 * u, r: 14 * u, t: 26 * u, b: 26 * u };
  const iw = box.w - m.l - m.r, ih = box.h - m.t - m.b, X0 = box.x + m.l, Y0 = box.y + m.t;
  const d0 = t.profile[0][0], d1 = t.profile[t.profile.length - 1][0];
  const e0 = Math.min(...t.profile.map((p) => p[1])), e1 = Math.max(...t.profile.map((p) => p[1]));
  const yt = niceTicks(e0, e1, 4), ylo = Math.min(e0, yt[0] ?? e0), yhi = Math.max(e1, yt[yt.length - 1] ?? e1);
  const xs = (d: number) => X0 + ((d - d0) / (d1 - d0 || 1)) * iw, ys = (e: number) => Y0 + ih - ((e - ylo) / (yhi - ylo || 1)) * ih;
  g.save(); g.globalAlpha = alpha;
  g.fillStyle = '#fbf6ea'; g.fillRect(box.x, box.y, box.w, box.h); g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, u); g.strokeRect(box.x, box.y, box.w, box.h);
  // The area, then the line in the trail's mark color.
  g.beginPath(); g.moveTo(xs(d0), ys(ylo)); for (const [d, e] of t.profile) g.lineTo(xs(d), ys(e)); g.lineTo(xs(d1), ys(ylo)); g.closePath();
  const hot = pr.color; if (hot) { g.save(); g.globalAlpha = alpha * 0.22; g.fillStyle = hot; g.fill(); g.restore(); } else { g.fillStyle = 'rgba(92,74,58,0.18)'; g.fill(); }
  g.beginPath(); t.profile.forEach(([d, e], i) => (i ? g.lineTo(xs(d), ys(e)) : g.moveTo(xs(d), ys(e))));
  g.strokeStyle = hot ?? '#4a3f35'; g.lineWidth = (hot ? 2.4 : 1.5) * u; g.lineJoin = 'round'; g.stroke();
  // The axes: gray, five nice ticks, bold labels; "Elevation" up the left.
  const fs = Math.max(11, Math.round(13 * u));
  g.strokeStyle = '#4a3f35'; g.lineWidth = Math.max(1, 0.8 * u); g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X0, Y0 + ih); g.lineTo(X0 + iw, Y0 + ih); g.stroke();
  g.fillStyle = '#4a3f35'; g.font = `400 ${fs}px Inter, "Noto Sans", sans-serif`;
  g.textAlign = 'right'; g.textBaseline = 'middle';
  for (const v of yt) { if (v < ylo || v > yhi) continue; g.fillText(`${v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')} m`, X0 - 6 * u, ys(v)); }
  g.textAlign = 'center'; g.textBaseline = 'top';
  for (const v of niceTicks(d0, d1, 5)) g.fillText(`${v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US')} km`, xs(v), Y0 + ih + 6 * u);
  // A / A' over the chart's ends in Cormorant SC; no rotated axis title (the values carry "m"; it sat over them).
  if (pr.ends) { g.font = `600 ${Math.round(fs * 1.4)}px "Cormorant SC", serif`; g.textBaseline = 'bottom'; g.textAlign = 'left'; g.fillText(pr.ends[0], X0, Y0 - 2 * u); g.textAlign = 'right'; g.fillText(pr.ends[1], X0 + iw, Y0 - 2 * u); }
  else { g.font = `600 ${Math.round(fs * 1.15)}px "Cormorant SC", serif`; g.textBaseline = 'bottom'; g.textAlign = 'left'; const tx0 = X0 - m.l + 10 * u + (hot ? 26 * u : 0); if (hot) { g.save(); g.strokeStyle = hot; g.lineWidth = 3.5 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(X0 - m.l + 10 * u, Y0 - 4 * u - fs * 0.45); g.lineTo(X0 - m.l + 28 * u, Y0 - 4 * u - fs * 0.45); g.stroke(); g.restore(); } g.fillText(`${pr.title?.[lang] ?? text(lang, 'clipDraw.elevation')} (m)`, tx0, Y0 - 4 * u); }
  void lang;
  if (pr.still) { g.restore(); return; }
  // The focus: a dashed line and the marker at the walker's distance.
  // `km`: the walker's km along the trail, or with `sweep` the share of the profile crossed (0..1).
  const dk = pr.sweep ? d0 + Math.min(1, Math.max(0, km)) * (d1 - d0) : Math.min(d1, Math.max(d0, d0 + km));
  let e = t.profile[0][1];
  for (let i = 1; i < t.profile.length; i++) if (t.profile[i][0] >= dk) { const [da, ea] = t.profile[i - 1], [db, eb] = t.profile[i]; e = ea + ((dk - da) / (db - da || 1)) * (eb - ea); break; }
  g.strokeStyle = '#777'; g.lineWidth = 2 * u; g.setLineDash([3 * u, 3 * u]); g.beginPath(); g.moveTo(xs(dk), Y0); g.lineTo(xs(dk), Y0 + ih); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#f1f3f3'; g.strokeStyle = '#777'; g.lineWidth = 3 * u; g.beginPath(); g.arc(xs(dk), ys(e), 6 * u, 0, Math.PI * 2); g.fill(); g.stroke();
  g.restore();
}
