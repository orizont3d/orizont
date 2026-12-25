// With fx.extrusion.shader the buildings of mode 'hue' go
// through the Three volumes (three/volumes-layer.ts) in the very colors MapLibre draws (the shader reads the style's
// fill-extrusion-color), a known height lights a little in its own color and sends it to the selective bloom (half
// resolution), the unknown height stays matte. What holds: the legend's colors are the colors drawn, the unknown color
// the shader keeps dark is the one the module paints, the strengths are parameters, and nothing else changes.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as spec from '@maplibre/maplibre-gl-style-spec';
import { HEIGHT_HUE, heightHueLegend, heightHueStops, hueLight } from './height-hue';
import { fxOf, fxDefaults } from './fx';
import { themeAsShown } from './config';
import { modules } from './modules';
import { FX_FAMILIES } from './fx-families';

const volumes = readFileSync(new URL('../three/volumes-layer.ts', import.meta.url), 'utf8');
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const drawnAt = (stops: (number | string)[], h: number) => {
  const P = (spec.latest as unknown as Record<string, Record<string, never>>)['paint_fill-extrusion'];
  const e = spec.expression.normalizePropertyExpression(['interpolate', ['linear'], ['get', 'h'], ...stops] as never, 'layers[0].paint.fill-extrusion-color', P['fill-extrusion-color']) as unknown as { evaluate: (g: unknown, f: unknown) => unknown };
  const c = e.evaluate({ zoom: 15 }, { type: 'Polygon', properties: { h } } as never) as { r: number; g: number; b: number };
  return [c.r, c.g, c.b].map((x) => Math.round(x * 255));
};

describe('the buildings\' discreet bloom', () => {
  const t = themeAsShown('noapte', 'night-stadium'), fx = fxOf(t);

  it('the preset keeps the reference colors exactly, through the 3D shader, with the bloom on and discreet', () => {
    expect(fx.extrusion.mode).toBe('hue');
    for (const k of ['turn', 'offset', 'saturation', 'value', 'step', 'maxH'] as const) expect(fx.extrusion.hue[k]).toBe(HEIGHT_HUE[k]);
    expect(fx.extrusion.shader).toBe(true);
    expect(fx.extrusion.opacity).toBe(0.82); expect(fx.extrusion.verticalGradient).toBe(true);
    expect(fx.extrusion.unknownColor).toBe('#5f646d');
    expect(fx.extrusion.hue.glow).toBe(0); // no smear at the foot any more
    expect(fx.extrusion.hue.emissive).toBeGreaterThan(0); expect(fx.extrusion.hue.emissive).toBeLessThanOrEqual(0.15);
    expect(fx.extrusion.hue.bloom).toBeGreaterThan(0);
    expect(fx.bloom.enabled).toBe(true); expect(fx.bloom.resolution).toBeLessThanOrEqual(0.5); expect(fx.bloom.strength).toBeLessThanOrEqual(0.5);
    expect(fx.realFacade.enabled).toBe(false); // the plain path: MapLibre's look in the shader
  });

  it('the legend\'s colors are the colors drawn', () => {
    const legend = modules['cladiri-3d'].legend(t);
    const ticks = heightHueLegend(fx.extrusion.hue, 4), stops = heightHueStops(fx.extrusion.hue);
    for (const k of ticks) {
      const row = legend.find((r) => r.label.en === `${k.h} m`)!;
      expect(row.color).toBe(k.color);
      const drawn = drawnAt(stops, k.h), shown = hex(k.color);
      for (let i = 0; i < 3; i++) expect(Math.abs(drawn[i] - shown[i]), `${k.h} m`).toBeLessThanOrEqual(4);
    }
    // the unknown height: the legend's row, the color painted and the one the shader keeps dark are one
    const unknown = legend.find((r) => r.label.en === 'unknown height')!;
    expect(unknown.color).toBe('#5f646d');
    expect(hueLight(fx.extrusion.mode, fx.extrusion.hue, fx.extrusion.unknownColor).unknown).toBe(unknown.color);
    // the shader reads the style's own color: the same as the MapLibre extrusions
    expect(volumes).toContain("prop<{ r: number; g: number; b: number }>('fill-extrusion-color'");
  });

  it('a known height lights and blooms; an unknown one stays matte and hides what is behind it in the bloom', () => {
    expect(volumes).toContain('vAlbedo * uHueBloom');
    expect(volumes).toMatch(/hueLit \? vAlbedo \* uHueLight\.a/);
    expect(volumes).toContain('any(greaterThan(abs(vAlbedo - uHueLight.rgb), vec3(0.004)))');
    expect(volumes).toContain('gl_FragColor = vec4(hueLit ? vAlbedo * uHueBloom : vec3(0.0), 1.0);');
  });

  it('off unless the mode is hue and a strength is set: every other look as before; the strengths are parameters', () => {
    expect(fxDefaults().extrusion.hue.emissive).toBe(0); expect(fxDefaults().extrusion.hue.bloom).toBe(0);
    expect(hueLight('ramp', { emissive: 1, bloom: 1 }, '#000000')).toEqual({ unknown: '#000000', emissive: 0, bloom: 0 });
    expect(hueLight('hue', { emissive: 0.06, bloom: 0.8 }, '#5f646d')).toEqual({ unknown: '#5f646d', emissive: 0.06, bloom: 0.8 });
    const fam = FX_FAMILIES.flatMap((f) => f.params.map((p) => p.path));
    expect(fam).toContain('fx.extrusion.hue.emissive'); expect(fam).toContain('fx.extrusion.hue.bloom');
    // with no hue light the plain path discards in the bloom pass, as before
    expect(volumes).toContain('if (uBloomPass > 0.5 && hueOn) {'); expect(volumes).toContain('if (uBloomPass > 0.5) discard;');
  });
});
