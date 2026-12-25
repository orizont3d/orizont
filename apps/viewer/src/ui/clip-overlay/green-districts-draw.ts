// The neighborhoods' circles in the clip frame (core/green-districts.ts has the layout and the clock). On the map each
// circle stands at the centroid of its neighborhood (the map's own projection), its area the hectares mapped there;
// they fly into a circle pack under a veil that dims the map (a chart, not to scale on the map), hold small circles by
// kind in the same greens, and fly back. A neighborhood with no mapped green area is a hollow ring, never missing. One
// thing moves at a time: the camera of this step is still. Under reduced motion nothing flies: the map and the pack
// alternate with a cross-fade.
import { KIT_GREEN, KIT_GREEN_DARK, KIT_RAMP } from '../../core/kit-colors';
import { KINDS, layoutOf, phaseAt, radiusOf, rowsOf, unitR, type Circle, type DistrictRow, type Layout } from '../../core/green-districts';
import { fillMarked } from '@orizont3d/data/manifest';
import { drawMarked } from '../marked-text';
import type { Story, StoryStep } from '../../core/stories';
import type { Lang } from '../../core/types';
import type { Format } from '../../core/series-cards';
import type { CardColors } from '../draw-cards';
import { drawSizeLegend, drawSwatchLegend } from '../gap-legend';
import { legendFoot } from '../clip-short';
import type { Ctx } from './step-at-time';

export interface DistrictsFrame { manifest: unknown; project?: (p: [number, number]) => [number, number] | null; grow?: boolean; captions?: boolean }
export const KIND_LABELS: Record<Lang, Record<(typeof KINDS)[number], string>> = {
  en: { parks: 'Parks and gardens', playgrounds: 'Playgrounds', sports: 'Sports grounds', recreation: 'Recreation and other green' },
  ro: { parks: 'Parcuri și grădini', playgrounds: 'Locuri de joacă', sports: 'Terenuri de sport', recreation: 'Agrement și alte spații verzi' },
};
export const NOT_TO_SCALE: Record<Lang, string> = { en: 'Chart, not to scale on the map', ro: 'Grafic, nu la scara hărții' };

/** The scales of a frame: px per unit of radius on the map (the largest circle 4.5 % of the frame's height) and in the pack (the pack's own radius). */
export function scalesOf(w: number, h: number, L: Layout) {
  const max = Math.max(...L.rows.map((r) => r.ha), 0.01);
  return { kmap: (0.045 * h) / unitR(max), kpack: Math.min(0.37 * h, 0.44 * w) / L.R, center: [w / 2, h * 0.47] as [number, number] };
}
export interface Placed { row: DistrictRow; x: number; y: number; r: number; empty: boolean }
/** Where each circle is at morph `m` (0 on the map, 1 in the pack); a neighborhood the map cannot place (off the view) has no geographic place and rests at its pack place. */
export function placed(w: number, h: number, L: Layout, project: DistrictsFrame['project'], m: number): Placed[] {
  const s = scalesOf(w, h, L);
  return L.rows.map((row, i) => {
    const pk: Circle = { x: s.center[0] + L.pack[i].x * s.kpack, y: s.center[1] + L.pack[i].y * s.kpack, r: L.pack[i].r * s.kpack };
    const g = project ? project([row.lng, row.lat]) : null;
    const geo: Circle = g ? { x: g[0] * w, y: g[1] * h, r: radiusOf(row.ha) * s.kmap } : pk;
    return { row, x: geo.x + (pk.x - geo.x) * m, y: geo.y + (pk.y - geo.y) * m, r: geo.r + (pk.r - geo.r) * m, empty: row.ha <= 0 };
  });
}

export function drawGreenDistricts(g: Ctx, w: number, h: number, format: Format, p: { step: StoryStep; clip: Story; u: number; quiet: number; lang: Lang; colors: CardColors; rows: number; f: DistrictsFrame }): boolean {
  const { step, u, quiet, lang, colors, f } = p;
  const rows = rowsOf(f.manifest);
  if (!step.districtPack || !rows.length) return false;
  const L = layoutOf(rows), reduced = f.grow === false, ph = phaseAt(u, reduced), S = h / 1080, minR = 1.8 * S;
  if (ph.circles <= 0 && ph.veil <= 0) return false;
  g.save();
  if (ph.veil > 0) { g.globalAlpha = 0.82 * ph.veil * quiet; g.fillStyle = colors.panel; g.fillRect(0, 0, w, h); }
  // the circles: one state, or (reduced motion) both states cross-faded
  const states: { m: number; a: number }[] = reduced ? [{ m: 0, a: ph.circles }, { m: 1, a: Math.max(ph.veil, ph.inner) }] : [{ m: ph.morph, a: ph.circles }];
  for (const st of states) {
    if (st.a <= 0) continue;
    const pl = placed(w, h, L, f.project, st.m);
    pl.forEach((c, i) => {
      const r = Math.max(c.r, minR);
      g.beginPath(); g.arc(c.x, c.y, r, 0, Math.PI * 2);
      if (c.empty) { g.globalAlpha = 0.9 * st.a * quiet; g.setLineDash([4 * S, 3 * S]); g.strokeStyle = KIT_GREEN_DARK; g.lineWidth = Math.max(1.2, 1.4 * S); g.stroke(); g.setLineDash([]); return; }
      g.globalAlpha = (0.55 - 0.3 * ph.inner * st.m) * st.a * quiet; g.fillStyle = KIT_GREEN; g.fill();
      g.globalAlpha = 0.95 * st.a * quiet; g.strokeStyle = KIT_GREEN_DARK; g.lineWidth = Math.max(1, 1.3 * S); g.stroke();
      void i;
    });
    // the small circles by kind, inside each neighborhood of the pack
    if (st.m >= 0.999 && ph.inner > 0) {
      const s = scalesOf(w, h, L);
      L.inner.forEach((cs, i) => cs.forEach((c) => {
        g.globalAlpha = ph.inner * st.a * quiet; g.fillStyle = KIND_COLOR[c.kind]; g.strokeStyle = KIT_GREEN_DARK; g.lineWidth = Math.max(0.8, S);
        g.beginPath(); g.arc(s.center[0] + (L.pack[i].x + c.x) * s.kpack, s.center[1] + (L.pack[i].y + c.y) * s.kpack, Math.max(c.r * s.kpack, 1.2 * S), 0, Math.PI * 2); g.fill(); g.stroke();
      }));
    }
    // direct labels on the circles that hold them, the empty ones' "0 ha mapped" only where it fits without touching a circle or another label
    if (st.m >= 0.999 && ph.note > 0.01) labels(g, h, pl, colors, lang, ph.note * st.a * quiet);
  }
  // the chart's own notes, at the top
  if (ph.note > 0.01) {
    const size = Math.max(18 * S, h * 0.0167), a = ph.note * quiet;
    g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = colors.text;
    drawMarked(g, NOT_TO_SCALE[lang], w / 2, h * 0.075, 'center', `700 ${size}px ${colors.ui}`, colors.panel);
    const note = step.districtPack.note?.[lang], txt = note ? fillMarked(note, f.manifest as never, lang, null) : '';
    if (txt && !/\{[\w-]+\.[\w-]+\}/.test(txt)) { g.fillStyle = colors.secondary; drawMarked(g, txt, w / 2, h * 0.075 + size * 1.5, 'center', `500 ${size}px ${colors.ui}`, colors.panel); }
  }
  g.restore();
  // the legends: the size legend (hollow circles, dotted lines, the real maximum), the kinds while the pack shows them
  const foot = legendFoot(w, h, format, f.captions, p.rows), alpha = Math.max(ph.circles, ph.veil) * quiet;
  if (alpha > 0) {
    const sc = scalesOf(w, h, L), kNow = sc.kmap + (sc.kpack - sc.kmap) * ph.morph;
    const max = Math.max(...rows.map((r) => r.ha)), vals = [...new Set([Math.round(max), 10, 1].filter((v) => v <= max + 0.5))];
    const circles = vals.map((v) => ({ r: (kNow * unitR(v)) / S, value: v, text: String(v) }));
    if (ph.inner > 0.01) drawSwatchLegend(g, w, h, format, lang === 'ro' ? 'Tipuri' : 'Kinds', KINDS.map((kd) => ({ label: KIND_LABELS[lang][kd], color: KIND_COLOR[kd], kind: 'poly' })), colors, ph.inner * quiet);
    drawSizeLegend(g, w, h, format, { label: lang === 'ro' ? 'Hectare cartate în cartier' : 'Hectares mapped in the neighborhood', color: KIT_GREEN, circles, unit: 'ha', scale: S }, colors, alpha, foot);
  }
  return true;
}
/** The four kinds in the leaf palette's shades (no other color). */
export const KIND_COLOR: Record<(typeof KINDS)[number], string> = { parks: KIT_RAMP[3], sports: KIT_RAMP[2], playgrounds: KIT_RAMP[1], recreation: KIT_RAMP[0] };

function labels(g: Ctx, h: number, pl: Placed[], c: CardColors, lang: Lang, alpha: number) {
  const size = Math.max(18 * (h / 1080), h * 0.0167), taken: { x: number; y: number; w: number; h: number }[] = [];
  g.globalAlpha = alpha; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const halo = (t: string, x: number, y: number, font: string) => { g.font = font; g.lineWidth = size * 0.3; g.strokeStyle = c.panel; g.strokeText(t, x, y); g.fillStyle = c.text; g.fillText(t, x, y); };
  for (const p of pl) {
    if (p.empty) continue;
    const ha = `${p.row.ha >= 10 ? Math.round(p.row.ha) : p.row.ha} ha`;
    g.font = `700 ${size}px ${c.ui}`; const nw = g.measureText(p.row.name).width;
    if (nw > p.r * 1.8) continue;
    halo(p.row.name, p.x, p.y - size * 0.6, `700 ${size}px ${c.ui}`); halo(ha, p.x, p.y + size * 0.6, `500 ${size}px ${c.ui}`);
    taken.push({ x: p.x - nw / 2, y: p.y - size * 1.2, w: nw, h: size * 2.4 });
  }
  const text = lang === 'ro' ? '0 ha cartate' : '0 ha mapped';
  g.font = `500 ${size}px ${c.ui}`; const tw = g.measureText(text).width;
  for (const p of pl) {
    if (!p.empty) continue;
    const box = { x: p.x - tw / 2, y: p.y + p.r + size * 0.2, w: tw, h: size * 1.2 };
    const hit = (b: { x: number; y: number; w: number; h: number }) => box.x < b.x + b.w && b.x < box.x + box.w && box.y < b.y + b.h && b.y < box.y + box.h;
    const clear = pl.every((o) => { const bx = { x: o.x - o.r, y: o.y - o.r, w: 2 * o.r, h: 2 * o.r }; return o === p || !hit(bx); }) && !taken.some(hit);
    if (!clear) continue;
    halo(text, p.x, box.y + box.h / 2, `500 ${size}px ${c.ui}`); taken.push(box);
  }
}
