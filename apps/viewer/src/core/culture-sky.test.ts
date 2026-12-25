// The size rule, the yellows and the lineup lines, pure.
import { describe, expect, it } from 'vitest';
import { cultureFeatures, festivalColor, lineup, starScale, YELLOW, type CultureData, type CultureFestival } from './culture-sky';

const fest = (id: string, name: string, size: number | null, start: string, end: string, inCity = true): CultureFestival => ({ id, name, kind: 'x', size, start, end, inCity, lng: 23.59, lat: 46.77 });

describe('The size of a festival star', () => {
  it('is standard without a published size, never 0, monotone and capped at 500,000', () => {
    expect(starScale(null)).toBe(1);
    expect(starScale(0)).toBe(1);
    expect(starScale(20000)).toBeGreaterThan(1);
    expect(starScale(130000)).toBeGreaterThan(starScale(20000));
    expect(starScale(500000)).toBeGreaterThan(starScale(262000));
    expect(starScale(2_000_000)).toBe(starScale(500000));
    expect(starScale(500000)).toBeCloseTo(1 + 0.7 * Math.log10(50), 6);
  });
  it('takes the yellows: standard, then 20,000 .. 500,000 on the log scale', () => {
    expect(festivalColor(null)).toBe(YELLOW.standard);
    expect(festivalColor(20000)).toBe(YELLOW.low);
    expect(festivalColor(500000)).toBe(YELLOW.high);
  });
});

describe('The lineup lines (spec sect. 10)', () => {
  it('writes the four lines as written, in English and Romanian', () => {
    const tiff = fest('tiff', 'Transilvania International Film Festival (TIFF.25)', 130000, '2026-06-12', '2026-06-21');
    const untold = fest('untold', 'UNTOLD', 500000, '2026-08-06', '2026-08-09');
    const ec = fest('electric_castle', 'Electric Castle', 262000, '2026-07-16', '2026-07-19', false);
    const market = fest('targ_craciun', 'Christmas Market', null, '2026-11-20', '2027-01-01');
    expect(lineup(tiff, 'en')).toBe('TIFF · JUNE 12-21 · 130,000');
    expect(lineup(untold, 'en')).toBe('UNTOLD · AUG 6-9 · 500,000');
    expect(lineup(ec, 'en')).toBe('ELECTRIC CASTLE · JULY 16-19 · BONȚIDA');
    expect(lineup(market, 'en')).toBe('CHRISTMAS MARKET · TONIGHT · 8 P.M.');
    expect(lineup(tiff, 'ro')).toBe('TIFF · 12-21 IUNIE · 130 000');
    expect(lineup(untold, 'ro')).toBe('UNTOLD · 6-9 AUGUST · 500 000');
    expect(lineup(ec, 'ro')).toBe('ELECTRIC CASTLE · 16-19 IULIE · BONȚIDA');
    expect(lineup(market, 'ro')).toBe('TÂRGUL DE CRĂCIUN · ÎN SEARA ASTA · 20:00');
  });
});

describe('The stars of a step', () => {
  const data: CultureData = {
    places: [{ lng: 23.5898, lat: 46.7698, role: 'core', name: 'A', cls: 'muzeu' }, { lng: 23.62, lat: 46.78, role: 'core', name: 'B', cls: 'cinema' }, { lng: 23.6, lat: 46.77, role: 'dust', name: null, cls: 'monument' }],
    festivals: [fest('tiff', 'TIFF', 130000, '2026-06-12', '2026-06-21'), fest('targ_craciun', 'Christmas Market', null, '2026-11-20', '2027-01-01')],
    lines: [], world: [], traj: [], sparks: [],
  };
  it('lights the places from Piața Unirii outward, the nearest first', () => {
    const f = cultureFeatures({ places: 'light', seconds: 6 }, data, 'en').filter((x) => x.properties.kind === 'cstar');
    expect(f[0].properties.on).toBeLessThan(f[1].properties.on as number);
  });
  it('dims every festival but the kept one, and names only those asked', () => {
    const f = cultureFeatures({ festivals: 'dim', keep: ['targ_craciun'], labels: ['targ_craciun'] }, data, 'en');
    const a = Object.fromEntries(f.filter((x) => x.properties.kind === 'cfest').map((x) => [x.properties.id, x.properties.a]));
    expect(a).toEqual({ tiff: 0.15, targ_craciun: 1 });
    expect(f.filter((x) => x.properties.kind === 'cfestlab').map((x) => x.properties.label)).toEqual(['CHRISTMAS MARKET · TONIGHT · 8 P.M.']);
  });
});
