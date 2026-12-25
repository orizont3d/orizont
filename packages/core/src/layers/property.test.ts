import { describe, expect, it } from 'vitest';
import { propertyProblems, toMapLibre, valueAtZoom } from './property';

describe('Fixed / by zoom / by data, compiled for MapLibre', () => {
  it('fixed is the value', () => { expect(toMapLibre({ mode: 'fixed', value: '#ff0000' })).toBe('#ff0000'); });
  it('zoom: numbers interpolate, colors step', () => {
    expect(toMapLibre({ mode: 'zoom', stops: [[16, 4], [10, 1]] })).toEqual(['interpolate', ['linear'], ['zoom'], 10, 1, 16, 4]);
    expect(toMapLibre({ mode: 'zoom', stops: [[10, '#000000'], [14, '#ffffff']] })).toEqual(['step', ['zoom'], '#000000', 14, '#ffffff']);
    expect(valueAtZoom({ mode: 'zoom', stops: [[10, 1], [20, 3]] }, 15)).toBe(2);
  });
  it('data, categories: a match on the text value with a fallback', () => {
    expect(toMapLibre({ mode: 'data', field: 'kind', scale: { kind: 'categories', map: { park: '#00aa00' }, other: '#999999' } })).toEqual(['match', ['to-string', ['get', 'kind']], 'park', '#00aa00', '#999999']);
  });
  it('data, classes: a step on the inner edges, missing values get the no-data color', () => {
    const e = toMapLibre({ mode: 'data', field: 'ha', scale: { kind: 'classes', method: 'manual', classes: 3, breaks: [0, 1, 5, 20], range: ['#a', '#b', '#c'], noData: '#bdbdbd' } });
    expect(e).toEqual(['case', ['==', ['typeof', ['get', 'ha']], 'number'], ['step', ['to-number', ['get', 'ha']], '#a', 1, '#b', 5, '#c'], '#bdbdbd']);
  });
  it('data, linear: interpolate between the two ends', () => {
    expect(toMapLibre({ mode: 'data', field: 'n', scale: { kind: 'linear', domain: [0, 100], range: [2, 12] } })).toEqual(['interpolate', ['linear'], ['to-number', ['get', 'n'], 0], 0, 2, 100, 12]);
  });
  it('says what is wrong, with the path', () => {
    expect(propertyProblems({ mode: 'fixed', value: 'red' }, 'style.color', 'color')).toEqual(['style.color.value: a #rrggbb color']);
    expect(propertyProblems({ mode: 'data', field: 'x', scale: { kind: 'classes', method: 'quantile', classes: 2, breaks: [0, 5, 3], range: [], noData: 1 } }, 'w', 'number')[0]).toMatch(/breaks/);
    expect(propertyProblems({ mode: 'fixed', value: 3 }, 'w', 'number')).toEqual([]);
  });
});

describe('The standard deviation classes (stddev) are a method of the contract', () => {
  it('accepts stddev', () => { expect(propertyProblems({ mode: 'data', field: 'x', scale: { kind: 'classes', method: 'stddev', classes: 4, breaks: [0, 1, 2, 3, 4], range: [1, 2, 3, 4], noData: 0 } }, 'w', 'number')).toEqual([]); });
});
