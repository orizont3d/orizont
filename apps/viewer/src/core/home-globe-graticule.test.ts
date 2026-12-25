// Finish F4: the globe's 10 degree graticule.
import { describe, expect, it } from 'vitest';
import { graticule } from '../map/home-globe';

describe('the graticule', () => {
  it('has 36 meridians and 17 parallels every 10 degrees, the equator marked', () => {
    const g = graticule(10);
    expect(g.features.filter((f) => f.properties?.kind === 'meridian')).toHaveLength(36);
    expect(g.features.filter((f) => f.properties?.kind !== 'meridian')).toHaveLength(17);
    expect(g.features.filter((f) => f.properties?.kind === 'equator')).toHaveLength(1);
  });
});
