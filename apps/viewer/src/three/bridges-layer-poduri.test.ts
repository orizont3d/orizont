// With ?f=poduri ON the bridges layer builds one mesh of coloured boxes (core/bridge-model.ts) and none of the
// generic one's; the same view twice builds the same numbers (no reload between story steps changes them). Model
// only: "neverificat pe harta pana la Play".
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { BRIDGES, type BridgesLook } from '../core/bridges';
import { PODURI_FLAG } from '../core/poduri-flag';
import { BridgesLayer, type BridgeLine } from './bridges-layer';

const LINES: BridgeLine[] = [
  { kind: 'road', level: 1, structure: null, name: 'Podul Test', coords: [[23.585, 46.768], [23.59, 46.7702]], id: 'w1', lanes: '4' },
  { kind: 'path', level: 1, structure: null, name: 'Podul Elisabeta', coords: [[23.588, 46.772], [23.5884, 46.7723]], id: 'w607180602' },
  { kind: 'rail', level: 1, structure: null, name: null, coords: [[23.591, 46.769], [23.5922, 46.7697]], id: 'w2', tracks: '2' },
];
const LOOK: BridgesLook = { ...BRIDGES, enabled: true, parapets: true };
const fakeMap = (zoom: number, ground: () => number | null = () => 300) => ({
  getZoom: () => zoom, getCenter: () => ({ lng: 23.59, lat: 46.77 }),
  getBounds: () => ({ getWest: () => 23.58, getEast: () => 23.60, getSouth: () => 46.765, getNorth: () => 46.776 }),
  queryTerrainElevation: ground, getTerrain: () => null, on: () => {}, off: () => {}, triggerRepaint: () => {},
});
type L = { real?: THREE.InstancedMesh; decks?: THREE.InstancedMesh; piers?: THREE.InstancedMesh; rebuild: () => void; map?: unknown; lastKey: string };
const run = (zoom: number) => {
  const l = new BridgesLayer(LINES, LOOK, '#8d8a83') as unknown as L;
  l.map = fakeMap(zoom); l.rebuild();
  const m = l.real!;
  return { l, count: m.count, mats: Array.from(m.instanceMatrix.array.slice(0, m.count * 16)), cols: Array.from(m.instanceColor?.array.slice(0, m.count * 3) ?? []) };
};

describe('the bridges with the flag on', () => {
  afterEach(() => { PODURI_FLAG.enabled = false; });
  it('one coloured mesh, the generic decks and piers empty', () => {
    PODURI_FLAG.enabled = true;
    const r = run(16);
    expect(r.count).toBeGreaterThan(100);
    expect(r.cols.length).toBe(r.count * 3);
    expect(r.l.decks!.count).toBe(0);
    expect(r.l.piers!.count).toBe(0);
    expect(r.mats.every(Number.isFinite)).toBe(true);
  });
  it('the same view builds the same numbers, more parts closer in', () => {
    PODURI_FLAG.enabled = true;
    expect(run(17.5)).toMatchObject({ count: run(17.5).count, mats: run(17.5).mats });
    expect(run(14).count).toBeLessThan(run(16).count);
    expect(run(16).count).toBeLessThan(run(17.5).count);
  });
});
