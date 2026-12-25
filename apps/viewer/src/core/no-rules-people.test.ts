// The invented people follow the hour and the mapped places (the place's POI source, OSM, tier A), which are read
// and never changed. Without an hour and without places the people are exactly those of the v1 rules.
import { describe, expect, it } from 'vitest';
import { FILL_KINDS_ALL, PEOPLE_RULE, RULE_METHOD, chunksOf, fillChunk, inventedList, mergeChunks, noRulesFill, peopleSteered, prepareFill, type NrInput, type NrPoi } from './no-rules';
import { fromMeters, toMeters } from './scene-trees';
import type { Box } from '../three/diorama-grid';

const O: [number, number] = [23.5872, 46.779];
const at = (x: number, y: number) => fromMeters(x, y, O);
const sq = (x: number, y: number, s: number): [number, number][] => [at(x, y), at(x + s, y), at(x + s, y + s), at(x, y + s), at(x, y)];
const BOX: Box = [at(-500, -500)[0], at(-500, -500)[1], at(500, 500)[0], at(500, 500)[1]];
// one long street, a pedestrian street and a park; no buildings in the way
const base = (): NrInput => ({ box: BOX, buildings: [], greens: [[sq(-450, 200, 250)]], trees: [], parkings: [], streets: [{ id: 'main', cls: 'primary', coords: [at(-480, 0), at(480, 0)] }, { id: 'walk', cls: 'pedestrian', coords: [at(-480, -200), at(480, -200)] }] });
const OPEN = '1'.repeat(336), SHUT = '0'.repeat(336);
// eight places at the east end of the main street
const east = (oh?: string): NrPoi[] => Array.from({ length: 8 }, (_, i) => ({ at: at(380 + i * 5, 10) as [number, number], n: 1, group: 'food', oh }));
const people = (inp: NrInput) => noRulesFill(inp, 0, FILL_KINDS_ALL).people;
const xOf = (p: { lng: number; lat: number }) => toMeters([p.lng, p.lat], O)[0], yOf = (p: { lng: number; lat: number }) => toMeters([p.lng, p.lat], O)[1];
const onMain = (p: { lng: number; lat: number }) => Math.abs(yOf(p)) < 20;

describe('No rules: people by the hour and the mapped places', () => {
  it('without an hour and without places: the v1 people, the same records as before', () => {
    expect(peopleSteered(base())).toBe(false);
    const p = people(base());
    expect(p.length).toBeGreaterThan(40);
    expect(new Set(p.map((x) => x.rule))).toEqual(new Set(['street-people/v1', 'path-people/v1', 'park-people/v1']));
    expect(people({ ...base(), pois: [] })).toEqual(p);   // an empty list of places steers nothing
  });
  it('the hour: the busiest hours keep the v1 walkers, the night a small part of them, each a subset of the fuller hour', () => {
    const v1 = people(base()), key = (x: { lng: number; lat: number }) => `${x.lng},${x.lat}`;
    const at = (hour: number) => people({ ...base(), hour });
    expect(at(17).map(key)).toEqual(v1.map(key));   // share 1 at 17 h: the same walkers, under the v2 rule
    expect(new Set(at(17).map((x) => x.rule))).toEqual(new Set(['street-people/v2', 'path-people/v2', 'park-people/v2']));
    expect(at(17)[0].guide).toMatch(/; hour 17$/);
    const n = [3, 7, 12, 22].map((h) => at(h).length);
    expect(n[0]).toBeLessThan(n[1]); expect(n[1]).toBeLessThan(n[2]); expect(n[3]).toBeLessThan(n[1]);
    expect(n[0]).toBeLessThan(v1.length * 0.15); expect(n[2]).toBe(v1.length);
    const noon = new Set(at(12).map(key));
    for (const x of at(3)) expect(noon.has(key(x))).toBe(true);
    for (let h = 0; h < 24; h++) { expect(PEOPLE_RULE.hours[h]).toBeGreaterThan(0); expect(PEOPLE_RULE.hours[h]).toBeLessThanOrEqual(1); }
    expect(PEOPLE_RULE.hours.length).toBe(24);
    expect(people({ ...base(), hour: 99 })).toEqual(at(23)); expect(people({ ...base(), hour: -4 })).toEqual(at(0));
  });
  it('the places: more walkers within reach of them, fewer far from any, and nowhere a walker the v1 lattice has not', () => {
    const none = people({ ...base(), hour: 12 }), some = people({ ...base(), hour: 12, pois: east() });
    const near = (l: typeof none) => l.filter((p) => onMain(p) && xOf(p) > 330 && xOf(p) < 470).length, far = (l: typeof none) => l.filter((p) => onMain(p) && xOf(p) < 250).length;
    expect(near(some)).toBeGreaterThan(near(none));
    expect(far(some)).toBeLessThan(far(none) * 0.7);
    expect(far(some)).toBeGreaterThan(0);
    expect(some[0].guide).toMatch(/; places \(OSM\) within 60 m; hour 12$/);
    // a cluster of eight counts as eight places
    expect(people({ ...base(), hour: 12, pois: [{ at: at(400, 10) as [number, number], n: 8 }] }).filter((p) => onMain(p) && xOf(p) > 345 && xOf(p) < 455).length).toBeGreaterThan(near(none));
  });
  it('the opening hours: open places draw more walkers than closed ones; no hours counts in between; the day is read', () => {
    const near = (pois: NrPoi[], hour = 12, day?: number) => people({ ...base(), hour, day, pois }).filter((p) => onMain(p) && xOf(p) > 330 && xOf(p) < 470).length;
    const open = near(east(OPEN)), shut = near(east(SHUT)), unknown = near(east());
    expect(open).toBeGreaterThan(shut); expect(unknown).toBeGreaterThanOrEqual(shut); expect(open).toBeGreaterThanOrEqual(unknown);
    // open on Sunday only: closed on PEOPLE_RULE's day, open on a Sunday
    const sunday = '0'.repeat(6 * 48) + '1'.repeat(48);
    expect(near(east(sunday), 12, 6)).toBe(open); expect(near(east(sunday), 12)).toBe(shut);
    expect(near(east('11'))).toBe(unknown);   // a week that is not 336 half hours is not read as hours
  });
  it('made in chunks as in one piece; the list counts what was placed, under the v2 rules with their method', () => {
    const inp: NrInput = { ...base(), hour: 9, pois: east(OPEN) };
    const whole = noRulesFill(inp, 0, FILL_KINDS_ALL), ctx = prepareFill(inp, 0, FILL_KINDS_ALL);
    const parts = chunksOf(BOX).map((c) => fillChunk(ctx, c));
    expect(mergeChunks(BOX, 0, parts, { kinds: FILL_KINDS_ALL })).toEqual(whole);
    expect(JSON.parse(JSON.stringify(inp))).toEqual(inp);   // the input passes to a worker as it is
    const rows = inventedList(whole).filter((r) => r.kind === 'person');
    expect(rows.reduce((s, r) => s + r.count, 0)).toBe(whole.people.length);
    for (const r of rows) { expect(r.rule).toMatch(/-people\/v2$/); expect(r.method).toBe(RULE_METHOD[r.rule]); expect(r.method).toMatch(/hour and the mapped places/); }
  });
  it('the places are only read: the input is not changed and no record is a place', () => {
    const inp: NrInput = { ...base(), hour: 12, pois: east(OPEN) }, before = JSON.stringify(inp);
    const f = noRulesFill(inp, 0, FILL_KINDS_ALL);
    expect(JSON.stringify(inp)).toBe(before);
    expect(JSON.stringify(f)).not.toContain('"oh"');
    expect((f as unknown as Record<string, unknown>).pois).toBeUndefined();
  });
});
