// Every language its own convention, Romanian grouping its thousands always, from four digits
// (a browser's own Intl rule may leave 5693); English with the comma.
import { describe, expect, it } from 'vitest';
import { fillNumbers, fmtNum } from '@orizont3d/data/manifest';

describe('the thousands in each language', () => {
  // Romanian thousands with a narrow no-break space.
  it('RO 5 693 and 2 003, EN 5,693; decimals the language\'s own', () => {
    expect(fmtNum(5693, 'ro')).toBe('5\u202f693'); expect(fmtNum(2003, 'ro')).toBe('2\u202f003'); expect(fmtNum(17239, 'ro')).toBe('17\u202f239');
    expect(fmtNum(5693, 'en')).toBe('5,693'); expect(fmtNum(13.6, 'ro')).toBe('13,6'); expect(fmtNum(13.6, 'en')).toBe('13.6');
    const m = { ring: { stats: { n: 98000 } } } as never;
    expect(fillNumbers('{ring.n}', m, 'ro')).toBe('98\u202f000'); expect(fillNumbers('{ring.n}', m, 'en')).toBe('98,000');
  });
});

// `{vrancea.since}` is the text "1976" in the manifest, a year, never "1,976"
describe('a year kept as text', () => {
  it('is written as it is, in both languages; a date or a count is not a year', () => {
    const m = { vrancea: { stats: { since: '1976', first_year: 2009, growth_since_2011: 29922, until: '2019-09-20' } } } as never;
    expect(fillNumbers('{vrancea.since}', m, 'en')).toBe('1976'); expect(fillNumbers('{vrancea.since}', m, 'ro')).toBe('1976');
    expect(fillNumbers('{vrancea.first_year}', m, 'en')).toBe('2009');
    expect(fillNumbers('{vrancea.growth_since_2011}', m, 'en')).toBe('29,922');
  });
});
