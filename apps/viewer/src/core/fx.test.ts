// The tuning layer: deep merge, paths, the diff that "Copy JSON" gives back, and the families' paths.
import { describe, expect, it, vi } from 'vitest';
import { changed, deepMerge, fxDefaults, fxOf, getPath, setPath, windowRect } from './fx';
import { FX_FAMILIES } from './fx-families';

describe('deepMerge', () => {
  it('merges objects at every depth, replaces arrays and values, keeps the base for undefined', () => {
    const base = { a: 1, fx: { chase: { car: { height: 110, pitch: 72 } } }, ramp: [1, 2] };
    const out = deepMerge(base, { fx: { chase: { car: { height: 90 } } }, ramp: [3], a: undefined });
    expect(out).toEqual({ a: 1, fx: { chase: { car: { height: 90, pitch: 72 } } }, ramp: [3] });
    expect(base.fx.chase.car.height).toBe(110);
    expect(deepMerge(base, undefined)).toBe(base);
  });
});

describe('paths and diff', () => {
  it('reads and writes nested paths without touching the original', () => {
    const t = { street: { asphalt: '#111' } };
    const u = setPath(t, 'fx.vehicle.body', '#fff');
    expect(getPath(u, 'fx.vehicle.body')).toBe('#fff');
    expect(getPath(u, 'street.asphalt')).toBe('#111');
    expect(getPath(t, 'fx.vehicle.body')).toBeUndefined();
    const th = setPath({ fx: { ink: { thresholds: [0.25, 0.55, 0.8] } } }, 'fx.ink.thresholds.1', 0.6);
    expect(getPath(th, 'fx.ink.thresholds')).toEqual([0.25, 0.6, 0.8]);
    expect(getPath(th, 'fx.ink.thresholds.2')).toBe(0.8);
  });
  it('gives back only the leaves that changed, nested', () => {
    const base = { street: { asphalt: '#111', grain: 0.1 }, lights: { floor: 1 } };
    const tuned = deepMerge(base, { street: { grain: 0.3 }, fx: { chase: { car: { height: 90 } } } });
    expect(changed(base, tuned)).toEqual({ street: { grain: 0.3 }, fx: { chase: { car: { height: 90 } } } });
    expect(changed(base, base)).toEqual({});
  });
  it('every family path is unique and sits under street, lights or fx', () => {
    const paths = FX_FAMILIES.flatMap((f) => f.params.map((p) => p.path));
    expect(new Set(paths).size).toBe(paths.length);
    for (const p of paths) expect(p).toMatch(/^(street|lights|fx)\./);
  });
});

describe('fx defaults', () => {
  it('are today\'s values, with colours from the theme, and the theme overrides any of them', () => {
    expect(fxOf({}).windows.storey).toBe(3.2);
    expect(fxOf({ ui: { 'border-strong': '#123456' } }).edges.color).toBe('#123456');
    const f = fxOf({ fx: { glow: { opacity: 0.5 } } });
    expect(f.glow.opacity).toBe(0.5); expect(f.glow.width).toBe(1);
  });
  it('every panel path under fx.* (but chase / vehicle) has a default', () => {
    const d = { fx: fxDefaults() };
    for (const p of FX_FAMILIES.flatMap((f) => f.params)) {
      if (!p.path.startsWith('fx.') || /^fx\.(chase|vehicle)\./.test(p.path)) continue;
      expect(getPath(d, p.path), p.path).not.toBeUndefined();
    }
  });
  it('places today\'s window (1.4 x 1.5 m, sill 0.9, in 3 x 3.2 m) in its cell', () => {
    const [x0, x1, y0, y1] = windowRect(fxDefaults().windows);
    expect(x0).toBeCloseTo(0.2667, 3); expect(x1).toBeCloseTo(0.7333, 3);
    expect(y0).toBeCloseTo(0.28125, 4); expect(y1).toBeCloseTo(0.75, 4);
  });
  it('merges a theme once and gives a new theme its own values', () => {
    const a = { fx: { glow: { opacity: 0.5 } } };
    expect(fxOf(a)).toBe(fxOf(a));
    const b = { fx: { glow: { opacity: 0.2 } } };
    expect(fxOf(b).glow.opacity).toBe(0.2);
    expect(fxOf(a).glow.opacity).toBe(0.5);
  });
});

describe('?off= in the address', () => {
  it('switches the named effects off and never writes into Object.prototype', async () => {
    vi.stubGlobal('location', { search: '?off=__proto__.polluted,constructor.prototype.x,prototype,toString.x,windParticles,glow.opacity,windowLights' });
    vi.resetModules();
    try {
      const fx = await import('./fx');
      const v = fx.fxOf({ fx: { windParticles: { enabled: true }, glow: { opacity: 0.4 } } } as Parameters<typeof fx.fxOf>[0]);
      expect(Object.prototype).not.toHaveProperty('polluted');
      expect(Object.prototype).not.toHaveProperty('x');
      expect(v.windParticles.enabled).toBe(false);
      expect(v.glow.opacity).toBe(0);
      expect(v.windowLights).toBe('off');
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
