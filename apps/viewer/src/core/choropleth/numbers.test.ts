import { describe, expect, it } from 'vitest';
import { hintConvention, parseColumn, parseNumber } from './numbers';

describe('parseNumber with a stated convention', () => {
  it('dot: reads 1,234.5 as 1234.5 and 1.234 as 1.234', () => {
    expect(parseNumber('1,234.5', 'dot').value).toBe(1234.5);
    expect(parseNumber('1.234', 'dot').value).toBe(1.234);
    expect(parseNumber('1 234 567', 'dot').value).toBe(1234567);
    expect(parseNumber('-12.5', 'dot').value).toBe(-12.5);
  });
  it('comma: reads 1.234,5 as 1234.5 and 1.234 as 1234', () => {
    expect(parseNumber('1.234,5', 'comma').value).toBe(1234.5);
    expect(parseNumber('1.234', 'comma').value).toBe(1234);
    expect(parseNumber('12,5', 'comma').value).toBe(12.5);
    expect(parseNumber('−3,5', 'comma').value).toBe(-3.5);
  });
  it('the same text gives different numbers under the two conventions (that is why it is never guessed)', () => {
    expect(parseNumber('1,234', 'dot').value).toBe(1234);
    expect(parseNumber('1,234', 'comma').value).toBe(1.234);
  });
  it('rejects text that does not fit the stated convention', () => {
    expect(parseNumber('1,5', 'dot').status).toBe('not-a-number');
    expect(parseNumber('1.5', 'comma').status).toBe('not-a-number');
    expect(parseNumber('12 km', 'dot').status).toBe('not-a-number');
    expect(parseNumber('1,23,456', 'dot').status).toBe('not-a-number');
  });
});

describe('parseNumber without a stated convention', () => {
  it('reads plain integers only', () => {
    expect(parseNumber('1234', null)).toEqual({ value: 1234, status: 'value' });
    expect(parseNumber('-7', null).value).toBe(-7);
  });
  it('does not guess: any separator is ambiguous, not parsed', () => {
    for (const t of ['1.234', '1,234', '1,5', '12.5', '1 234']) expect(parseNumber(t, null)).toEqual({ value: null, status: 'ambiguous' });
  });
  it('words are not numbers', () => { expect(parseNumber('many', null).status).toBe('not-a-number'); });
});

describe('no data stays null', () => {
  it('empty cells and the usual markers are null, never zero', () => {
    for (const t of ['', '  ', '-', 'NA', 'n/a', 'NULL', '..', undefined, null]) expect(parseNumber(t as string, 'dot')).toEqual({ value: null, status: 'empty' });
  });
  it('a real zero is a value', () => { expect(parseNumber('0', 'dot')).toEqual({ value: 0, status: 'value' }); });
});

describe('parseColumn', () => {
  it('counts statuses, keeps samples and says when a choice is needed', () => {
    const p = parseColumn(['1.5', '', 'abc', '2,5'], null);
    expect(p.counts).toEqual({ value: 0, empty: 1, 'not-a-number': 1, ambiguous: 2 });
    expect(p.needsConvention).toBe(true);
    expect(p.samples.ambiguous).toEqual(['1.5', '2,5']);
    const q = parseColumn(['1.5', '', 'abc', '2.5'], 'dot');
    expect(q.cells.map((c) => c.value)).toEqual([1.5, null, null, 2.5]);
    expect(q.needsConvention).toBe(false);
  });
  it('hints a convention only when the texts rule the other out', () => {
    expect(hintConvention(['1.234,5', '2,5'])).toBe('comma');
    expect(hintConvention(['1,234.5', '2.5'])).toBe('dot');
    expect(hintConvention(['1.234', '1,234'])).toBe('unclear');
    expect(hintConvention(['1.234'])).toBe('unclear');
  });
});
