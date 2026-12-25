// The mapped green areas per OpenStreetMap neighborhood.
// A circle at the centroid of each neighborhood, its AREA the hectares mapped in it; the circles fly from their places on the map into a circle pack (a chart, not to scale on the map), where
// each neighborhood holds small circles by kind, then fly back. Pure here (layout, clock, positions); ui/clip-overlay/green-districts-draw.ts draws it. The rows come from the manifest
// (`green_districts.rows`: [name, lng, lat, ha, parks, playgrounds, sports, recreation, objects], pipeline step green-districts); a neighborhood with no mapped green area stays, as a hollow ring.
import type { Story } from './stories';

export const KINDS = ['parks', 'playgrounds', 'sports', 'recreation'] as const;
export type Kind = (typeof KINDS)[number];
export interface DistrictRow { name: string; lng: number; lat: number; ha: number; kinds: Record<Kind, number>; objects: number }
export interface Circle { x: number; y: number; r: number }

export function rowsOf(manifest: unknown): DistrictRow[] {
  const raw = (manifest as Record<string, { stats?: Record<string, unknown> }> | null)?.green_districts?.stats?.rows;
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[][]).filter((r) => typeof r[0] === 'string' && [r[1], r[2], r[3]].every((x) => typeof x === 'number'))
    .map((r) => ({ name: r[0] as string, lng: r[1] as number, lat: r[2] as number, ha: r[3] as number, kinds: { parks: Number(r[4]), playgrounds: Number(r[5]), sports: Number(r[6]), recreation: Number(r[7]) }, objects: Number(r[8]) }));
}

/** The radius of a circle for `ha` hectares in the layout's units: the area is the value. A neighborhood with none is a hollow ring of this radius (never a filled circle, never missing). */
export const unitR = (ha: number) => Math.sqrt(ha);
export const EMPTY_R = 0.3;
export const radiusOf = (ha: number) => (ha > 0 ? unitR(ha) : EMPTY_R);

/** Greedy tangent packing, deterministic: the circles in the order given (largest first); each new one goes where it touches two placed circles (or one) without overlap, at the place nearest the
 *  centre of what is placed. `gap` units between circles. */
export function packCircles(radii: number[], gap = 0): Circle[] {
  const out: Circle[] = [];
  const free = (c: Circle) => out.every((o) => Math.hypot(o.x - c.x, o.y - c.y) >= o.r + c.r + gap - 1e-9);
  radii.forEach((r, i) => {
    if (i === 0) { out.push({ x: 0, y: 0, r }); return; }
    const cx = out.reduce((a, c) => a + c.x * c.r * c.r, 0) / out.reduce((a, c) => a + c.r * c.r, 0), cy = out.reduce((a, c) => a + c.y * c.r * c.r, 0) / out.reduce((a, c) => a + c.r * c.r, 0);
    const cand: Circle[] = [];
    for (const a of out) { const d = a.r + r + gap; for (let k = 0; k < 24; k++) cand.push({ x: a.x + d * Math.cos((k * Math.PI) / 12), y: a.y + d * Math.sin((k * Math.PI) / 12), r }); }
    for (let a = 0; a < out.length; a++) for (let b = a + 1; b < out.length; b++) {
      const A = out[a], B = out[b], da = A.r + r + gap, db = B.r + r + gap, d = Math.hypot(B.x - A.x, B.y - A.y);
      if (d > da + db || d < Math.abs(da - db) || d === 0) continue;
      const t = (da * da - db * db + d * d) / (2 * d), h = Math.sqrt(Math.max(0, da * da - t * t)), ux = (B.x - A.x) / d, uy = (B.y - A.y) / d;
      for (const s of [1, -1]) cand.push({ x: A.x + t * ux - s * h * uy, y: A.y + t * uy + s * h * ux, r });
    }
    const ok = cand.filter(free).sort((p, q) => (Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy)) || p.x - q.x || p.y - q.y);
    out.push(ok[0] ?? { x: cx + (i + 1) * 100, y: cy, r });
  });
  return out;
}
/** The smallest circle (centre at the placed circles' weighted centre, then grown) that holds them all, used to scale the pack to the frame. */
export function enclosing(cs: Circle[]): Circle {
  const w = cs.reduce((a, c) => a + c.r * c.r, 0), x = cs.reduce((a, c) => a + c.x * c.r * c.r, 0) / w, y = cs.reduce((a, c) => a + c.y * c.r * c.r, 0) / w;
  return { x, y, r: Math.max(...cs.map((c) => Math.hypot(c.x - x, c.y - y) + c.r)) };
}

export interface Layout {
  rows: DistrictRow[];
  /** Each neighborhood's circle in the pack (units: sqrt(ha)), centred on the pack's centre; the order of `rows`. */
  pack: Circle[]; /** the pack's own radius */ R: number;
  /** Small circles by kind inside each neighborhood, relative to its centre, in `KINDS` order (absent when the kind has no hectares). */
  inner: (Circle & { kind: Kind })[][]; /** The one factor of the small circles' area: area = q * hectares of the kind, the same everywhere. */ q: number;
}
const memo = new WeakMap<object, Layout>();
export function layoutOf(rows: DistrictRow[]): Layout {
  const hit = memo.get(rows); if (hit) return hit;
  // the order: the largest first (ties by name), the empty last; the same order for the pack and the layers
  const order = rows.map((_, i) => i).sort((a, b) => rows[b].ha - rows[a].ha || rows[a].name.localeCompare(rows[b].name));
  const placed = packCircles(order.map((i) => radiusOf(rows[i].ha)), 0.12), e = enclosing(placed);
  const pack: Circle[] = new Array(rows.length);
  order.forEach((i, k) => { pack[i] = { x: placed[k].x - e.x, y: placed[k].y - e.y, r: placed[k].r }; });
  // the small circles of each: area q * ha_kind, all with one q so that the same hectares are the same size in every neighborhood; q is the largest that holds them all (with a margin)
  const sets = rows.map((r) => KINDS.filter((k) => r.kinds[k] > 0).map((k) => ({ kind: k, ha: r.kinds[k] })));
  const unit = sets.map((s) => { if (!s.length) return null; const p = packCircles(s.map((x) => unitR(x.ha)), 0.05), en = enclosing(p); return { p, en }; });
  let q = Infinity;
  rows.forEach((r, i) => { const u = unit[i]; if (u && r.ha > 0) q = Math.min(q, (0.9 * unitR(r.ha) / u.en.r) ** 2); });
  if (!Number.isFinite(q)) q = 0;
  const inner = rows.map((_, i) => { const u = unit[i], s = Math.sqrt(q); return u ? u.p.map((c, k) => ({ x: (c.x - u.en.x) * s, y: (c.y - u.en.y) * s, r: c.r * s, kind: sets[i][k].kind })) : []; });
  const out = { rows, pack, R: e.r, inner, q }; memo.set(rows, out); return out;
}

/** The step's clock (seconds): the circles come in on the map, fly into the pack, the small circles come in, the pause, the small circles go, the circles fly back, the hold. */
// The pause on the pack 3.8 -> 8 s
export const T = { appear: 0.5, morph: 1.4, inner: 0.4, hold: 8.0, innerOut: 0.3, back: 1.4, end: 0.2 };
export const T_TOTAL = T.appear + T.morph + T.inner + T.hold + T.innerOut + T.back + T.end;
export const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export interface Phase { /** 0 at the geographic places, 1 in the pack */ morph: number; /** the circles' opacity on the map */ circles: number; /** the small circles' opacity */ inner: number; /** the veil under the pack (the map dimmed), 0..1 */ veil: number; /** the chart's own notes (not to scale, the outside hectares) */ note: number }
/** The phase at `u` seconds of the step. Under reduced motion nothing flies: the map and the pack alternate with a cross-fade (`morph` is 0 or 1, the opacities carry the fade). */
export function phaseAt(u: number, reduced = false): Phase {
  const t1 = T.appear, t2 = t1 + T.morph, t3 = t2 + T.inner, t4 = t3 + T.hold, t5 = t4 + T.innerOut, t6 = t5 + T.back;
  const circles = smooth(u / T.appear) * (1 - smooth((u - t6 - T.end * 0.4) / (T.end * 0.6)));
  if (reduced) {
    const toPack = smooth((u - t1) / 0.4) * (1 - smooth((u - t4) / 0.4));
    return { morph: toPack > 0.5 ? 1 : 0, circles: circles * (1 - toPack), inner: toPack * smooth((u - t2) / 0.3) * (1 - smooth((u - t4) / 0.3)), veil: toPack, note: toPack };
  }
  const m = u < t1 ? 0 : u < t2 ? ease((u - t1) / T.morph) : u < t4 ? 1 : u < t6 ? 1 - ease((u - t5) / T.back) : 0;
  const inner = smooth((u - t2) / T.inner) * (1 - smooth((u - t4) / T.innerOut));
  return { morph: m, circles, inner, veil: Math.min(1, m * 1.4), note: smooth((u - t1) / 0.6) * (1 - smooth((u - t5 - 0.4) / 0.4)) };
}

/** The step's district-pack spec and the second of the step at `time`; null on a step without one. */
export function districtPackOf(clip: Pick<Story, 'steps'>, time: number): { u: number } | null {
  let start = 0;
  for (const st of clip.steps) {
    if (st.clip === false) continue;
    if (time < start + st.duration || st === clip.steps[clip.steps.length - 1]) return (st as { districtPack?: object }).districtPack ? { u: time - start } : null;
    start += st.duration;
  }
  return null;
}
