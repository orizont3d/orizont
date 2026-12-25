// Two wind families stay in the panel; until windParticles has its own renderer, fx.windParticles delegates to fx.windFlow, and the looks that do not name it are untouched.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fxDefaults, fxOf } from '../fx';
import { FX_FAMILIES } from '../fx-families';
import type { Theme } from '../types';
import { WIND_FLOW, WIND_FLOW_MAX } from '../wind-flow';
import { WIND_ALIAS_DROPPED, windParticlesAsWindFlow, withWindAlias } from './wind-alias';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const theme = (fx: unknown) => ({ ui: {}, fx } as unknown as Pick<Theme, 'ui' | 'fx'>);

describe('fx.windParticles is an alias of fx.windFlow', () => {
  it('maps the keys it shares with windFlow', () => {
    expect(windParticlesAsWindFlow({ enabled: true, count: 3000, size: 2, color: '#123456' })).toEqual({ enabled: true, maxParticles: 3000, width: 2, color: '#123456' });
  });
  it('clamps the count to the windFlow family range', () => {
    expect(windParticlesAsWindFlow({ count: 20000 }).maxParticles).toBe(WIND_FLOW_MAX);
    expect(windParticlesAsWindFlow({ count: 10 }).maxParticles).toBe(200);
  });
  it('turns a per-frame fade into a trail in seconds (60 fps e-folding time)', () => {
    expect(windParticlesAsWindFlow({ fade: 0.97 }).trail).toBeCloseTo(1 / (60 * -Math.log(0.97)), 12);
    expect(windParticlesAsWindFlow({ fade: 0.8 }).trail).toBeCloseTo(1 / (60 * -Math.log(0.8)), 12);
    expect(windParticlesAsWindFlow({ fade: 0.01 }).trail).toBe(0.05);
    expect(windParticlesAsWindFlow({ fade: 1 }).trail).toBeUndefined();
    expect(windParticlesAsWindFlow({ fade: 0.9999 }).trail).toBe(3);
  });
  it('drops speedUp and an empty color, never inventing a value', () => {
    expect(WIND_ALIAS_DROPPED).toEqual(['speedUp']);
    expect(windParticlesAsWindFlow({ speedUp: 40, color: '' })).toEqual({});
    expect(windParticlesAsWindFlow(null)).toEqual({});
  });
  it('the story 28 defaults (off) change nothing but keep windFlow off', () => {
    const day28 = { enabled: false, count: 6000, speedUp: 40, fade: 0.97, size: 1.5, color: '' };
    const m = windParticlesAsWindFlow(day28);
    expect(m.enabled).toBe(false);
    expect(Object.keys(m).sort()).toEqual(['enabled', 'maxParticles', 'trail', 'width']);
  });
});

describe('withWindAlias in fxOf', () => {
  it('returns the very same object when the look does not name windParticles', () => {
    const v = fxDefaults();
    expect(withWindAlias(v, {})).toBe(v);
    expect(withWindAlias(v, { windFlow: { enabled: true } })).toBe(v);
    expect(withWindAlias(v, undefined)).toBe(v);
  });
  it('turns the one wind layer on from the alias', () => {
    const fx = fxOf(theme({ windParticles: { enabled: true, count: 2500 } }));
    expect(fx.windFlow.enabled).toBe(true);
    expect(fx.windFlow.maxParticles).toBe(2500);
    expect(fx.windFlow.style).toBe(WIND_FLOW.style);
  });
  it('lets what the look names under windFlow win over the alias', () => {
    const fx = fxOf(theme({ windParticles: { enabled: true, count: 2500 }, windFlow: { enabled: false, maxParticles: 900 } }));
    expect(fx.windFlow.enabled).toBe(false);
    expect(fx.windFlow.maxParticles).toBe(900);
  });
  it('leaves fxOf of a look without the alias equal to the plain merge (windFlow defaults unchanged)', () => {
    expect(fxOf(theme({})).windFlow).toEqual(WIND_FLOW);
    expect(fxOf(theme({ windFlow: { enabled: true, style: 'manga' } })).windFlow).toEqual({ ...WIND_FLOW, enabled: true, style: 'manga' });
  });
  it('keeps both wind families in the panel, and says the alias draws with windFlow', () => {
    expect(FX_FAMILIES.filter((f) => f.id === 'windFlow')).toHaveLength(1);
    const wp = FX_FAMILIES.filter((f) => f.id === 'windParticles');
    expect(wp).toHaveLength(1);
    expect(wp[0].label).toMatch(/drawn by the wind flow renderer/);
    expect(fxOf(theme({ windParticles: { enabled: true } })).windFlow.enabled).toBe(true);
  });
});

describe('the days that exist are untouched', () => {
  it('no theme, story or fragment names fx.windParticles', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) { walk(p); continue; }
        if (f.endsWith('.json') && readFileSync(p, 'utf8').includes('windParticles')) hits.push(p);
      }
    };
    for (const d of ['themes', 'stories']) walk(join(ROOT, d));
    expect(hits).toEqual([]);
  });
});
