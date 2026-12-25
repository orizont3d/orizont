// The trees as a step's main image: the flag, the rise on the clip's clock, the areas, the map's layers.
import { afterEach, describe, expect, it } from 'vitest';
import { fxDefaults, fxOf } from './fx';
import { FX_FAMILIES } from './fx-families';
import { HERO_LAYERS, TREE_HERO, heroAreas, heroFilter, heroGain, heroOpacity, onTreeHero, setTreeHero, treeHeroAt, treeHeroNow } from './tree-hero';
import { effectClock } from '../fx/clock';
import { setTreeHeroLook } from '../map/tree-hero';
import { modules } from './modules';
import type { Story } from './stories';
import type { Theme } from './types';

const HOIA: [number, number, number] = [23.519864, 46.772907, 1260];
const story = { steps: [{ duration: 5 }, { duration: 8, fx: { treeHero: { enabled: true, areas: [HOIA], delay: 1, seconds: 2 } } }, { duration: 4 }] } as unknown as Story;

afterEach(() => { onTreeHero(null); setTreeHero(1); });

describe('the trees as the main image', () => {
  it('is off by default, with no areas, and in the tuning panel', () => {
    expect(TREE_HERO.enabled).toBe(false);
    expect(fxDefaults().treeHero).toEqual({ enabled: false, areas: [], strength: 0.5, delay: 0.4, seconds: 2.5 });
    expect(FX_FAMILIES.some((f) => f.params.some((p) => p.path === 'fx.treeHero.enabled'))).toBe(true);
  });

  it('rises on the clip clock alone: nothing before the delay, all of it after, the same value for the same time', () => {
    const look = { enabled: true, delay: 1, seconds: 2 };
    expect(heroGain(look, 0)).toBe(0);
    expect(heroGain(look, 1)).toBe(0);
    expect(heroGain(look, 2)).toBe(0.5);
    expect(heroGain(look, 3)).toBe(1);
    expect(heroGain(look, 99)).toBe(1);
    for (let t = 0; t < 4; t += 0.25) expect(heroGain(look, t + 0.25)).toBeGreaterThanOrEqual(heroGain(look, t));
    expect(heroGain(look, 1.7)).toBe(heroGain(look, 1.7));
    expect(heroGain(look, 0, true)).toBe(1); // reduced motion: there at once
    expect(heroGain({ ...look, seconds: 0 }, 0)).toBe(1);
    expect(heroGain({ ...look, enabled: false }, 0)).toBe(1);
  });

  it("reads the step's own look at a clip time; a step without it is simply on", () => {
    expect(treeHeroAt(story, 2)).toBe(1); // the first step does not ask
    expect(treeHeroAt(story, 5)).toBe(0); // the second starts
    expect(treeHeroAt(story, 7)).toBe(0.5);
    expect(treeHeroAt(story, 8.5)).toBe(1);
    expect(treeHeroAt(story, 14)).toBe(1); // the third
    expect(treeHeroAt(story, 5, true)).toBe(1);
  });

  it('is driven by the clip clock of Play and the export, and back to full outside a clip', () => {
    const seen: number[] = [];
    onTreeHero((g) => seen.push(g));
    effectClock(story, 5); effectClock(story, 7); effectClock(story, 7); effectClock(story, 9);
    expect(seen).toEqual([0, 0.5, 1]);
    expect(treeHeroNow()).toBe(1);
    effectClock(story, 5.5);
    expect(treeHeroNow()).toBe(0);
    effectClock(null, 0);
    expect(treeHeroNow()).toBe(1);
  });

  it('turns the areas into circles of their radius, and leaves a bad one out', () => {
    expect(heroAreas([])).toBeNull();
    expect(heroAreas([[23.5, 46.7, 0], [Number.NaN, 46.7, 100]])).toBeNull();
    const g = heroAreas([HOIA, [23.549152, 46.714752, 3050], [0, 0, -5]])!;
    expect(g.type).toBe('MultiPolygon');
    expect(g.coordinates).toHaveLength(2);
    const ring = g.coordinates[0][0];
    expect(ring).toHaveLength(49);
    expect(ring[48]).toEqual(ring[0]);
    for (const [lng, lat] of ring) {
      const d = Math.hypot((lng - HOIA[0]) * 111320 * Math.cos((HOIA[1] * Math.PI) / 180), (lat - HOIA[1]) * 110574);
      expect(d).toBeCloseTo(1260, 3);
    }
    expect(heroFilter(null, [])).toBeNull();
    expect(heroFilter(['has', 'f'], [])).toEqual(['has', 'f']);
    expect(heroFilter(['has', 'f'], [HOIA])).toEqual(['all', ['has', 'f'], ['within', heroAreas([HOIA])]]);
    expect(heroFilter(null, [HOIA])).toEqual(['within', heroAreas([HOIA])]);
  });

  it('caps the second drawing at its strength', () => {
    expect(heroOpacity({ strength: 0.5 }, 1)).toBe(0.5);
    expect(heroOpacity({ strength: 0.5 }, 0.5)).toBe(0.25);
    expect(heroOpacity({ strength: 3 }, 2)).toBe(1);
    expect(heroOpacity({ strength: -1 }, 1)).toBe(0);
  });

  it('copies the real layers of the trees module, in its colours, and never touches them', () => {
    const theme = { id: 't', mode: 'dark', palette: { bg: '#000', ink: '#fff', accent: '#0f0', ramp: ['#000', '#fff'] } } as unknown as Theme;
    const own = modules.copaci.layers(theme).map((l) => ({ ...l, id: `od:${l.id}` })) as { id: string; source: string; filter?: unknown; paint: Record<string, unknown> }[];
    for (const l of HERO_LAYERS) { expect(own.some((x) => x.id === l.of), l.of).toBe(true); expect(own.some((x) => x.id === l.before), l.before).toBe(true); }
    const before = JSON.stringify(own);
    const layers = [...own] as { id: string; paint: Record<string, unknown>; filter?: unknown }[];
    const calls: string[] = [];
    const m = {
      getLayer: (id: string) => layers.find((l) => l.id === id),
      getStyle: () => ({ layers }),
      addLayer: (l: { id: string; paint: Record<string, unknown> }, beforeId?: string) => { calls.push(`add ${l.id} before ${beforeId}`); layers.splice(beforeId ? layers.findIndex((x) => x.id === beforeId) : layers.length, 0, l); },
      removeLayer: (id: string) => { calls.push(`remove ${id}`); layers.splice(layers.findIndex((x) => x.id === id), 1); },
      setPaintProperty: (id: string, k: string, v: unknown) => { layers.find((l) => l.id === id)!.paint[k] = v; },
    };
    const on = { ...theme, fx: { treeHero: { enabled: true, areas: [HOIA], strength: 0.6 } } } as unknown as Theme;
    expect(fxOf(on).treeHero.enabled).toBe(true);
    setTreeHero(0);
    setTreeHeroLook(m as never, on);
    expect(calls).toEqual(HERO_LAYERS.map((l) => `add ${l.id} before ${l.before}`));
    for (const l of HERO_LAYERS) {
      const copy = m.getLayer(l.id)!, src = own.find((x) => x.id === l.of)!;
      expect(copy.paint['circle-color']).toEqual(src.paint['circle-color']);
      expect(copy.paint['circle-radius']).toEqual(src.paint['circle-radius']);
      expect(copy.paint['circle-opacity']).toBe(0);
      expect(copy.paint['circle-opacity-transition']).toEqual({ duration: 0, delay: 0 }); // no fade on the page's clock
      expect(JSON.stringify(copy.filter)).toContain('within');
      expect(layers.findIndex((x) => x.id === l.id)).toBe(layers.findIndex((x) => x.id === l.before) - 1);
    }
    setTreeHero(0.5);
    expect(m.getLayer('fx:tree-hero-forest')!.paint['circle-opacity']).toBe(0.3);
    setTreeHero(1);
    expect(m.getLayer('fx:tree-hero-trees')!.paint['circle-opacity']).toBe(0.6);
    setTreeHeroLook(m as never, on); // the same look again: nothing rebuilt
    expect(calls).toHaveLength(3);
    setTreeHeroLook(m as never, theme); // off: the copies go, the module's layers are as they were
    expect(layers.map((l) => l.id)).toEqual(own.map((l) => l.id));
    expect(JSON.stringify(own)).toBe(before);
  });
});
