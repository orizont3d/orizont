// The stop's
// quiz popup drawn INTO the map, a symbol anchored beside the "?" on the building (its image repainted when its state
// changes), so the map's own canvas carries it: the export records it as it records the map, Play and the app show the
// same thing. In the app its buttons answer a click (hit-tested on the image), in the clip the clock answers.
import type { GeoJSONSource, Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import type { AskPop } from '../core/quiz-clip';

export type { AskPop };

const SRC = 'od-ask-pop', LAYER = 'fx:ask-pop', IMG = 'od-ask-pop';
/** The popup's size in CSS pixels at the map's scale 1, painted at PR device pixels a pixel. */
const W = 300, PR = 2, PAD = 14, BTN_H = 34, GAP = 6, TIP = 10, OFFSET = 26;
const C = { ink: '#0f2a3a', ink2: '#3d5566', sea: '#0e7c86', coral: '#e2603c', line: '#d9d2c3' };
const SANS = 'Inter, system-ui, sans-serif';

/** The card's left edge in the image: after the tip when it stands right of the "?", at 0 when left of it. */
const cardX = (p: AskPop) => (p.side === 'left' ? 0 : TIP);

function wrap(g: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const w of text.split(/\s+/)) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > width && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line);
  return out.slice(0, max);
}

/** The button rows (CSS px, from the image's top-left), for drawing and for the hit test. */
function layout(p: AskPop, g: CanvasRenderingContext2D) {
  const x = cardX(p) + PAD, w = W - TIP - 2 * PAD, top = PAD + 46;
  const rows = p.options.map((_, k) => ({ x, y: top + k * (BTN_H + GAP), w, h: BTN_H }));
  let h = top + p.options.length * (BTN_H + GAP) + PAD - GAP;
  let lines: string[] = [];
  if (p.name) { g.font = `400 13px ${SANS}`; lines = p.text ? wrap(g, p.text, w, 4) : []; h += 8 + 20 + lines.length * 17; }
  const next = p.next ? { x, y: h - PAD + 10, w, h: BTN_H } : null;
  if (next) h += 10 + BTN_H;
  return { rows, h, lines, next };
}

function paint(p: AskPop): { data: ImageData; w: number; h: number } {
  const probe = new OffscreenCanvas(1, 1).getContext('2d')! as unknown as CanvasRenderingContext2D;
  const L = layout(p, probe), w = W, h = L.h;
  const c = new OffscreenCanvas(w * PR, h * PR), g = c.getContext('2d')! as unknown as CanvasRenderingContext2D;
  g.scale(PR, PR); g.textBaseline = 'middle';
  // the card with its tip on the left, pointing at the "?" (a MapLibre popup's shape), a soft shadow
  g.save(); g.shadowColor = 'rgba(0,0,0,0.22)'; g.shadowBlur = 10; g.shadowOffsetY = 2;
  const cx = cardX(p), left = p.side === 'left';
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(cx, 0, w - TIP, h, 12); g.fill();
  g.beginPath();
  if (left) { g.moveTo(w - TIP - 1, h / 2 - TIP); g.lineTo(w, h / 2); g.lineTo(w - TIP - 1, h / 2 + TIP); }
  else { g.moveTo(TIP + 1, h / 2 - TIP); g.lineTo(0, h / 2); g.lineTo(TIP + 1, h / 2 + TIP); }
  g.closePath(); g.fill(); g.restore();
  g.fillStyle = C.coral; g.beginPath(); g.roundRect(cx, 0, 4, h, [12, 0, 0, 12]); g.fill();
  g.textAlign = 'left'; g.fillStyle = C.sea; g.font = `700 11px ${SANS}`; g.fillText(p.kicker, cx + PAD, PAD + 7);
  g.fillStyle = C.ink; g.font = `750 17px ${SANS}`; g.fillText(p.title, cx + PAD, PAD + 28);
  L.rows.forEach((r, k) => {
    const right = k === p.answer, lit = right ? p.revealed : 0, wrong = p.wrong === k;
    g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, r.h / 2); g.fill();
    g.lineWidth = 1; g.strokeStyle = wrong ? C.coral : C.line; g.stroke();
    if (lit > 0) { g.save(); g.globalAlpha = lit; g.fillStyle = C.sea; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, r.h / 2); g.fill(); g.restore(); }
    const on = lit > 0.5, muted = p.revealed > 0 && !right;
    g.fillStyle = on ? '#ffffff' : wrong ? C.coral : C.sea; g.font = `800 14px ${SANS}`; g.fillText(String.fromCharCode(65 + k), r.x + 14, r.y + r.h / 2);
    g.fillStyle = on ? '#ffffff' : wrong ? C.coral : muted ? C.ink2 : C.ink; g.font = `650 14px ${SANS}`; g.fillText(p.options[k], r.x + 34, r.y + r.h / 2);
    if (on) { g.textAlign = 'right'; g.fillText('✓', r.x + r.w - 14, r.y + r.h / 2); g.textAlign = 'left'; }
  });
  if (p.name) {
    const y0 = L.rows[L.rows.length - 1].y + BTN_H + 8;
    g.fillStyle = C.ink; g.font = `750 15px ${SANS}`; g.fillText(p.name, cx + PAD, y0 + 10);
    g.fillStyle = C.ink2; g.font = `400 13px ${SANS}`; L.lines.forEach((l, k) => g.fillText(l, cx + PAD, y0 + 28 + k * 17));
  }
  if (L.next && p.next) {
    const r = L.next;
    g.fillStyle = p.press ? '#0a5f67' : C.sea; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, r.h / 2); g.fill();
    g.fillStyle = '#ffffff'; g.font = `700 14px ${SANS}`; g.textAlign = 'center'; g.fillText(`${p.next}  →`, r.x + r.w / 2, r.y + r.h / 2); g.textAlign = 'left';
  }
  return { data: g.getImageData(0, 0, w * PR, h * PR), w, h };
}

const last = new WeakMap<MLMap, { key: string; h: number; pop: AskPop | null }>();
/** Sized with the frame as the cards are (they scale with its
 *  height): 1.45 times its CSS size at 1080 px tall, never under 1. */
const sizeK = (m: MLMap) => Math.max(1, (m.getContainer().clientHeight / 1080) * 1.45);

/** Shows (or, with null, hides) the quiz popup on the map; repainted only when its look changes. */
export function setAskPop(m: MLMap, p: AskPop | null) {
  if (!m.getStyle()) return;
  const was = last.get(m);
  if (!p) {
    if (was?.pop) (m.getSource(SRC) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] });
    last.set(m, { key: '', h: 0, pop: null });
    return;
  }
  // the side: right of the "?" unless that runs past the frame's right edge (with a margin against flicker, as the original globe's popup)
  if (!p.side) {
    const x = m.project(p.at).x, w = m.getContainer().clientWidth, wasLeft = was?.pop?.side === 'left';
    p = { ...p, side: x + OFFSET + W > w * (wasLeft ? 0.95 : 1) ? 'left' : 'right' };
  }
  const key = JSON.stringify({ ...p, revealed: Math.round(p.revealed * 20) / 20, opacity: 0, scale: 0, at: 0 });
  if (was?.key !== key) {
    const img = paint(p);
    if (m.hasImage(IMG)) { if (was && was.h === img.h) m.updateImage(IMG, img.data); else { m.removeImage(IMG); m.addImage(IMG, img.data, { pixelRatio: PR }); } }
    else m.addImage(IMG, img.data, { pixelRatio: PR });
    last.set(m, { key, h: img.h, pop: p });
  } else last.set(m, { ...was, pop: p });
  if (!m.getSource(SRC)) m.addSource(SRC, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  if (!m.getLayer(LAYER)) m.addLayer({ id: LAYER, type: 'symbol', source: SRC, layout: { 'icon-image': IMG, 'icon-anchor': ['get', 'anchor'] as never, 'icon-offset': ['get', 'off'] as never, 'icon-size': ['get', 's'] as never, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport' }, paint: { 'icon-opacity': ['get', 'o'] as never } });
  else if (m.getLayersOrder().at(-1) !== LAYER) m.moveLayer(LAYER);
  (m.getSource(SRC) as GeoJSONSource).setData({ type: 'Feature', properties: { o: p.opacity, s: (p.scale ?? 1) * sizeK(m), anchor: p.side === 'left' ? 'right' : 'left', off: [p.side === 'left' ? -(OFFSET - TIP) : OFFSET - TIP, 0] }, geometry: { type: 'Point', coordinates: p.at } });
}

/** The option under a click on the popup (the app), or null. */
export function askOptionAt(m: MLMap, e: MapMouseEvent): number | 'next' | null {
  const s = last.get(m);
  if (!s?.pop) return null;
  const k = sizeK(m), a = m.project(s.pop.at), x0 = s.pop.side === 'left' ? a.x - ((OFFSET - TIP) + W) * k : a.x + (OFFSET - TIP) * k;
  const x = (e.point.x - x0) / k, y = (e.point.y - (a.y - (s.h * k) / 2)) / k;
  const probe = new OffscreenCanvas(1, 1).getContext('2d')! as unknown as CanvasRenderingContext2D;
  const L = layout(s.pop, probe), inside = (r: { x: number; y: number; w: number; h: number }) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  if (L.next && inside(L.next)) return 'next';
  const row = L.rows.findIndex(inside);
  return row >= 0 ? row : null;
}

/** The centre of "Go to next stop" from the popup's anchor (the "?"), in the map's CSS pixels at scale 1 (the clip's
 *  pointer goes there), or null without it. */
export function askNextOffset(p: AskPop, k = 1): [number, number] | null {
  const probe = new OffscreenCanvas(1, 1).getContext('2d')! as unknown as CanvasRenderingContext2D;
  const L = layout(p, probe);
  if (!L.next) return null;
  const x0 = p.side === 'left' ? -(OFFSET - TIP) - W : OFFSET - TIP;
  return [(x0 + L.next.x + L.next.w * 0.62) * k, (-L.h / 2 + L.next.y + L.next.h / 2) * k];
}
export const ASK_POP_LAYER = LAYER;

/** Where an option (or "Go to next stop") of the popup shown now stands on the map, in its CSS pixels; null if none. */
export function askOptionPoint(m: MLMap, k: number | 'next'): { x: number; y: number } | null {
  const s = last.get(m);
  if (!s?.pop) return null;
  const sk = sizeK(m), a = m.project(s.pop.at), x0 = s.pop.side === 'left' ? a.x - ((OFFSET - TIP) + W) * sk : a.x + (OFFSET - TIP) * sk;
  const probe = new OffscreenCanvas(1, 1).getContext('2d')! as unknown as CanvasRenderingContext2D;
  const L = layout(s.pop, probe), r = k === 'next' ? L.next : L.rows[k];
  if (!r) return null;
  return { x: x0 + (r.x + r.w * 0.62) * sk, y: a.y - (s.h * sk) / 2 + (r.y + r.h / 2) * sk };
}
