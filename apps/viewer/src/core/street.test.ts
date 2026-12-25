// The street tokens: defaults from the palette, overrides from the theme, the grain tile.
import { describe, expect, it } from 'vitest';
import { grainTile, readsFeature, streetLayers, streetLook } from './street';

describe('streetLook', () => {
  it('mixes the defaults from the palette, darker asphalt than footway on a light theme and the reverse at night', () => {
    const day = streetLook({ mode: 'light', palette: { bg: '#ffffff', ink: '#000000', accent: '#000', ramp: [] } });
    expect(day.asphalt).toBe('#cccccc'); expect(day.footway).toBe('#e6e6e6'); expect(day.lanes).toBe(true);
    const night = streetLook({ mode: 'dark', palette: { bg: '#000000', ink: '#ffffff', accent: '#fff', ramp: [] } });
    expect(night.asphalt).toBe('#242424'); expect(night.footway).toBe('#424242'); expect(night.grain).toBeLessThan(day.grain);
  });
  it('lets the theme override any token and clamps the numbers', () => {
    const s = streetLook({ mode: 'light', palette: { bg: '#fff', ink: '#000', accent: '#000', ramp: [] }, street: { asphalt: '#6f7174', grain: 4, crossings: false } });
    expect(s.asphalt).toBe('#6f7174'); expect(s.grain).toBe(1); expect(s.crossings).toBe(false); expect(s.lanes).toBe(true);
  });
  it('is the night default without a theme', () => {
    expect(streetLook().asphalt).toBe(streetLook({ mode: 'dark', palette: { bg: '#040e14', ink: '#d2ffff', accent: '#0ff', ramp: [] } }).asphalt);
  });
});

describe('grainTile', () => {
  it('is a square of grey pixels, half light and half dark, with a soft alpha, and the same every time', () => {
    const a = grainTile(16), b = grainTile(16);
    expect(a.length).toBe(16 * 16 * 4);
    expect(a).toEqual(b);
    let light = 0, maxA = 0;
    for (let i = 0; i < 256; i++) { if (a[i * 4] === 255) light++; maxA = Math.max(maxA, a[i * 4 + 3]); }
    expect(light).toBeGreaterThan(80); expect(light).toBeLessThan(176); expect(maxA).toBeLessThanOrEqual(90);
  });
});

describe('streetLayers', () => {
  const look = streetLook({ mode: 'dark', palette: { bg: '#000', ink: '#fff', accent: '#fff', ramp: [] } });
  const layers = streetLayers('base', look, 46.77, 'grain');
  it('keeps every width and offset free of feature data (MapLibre would else evaluate them per tile, at the tile zoom)', () => {
    for (const l of layers) {
      const paint = (l as { paint: Record<string, unknown> }).paint;
      expect(readsFeature(paint['line-width']), l.id).toBe(false);
      expect(readsFeature(paint['line-offset']), l.id).toBe(false);
      expect(readsFeature(paint['line-opacity']), l.id).toBe(false);
    }
  });
  it('has a footway, kerb, carriageway and grain per class, markings only where they belong, in surface-first order', () => {
    const ids = layers.map((l) => l.id);
    expect(ids.filter((i) => i.startsWith('fx:street:carriageway:'))).toHaveLength(7);
    expect(ids).toContain('fx:street:lane:primary:l'); expect(ids).not.toContain('fx:street:lane:secondary:l');
    expect(ids).toContain('fx:street:edge:secondary:r'); expect(ids).not.toContain('fx:street:centre:service');
    expect(ids.indexOf('fx:street:footway:service')).toBeLessThan(ids.indexOf('fx:street:kerb:motorway'));
    expect(ids.indexOf('fx:street:kerb:service')).toBeLessThan(ids.indexOf('fx:street:carriageway:motorway'));
    expect(ids[ids.length - 1]).toBe('fx:street:crossing');
    expect(streetLayers('base', { ...look, lanes: false, crossings: false, grain: 0 }, 46.77).map((l) => l.id).filter((i) => /lane|edge|crossing|grain/.test(i))).toHaveLength(0);
  });
  it('readsFeature sees a get anywhere inside an expression', () => {
    expect(readsFeature(['interpolate', ['exponential', 2], ['zoom'], 15, ['*', ['match', ['get', 'class'], 'primary', 12, 0], 2], 24, 1])).toBe(true);
    expect(readsFeature(['interpolate', ['exponential', 2], ['zoom'], 15, 3, 24, 1536])).toBe(false);
  });
});
