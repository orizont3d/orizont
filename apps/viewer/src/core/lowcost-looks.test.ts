// Presets of the low-cost look lot: each is a partial theme over its parent (?theme=<id>&preset=<name>), off
// unless picked, so no published story or frozen theme changes. They pin the keys each look sets and the legibility.
import { describe, expect, it } from 'vitest';
import { contrast } from './color';
import { presets, themeAsShown } from './config';
import { fxOf } from './fx';

const paint = (t: ReturnType<typeof themeAsShown>, re: string) => t.basemap.overrides?.find((o) => o.match === re)?.paint;
const WATER = '^water$';

describe('look presets', () => {
  it('civic/otel: a cool steel city, mono grey blocks, ink over 4.5:1', () => {
    const t = themeAsShown('civic', 'otel');
    expect(presets['civic/otel']).toBeTruthy();
    expect(paint(t, WATER)).toEqual({ 'fill-color': '#b3c0ca' });
    expect(fxOf(t).extrusion).toMatchObject({ mode: 'mono', color: '#aab5be' });
    expect(contrast(t.palette.ink, t.palette.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('civic/vintage: old plan colours, rose-brown blocks on parchment', () => {
    const t = themeAsShown('civic', 'vintage');
    expect(t.palette.bg).toBe('#efe3c6');
    expect(fxOf(t).extrusion).toMatchObject({ mode: 'mono', color: '#c98b78', verticalGradient: false });
    expect(contrast(t.palette.ink, t.palette.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('civic/dealuri-de-vara: green hills, relief 1.6x, pale blocks', () => {
    const t = themeAsShown('civic', 'dealuri-de-vara');
    expect(paint(t, '^(landuse_park|landcover_wood|landcover_grass|park)$')).toEqual({ 'fill-color': '#9cc46a' });
    expect(fxOf(t).terrain.exaggeration).toBe(1.6);
  });

  it('noapte/rugina: rust on near-black, accent over 3:1', () => {
    const t = themeAsShown('noapte', 'rugina');
    expect(t.palette.bg).toBe('#170d08');
    expect(fxOf(t).extrusion).toMatchObject({ mode: 'mono', color: '#7a3b1e' });
    expect(contrast(t.ui!['accent-primary'], t.ui!['surface-base'])).toBeGreaterThanOrEqual(3);
  });

  it('noapte/oras-doar-din-lumini: black blocks, only windows, street lamps and shop fronts lit', () => {
    const t = themeAsShown('noapte', 'oras-doar-din-lumini'), fx = fxOf(t);
    expect(fx.extrusion).toMatchObject({ color: '#030507', verticalGradient: false });
    expect(fx.windowLights).toBe('on');
    expect(fx.streetLamps.enabled).toBe(true);
    expect(fx.edges.enabled).toBe(false);
    expect(fx.bloom.enabled).toBe(true);
  });

  it('macheta/inversata: dark models on the pale macheta ground', () => {
    const t = themeAsShown('macheta', 'inversata');
    expect(fxOf(t).extrusion).toMatchObject({ mode: 'mono', color: '#2b3036' });
    expect(contrast(t.palette.ink, t.palette.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('noapte/felinarele: the Felinarele poster, lamps larger on a dark raised relief', () => {
    const t = themeAsShown('noapte', 'felinarele'), fx = fxOf(t);
    expect(fx.streetLamps).toMatchObject({ enabled: true, scale: 1.6, glow: 1.6 });
    expect(fx.terrain.exaggeration).toBe(1.4);
    expect(contrast(t.palette.ink, t.palette.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('noapte/harta-cereasca: a blue star chart, the lights as stars, cream lines on deep blue', () => {
    const t = themeAsShown('noapte', 'harta-cereasca'), fx = fxOf(t);
    expect(t.palette.bg).toBe('#0b2a5a');
    expect(fx.stars.enabled).toBe(true);
    expect(fx.windowLights).toBe('on');
    expect(contrast(t.palette.ink, t.palette.bg)).toBeGreaterThanOrEqual(7);
  });

  it('macheta/rayshader: relief 1.8x, hillshade stronger, studio diorama, sand ground', () => {
    const t = themeAsShown('macheta', 'rayshader'), fx = fxOf(t);
    expect(fx.terrain.exaggeration).toBe(1.8);
    expect(fx.diorama.studio).toBe(true);
    expect(t.palette.bg).toBe('#f0e4cf');
  });
});
