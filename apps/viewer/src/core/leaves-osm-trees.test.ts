import { describe, expect, it } from 'vitest';
import { leavesParts, seasonParts } from './leaves';
import { leaves as leavesDefaults } from './fx/defaults/leaves';
import { osmTreePositions, placeNearest } from '../map/osm-trees';

describe('leaves falling from the realistic OSM trees, by the step season', () => {
  it('the leaves take the same trees the ez-trees stand at (placeNearest, max, radius)', () => {
    const c: [number, number] = [23.5736, 46.7857];
    const pts: [number, number][] = [[23.5740, 46.7858], [23.5737, 46.7857], [23.5737, 46.7857], [23.5745, 46.7860], [23.60, 46.80]];
    const look = { max: 2, radius: 150 };
    const at = osmTreePositions(pts, c, look);
    expect(at).toEqual(placeNearest(pts, c, look.max, look.radius, 4, [9, 14]).map((t) => [t.lng, t.lat]));
    expect(at).toEqual([[23.5737, 46.7857], [23.5740, 46.7858]]);
    expect(osmTreePositions(pts, c, { max: 10, radius: 150 })).toHaveLength(3);
  });

  it('the step season wins over the date: only autumn drops leaves, the other seasons draw nothing', () => {
    expect(leavesParts('2026-11-28', {}, 'autumn')).toMatchObject({ falling: true, ground: true, branches: false });
    for (const s of ['winter', 'spring', 'summer'] as const) {
      expect(leavesParts('2026-11-01', {}, s)).toMatchObject({ falling: false, ground: false, branches: false });
    }
    // The look's own season wins over the step's (fx.leaves.season over fx.seasonTrees.season).
    expect(leavesParts('2026-07-10', { season: 'autumn' }, 'summer')).toMatchObject({ falling: true });
    expect(leavesParts('2026-11-01', { season: 'winter' }, 'autumn')).toMatchObject({ falling: false, ground: false });
  });

  it('branches false never draws the bare branches; left out, the clock decides as before', () => {
    expect(leavesParts('2026-11-28', { branches: false })).toMatchObject({ falling: false, ground: true, branches: false });
    expect(leavesParts('2026-11-28', {})).toEqual(seasonParts('2026-11-28'));
    expect(leavesParts('2026-11-01', {})).toEqual(seasonParts('2026-11-01'));
    // The defaults are unchanged for the other days: no source, branches or season set.
    expect(leavesDefaults()).toEqual({ enabled: false, perTree: 5, max: 3000, size: 1 });
  });
});
