// The parametric bridge (core/bridge-model.ts) and the Cluj sheet (core/bridges-cluj.ts). Model only:
// "neverificat pe harta pana la Play".
import { describe, expect, it } from 'vitest';
import { absorbCompanions, bridgeParts, heuristicParams, lineSampler, lodOfZoom, TIER_KEYS, type BridgeParams } from './bridge-model';
import { CLUJ_BRIDGES, clujBridgeParams, KEY_BRIDGES } from './bridges-cluj';
import { trussMembers } from './bridges';

const LINE: [number, number][] = [[0, 0], [60, 0], [120, 10]];
const flat = (z: number) => LINE.map(() => z);
const river = () => 0;
const len = Math.hypot(60, 0) + Math.hypot(60, 10);
const pierBoxes = (p: BridgeParams, lod: 0 | 1 | 2 = 0) => bridgeParts(LINE, flat(10), river, p, lod).boxes.filter((b) => b.part === 'concrete' && b.size[2] > 5 && b.size[0] < 3);

describe('heuristic sheet', () => {
  it('width from OSM width, else lanes, tracks or kind', () => {
    expect(heuristicParams({ kind: 'road', length: 40, width: '9.5' }).width).toBe(9.5);
    expect(heuristicParams({ kind: 'road', length: 40, width: '9.5' }).tier.width).toBe('osm');
    expect(heuristicParams({ kind: 'road', length: 40, lanes: '4' }).width).toBe(17);
    expect(heuristicParams({ kind: 'rail', length: 40, tracks: '2' }).width).toBe(10);
    expect(heuristicParams({ kind: 'path', length: 40 }).width).toBe(3);
    expect(Object.values(heuristicParams({ kind: 'road', length: 40 }).tier).every((t) => t === 'euristic')).toBe(true);
    expect(Object.keys(heuristicParams({ kind: 'road', length: 40 }).tier).sort()).toEqual([...TIER_KEYS].sort());
  });
  it('spans of about 35 m, a footbridge up to 60 m in one', () => {
    expect(heuristicParams({ kind: 'road', length: 28 }).spans).toBe(1);
    expect(heuristicParams({ kind: 'road', length: 150 }).spans).toBe(5);
    expect(heuristicParams({ kind: 'path', length: 55 }).spans).toBe(1);
    expect(heuristicParams({ kind: 'path', length: 55 }).type).toBe('footbridge');
  });
});

describe('bridge parts', () => {
  it('one pier wall fewer than the spans, at the span joints', () => {
    for (const spans of [1, 2, 4]) expect(pierBoxes({ ...heuristicParams({ kind: 'road', length: len }), spans }).length).toBe(spans - 1);
  });
  it('the deck follows the line and its thickness', () => {
    const p = { ...heuristicParams({ kind: 'road', length: len }), deckDepth: 1.5 };
    const decks = bridgeParts(LINE, flat(10), river, p, 0).boxes.filter((b) => b.part === 'deck');
    expect(decks.length).toBe(2);
    expect(decks.every((d) => d.size[2] === 1.5 && d.c[2] === 10 - 0.75 && d.size[1] === p.width)).toBe(true);
  });
  it('a camber raises the middle of a footbridge, not its ends', () => {
    const p = { ...heuristicParams({ kind: 'path', length: len }), camber: 2 };
    const s = lineSampler(LINE, flat(10));
    const parts = bridgeParts(LINE, flat(10), river, p, 2);
    const rails = parts.beams.filter((b) => b.part === 'rail');
    const top = Math.max(...rails.map((b) => b.a[2]));
    expect(top).toBeGreaterThan(10 + 1.1 + 1.9);
    expect(s.at(0).z).toBe(10);
  });
  it('more detail with zoom, never less', () => {
    const p = clujBridgeParams('w607180602', { kind: 'path', length: len });
    const n = (lod: 0 | 1 | 2) => { const x = bridgeParts(LINE, flat(10), river, p, lod); return x.boxes.length + x.beams.length; };
    expect(n(0)).toBeLessThan(n(1));
    expect(n(1)).toBeLessThan(n(2));
    expect(lodOfZoom(14)).toBe(0); expect(lodOfZoom(15.5)).toBe(1); expect(lodOfZoom(17.2)).toBe(2);
  });
  it('a truss, an arch over and an arch under the deck', () => {
    const base = heuristicParams({ kind: 'road', length: len });
    const steel = (t: BridgeParams['type']) => bridgeParts(LINE, flat(10), river, { ...base, type: t }, 1).beams.filter((b) => b.part === 'steel');
    expect(steel('truss').length).toBeGreaterThan(20);
    expect(Math.min(...steel('through-arch').map((b) => Math.min(b.a[2], b.b[2])))).toBeGreaterThanOrEqual(10 - 1e-9);
    const under = bridgeParts(LINE, flat(10), river, { ...base, type: 'deck-arch' }, 2).beams.filter((b) => b.part === 'concrete');
    expect(under.length).toBeGreaterThan(0);
    expect(Math.max(...under.map((b) => Math.max(b.a[2], b.b[2])))).toBeLessThanOrEqual(10 - base.deckDepth + 1e-9);
  });
  it('a pier waits for its ground', () => {
    const p = { ...heuristicParams({ kind: 'road', length: len }), spans: 3 };
    expect(bridgeParts(LINE, flat(10), () => null, p, 0).waiting).toBe(true);
    expect(bridgeParts(LINE, flat(10), river, p, 0).waiting).toBe(false);
  });
  it('deterministic', () => {
    const p = clujBridgeParams('w1036011399', { kind: 'path', length: len });
    expect(bridgeParts(LINE, flat(10), river, p, 2)).toEqual(bridgeParts(LINE, flat(10), river, p, 2));
  });
});

describe('the Cluj sheet', () => {
  it('every entry says where its values come from, the rest stays heuristic', () => {
    for (const [id, s] of Object.entries(CLUJ_BRIDGES)) {
      expect(id).toMatch(/^w\d+$/);
      const p = clujBridgeParams(id, { kind: 'road', length: 40 });
      for (const k of TIER_KEYS) expect(['osm', 'foto', 'euristic']).toContain(p.tier[k]);
      for (const k of Object.keys(s.tier)) expect(s.tier[k as keyof typeof s.tier]).not.toBe('euristic');
    }
    expect(clujBridgeParams('w0', { kind: 'road', length: 40 })).toEqual(heuristicParams({ kind: 'road', length: 40 }));
  });
  it('Podul Elisabeta is a one-span steel truss (photo), Podul Zodiac a 1.80 m pony truss on two spans (photo, text)', () => {
    const e = clujBridgeParams('w607180602', { kind: 'path', length: 38 });
    expect([e.type, e.spans, e.tier.type]).toEqual(['truss', 1, 'foto']);
    const z = clujBridgeParams('w1056726954', { kind: 'path', length: 68 });
    expect([z.width, z.type, z.spans, z.trussStruts, z.tier.width]).toEqual([1.8, 'truss', 2, false, 'foto']);
  });
  it('none of the 18 key bridges is wholly heuristic', () => {
    expect(KEY_BRIDGES.length).toBe(18);
    for (const id of KEY_BRIDGES) {
      expect(CLUJ_BRIDGES[id]).toBeDefined();
      const p = clujBridgeParams(id, { kind: 'road', length: 40 });
      expect(Object.values(p.tier).some((t) => t !== 'euristic')).toBe(true);
    }
  });
});

describe('round 2 shapes', () => {
  const sq: [number, number][] = [[0, 0], [60, 0]];
  it('a level top chord and no struts over a pony truss; the default truss as before', () => {
    const flat = trussMembers(sq, 2, 1.4, 6, 60, { flat: true, struts: false });
    expect(Math.max(...flat.flatMap((m) => [m.a[2], m.b[2]]))).toBe(1.4);
    expect(flat.some((m) => m.a[1] !== m.b[1] && m.a[0] === m.b[0] && m.a[2] > 0 && m.a[2] === m.b[2])).toBe(false);
    expect(trussMembers(sq, 2, 1.4, 6)).toEqual(trussMembers(sq, 2, 1.4, 6, 60, {}));
  });
  it('diagonal hangers under an arch over the deck', () => {
    const p: BridgeParams = { ...heuristicParams({ kind: 'road', length: 60 }), type: 'through-arch', spans: 1, hangers: 'diagonal' };
    const v = bridgeParts(sq, [10, 10], river, { ...p, hangers: 'vertical' }, 1).beams.filter((b) => b.part === 'steel' && b.a[0] === b.b[0]);
    const d = bridgeParts(sq, [10, 10], river, p, 1).beams.filter((b) => b.part === 'steel' && b.t === 0.25);
    expect(v.length).toBeGreaterThan(0);
    expect(d.length).toBe(16);
  });
  it('the sidewalk and tram ways beside a road bridge are taken in; an old bridge marked standalone is not', () => {
    const road = { pts: [[0, 0], [40, 0]] as [number, number][], kind: 'road' as const, width: 17 };
    const foot = { pts: [[0, 9], [40, 9]] as [number, number][], kind: 'path' as const, width: 3 };
    const tram = { pts: [[0, -2], [40, -2]] as [number, number][], kind: 'tram' as const, width: 7 };
    const far = { pts: [[0, 30], [40, 30]] as [number, number][], kind: 'path' as const, width: 3 };
    const across = { pts: [[20, -10], [20, 10]] as [number, number][], kind: 'path' as const, width: 3 };
    const r = absorbCompanions([road, foot, tram, far, across, { ...foot, standalone: true }]);
    expect(r.absorbed).toEqual([false, true, true, false, false, false]);
    expect(r.width[0]).toBe(21);
  });
});
