// N2: the building numbers say how honest the heights are: measured, estimated from the floors, unknown.
import { describe, expect, it, vi } from 'vitest';
vi.stubGlobal('location', { search: '?f=globfp' });
vi.resetModules();
const { buildingStats, buildingsCredit } = await import('../../../../modules/_shared/buildings');

describe('building height honesty', () => {
  it('splits the buildings in view into measured, from floors and unknown (failed QA counts as unknown)', () => {
    const rows = [{ id: 'a', h: 12, h_src: 'm' }, { id: 'b', h: 9.6, h_src: 'l' }, { id: 'c', h: null, h_src: null }, { id: 'd', h: 140, h_src: 'suspect' }] as never[];
    const s = Object.fromEntries(buildingStats(rows).map((x) => [x.label.en, x.value]));
    expect(s['Height measured']).toBe(25);
    expect(s['Height estimated from floors']).toBe(25);
    expect(s['Height unknown']).toBe(50);
  });
  it('counts the Urban Atlas heights apart; the shares of the four sum to 100', () => {
    const rows = [{ id: 'a', h: 12, h_src: 'm' }, { id: 'b', h: 9.6, h_src: 'l' }, { id: 'c', h: 21, h_src: 'ua' }, { id: 'd', h: null, h_src: null }] as never[];
    const s = Object.fromEntries(buildingStats(rows).map((x) => [x.label.en, x.value]));
    expect(s['Height from Urban Atlas (block value)']).toBe(25);
    expect(s['Height measured'] as number + (s['Height estimated from floors'] as number) + (s['Height from Urban Atlas (block value)'] as number) + (s['Height unknown'] as number)).toBe(100);
  });
  it('counts the 3D-GloBFP heights in their own row, apart from Urban Atlas; the five shares sum to 100', () => {
    const rows = [{ id: 'a', h: 12, h_src: 'm' }, { id: 'b', h: 21, h_src: 'ua' }, { id: 'c', h: 7.4, h_src: 'globfp' }, { id: 'd', h: null, h_src: null }] as never[];
    const s = Object.fromEntries(buildingStats(rows).map((x) => [x.label.en, x.value]));
    expect(s['Height from Urban Atlas (block value)']).toBe(25);
    expect(s['Height from 3D-GloBFP (modeled per building)']).toBe(25);
    expect(s['Height unknown']).toBe(25);
    const keys = ['Height measured', 'Height estimated from floors', 'Height from Urban Atlas (block value)', 'Height from 3D-GloBFP (modeled per building)', 'Height unknown'];
    expect(keys.reduce((a, k) => a + (s[k] as number), 0)).toBe(100);
  });
  it('credits 3D-GloBFP only where the place has its credit', () => {
    expect(buildingsCredit({ sources: { buildings: { credit: 'overture' } }, credits: { 'urban-atlas-bbh': {}, '3d-globfp': {} } })).toEqual(['overture', 'urban-atlas-bbh', '3d-globfp']);
    expect(buildingsCredit({ sources: { buildings: { credit: 'overture' } }, credits: { '3d-globfp': {} } })).toEqual(['overture', '3d-globfp']);
  });
  it('credits the Urban Atlas heights beside the buildings source where the place has the credit', () => {
    expect(buildingsCredit({ sources: { buildings: { credit: 'osm' } }, credits: { 'urban-atlas-bbh': {} } })).toEqual(['osm', 'urban-atlas-bbh']);
    expect(buildingsCredit({ sources: { buildings: { credit: 'overture' } } })).toEqual(['overture']);
  });
  it('says nothing (null) when no building is in view', () => {
    const s = Object.fromEntries(buildingStats([]).map((x) => [x.label.en, x.value]));
    expect(s['Height measured']).toBeNull();
  });
});
