// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Map as MLMap } from 'maplibre-gl';
import { gpuTierOn, GPU_TIER_DEFAULT, GPU_TIER_FLAG, GPU_TIER_ON, tierLevel } from './gpu-tier-flag';
import { qualityFloor, qualityLevel, tierQualityLevel, useGpuTier } from '../map/quality';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A map whose canvas names a weak GPU (the 610M): enough for useGpuTier and qualityFloor. */
function fakeMap() {
  const gl = { RENDERER: 1, getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 2 }), getParameter: () => 'AMD Radeon 610M (radeonsi, mendocino)' };
  return {
    ratio: [] as number[],
    getCanvas: () => ({ getContext: () => gl }),
    setPixelRatio(r: number) { this.ratio.push(r); },
    triggerRepaint: vi.fn(), on: vi.fn(), off: vi.fn(),
  };
}

let root: Root | null = null, el: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; delete (window as { __odGpu?: unknown }).__odGpu; vi.restoreAllMocks(); });
function mountTier(map: ReturnType<typeof fakeMap>, on: boolean) {
  const Probe = () => { useGpuTier(map as unknown as MLMap, { lite: null, inApp: null }, undefined, on); return null; };
  el = document.createElement('div'); document.body.append(el); root = createRoot(el);
  act(() => { root!.render(createElement(Probe)); });
}

describe('the GPU tier flag', () => {
  it('is on at launch by default', () => {
    expect(GPU_TIER_DEFAULT).toBe(true);
    expect(gpuTierOn('')).toBe(true);
    expect(gpuTierOn('?story=02-liniile-cluj&play=1')).toBe(true);
  });
  it('with the default off: off without a parameter, on with ?f=gpu-tier (alone, in a list, repeated) or ?gpu=', () => {
    expect(GPU_TIER_FLAG).toBe('gpu-tier');
    expect(gpuTierOn('', false)).toBe(false);
    expect(gpuTierOn('?story=02-liniile-cluj&play=1', false)).toBe(false);
    expect(gpuTierOn('?f=acces', false)).toBe(false);
    expect(gpuTierOn('?gpu=ultra', false)).toBe(false);
    expect(gpuTierOn('?f=gpu-tier', false)).toBe(true);
    expect(gpuTierOn('?f=acces,gpu-tier', false)).toBe(true);
    expect(gpuTierOn('?f=acces&f=GPU-tier', false)).toBe(true);
    expect(gpuTierOn('?gpu=low', false)).toBe(true);
  });
  it('the test page itself has no parameter: on, as for a public visitor at launch', () => {
    expect(GPU_TIER_ON).toBe(true);
  });
  it('off: additions read level 0 whatever the governor says', () => {
    expect(tierLevel(2, false)).toBe(0);
    expect(tierLevel(2, true)).toBe(2);
    const m = fakeMap() as unknown as MLMap;
    qualityFloor(m, 2);
    expect(qualityLevel(m)).toBe(2);
    expect(tierQualityLevel(m, false)).toBe(0);
    expect(tierQualityLevel(m, true)).toBe(2);
    expect(tierQualityLevel(m)).toBe(2);   // on at launch (GPU_TIER_DEFAULT by default)
    qualityFloor(m, 0);
  });
  it('off: on a 610M no floor, no pixel ratio change, no frame measure, no console line', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const map = fakeMap();
    mountTier(map, false);
    expect(map.ratio).toEqual([]);
    expect(map.on).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
    expect((window as { __odGpu?: unknown }).__odGpu).toBeUndefined();
    expect(qualityLevel(map as unknown as MLMap)).toBe(0);
  });
  it('on: the 610M is the low tier, a floor of 2 and pixel ratio 1', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const map = fakeMap();
    mountTier(map, true);
    expect(qualityLevel(map as unknown as MLMap)).toBe(2);
    expect(map.ratio.at(-1)).toBe(1);
    expect(info.mock.calls[0][0]).toMatch(/^\[gpu\] tier low \(gpu\)/);
    expect((window as { __odGpu?: { tier: string } }).__odGpu?.tier).toBe('low');
  });
});
