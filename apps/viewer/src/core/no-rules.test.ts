// The "No rules" fill (core/no-rules.ts) is seeded, touches only the unknown, counts what it placed, and its
// metadata reaches every output.
import { describe, expect, it } from 'vitest';
import {
  ILLUSTRATIVE_LABEL, exportGate, illustrativeMeta, inventedList, inventedTotal, noRulesFill, plausibleHeights, pngTexts, pngWithText,
  provenanceJson, unknownHeight, withIllustrative, type NrBuilding, type NrInput,
} from './no-rules';
import { fromMeters, inPolygon } from './scene-trees';
import type { Box } from '../three/diorama-grid';

const O: [number, number] = [23.5872, 46.779];   // Strada Horea, Cluj-Napoca
const at = (x: number, y: number) => fromMeters(x, y, O);
const square = (x: number, y: number, s: number): [number, number][] => [at(x, y), at(x + s, y), at(x + s, y + s), at(x, y + s), at(x, y)];
const BOX: Box = [at(-250, -250)[0], at(-250, -250)[1], at(250, 250)[0], at(250, 250)[1]];

function fixture(): NrInput {
  const buildings: NrBuilding[] = [];
  // a row of known houses (7 m) and apartments (16 m) west of the street, some unknown among them
  for (let i = 0; i < 12; i++) buildings.push({ id: `w${i}`, rings: [square(-40, -200 + i * 30, 15)], h: i % 3 === 0 ? null : 7, kind: 'house' });
  for (let i = 0; i < 6; i++) buildings.push({ id: `e${i}`, rings: [square(25, -150 + i * 40, 20)], h: i % 2 ? null : 16, kind: 'apartments' });
  buildings.push({ id: 'gable', rings: [square(100, 100, 10)], h: null, kind: 'house', roof: 'gabled', roof_src: 'inferred' });
  buildings.push({ id: 'lonely', rings: [square(200, -230, 10)], h: null, kind: 'school' });
  buildings.push({ id: 'lv', rings: [square(150, 150, 10)], h: null, kind: 'house', levels: 4 });
  return {
    box: BOX,
    buildings,
    greens: [[square(-200, 100, 80)], [square(100, -120, 60)]],
    trees: [at(130, -90)],   // inside the second green: that area keeps only its own tree
    parkings: [{ at: at(-150, -150), m2: 1200, name: 'P' }],
    streets: [
      { id: 'horea', cls: 'primary', coords: [at(0, -260), at(0, 260)], lanes: 4 },
      { id: 'side', cls: 'residential', coords: [at(-250, 0), at(-10, 0)] },
    ],
  };
}

describe('no-rules heights', () => {
  it('fills only the unknown heights; the known and the deduced keep theirs', () => {
    const inp = fixture();
    const { heights } = plausibleHeights(inp.buildings, BOX);
    const ids = heights.map((h) => h.id);
    for (const b of inp.buildings) {
      if (typeof b.h === 'number') expect(ids).not.toContain(b.id);
      if (b.id === 'gable') { expect(unknownHeight(b)).toBe(false); expect(ids).not.toContain('gable'); }
    }
    expect(ids).toEqual(expect.arrayContaining(['w0', 'w3', 'e1', 'lonely', 'lv']));
    const byId = Object.fromEntries(heights.map((h) => [h.id, h]));
    expect(byId.lv.h).toBeCloseTo(12.8, 1);
    expect(byId.lv.rule).toBe('heights/levels-v1');
    expect(byId.w0.rule).toBe('heights/neighbours-v1');
    expect(byId.w0.h).toBeGreaterThanOrEqual(6.3); expect(byId.w0.h).toBeLessThanOrEqual(7.7);
    expect(byId.lonely.rule).toBe('heights/type-default-v1');
    for (const h of heights) { expect(h.kind).toBe('building-height'); expect(h.h).toBeGreaterThanOrEqual(3); expect(h.h).toBeLessThanOrEqual(60); }
  });
  it('flags a real height over the cap and does not change it (the 212-storey tower)', () => {
    const inp = fixture();
    (inp.buildings as NrBuilding[]).push({ id: 'tower', rings: [square(-40, 170, 15)], h: 212 * 3.2, kind: 'house' });
    const { heights, flags } = plausibleHeights(inp.buildings, BOX);
    expect(flags.map((f) => f.id)).toEqual(['tower']);
    expect(heights.some((h) => h.id === 'tower')).toBe(false);
    expect(inp.buildings.find((b) => b.id === 'tower')!.h).toBe(212 * 3.2);
  });
  it('is deterministic for the same view', () => {
    expect(JSON.stringify(noRulesFill(fixture(), 0))).toBe(JSON.stringify(noRulesFill(fixture(), 0)));
  });
});

describe('no-rules placement', () => {
  const fill = noRulesFill(fixture(), 0);
  it('every placed object has its record', () => {
    for (const o of [...fill.heights, ...fill.trees, ...fill.cars, ...fill.poles]) {
      expect(typeof o.kind).toBe('string'); expect(o.rule).toMatch(/v1$/); expect(typeof o.seed).toBe('number'); expect(o.guide.length).toBeGreaterThan(0);
    }
  });
  it('plants trees in the green area without mapped trees, none in the one with a tree, none in a building', () => {
    const inp = fixture();
    const area = fill.trees.filter((t) => t.rule === 'area-trees/v1');
    expect(area.length).toBeGreaterThan(20);
    expect(area.every((t) => inPolygon([t.lng, t.lat], inp.greens[0]))).toBe(true);
    expect(fill.trees.some((t) => inPolygon([t.lng, t.lat], inp.greens[1]))).toBe(false);
    for (const t of fill.trees) expect(inp.buildings.some((b) => inPolygon([t.lng, t.lat], b.rings))).toBe(false);
    expect(fill.trees.some((t) => t.rule === 'street-trees/v1')).toBe(true);
  });
  it('places cars in the car park, at the kerbs and in the lanes, and poles along the streets', () => {
    const rules = new Set(fill.cars.map((c) => c.rule));
    expect([...rules].sort()).toEqual(['kerb-cars/v1', 'lane-cars/v1', 'parked-cars/v1']);
    expect(fill.poles.length).toBeGreaterThan(5);
    for (const o of [...fill.trees, ...fill.cars, ...fill.poles]) { expect(o.lng).toBeGreaterThanOrEqual(BOX[0]); expect(o.lng).toBeLessThanOrEqual(BOX[2]); expect(o.lat).toBeGreaterThanOrEqual(BOX[1]); expect(o.lat).toBeLessThanOrEqual(BOX[3]); }
  });
  it('keeps the 610M budget (level 2)', () => {
    const inp = fixture();
    inp.greens = [[square(-250, -250, 500)]]; inp.trees = []; inp.buildings = [];
    const low = noRulesFill(inp, 2);
    expect(low.trees.length).toBeLessThanOrEqual(3000);
    expect(low.cars.length).toBeLessThanOrEqual(400);
  });
  it('the "what was invented" counts are the placed objects', () => {
    const rows = inventedList(fill);
    const count = (k: string) => rows.filter((r) => r.kind === k).reduce((s, r) => s + r.count, 0);
    expect(count('building-height')).toBe(fill.heights.length);
    expect(count('tree')).toBe(fill.trees.length);
    expect(count('car')).toBe(fill.cars.length);
    expect(count('pole')).toBe(fill.poles.length);
    expect(inventedTotal(rows)).toBe(fill.heights.length + fill.trees.length + fill.cars.length + fill.poles.length);
    for (const r of rows) expect(r.count).toBe([...fill.heights, ...fill.trees, ...fill.cars, ...fill.poles].filter((o) => o.rule === r.rule).length);
    // a kind switched off is not counted (and not drawn)
    expect(inventedList(fill, { car: false }).some((r) => r.kind === 'car')).toBe(false);
  });
  it('does not change its input (the real data)', () => {
    const inp = fixture(), before = JSON.stringify(inp);
    noRulesFill(inp, 0);
    expect(JSON.stringify(inp)).toBe(before);
  });
});

describe('no-rules outputs', () => {
  const fill = noRulesFill(fixture(), 0);
  const rows = inventedList(fill);
  it('the label and the metadata go on image, clip and story manifests', () => {
    for (const kind of ['image', 'clip', 'story'] as const) {
      const m = withIllustrative({ kind, title: 'Horea' }, rows, BOX) as Record<string, unknown>;
      expect(m.illustrative).toBe(true);
      expect(String(m.label)).toContain(ILLUSTRATIVE_LABEL);
      expect(m.invented).toEqual(rows);
      const p = JSON.parse(provenanceJson({ output: `horea.${kind}`, kind, rows, box: BOX, at: '2026-12-04T20:00:00Z', sources: ['OpenStreetMap'] }));
      expect(p.illustrative).toBe(true); expect(p.mode).toBe('no-rules'); expect(p.total).toBe(inventedTotal(rows));
    }
  });
  it('with nothing invented the manifest is the same object', () => {
    const m = { kind: 'image' };
    expect(withIllustrative(m, null, null)).toBe(m);
    expect(withIllustrative(m, [], BOX)).toBe(m);
    expect(JSON.parse(provenanceJson({ output: 'a.png', kind: 'image', rows: null, box: null, at: 'x', sources: [] })).illustrative).toBeUndefined();
  });
  it('the export fails without the label in the frame', () => {
    expect(exportGate(rows, false)).toMatch(/Export blocked/);
    expect(exportGate(rows, true)).toBeNull();
    expect(exportGate(null, false)).toBeNull();
  });
  it('the PNG carries the metadata in a tEXt chunk', () => {
    // the smallest valid PNG header + IHDR + IEND
    const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
    const meta = JSON.stringify(illustrativeMeta(rows, BOX));
    const out = pngWithText(png, 'Illustrative', meta);
    expect(pngTexts(out).Illustrative).toBe(meta);
    expect(out.length).toBe(png.length + 12 + 'Illustrative'.length + 1 + meta.length);
  });
});
