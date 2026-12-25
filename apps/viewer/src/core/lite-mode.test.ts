import { describe, expect, it } from 'vitest';
import { SOFTWARE_GPU } from './gpu-tier';
import { decideLite, isCaptureLink, isExportLink, LITE, modeParam, resolveMode, slowAfterMeasure, storedMode, storedSlow, storeMode, storeSlow, type LiteSignals } from './lite-mode';

const ok: LiteSignals = { webgl: true, deviceMemory: 8, cores: 8, maxTextureSize: 8192, renderer: 'ANGLE (Qualcomm, Adreno (TM) 730, OpenGL ES 3.2)', mobile: true };

describe('decideLite: the thresholds', () => {
  it('a capable phone keeps the 3D', () => { expect(decideLite(ok)).toBeNull(); });
  it('no WebGL goes light first', () => { expect(decideLite({ ...ok, webgl: false, saveData: true, deviceMemory: 1 })).toBe('no-webgl'); });
  it('the data saver (or prefers-reduced-data) goes light', () => { expect(decideLite({ ...ok, saveData: true })).toBe('save-data'); });
  it('memory: at or under 2 GB anywhere, at or under 4 GB on a phone only', () => {
    expect(decideLite({ ...ok, deviceMemory: LITE.lowMemoryGb })).toBe('low-memory');
    expect(decideLite({ ...ok, deviceMemory: 1, mobile: false })).toBe('low-memory');
    expect(decideLite({ ...ok, deviceMemory: LITE.lowMemoryMobileGb })).toBe('low-memory');
    expect(decideLite({ ...ok, deviceMemory: LITE.lowMemoryMobileGb, mobile: false })).toBeNull();
    expect(decideLite({ ...ok, deviceMemory: 8 })).toBeNull();
  });
  it('a missing deviceMemory or core count (iOS, Firefox) is not a weak device', () => {
    expect(decideLite({ webgl: true, mobile: true })).toBeNull();
    expect(decideLite({ ...ok, deviceMemory: undefined, cores: undefined, maxTextureSize: undefined, renderer: undefined })).toBeNull();
  });
  it('cores: two or fewer goes light, four does not', () => {
    expect(decideLite({ ...ok, cores: LITE.fewCores })).toBe('few-cores');
    expect(decideLite({ ...ok, cores: 1 })).toBe('few-cores');
    expect(decideLite({ ...ok, cores: 4 })).toBeNull();
    expect(decideLite({ ...ok, cores: 0 })).toBeNull();
  });
  it('the texture size: under 4096 goes light', () => {
    expect(decideLite({ ...ok, maxTextureSize: 2048 })).toBe('small-texture');
    expect(decideLite({ ...ok, maxTextureSize: LITE.minTextureSize })).toBeNull();
  });
  it('a software renderer goes light', () => {
    expect(decideLite({ ...ok, renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)' })).toBe('software-gpu');
    expect(decideLite({ ...ok, renderer: 'llvmpipe (LLVM 15.0.7, 256 bits)' })).toBe('software-gpu');
    expect(decideLite({ ...ok, renderer: 'Apple GPU' })).toBeNull();
  });
  it('slow frames measured on an earlier visit go light', () => { expect(decideLite({ ...ok, slowBefore: true })).toBe('slow-frames'); });
  it('a script-driven browser is never switched by its signals', () => {
    expect(decideLite({ webgl: true, deviceMemory: 1, cores: 1, maxTextureSize: 1024, renderer: 'SwiftShader', saveData: true, slowBefore: true, automation: true })).toBeNull();
  });
});

describe('the link', () => {
  it('?mode=2d|3d, beside the story mode, and the older ?lite=', () => {
    expect(modeParam('?mode=2d')).toBe('2d');
    expect(modeParam('?mode=3D')).toBe('3d');
    expect(modeParam('?place=cluj&mode=scroll&mode=2d')).toBe('2d');
    expect(modeParam('?mode=scroll')).toBeNull();
    expect(modeParam('?lite=1')).toBe('2d');
    expect(modeParam('?lite=0')).toBe('3d');
    expect(modeParam('')).toBeNull();
  });
  it('knows an export and a capture link', () => {
    expect(isExportLink('?story=x&export=16x9')).toBe(true);
    expect(isExportLink('?cut=tiktok')).toBe(true);
    expect(isExportLink('?story=x')).toBe(false);
    expect(isCaptureLink('?perf=1')).toBe(true);
    expect(isCaptureLink('?story=x')).toBe(false);
  });
});

describe('resolveMode: who decides', () => {
  const weak: LiteSignals = { ...ok, deviceMemory: 2 };
  it('an export is always the full map, whatever the link, the choice or the device', () => {
    for (const search of ['?export=16x9', '?export=9x16&mode=2d', '?cut=x&lite=1', '?export=']) {
      expect(resolveMode({ search, stored: '2d', signals: { ...weak, webgl: false } })).toEqual({ mode: '3d', reason: null, source: 'export' });
    }
  });
  it('the link wins over the stored choice and the device', () => {
    expect(resolveMode({ search: '?mode=2d', stored: '3d', signals: ok })).toEqual({ mode: '2d', reason: 'link', source: 'link' });
    expect(resolveMode({ search: '?mode=3d', stored: '2d', signals: weak })).toEqual({ mode: '3d', reason: null, source: 'link' });
  });
  it('the stored choice wins over the device', () => {
    expect(resolveMode({ search: '', stored: '3d', signals: weak })).toEqual({ mode: '3d', reason: null, source: 'user' });
    expect(resolveMode({ search: '', stored: '2d', signals: ok })).toEqual({ mode: '2d', reason: 'user', source: 'user' });
  });
  it('otherwise the device', () => {
    expect(resolveMode({ search: '', stored: null, signals: weak })).toEqual({ mode: '2d', reason: 'low-memory', source: 'auto' });
    expect(resolveMode({ search: '', stored: null, signals: ok })).toEqual({ mode: '3d', reason: null, source: 'auto' });
  });
  it('without WebGL the 2D always, whatever the link, the kept choice or a driven browser', () => {
    const none = { ...ok, webgl: false };
    const flat = { mode: '2d', reason: 'no-webgl', source: 'auto' };
    expect(resolveMode({ search: '', stored: null, signals: none })).toEqual(flat);
    expect(resolveMode({ search: '?mode=3d', stored: '3d', signals: none })).toEqual(flat);
    expect(resolveMode({ search: '', stored: null, signals: { ...none, automation: true }, auto: false })).toEqual(flat);
    expect(decideLite({ ...none, automation: true })).toBe('no-webgl');
  });
  it('a capture link or a driven browser stays full on a weak device, unless the link asks for 2D', () => {
    expect(resolveMode({ search: '?perf=1', stored: null, signals: weak }).mode).toBe('3d');
    expect(resolveMode({ search: '', stored: null, signals: { ...weak, automation: true } }).mode).toBe('3d');
    expect(resolveMode({ search: '?perf=1&mode=2d', stored: null, signals: ok }).mode).toBe('2d');
  });
});

describe('A phone whose unnamed GPU measured low goes 2D once', () => {
  const auto3d = { mode: '3d', reason: null, source: 'auto' } as const;
  const low = { tier: 'low', source: 'measure', provisional: false };
  it('only an auto 3D on a phone, after a settled measure of a GPU without a name', () => {
    expect(slowAfterMeasure(auto3d, low, true)).toBe(true);
    expect(slowAfterMeasure(auto3d, low, false)).toBe(false);
    expect(slowAfterMeasure(auto3d, { ...low, tier: 'mid' }, true)).toBe(false);
    expect(slowAfterMeasure(auto3d, { ...low, provisional: true }, true)).toBe(false);
    // a GPU named low (every phone GPU is in the table as low) does not switch: the quality floor handles it
    expect(slowAfterMeasure(auto3d, { ...low, source: 'gpu' }, true)).toBe(false);
  });
  it('never against the link or the visitor', () => {
    expect(slowAfterMeasure({ mode: '3d', reason: null, source: 'link' }, low, true)).toBe(false);
    expect(slowAfterMeasure({ mode: '3d', reason: null, source: 'user' }, low, true)).toBe(false);
    expect(slowAfterMeasure({ mode: '2d', reason: 'low-memory', source: 'auto' }, low, true)).toBe(false);
  });
  it('the software renderers are the GPU tier table\'s own', () => {
    expect(LITE.softwareRenderer).toBe(SOFTWARE_GPU);
    expect(decideLite({ ...ok, renderer: 'Google SwiftShader' })).toBe('software-gpu');
  });
});

describe('the kept choice', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
  const closed = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }, removeItem: () => { throw new Error('denied'); } };
  it('is kept, read back and cleared', () => {
    const s = mem();
    expect(storedMode(s)).toBeNull();
    storeMode('2d', s); expect(storedMode(s)).toBe('2d');
    storeMode('3d', s); expect(storedMode(s)).toBe('3d');
    storeMode(null, s); expect(storedMode(s)).toBeNull();
    storeSlow(true, s); expect(storedSlow(s)).toBe(true);
    storeSlow(false, s); expect(storedSlow(s)).toBe(false);
  });
  it('a closed storage never throws', () => {
    expect(() => storeMode('2d', closed)).not.toThrow();
    expect(storedMode(closed)).toBeNull();
    expect(() => storeSlow(true, closed)).not.toThrow();
    expect(storedSlow(closed)).toBe(false);
    expect(storedMode(null)).toBeNull();
  });
  it('a foreign value is no choice', () => { const s = mem(); s.setItem('od:map-mode', 'scroll'); expect(storedMode(s)).toBeNull(); });
});
