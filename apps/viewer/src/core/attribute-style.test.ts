import { describe, expect, it } from 'vitest';
import { attributeExpression, attributeValue, ruleProblems, type AttributeRule } from './attribute-style';

const species: AttributeRule = { attr: 'species', kind: 'categories', values: { oak: '#2e7d32', linden: '#9ccc65' }, noData: '#9e9e9e', other: '#607d8b' };
const heights: AttributeRule = { attr: 'height', kind: 'steps', stops: [[0, '#eee'], [10, '#aaa'], [30, '#444']], noData: '#f0f' };

describe('declarative style by attribute', () => {
  it('categories: known, other and missing values each get their own look', () => {
    expect([attributeValue(species, 'oak'), attributeValue(species, 'birch'), attributeValue(species, null), attributeValue(species, '')]).toEqual(['#2e7d32', '#607d8b', '#9e9e9e', '#9e9e9e']);
  });
  it('steps: the class by the lower bound, below the first stop falls in the first, no data apart', () => {
    expect([attributeValue(heights, 5), attributeValue(heights, 10), attributeValue(heights, 99), attributeValue(heights, 'x'), attributeValue(heights, undefined)]).toEqual(['#eee', '#aaa', '#444', '#f0f', '#f0f']);
  });
  it('builds a case that sends a missing attribute to the no-data look first', () => {
    const e = attributeExpression(species) as unknown[];
    expect(e[0]).toBe('case');
    expect(e[1]).toEqual(['!', ['has', 'species']]);
    expect(e[2]).toBe('#9e9e9e');
    expect(JSON.stringify(e[3])).toContain('"oak","#2e7d32"');
    const s = attributeExpression(heights) as unknown[];
    expect(JSON.stringify(s[3])).toBe('["step",["to-number",["get","height"],-1e+308],"#eee",10,"#aaa",30,"#444"]');
  });
  it('rejects broken rules loudly', () => {
    expect(ruleProblems({ ...heights, stops: [[10, 'a'], [5, 'b']] })).toEqual(['stop 1 not ascending']);
    expect(() => attributeExpression({ ...species, values: {} })).toThrow(/no categories/);
  });
});
