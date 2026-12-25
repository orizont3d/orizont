import { describe, expect, it } from 'vitest';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';

const m = {
  power: { source: '', license: '', extracted: '', count: 3, stats: { city_pv_total: '1706.54 MWh', city_pv_co2: '452.23 tone', share: 12.5 } },
  wind: { source: '', license: '', extracted: '', count: 1, stats: { dominant: 'SW' } },
  air: { source: '', license: '', extracted: '', count: 38, stats: { snapshot: '2026-10-13T14:07', code: 'A12-b' } },
} as unknown as Manifest;

describe('texts that follow the data', () => {
  it('fills numbers and text stats, the number formatted and the unit in the reader language', () => {
    expect(fillNumbers('{power.city_pv_total}, {power.city_pv_co2}', m, 'en')).toBe('1,706.5 MWh, 452.2 tonnes');
    expect(fillNumbers('{power.city_pv_co2}', m, 'ro')).toBe('452,2 tone');
    expect(fillNumbers('{power.city_pv_total}', m, 'ro')).toBe('1.706,5 MWh');
    expect(fillNumbers('{power.share} / {power.count}', m, 'en')).toBe('12.5 / 3');
  });
  it('reads layers whose names have a hyphen', () => {
    const h = { 'noise-reports': { source: '', license: '', extracted: '', count: 2, stats: { reports: 176628 } } } as unknown as Manifest;
    expect(fillNumbers('{noise-reports.reports} reports', h, 'en')).toBe('176,628 reports');
    const pa = { 'noise-pa': { source: '', license: '', extracted: '', count: 2, stats: { people_ln_over_60: 32700 } } } as unknown as Manifest;
    expect(fillNumbers('{noise-pa.people_ln_over_60}', pa, 'ro')).toBe('32\u202f700') // RO thousands with a narrow no-break space;
  });
  it('writes a compass point as a word', () => {
    expect(fillNumbers('from the {wind.dominant}', m, 'en')).toBe('from the south-west');
    expect(fillNumbers('din {wind.dominant}', m, 'ro')).toBe('din sud-vest');
  });
  it('writes the Romanian compass letters of the wind snapshot as words too', () => {
    const r = { wind: { source: '', license: '', extracted: '', count: 1, stats: { a: 'NV', b: 'V', c: 'SV' } } } as unknown as Manifest;
    expect(fillNumbers('{wind.a} {wind.b} {wind.c}', r, 'en')).toBe('north-west west south-west');
  });
  it('writes a snapshot date as the day, and leaves other text alone', () => {
    expect(fillNumbers('{air.snapshot}', m, 'en')).toBe('13 October 2026');
    expect(fillNumbers('{air.snapshot}', m, 'ro')).toBe('13 octombrie 2026');
    expect(fillNumbers('{air.code}', m, 'en')).toBe('A12-b');
  });
  it('never shows the braces for a value the place lacks', () => {
    expect(fillNumbers('{power.missing} and {nolayer.count}', m, 'en')).toBe('- and -');
  });
});

describe('texts while the manifest is missing', () => {
  it('shows the placeholder dash, never the raw braces', () => {
    expect(fillNumbers('{power.count} lines', null, 'en')).toBe('- lines');
  });
  it('callers that ask for null keep the placeholder to decide for themselves', () => {
    expect(fillNumbers('{power.count} lines', null, 'en', null)).toBe('{power.count} lines');
  });
});
