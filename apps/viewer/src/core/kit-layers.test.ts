import { describe, expect, it } from 'vitest';
import { ELEVATE_EPS, FLAT_EXTRA, raised } from './kit-layers';
import viata from '../../../../modules/viata-deschis/index';

// The hexagons stand on a base a little over the base map, and a flat one is thicker than its base, whatever the zoom.
describe('anti z-fighting (the kit\'s ELEVATE_EPS)', () => {
  const theme = { mode: 'light', palette: { bg: '#fff', ink: '#000' }, ui: {} } as never;
  const paint = () => (viata.layers(theme, undefined)[0] as { paint: Record<string, unknown> }).paint;
  it('the constants are small and positive', () => {
    expect(ELEVATE_EPS).toBeGreaterThanOrEqual(1);
    expect(ELEVATE_EPS).toBeLessThanOrEqual(2);
    expect(FLAT_EXTRA).toBeGreaterThanOrEqual(0.5);
    expect(raised(0)).toBe(ELEVATE_EPS + FLAT_EXTRA);
    expect(raised(60)).toBe(ELEVATE_EPS + 60);
  });
  it('the hexagon layer stands on the raised base and no hexagon is flatter than the minimum', () => {
    const p = paint();
    expect(p['fill-extrusion-base']).toBe(ELEVATE_EPS);
    const h = p['fill-extrusion-height'] as unknown[];
    expect(h[0]).toBe('case');
    expect(h[2]).toBe(ELEVATE_EPS + FLAT_EXTRA);                       // the "few" hexagons
    expect(JSON.stringify(h[3])).toContain(String(FLAT_EXTRA));         // the others: base + max(minimum, 6 m a species)
  });
});

import { stories } from './stories';
import { modules } from './modules';
describe('the kit\'s hexagons are on 2D ground', () => {
  // the hexagons' base and height are measured from flat ground; a story that only takes the kit's chart card may have relief
  it('no module a step with the hexagons shows asks for the 3D terrain, and no step lifts it', () => {
    for (const s of stories.filter((x) => x.clip?.chartCard === 'kit')) {
      for (const [i, st] of s.steps.entries()) {
        if (!(st.modules ?? s.modules).includes(viata.id)) continue;
        expect((st.fx as { terrainLift?: unknown } | undefined)?.terrainLift, `${s.id} step ${i}`).toBeUndefined();
        for (const id of st.modules ?? []) expect((modules[id] as { terrain?: number } | undefined)?.terrain, `${s.id} step ${i} module ${id}`).toBeUndefined();
      }
    }
  });
  it('the hexagons are opaque (a translucent extrusion is drawn in two passes and tears)', () => {
    const theme = { mode: 'light', palette: { bg: '#fff', ink: '#000' }, ui: {} } as never;
    const paint = (viata.layers(theme, undefined)[0] as { paint: Record<string, unknown> }).paint;
    expect(paint['fill-extrusion-opacity']).toBe(1);
  });
});
