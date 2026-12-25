import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PT, PT_TOTAL, SUBTHEMES, isEnv, petitionGroupsOf, petitionLayoutOf, petitionPackOf, petitionPhaseAt, petitionRowsOf, petitionUnitR } from '../../core/petition-pack';
import { KIT_OTHER, KIT_SUBTHEME } from '../../core/kit-colors';
import { stepLegendItems } from '../../core/step-legend';
import { isOrthogonal } from '../leader';
import { calloutBox, drawPetitionPack, linesFit, mapClusterOf, mapRadius, packFrame, packHeaderBottom, packLabelsOf, placedPetitions, textOn, topLegendBox, LABEL_FLOOR } from './petition-pack-draw';
import { niceDescending, petitionSizeLegendOf } from './petition-size-legend';

// The petitions on the map, then the environment ones in one hierarchical pack by subtheme. A fixture of the shape of
// the manifest's `petitions.stats.pack` (every local petition: [signatures, subtheme index or -1, lng, lat, name en,
// name ro]) and `pack_groups`: 13 environment petitions (6 with a place, 8 with a name) and 6 others (2 with a place).
const pack = [[14175, -1, null, null, null, null], [9007, 1, null, null, 'Tarnița lake', 'Lacul Tarnița'], [5529, 0, 23.58048, 46.72467, 'Făget forest', 'Pădurea Făget'],
  [5085, 2, null, null, 'Recycling', 'Colectare selectivă'], [4531, 0, 23.59802, 46.76927, 'Ștefan cel Mare park', 'Parcul Ștefan cel Mare'], [3666, 1, null, null, 'Someș riverbanks', 'Malurile Someșului'],
  [3000, -1, 23.6, 46.77, null, null], [2951, 0, 23.58989, 46.76852, 'Linden trees, Universității St.', 'Teii de pe str. Universității'], [2450, 3, null, null, 'Ring road vs nature', 'Centura vs natura'],
  [900, -1, null, null, null, null], [497, 2, 23.68971, 46.77417, 'Pata Rât', 'Pata Rât'], [300, -1, 23.57, 46.76, null, null], [63, 0, 23.59631, 46.7719, null, null], [62, 1, null, null, null, null],
  [51, 2, null, null, null, null], [40, -1, null, null, null, null], [39, 3, null, null, null, null], [12, 2, 23.58572, 46.74488, null, null], [5, -1, null, null, null, null]];
const sumOf = (g: number) => pack.filter((r) => r[1] === g).reduce((a, r) => a + (r[0] as number), 0);
const pack_groups = SUBTHEMES.map((id, g) => [id, pack.filter((r) => r[1] === g).length, sumOf(g)]);
const manifest = { petitions: { stats: { local: 19, env_n: 13, env_signatures: 33943, env_small_n: 5, env_small_under: 100, pack, pack_groups } } };
const rows = petitionRowsOf(manifest), groups = petitionGroupsOf(manifest);
const project = (p: [number, number]): [number, number] => [(p[0] - 23.45) / 0.35, (46.85 - p[1]) / 0.18];
const SIZES: [number, number, '16x9' | '4x5' | '9x16'][] = [[1920, 1080, '16x9'], [1080, 1350, '4x5'], [1080, 1920, '9x16']];
const est = (t: string, size: number) => t.length * 0.55 * size;

describe('the petitions: rows and groups from the data', () => {
  it('reads every row (19: 13 environment, 6 others), the names and the groups\' sums from the manifest', () => {
    expect(rows.length).toBe(19); expect(rows.filter(isEnv).length).toBe(13); expect(rows.filter((r) => r.name).length).toBe(8);
    expect(rows[1].name).toEqual({ en: 'Tarnița lake', ro: 'Lacul Tarnița' });
    expect(groups).toEqual([{ id: 'trees', n: 4, sig: 13074 }, { id: 'water', n: 3, sig: 12735 }, { id: 'waste', n: 4, sig: 5645 }, { id: 'other', n: 2, sig: 2489 }]);
  });
  it('a manifest without the keys gives nothing (nothing drawn, nothing invented); a bad subtheme index is dropped', () => {
    expect(petitionRowsOf({ petitions: { stats: {} } })).toEqual([]); expect(petitionRowsOf(null)).toEqual([]); expect(petitionGroupsOf({})).toEqual([]);
    expect(petitionRowsOf({ petitions: { stats: { pack: [[10, 7, null, null], [10, 0.5, null, null], [10, 1, null, null], [10, -2, null, null]] } } }).length).toBe(1);
  });
  it('the names in the clip come from the data only (no name typed in the drawing code)', () => {
    const src = readFileSync(new URL('./petition-pack-draw.ts', import.meta.url), 'utf8');
    for (const r of pack) if (r[4]) { expect(src).not.toContain(r[4] as string); expect(src).not.toContain(r[5] as string); }
  });
});

describe('the hierarchical pack: layout', () => {
  const L = petitionLayoutOf(rows);
  it('area is the signatures, no overlap, each petition inside its subtheme\'s circle, each subtheme inside the outer circle, the gray ones out', () => {
    rows.forEach((r, i) => { const c = L.pack[i]; if (!isEnv(r)) expect(c).toBeUndefined(); else expect(Math.abs((c!.r * c!.r) / Math.max(1, r.sig) - 1)).toBeLessThan(1e-9); });
    const cs = L.pack.filter((c): c is NonNullable<typeof c> => !!c);
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) expect(Math.hypot(cs[a].x - cs[b].x, cs[a].y - cs[b].y)).toBeGreaterThanOrEqual(cs[a].r + cs[b].r - 1e-9);
    rows.forEach((r, i) => { if (!isEnv(r)) return; const c = L.pack[i]!, o = L.groups.find((g) => g.group === r.group)!.c; expect(Math.hypot(c.x - o.x, c.y - o.y) + c.r).toBeLessThanOrEqual(o.r + 1e-9); });
    for (const { c } of L.groups) expect(Math.hypot(c.x - L.outer.x, c.y - L.outer.y) + c.r).toBeLessThanOrEqual(L.outer.r + 1e-9);
    for (let a = 0; a < L.groups.length; a++) for (let b = a + 1; b < L.groups.length; b++) expect(Math.hypot(L.groups[a].c.x - L.groups[b].c.x, L.groups[a].c.y - L.groups[b].c.y)).toBeGreaterThan(L.groups[a].c.r + L.groups[b].c.r);
    expect(L.groups.map((g) => g.group)).toEqual([0, 1, 2, 3]); expect(petitionUnitR(100)).toBe(10);
  });
  it('is deterministic', () => expect(JSON.stringify(petitionLayoutOf(petitionRowsOf(manifest)).pack)).toBe(JSON.stringify(L.pack)));
  it('fits the frame in 16:9, 4:5 and 9:16, under the header and its title line', () => {
    for (const [w, h] of SIZES) {
      const f = packFrame(w, h, rows);
      expect(f.outer.x - f.outer.r - f.colW, `${w}x${h}`).toBeGreaterThanOrEqual(0); expect(f.outer.x + f.outer.r + f.colW).toBeLessThanOrEqual(w);
      expect(f.titleY - f.size * 1.2).toBeGreaterThanOrEqual(packHeaderBottom(h)); expect(f.outer.y + f.outer.r).toBeLessThanOrEqual(h * 0.72 + 1e-6);
    }
  });
});

describe('the names and the subthemes\' labels', () => {
  for (const [w, h, format] of SIZES) for (const lang of ['en', 'ro'] as const) {
    it(`${w}x${h} ${lang}: every name fits its circle (font >= the 14 px floor at 1080p) or sits beside the pack with an orthogonal pin; no label meets another, the top-left legend, the header or the frame`, () => {
      const avoid = topLegendBox(w, h, format, lang), lab = packLabelsOf(w, h, rows, groups, lang, est, [avoid]), f = packFrame(w, h, rows), L = petitionLayoutOf(rows);
      const named = rows.map((_, i) => i).filter((i) => rows[i].name);
      for (const i of named) {
        const inn = lab.inside.find((x) => x.i === i), out = lab.callouts.find((x) => x.kind === 'name' && x.i === i);
        expect(!!inn !== !!out, `row ${i}`).toBe(true);
        if (inn) { const c = L.pack[i]!; expect(inn.size).toBeGreaterThanOrEqual(LABEL_FLOOR * (h / 1080) - 1e-9); expect(linesFit(inn.lines, inn.size, c.r * f.k, est)).toBe(true); expect(inn.lines.join(' ')).toContain(rows[i].name![lang].split(' ')[0]); }
      }
      expect(lab.callouts.filter((c) => c.kind === 'group').length).toBe(4);
      const boxes = lab.callouts.map(calloutBox);
      lab.callouts.forEach((c, j) => {
        expect(c.clear, `${c.lines.join('/')}`).toBe(true);
        expect(isOrthogonal(c.pin)).toBe(true);
        const t = c.target, p0 = c.pin[0]; expect(Math.abs(Math.hypot(p0[0] - t.x, p0[1] - t.y) - t.r)).toBeLessThan(1e-6);   // the pin leaves the target's edge
        const b = boxes[j];
        expect(b.x0 < avoid.x1 && avoid.x0 < b.x1 && b.y0 < avoid.y1 && avoid.y0 < b.y1).toBe(false);
        expect(b.y0).toBeGreaterThanOrEqual(packHeaderBottom(h)); expect(b.x0).toBeGreaterThanOrEqual(0); expect(b.x1).toBeLessThanOrEqual(w);
        // beside the pack: never over the outer circle
        expect(Math.max(b.x0 - f.outer.x, 0, f.outer.x - b.x1) ** 2 + Math.max(b.y0 - f.outer.y, 0, f.outer.y - b.y1) ** 2).toBeGreaterThanOrEqual(f.outer.r ** 2);
        boxes.forEach((o, k) => { if (k > j) expect(b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1, `${c.lines[0]} / ${lab.callouts[k].lines[0]}`).toBe(false); });
      });
    });
  }
  it('a label that moves under a top chapter title (a lower legend top) still clears the legend', () => {
    const [w, h, format] = SIZES[0], avoid = topLegendBox(w, h, format, 'en', h * 0.2), lab = packLabelsOf(w, h, rows, groups, 'en', est, [avoid]);
    for (const c of lab.callouts) { const b = calloutBox(c); expect(b.x0 < avoid.x1 && avoid.x0 < b.x1 && b.y0 < avoid.y1 && avoid.y0 < b.y1).toBe(false); }
  });
});

describe('on the map, then the flight', () => {
  it('at 0 every petition is drawn: the placed at their places (the map phase\'s radius), the others in one group near the city inside the frame; at 1 the environment ones in the pack', () => {
    for (const [w, h] of SIZES) {
      const a = placedPetitions(w, h, rows, project, 0), b = placedPetitions(w, h, rows, project, 1), f = packFrame(w, h, rows);
      rows.forEach((r, i) => {
        expect(a[i].r).toBeCloseTo(mapRadius(r.sig, h), 6);
        if (r.lng !== null) { const g = project([r.lng, r.lat!]); expect(a[i].x).toBeCloseTo(g[0] * w, 6); expect(a[i].hasPlace).toBe(true); }
        else { expect(a[i].hasPlace).toBe(false); expect(a[i].x - a[i].r).toBeGreaterThanOrEqual(0); expect(a[i].x + a[i].r).toBeLessThanOrEqual(w); }
        if (isEnv(r)) expect(Math.hypot(b[i].x - f.outer.x, b[i].y - f.outer.y) + b[i].r).toBeLessThanOrEqual(f.outer.r + 1e-6);
        else expect(b[i].x).toBeCloseTo(a[i].x, 6);
      });
      const geo = rows.map((r): [number, number] | null => (r.lng !== null ? [project([r.lng, r.lat!])[0] * w, project([r.lng, r.lat!])[1] * h] : null)), cl = mapClusterOf(w, h, rows, geo);
      rows.forEach((r, i) => { if (r.lng === null) expect(Math.hypot(a[i].x - cl.outline.x, a[i].y - cl.outline.y) + a[i].r).toBeLessThanOrEqual(cl.outline.r + 1e-6); });
    }
  });
  it('the clock: the map ~1.8 s, a 1 s flight, the pack whole 4 s after it lands; the gray ones fade as it starts, the labels when it lands', () => {
    expect(PT.appear + PT.still).toBeCloseTo(1.8, 6); expect(PT.morph).toBeCloseTo(1, 6); expect(PT.settle).toBeGreaterThanOrEqual(4); expect(PT_TOTAL).toBeLessThanOrEqual(9);
    const at = (u: number) => petitionPhaseAt(u), t1 = PT.appear + PT.still;
    expect(at(0).circles).toBe(0); expect(at(PT.appear).gray).toBe(1); expect(at(t1 - 0.01).morph).toBe(0); expect(at(t1 - 0.01).mapNote).toBe(1); expect(at(t1 - 0.01).outline).toBe(0);
    expect(at(t1 + PT.morph / 2).gray).toBe(0); expect(at(t1 + PT.morph / 2).mapNote).toBe(0);
    expect(at(t1 + PT.morph).morph).toBe(1); expect(at(t1 + PT.morph).outline).toBe(1); expect(at(30).morph).toBe(1);
    let prev = -1; for (let u = 0; u <= PT_TOTAL; u += 0.05) { const m = at(u).morph; expect(m).toBeGreaterThanOrEqual(prev); prev = m; }
  });
  it('under reduced motion nothing flies: the final state at every time, faded in over 0.3 s, no map note, no gray', () => {
    for (const u of [0.1, 0.5, 2, 9]) expect(petitionPhaseAt(u, true)).toMatchObject({ morph: 1, mapNote: 0, gray: 0 });
    expect(petitionPhaseAt(0, true).circles).toBe(0); expect(petitionPhaseAt(0.4, true)).toMatchObject({ circles: 1, outline: 1 });
  });
  it('the step is found on the clip by its clock', () => {
    const clip = { steps: [{ duration: 4 }, { duration: 9, petitionPack: {} }] } as never;
    expect(petitionPackOf(clip, 3)).toBeNull(); expect(petitionPackOf(clip, 5.5)).toEqual({ u: 1.5 });
  });
});

describe('the size legend at the scale the frame shows', () => {
  it('round values: the maximum rounded up, then down', () => { expect(niceDescending(9007).slice(0, 3)).toEqual([10000, 5000, 2000]); expect(niceDescending(14175)[0]).toBe(20000); });
  for (const [w, h, format] of SIZES) it(`${w}x${h}: two values; in the pack the legend's radius is the pack's for the same value (within 1 px); on the map the map's; the box clear of the pack and its labels`, () => {
    const lg = (m: number) => petitionSizeLegendOf(w, h, format, rows, groups, 'en', m, h * 0.9, (t) => t.length * 9, est, 'Circle size', String, 'signatures')!;
    const f = packFrame(w, h, rows), p1 = lg(1), p0 = lg(0), b1 = placedPetitions(w, h, rows, project, 1), b0 = placedPetitions(w, h, rows, project, 0);
    expect(p1.values[1]).toBe(p1.values[0] / 10); expect(p1.clear).toBe(true);
    // the legend's radius for value v against a petition's pack radius scaled to v (area true): Făget, 5,529 signatures
    const i = rows.findIndex((r) => r.sig === 5529);
    for (const k of [0, 1]) { expect(Math.abs(p1.r[k] - b1[i].r * Math.sqrt(p1.values[k] / 5529))).toBeLessThan(1); expect(Math.abs(p1.r[k] - Math.sqrt(p1.values[k]) * f.k)).toBeLessThan(1); }
    expect(Math.abs(p0.r[0] - mapRadius(p0.values[0], h))).toBeLessThan(1); expect(b0[i].r).toBeCloseTo(mapRadius(5529, h), 6);
    const B = p1.box, o = f.outer;
    expect(Math.max(B.x - o.x, 0, o.x - (B.x + B.w)) ** 2 + Math.max(B.y - o.y, 0, o.y - (B.y + B.h)) ** 2).toBeGreaterThanOrEqual(o.r ** 2);
    for (const c of packLabelsOf(w, h, rows, groups, 'en', est).callouts) { const b = calloutBox(c); expect(B.x < b.x1 && b.x0 < B.x + B.w && B.y < b.y1 && b.y0 < B.y + B.h).toBe(false); }
  });
});

function recorder() {
  const arcs: { x: number; y: number; r: number; a: number; fill?: string }[] = []; const texts: string[] = []; let alpha = 1; let fill = '';
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(_t, k: string) {
      if (k === 'measureText') return (t: string) => ({ width: t.length * 9 });
      if (k === 'arc') return (x: number, y: number, r: number) => { arcs.push({ x, y, r, a: alpha }); };
      if (k === 'fill') return () => { if (arcs.length) arcs[arcs.length - 1].fill = fill; };
      if (k === 'fillText') return (t: string) => { texts.push(t); };
      return () => undefined;
    },
    set(_t, k: string, v: unknown) { if (k === 'globalAlpha') alpha = v as number; if (k === 'fillStyle') fill = v as string; return true; },
  });
  return { ctx: ctx as never, arcs, texts };
}
const colors = { panel: '#ffffff', border: '#ccc', text: '#111111', secondary: '#555', accent: '#2a7', ui: 'sans-serif', mono: 'monospace', bg: '#fff' } as never;
const step = { petitionPack: {} } as never;

describe('the drawing', () => {
  const draw = (u: number, opts: { w?: number; h?: number; lang?: 'en' | 'ro'; reduced?: boolean; m?: unknown } = {}) => { const r = recorder(); const ok = drawPetitionPack(r.ctx, opts.w ?? 1920, opts.h ?? 1080, { step, u, quiet: 1, lang: opts.lang ?? 'en', colors, f: { manifest: opts.m ?? manifest, project, grow: opts.reduced ? false : undefined } }); return { ...r, ok }; };
  it('draws nothing without the key or the rows', () => {
    const r0 = recorder(); expect(drawPetitionPack(r0.ctx, 1920, 1080, { step: {} as never, u: 3, quiet: 1, lang: 'en', colors, f: { manifest } })).toBe(false);
    expect(draw(3, { m: {} }).ok).toBe(false);
  });
  it('on the map: every petition, the environment ones in their subtheme\'s green, the others gray, plus the no-clear-place ring and its label', () => {
    const r = draw(PT.appear + 1), vis = r.arcs.filter((a) => a.a > 0);
    expect(vis.length).toBe(rows.length + 1);
    expect(new Set(vis.filter((a) => a.fill).map((a) => a.fill))).toEqual(new Set([...SUBTHEMES.map((id) => KIT_SUBTHEME[id].fill), KIT_OTHER]));
    expect(r.texts.some((t) => t.startsWith('No clear place on the map'))).toBe(true); expect(r.texts.some((t) => t.includes('Trees and forests'))).toBe(false);
  });
  it('in the pack: the 13 environment circles, the outer circle and the 4 subthemes\', the title and labels from the manifest, the names, no gray', () => {
    for (const reduced of [false, true]) {
      const r = draw(reduced ? 0.5 : 9, { reduced }), vis = r.arcs.filter((a) => a.a > 0);
      expect(vis.length).toBe(13 + 1 + 4);
      expect(vis.some((a) => a.fill === KIT_OTHER)).toBe(false);
      const all = r.texts.join(' | ');
      expect(all).toContain('13 environment petitions · 33,943 signatures'); expect(all).toContain('4 · 13,074'); expect(all).toContain('3 · 12,735'); expect(all).toContain('+5 small petitions under 100 signatures');
      expect(all).toContain('9,007'); expect(all).toMatch(/Tarnița/); expect(all).toMatch(/Pata Rât/);
      expect(r.texts.some((t) => t.startsWith('No clear place'))).toBe(false);
    }
  });
  it('the Romanian labels', () => { const all = draw(9, { w: 1080, h: 1920, lang: 'ro' }).texts.join(' '); expect(all).toContain('13 petiții de mediu · 33.943 de semnături'); expect(all).toMatch(/Copaci/); expect(draw(1, { lang: 'ro' }).texts.join(' ')).toContain('Fără un loc clar'); });
  it('the numbers on a circle read on its fill (white on the dark green, dark on the light ones)', () => {
    expect(textOn(KIT_SUBTHEME.trees.fill)).toBe('#ffffff'); expect(textOn(KIT_SUBTHEME.other.fill)).toBe('#0d1117'); expect(textOn(KIT_SUBTHEME.waste.fill)).toBe('#0d1117');
  });
  it('the step legend\'s rows: the four subthemes in the pack\'s colors, then the gray of the other petitions', () => {
    const r = stepLegendItems({ extra: [{ kind: 'petition-subthemes', label: { en: '', ro: '' } }] }, () => [], 'en');
    expect(r.map((x) => [x.label, x.color])).toEqual([...SUBTHEMES.map((id, i) => [['Trees and forests', 'Lakes and riverbanks', 'Waste', 'Other'][i], KIT_SUBTHEME[id].fill]), ['Other petitions (not environment)', KIT_OTHER]]);
  });
  it('every pin goes through the one leader function', () => { expect(readFileSync(new URL('./petition-pack-draw.ts', import.meta.url), 'utf8')).toMatch(/strokeLeader\(/); });
});
