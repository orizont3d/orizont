// Sight's inspector said "City total 1" and "Visible area 1 viewpoints in view": it counted its polygons.
import { describe, expect, it } from 'vitest';
import vedere from '../../../../modules/vedere/index';
import type { LayerManifest } from '@orizont3d/data/manifest';

describe('Sight shows the area seen, not a count of viewpoints', () => {
  it('is not counted: no layer counter, no count cards', () => expect(vedere.counted).toBe(false));
  it('the city card is the area seen from the viewpoints (Cluj: 86 km2 from Cetatuia)', () => {
    const total = { count: 1, stats: { cetatuia_km2: 86, 'cetatuia_sf-mihail_seen': 1 } } as unknown as LayerManifest;
    const h = vedere.headline!(total);
    expect(h?.value).toBe(86);
    expect(h?.unit).toBe('km2');
  });
  it('no area in the manifest: no card (null over wrong)', () => {
    expect(vedere.headline!({ count: 1, stats: {} } as unknown as LayerManifest)).toBeNull();
  });
});
