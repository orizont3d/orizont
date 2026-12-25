// Story marks: focus halo, distance rings and callouts become one GeoJSON collection.
import { describe, expect, it } from 'vitest';
import { storyFx } from './story-fx';

describe('storyFx', () => {
  it('is empty without a step or marks', () => {
    expect(storyFx(undefined, 'ro', (t) => t).features).toHaveLength(0);
    expect(storyFx({ cam: [0, 0, 1, 0, 0], duration: 1, text: { ro: '', en: '' } }, 'ro', (t) => t).features).toHaveLength(0);
  });
  it('draws a focus, one closed ring per km and filled callouts', () => {
    const fc = storyFx({ cam: [23.58, 46.77, 15, 0, 60], duration: 1, text: { ro: '', en: '' }, focus: [23.58, 46.77], rings: [1, 2],
      annotations: [{ at: [23.58, 46.77], label: { ro: 'Cetatuia', en: 'Cetatuia' }, value: '{x.count} m' }] }, 'ro', (t) => t.replace('{x.count}', '405'));
    const kinds = fc.features.map((f) => f.properties?.kind);
    expect(kinds).toEqual(['focus', 'ring', 'ring', 'callout']);
    const ring = fc.features[1].geometry as GeoJSON.LineString;
    expect(ring.coordinates[0]).toEqual(ring.coordinates[ring.coordinates.length - 1]);
    // 1 km north of the focus is ~0.009 degrees of latitude
    const maxLat = Math.max(...ring.coordinates.map((c) => c[1]));
    expect(maxLat - 46.77).toBeCloseTo(1 / 110.574, 3);
    expect(fc.features[3].properties?.value).toBe('405 m');
  });
  it('draws a handwritten note instead of a callout when asked', () => {
    const fc = storyFx({ cam: [23.58, 46.77, 15, 0, 60], duration: 1, text: { ro: '', en: '' },
      annotations: [{ at: [23.58, 46.77], label: { ro: 'ziua 5', en: 'day 5' }, hand: true }, { at: [23.59, 46.77], label: { ro: 'a', en: 'a' } }] }, 'en', (t) => t);
    expect(fc.features.map((f) => f.properties?.kind)).toEqual(['note', 'callout']);
    expect(fc.features[0].properties?.label).toBe('day 5');
  });
});
