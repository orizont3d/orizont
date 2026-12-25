// The GPU table -> tier, the order of the signals, the measure, the densities.
import { describe, expect, it } from 'vitest';
import { chooseTier, densityAt, gpuNameOf, gpuParam, settleTier, shadowSizeAt, thin, tierOfGpu, TIER_FLOOR, TIER_MAX_DPR, type GpuTier } from './gpu-tier';
import { pixelRatioAt } from './quality';

// Real renderer strings (Chrome's ANGLE, Firefox, Safari, Linux Mesa / NVIDIA drivers).
const TABLE: [string, GpuTier][] = [
  // The AMD Radeon 610M (Ryzen 7020), Chrome and Firefox on Linux
  ['ANGLE (AMD, AMD Radeon 610M (radeonsi, mendocino, LLVM 17.0.6, DRM 3.57, 6.8.0), OpenGL 4.6)', 'low'],
  ['AMD Radeon 610M (radeonsi, mendocino, LLVM 17.0.6, DRM 3.57, 6.8.0)', 'low'],
  ['AMD Radeon Graphics (radeonsi, renoir, LLVM 15.0.7, DRM 3.49)', 'low'],
  ['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
  ['ANGLE (AMD, AMD Radeon 780M Graphics (radeonsi, phoenix, LLVM 17.0.6), OpenGL 4.6)', 'low'],
  ['ANGLE (AMD, Radeon Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
  ['Radeon HD 3200 Graphics, or similar', 'low'],
  // Intel integrated
  ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
  ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'low'],
  ['Mesa Intel(R) UHD Graphics 630 (CFL GT2)', 'low'],
  ['Intel(R) HD Graphics, or similar', 'low'],
  // phones, software
  ['Adreno (TM) 740', 'low'],
  ['Mali-G78 MP14', 'low'],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'low'],
  ['llvmpipe (LLVM 15.0.7, 256 bits)', 'low'],
  // mid
  ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'mid'],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'mid'],
  ['Apple M2 Pro', 'mid'],
  ['Apple GPU', 'mid'],
  ['ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'mid'],
  ['NVIDIA GeForce GTX 750 Ti/PCIe/SSE2', 'mid'],
  ['Radeon R9 200 Series, or similar', 'mid'],
  ['ANGLE (AMD, Radeon RX 560 Series Direct3D11 vs_5_0 ps_5_0, D3D11)', 'mid'],
  ['NVIDIA GeForce RTX 4090/PCIe/SSE2', 'high'],
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
  ['NVIDIA GeForce GTX 1660 SUPER/PCIe/SSE2', 'high'],
  ['GeForce GTX 980, or similar', 'high'],
  ['ANGLE (AMD, AMD Radeon RX 6800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'high'],
  ['AMD Radeon RX 7900 XTX (radeonsi, navi31, LLVM 17.0.6)', 'high'],
];

describe('the GPU table', () => {
  it.each(TABLE)('%s -> %s', (name, tier) => { expect(tierOfGpu(name)).toBe(tier); });
  it('no name, or a name it does not know: null (the frame rate decides)', () => {
    expect(tierOfGpu(null)).toBeNull();
    expect(tierOfGpu('')).toBeNull();
    expect(tierOfGpu('WebKit WebGL')).toBeNull();
  });
});

describe('?gpu= for a manual check in the browser', () => {
  it('low / mid / high, anything else ignored', () => {
    expect(gpuParam('?gpu=low')).toBe('low');
    expect(gpuParam('?story=05-vederea-cluj&gpu=high')).toBe('high');
    expect(gpuParam('?gpu=ultra')).toBeNull();
    expect(gpuParam('')).toBeNull();
  });
});

describe('the order of the signals', () => {
  const RTX = 'NVIDIA GeForce RTX 4090/PCIe/SSE2', AMD610 = 'AMD Radeon 610M (radeonsi, mendocino)';
  it('the link wins over everything', () => {
    expect(chooseTier({ param: 'low', gpu: RTX })).toEqual({ tier: 'low', source: 'link', provisional: false });
    expect(chooseTier({ param: 'high', gpu: AMD610, lite: 'low-memory' }).tier).toBe('high');
  });
  it('the light mode: low', () => { expect(chooseTier({ lite: 'save-data', gpu: RTX })).toEqual({ tier: 'low', source: 'lite', provisional: false }); });
  it('an app browser: at most mid', () => {
    expect(chooseTier({ inApp: 'instagram', gpu: RTX }).tier).toBe('mid');
    expect(chooseTier({ inApp: 'tiktok', gpu: 'Adreno (TM) 618' }).tier).toBe('low');
  });
  it('the GPU name', () => {
    expect(chooseTier({ gpu: AMD610 })).toEqual({ tier: 'low', source: 'gpu', provisional: false });
    expect(chooseTier({ gpu: RTX })).toEqual({ tier: 'high', source: 'gpu', provisional: false });
  });
  it('no name: mid until the measure', () => { expect(chooseTier({ gpu: null })).toEqual({ tier: 'mid', source: 'measure', provisional: true }); });
  it('a Firefox family name, or Safari\'s "Apple GPU", is provisional', () => {
    expect(chooseTier({ gpu: 'Radeon R9 200 Series, or similar' }).provisional).toBe(true);
    expect(chooseTier({ gpu: 'Apple GPU' }).provisional).toBe(true);
  });
});

describe('the measure', () => {
  it('an unknown GPU takes the measured tier, up or down', () => {
    const c = chooseTier({});
    expect(settleTier(c, 22).tier).toBe('low');
    expect(settleTier(c, 40).tier).toBe('mid');
    expect(settleTier(c, 60).tier).toBe('high');
  });
  it('a Firefox family name only goes down', () => {
    const c = chooseTier({ gpu: 'Radeon R9 200 Series, or similar' });
    expect(settleTier(c, 20).tier).toBe('low');
    expect(settleTier(c, 60).tier).toBe('mid');
  });
  it('a settled tier stays', () => { expect(settleTier(chooseTier({ param: 'high' }), 10).tier).toBe('high'); });
});

describe('what a tier limits', () => {
  it('the pixel ratio at the tier floor is the tier cap (on a 2x screen)', () => {
    for (const t of ['low', 'mid', 'high'] as GpuTier[]) expect(pixelRatioAt(TIER_FLOOR[t], 2)).toBe(TIER_MAX_DPR[t]);
  });
  it('low: half the clouds, 1024 px sun shadows; high: all, 4096', () => {
    expect(densityAt(TIER_FLOOR.low)).toBe(0.5);
    expect(densityAt(TIER_FLOOR.high)).toBe(1);
    expect(shadowSizeAt(TIER_FLOOR.low, 4096)).toBe(1024);
    expect(shadowSizeAt(TIER_FLOOR.mid, 4096)).toBe(2048);
    expect(shadowSizeAt(TIER_FLOOR.high, 4096)).toBe(4096);
    expect(shadowSizeAt(0, 1500)).toBe(1500);
  });
  it('thin keeps about the share by each item\'s seed: the same items stay when the list shifts', () => {
    const list = Array.from({ length: 100 }, (_, i) => ({ id: i, seed: ((i * 37) % 100) / 100 }));
    expect(thin(list, 0.5).length).toBe(50);
    const kept = new Set(thin(list, 0.5).map((x) => x.id));
    expect(thin(list.slice(10), 0.5).every((x) => kept.has(x.id))).toBe(true);
    expect(thin(list, 1)).toBe(list);
    expect(thin(list, 0)).toEqual([]);
  });
});

describe('the GPU name of a context', () => {
  it('the unmasked renderer when the extension is there, else RENDERER, else null', () => {
    const gl = (ext: boolean) => ({ RENDERER: 7937, getExtension: () => (ext ? { UNMASKED_RENDERER_WEBGL: 37446 } : null), getParameter: (p: number) => (p === 37446 ? 'AMD Radeon 610M' : 'WebKit WebGL') });
    expect(gpuNameOf(gl(true), false)).toBe('AMD Radeon 610M');
    expect(gpuNameOf(gl(false), false)).toBe('WebKit WebGL');
    expect(gpuNameOf(null)).toBeNull();
  });
  it('in Firefox: RENDERER, never the deprecated debug extension', () => {
    const asked: string[] = [];
    const ff = { RENDERER: 7937, getExtension: (n: string) => { asked.push(n); return { UNMASKED_RENDERER_WEBGL: 37446 }; }, getParameter: (p: number) => (p === 7937 ? 'Radeon R9 200 Series' : 'unmasked') };
    expect(gpuNameOf(ff, true)).toBe('Radeon R9 200 Series');
    expect(asked).not.toContain('WEBGL_debug_renderer_info');
  });
});
