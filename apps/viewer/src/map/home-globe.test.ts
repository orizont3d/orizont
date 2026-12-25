import { describe, expect, it } from 'vitest';
import { placeFeatures, placeGroups } from './home-globe';

describe('places on the far globe', () => {
  it('groups the places near each other as "Cluj · 4", keeps the far ones apart', () => {
    const g = placeGroups([
      { id: 'cluj-napoca', name: 'Cluj-Napoca', lng: 23.59, lat: 46.77 },
      { id: 'floresti', name: 'Florești', lng: 23.49, lat: 46.75 },
      { id: 'cheile-aiudului', name: 'Aiud Gorges', lng: 23.6, lat: 46.35 },
      { id: 'imprejurimi-cluj', name: 'Cluj and the neighbouring counties', lng: 23.6, lat: 46.8 },
      { id: 'manhattan', name: 'Manhattan', lng: -73.98, lat: 40.76, days: 11 },
    ]);
    expect(g.map((x) => x.label)).toEqual(['Cluj · 4', 'Manhattan']);
    expect(g[0].id).toBe('cluj-napoca');
  });
  it('names the group after the place with the most days, whatever the list\'s order', () => {
    const g = placeGroups([
      { id: 'cheile-aiudului', name: 'Aiud Gorges', lng: 23.6, lat: 46.35, days: 0 },
      { id: 'cluj-napoca', name: 'Cluj-Napoca', lng: 23.59, lat: 46.77, days: 23 },
    ]);
    expect(g[0].label).toBe('Cluj · 2');
    expect(g[0].id).toBe('cluj-napoca');
  });
});

describe('the labels at night', () => {
  it('marks the places past civil dusk', () => {
    const places = [{ id: 'cluj-napoca', name: 'Cluj-Napoca', lng: 23.59, lat: 46.77 }, { id: 'manhattan', name: 'Manhattan', lng: -73.98, lat: 40.76 }];
    // 2026, 22:00 UTC: midnight in Cluj, 18:00 in New York (the sun just set, not yet 6 degrees under).
    const f = placeFeatures(places, new Date(Date.UTC(2026, 9, 27, 22, 0))).features.filter((x) => x.properties?.far === 0);
    expect(f.find((x) => x.properties?.id === 'cluj-napoca')?.properties?.night).toBe(1);
    expect(f.find((x) => x.properties?.id === 'manhattan')?.properties?.night).toBe(0);
    // Noon in Cluj.
    const noon = placeFeatures(places, new Date(Date.UTC(2026, 9, 27, 10, 0))).features.find((x) => x.properties?.id === 'cluj-napoca');
    expect(noon?.properties?.night).toBe(0);
  });
});
