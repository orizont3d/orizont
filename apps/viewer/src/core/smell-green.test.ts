import { describe, expect, it } from 'vitest';
import { circleRadius, districtLine, favour, gapLabel, HOW_LABEL, isGap, rankDistricts, UNIFORM_PCT, windLine, type DistrictHypothesis } from './smell-green';

const d = (over: Partial<DistrictHypothesis> = {}): DistrictHypothesis => ({ name: 'Zorilor', wood: 'Hoia', dist_m: 1840, bearing_deg: 270, from_to: 'W', downwind_pct: 31.5, ratio: 2.52, ...over });

describe('the woods as a hypothesis of smell', () => {
  it('says in every label that the smell is assumed and that a gap is not the absence of smell', () => {
    expect(HOW_LABEL.hypothesis.en).toContain('assumed');
    expect(HOW_LABEL['nothing recorded'].en).toContain('not the same as no smell');
    expect(gapLabel(500, 'en')).toContain('Absence in the data is not absence of smell');
    expect(gapLabel(null, 'ro')).toContain('Lipsa din date');
  });
  it('writes the neighbourhood line with the wood, the distance, the side and the even-wind baseline', () => {
    expect(districtLine(d(), 'en')).toBe('Zorilor: the nearest wood (Hoia) is 1.8 km to the west; the wind blows from it 31.5% of the daytime hours (an even wind: 12.5%). A hypothesis, not a measurement.');
    expect(districtLine(d(), 'ro')).toContain('1,8 km spre vest');
  });
  it('says nothing for a neighbourhood with no wood in range: null, never zero', () => {
    expect(districtLine(d({ wood: null, dist_m: null, from_to: null, downwind_pct: null, ratio: null }), 'en')).toBeNull();
    expect(districtLine(d({ from_to: null }), 'en')).toBeNull();
  });
  it('reads the share against the even wind: favoured above a third more, shielded below a third less', () => {
    expect(UNIFORM_PCT).toBe(12.5);
    expect([3, 1, 0.5, null].map((r) => favour(r))).toEqual(['favoured', 'neutral', 'shielded', null]);
    expect(favour(4 / 3)).toBe('favoured'); expect(favour(2 / 3)).toBe('shielded');
  });
  it('sizes the circle by area: four times the share is twice the radius, and the floor is not added', () => {
    expect(circleRadius(25)! / circleRadius(6.25)!).toBeCloseTo(2, 9);
    expect(circleRadius(0)).toBe(2); expect(circleRadius(null)).toBeNull(); expect(circleRadius(-1)).toBeNull();
  });
  it('finds the gaps: a point with no source within the radius', () => {
    const src: [number, number][] = [[0, 0], [1000, 0]];
    expect(isGap(300, 0, src, 500)).toBe(false); expect(isGap(500, 900, src, 500)).toBe(true); expect(isGap(0, 0, [], 500)).toBe(true);
  });
  it('writes the season wind in one line from the manifest figures, null when one is missing', () => {
    const s = { dominant: 'NW', dominant_pct: 24.2, wind_hours: 1311, wind_period: '2025-04-01 to 2025-06-30' };
    expect(windLine(s, 'en')).toBe('The real wind (ERA5 reanalysis, 2025-04-01 to 2025-06-30): from the north-west 24.2% of 1311 windy daytime hours.');
    expect(windLine({ ...s, dominant_pct: undefined }, 'en')).toBeNull(); expect(windLine(null, 'ro')).toBeNull();
  });
  it('ranks by the wind share and leaves out those without a wood', () => {
    const r = rankDistricts([d({ name: 'A', downwind_pct: 10 }), d({ name: 'B', downwind_pct: null }), d({ name: 'C', downwind_pct: 40 })]);
    expect(r.map((x) => x.name)).toEqual(['C', 'A']);
  });
});

import { exposedSentence, wasteLine, WASTE_BANNED, type WasteHypothesis } from './smell-green';
describe('the second smell, the waste deposit', () => {
  const w = (o: Partial<WasteHypothesis> = {}): WasteHypothesis => ({ name: 'Marasti', waste: 'Landfill', waste_dist_m: 4100, waste_from_to: 'E', waste_downwind_pct: 31, waste_ratio: 2.5, residents: 17000, ...o });
  it('writes the line with the deposit, never a settlement, and says the wind is measured and the smell assumed', () => {
    expect(wasteLine(w(), 'en')).toBe('Marasti: the deposit is 4.1 km to the east; the wind blows from it 31% of the daytime hours (an even wind: 12.5%). The wind is measured (reanalysis), the smell is assumed.');
    expect(wasteLine(w({ waste: null }), 'en')).toBeNull();
    for (const l of ['en', 'ro'] as const) expect(wasteLine(w(), l)).not.toMatch(WASTE_BANNED);
  });
  it('the climax counts the residents of the favoured neighborhoods as an estimate and says how many had no figure', () => {
    expect(exposedSentence({ waste_favoured_n: 3, waste_favoured_residents: 41200, waste_favoured_without_figure: 0 }, 'en', String)).toBe('The most exposed: about 41200 residents (estimated) in the 3 neighborhoods where the wind most often blows from the deposit.');
    expect(exposedSentence({ waste_favoured_n: 3, waste_favoured_residents: 100, waste_favoured_without_figure: 1 }, 'en', String)).toContain('(1 without a residents figure)');
    expect(exposedSentence({ waste_favoured_n: 0, waste_favoured_residents: null }, 'en')).toBeNull();
  });
  it('the banned words catch what would stigmatize and let the neutral ones through', () => {
    for (const bad of ['the ghetto', 'a slum', 'the settlement smells', 'asezarea', 'stench']) expect(bad).toMatch(WASTE_BANNED);
    for (const ok of ['The deposit', 'the most exposed', 'residents (estimated)', 'a landfill']) expect(ok).not.toMatch(WASTE_BANNED);
  });
});
