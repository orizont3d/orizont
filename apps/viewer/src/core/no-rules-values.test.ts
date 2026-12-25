// The "invented values" list. Every value the mode made up (a height, a count), per kind, with its rule; its numbers
// are the records' numbers; and it is a different list from the plausibility flags, which are about real values.
import { describe, expect, it } from 'vitest';
import { INVENTED_KINDS, RULE_METHOD, inventedList, inventedTotal, inventedValues, noRulesFill, provenanceJson, type NrBuilding, type NrInput } from './no-rules';
import { fromMeters } from './scene-trees';
import type { Box } from '../three/diorama-grid';

const O: [number, number] = [23.5872, 46.779];
const at = (x: number, y: number) => fromMeters(x, y, O);
const square = (x: number, y: number, s: number): [number, number][] => [at(x, y), at(x + s, y), at(x + s, y + s), at(x, y + s), at(x, y)];
const BOX: Box = [at(-250, -250)[0], at(-250, -250)[1], at(250, 250)[0], at(250, 250)[1]];
function fixture(): NrInput {
  const buildings: NrBuilding[] = [];
  for (let i = 0; i < 12; i++) buildings.push({ id: `w${i}`, rings: [square(-40, -200 + i * 30, 15)], h: i % 3 === 0 ? null : 7, kind: 'house' });
  for (let i = 0; i < 6; i++) buildings.push({ id: `e${i}`, rings: [square(25, -150 + i * 40, 20)], h: i % 2 ? null : 16, kind: 'apartments' });
  buildings.push({ id: 'lonely', rings: [square(200, -230, 10)], h: null, kind: 'school' }, { id: 'lv', rings: [square(150, 150, 10)], h: null, kind: 'house', levels: 4 });
  buildings.push({ id: 'tower', rings: [square(-40, 170, 15)], h: 212 * 3.2, kind: 'house' });   // a real value over the cap
  return { box: BOX, buildings, greens: [[square(-200, 100, 80)]], trees: [], parkings: [{ at: at(-150, -150), m2: 1200, name: 'P' }], streets: [{ id: 'horea', cls: 'primary', coords: [at(0, -260), at(0, 260)], lanes: 4 }, { id: 'side', cls: 'residential', coords: [at(-250, 0), at(-10, 0)] }] };
}
const fill = noRulesFill(fixture(), 0);
const records = [...fill.heights, ...fill.trees, ...fill.cars, ...fill.poles];

describe('no-rules: the invented values list', () => {
  const v = inventedValues(fill);
  it('every invented height is in it, once, with its building, its metres and its rule', () => {
    expect(v.heights.length).toBe(fill.heights.length);
    expect(v.heights.length).toBeGreaterThan(5);
    expect(new Set(v.heights.map((h) => h.id)).size).toBe(v.heights.length);
    for (const h of v.heights) { const r = fill.heights.find((x) => x.id === h.id)!; expect(h).toEqual({ id: r.id, h: r.h, rule: r.rule, guide: r.guide }); }
  });
  it('the counts match the records: per kind and per rule', () => {
    for (const kind of INVENTED_KINDS) {
      const mine = v.rows.filter((r) => r.kind === kind), placed = records.filter((o) => o.kind === kind).length;
      const said = kind === 'building-height' ? mine.reduce((s, r) => s + r.n, 0) : mine.reduce((s, r) => s + r.min, 0);
      expect(said, kind).toBe(placed);
    }
    for (const r of v.rows) {
      const placed = records.filter((o) => o.rule === r.rule).length;
      expect(r.value === 'height' ? r.n : r.min, r.rule).toBe(placed);
      expect(r.method).toBe(RULE_METHOD[r.rule]);
    }
    // each rule that placed something has exactly one row
    expect(v.rows.map((r) => r.rule).sort()).toEqual([...new Set(records.map((o) => o.rule))].sort());
  });
  it('the counts match the "what was invented" list and the total', () => {
    const list = inventedList(fill);
    for (const l of list) { const r = v.rows.find((x) => x.rule === l.rule)!; expect(r.value === 'height' ? r.n : r.min).toBe(l.count); }
    expect(v.rows.reduce((s, r) => s + (r.value === 'height' ? r.n : r.min), 0)).toBe(inventedTotal(list));
    // the number of invented VALUES: one per height, one per count
    expect(v.total).toBe(fill.heights.length + v.rows.filter((r) => r.value === 'count').length);
  });
  it('a height row says the range of its heights; a count row says its count', () => {
    for (const r of v.rows) {
      if (r.value === 'height') {
        const hs = fill.heights.filter((h) => h.rule === r.rule).map((h) => h.h);
        expect(r.unit).toBe('m'); expect(r.min).toBe(Math.min(...hs)); expect(r.max).toBe(Math.max(...hs));
        expect(r.median).toBeGreaterThanOrEqual(r.min); expect(r.median).toBeLessThanOrEqual(r.max);
      } else { expect(r.unit).toBe('objects'); expect(r.n).toBe(1); expect(r.min).toBe(r.max); }
    }
  });
  it('is apart from the plausibility flags: a real value over the cap is flagged and is NOT an invented value', () => {
    expect(fill.flags.map((f) => f.id)).toEqual(['tower']);
    expect(v.heights.some((h) => h.id === 'tower')).toBe(false);
    expect(JSON.stringify(v)).not.toContain('tower');
    // and no invented value is among the flags
    for (const f of fill.flags) expect(fill.heights.some((h) => h.id === f.id)).toBe(false);
  });
  it('a kind switched off leaves the list, as it leaves the map', () => {
    const off = inventedValues(fill, { 'building-height': false, car: false });
    expect(off.heights).toEqual([]);
    expect(off.rows.some((r) => r.kind === 'building-height' || r.kind === 'car')).toBe(false);
    expect(off.rows.filter((r) => r.kind === 'tree')).toEqual(v.rows.filter((r) => r.kind === 'tree'));
  });
  it('goes into the provenance.json, beside the list of what was invented', () => {
    const p = JSON.parse(provenanceJson({ output: 'a.png', kind: 'image', rows: inventedList(fill), box: BOX, at: 'x', sources: [], extra: { values: v.rows, inventedHeights: v.heights } }));
    expect(p.values).toEqual(v.rows);
    expect(p.inventedHeights.length).toBe(fill.heights.length);
    expect(p.total).toBe(inventedTotal(inventedList(fill)));
  });
});
