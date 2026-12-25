import { describe, expect, it } from 'vitest';
import { AREA_KM2, BINS, CLASS_COLORS, circleSentence, classCounts, classOf, heightM, HEIGHT_FULL_DENSITY, legendItems, maupRows, maupSentence, populationCaveat, type ParkCell } from './park-access';

const cell = (id: string, res: number, pop: number, walk: number | null, over: Partial<ParkCell> = {}): ParkCell =>
  ({ id, res, pop, walk_pct: walk, line_pct: walk, mean_min: 8, cls: classOf(walk), density_km2: Math.round(pop / (AREA_KM2[res as 7 | 8 | 9] ?? 1)), ...over });
const cells = [cell('a', 9, 100, 100), cell('b', 9, 100, 0), cell('c', 9, 100, 50), cell('d', 9, 0, null), cell('e', 8, 300, 33)];
const stats = { r7_mislabelled_pct: 31.2, r8_mislabelled_pct: 12.4, r9_mislabelled_pct: 3.1, r7_peak_density: 9800, r8_peak_density: 14200, r9_peak_density: 31000, r7_cells: 41, r8_cells: 260, r9_cells: 1500,
  r7_not_served_pct: 9.8, r8_not_served_pct: 17.3, r9_not_served_pct: 22.0, walk_pct: 68.2, line_pct: 83.5, line_only_pct: 16.1, line_m: 750, limit_min: 10, vs_census_pct: 18.6 };

describe('the walk to a park on cells of three sizes', () => {
  it('classes a share with the same cuts as the pipeline and gives nothing to an empty cell', () => {
    expect([0, 24.9, 25, 74.9, 75, 100].map(classOf)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(classOf(null)).toBeNull(); expect(BINS).toEqual([25, 75]);
  });
  it('counts the cells and residents by class at one size, empty cells left out', () => {
    expect(classCounts(cells, 9)).toEqual([{ cls: 0, cells: 1, residents: 100 }, { cls: 1, cells: 1, residents: 100 }, { cls: 2, cells: 1, residents: 100 }]);
    expect(classCounts(cells, 8)[1]).toEqual({ cls: 1, cells: 1, residents: 300 });
  });
  it('the legend names the classes with their cuts and counts, then the height rule, with the colors of the map', () => {
    const l = legendItems(cells, 9, 'en', String);
    expect(l).toHaveLength(4);
    expect(l[0].label).toBe("mostly not served (< 25 % of residents within 10 minutes' walk of a park): 1 cells");
    expect(l.slice(0, 3).map((x) => x.color)).toEqual([...CLASS_COLORS]);
    expect(l[3].label).toContain('0.11 km2'); expect(l[3].label).toContain(`${HEIGHT_FULL_DENSITY} = 600 m`); expect(l[3].label).toContain('the same scale at every size');
    expect(legendItems(cells, 8, 'ro', String)[3].label).toContain('0,74 km2');
    expect(legendItems(null, 9, 'en')[0].label).toBe("mostly not served (< 25 % of residents within 10 minutes' walk of a park)"); // the static key has no counts
  });
  it('the height is the density, linear, clipped, and null without one', () => {
    expect(heightM(0)).toBe(0); expect(heightM(HEIGHT_FULL_DENSITY / 2)).toBe(300); expect(heightM(HEIGHT_FULL_DENSITY * 3)).toBe(600);
    expect(heightM(null)).toBeNull(); expect(heightM(-5)).toBeNull();
  });
  it('reads the three sizes as rows, coarse to fine, from the manifest keys, null where a key is missing', () => {
    const r = maupRows(stats);
    expect(r.map((x) => x.res)).toEqual([7, 8, 9]);
    expect(r[0]).toMatchObject({ cells: 41, mislabelledPct: 31.2, peakDensity: 9800 });
    expect(maupRows({}).every((x) => x.cells === null && x.mislabelledPct === null)).toBe(true);
  });
  it('writes the MAUP sentence from the rows and says nothing when a figure is missing', () => {
    expect(maupSentence(maupRows(stats), 'en', String)).toBe('The same people, the same parks: on cells of 5.2 km2, 31.2% of residents are described wrongly by their cell; on cells of 0.11 km2, 3.1%. Peak density: 9800 against 31000 per km2.');
    expect(maupSentence(maupRows({ r7_mislabelled_pct: 1 }), 'en')).toBeNull();
  });
  it('says what the circle gets wrong against the walk, from the manifest', () => {
    expect(circleSentence(stats, 'en')).toBe('The 750 m circle says 83.5% served; walking the streets, 68.2%. 16.1% of residents are inside the circle but more than 10 minutes away on foot.');
    expect(circleSentence({ walk_pct: 1 }, 'en')).toBeNull();
  });
  it('always says the people are a model that underestimates Floresti, with the census witness when there is one', () => {
    expect(populationCaveat(stats, 'en')).toContain('underestimates fast-growing places such as Floresti');
    expect(populationCaveat(stats, 'en')).toContain('puts 18.6% more residents than the 2021 census');
    expect(populationCaveat({}, 'ro')).toContain('subestimează'); expect(populationCaveat({ vs_census_pct: -4 }, 'en')).toContain('4% fewer');
  });
});
