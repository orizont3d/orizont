// A recorded drive as a story: titled by the place and the vehicle, one step on the view, the centre as a fallback.
import { describe, expect, it } from 'vitest';
import { driveStory } from './drive-story';

const place = { id: 'cluj-napoca', name: { ro: 'Cluj-Napoca', en: 'Cluj-Napoca' }, center: [23.59, 46.77] as [number, number] };

describe('driveStory', () => {
  it('titles a flight in English and a drive in Romanian', () => {
    expect(driveStory(place, 'plane', { theme: 'noapte', modules: [] }, 'en').title.en).toBe('Through Cluj-Napoca, from the air');
    expect(driveStory(place, 'car', { theme: 'noapte', modules: [] }, 'ro').title.ro).toBe('Prin Cluj-Napoca, la volan');
  });
  it('holds one step on the view, or on the centre without one', () => {
    const s = driveStory(place, 'car', { theme: 'noapte', modules: ['cladiri-3d'], cam: { lng: 23.6, lat: 46.78, zoom: 16, bearing: 10, pitch: 70 } }, 'en');
    expect(s.steps).toHaveLength(1);
    expect(s.steps[0].cam).toEqual([23.6, 46.78, 16, 10, 70]);
    expect(driveStory(place, 'car', { theme: 'noapte', modules: [] }, 'en').steps[0].cam).toEqual([23.59, 46.77, 15, 0, 60]);
  });
});
