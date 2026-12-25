// The terrain block cut along a line: pure parts.
import { describe, expect, it } from 'vitest';
import { SECTION_BLOCK, alongMetres, blockLabels, blockOpacity, canalProfile, clipPlaneOf, crossing, cutPlane, dissolveAt, exaggerationNote, faceMesh, fillHeights, fromMetres, gridLngLat, groundMesh, onBlock, pulseAt, pulseTiming, schematicNote, sectionLabels, sectionOverlayOf, smoothAlong, toMetres, tubePath, tubeZ } from './section-block';
import { canalRoute, type CanalFeature } from './canal';
import { fxDefaults } from './fx';

const L = { ...SECTION_BLOCK, cols: 4, rows: 2, width: 100, floor: 10, exag: 2 };
const flat = (p: [number, number]): [number, number] => toMetres(L.line[0], p);

describe('the section block', () => {
  it('is off by default and the line runs north to south, keeping the east side', () => {
    expect(fxDefaults().sectionBlock.enabled).toBe(false);
    const pl = cutPlane(L)!;
    expect(pl.length).toBeGreaterThan(1600);
    expect(pl.normal[0]).toBeCloseTo(1, 6);
    const c = clipPlaneOf(pl);
    expect(c.normal).toEqual([pl.normal[0], pl.normal[1], 0]);
    expect(c.constant).toBeCloseTo(0, 6);
  });
  it('lays the grid from the line to the kept side', () => {
    const g = gridLngLat(L);
    expect(g).toHaveLength(5 * 3);
    expect(g[0][0]).toBeCloseTo(23.594, 9);
    expect(g[4][1]).toBeCloseTo(46.766, 4);
    const east = toMetres(L.line[0], g[10]);
    expect(east[0]).toBeCloseTo(100, 0);
  });
  it('builds the ground and the cut face in the layer metres, the heights times the exaggeration', () => {
    const heights = Array.from({ length: 15 }, (_, i) => 340 + (i % 5));
    const m = groundMesh(L, heights, flat);
    expect(m.positions).toHaveLength(15 * 3);
    expect(m.indices).toHaveLength(4 * 2 * 6);
    expect(m.positions[2]).toBe(680);
    const f = faceMesh(L, heights, flat);
    expect(f.floorZ).toBe((340 - 10) * 2);
    expect(f.positions).toHaveLength(5 * 2 * 3);
    expect(f.positions[5]).toBe(f.floorZ);
  });
  it('treats a node the terrain did not answer as the lowest known, not as zero', () => {
    const m = groundMesh(L, [350, null, 340, 345, 350, ...Array(10).fill(342)], flat);
    expect(m.positions[5]).toBe(340 * 2);
  });
  it('finds where the canal crosses the cut, and none when it does not', () => {
    const across = crossing(L, [[23.5923, 46.7739], [23.5958, 46.7740]]);
    expect(across).not.toBeNull();
    expect(across!.point[0]).toBeCloseTo(23.594, 4);
    expect(across!.along).toBeGreaterThan(0);
    expect(crossing(L, [[23.5923, 46.7739], [23.5930, 46.7740]])).toBeNull();
    expect(crossing(L, [[23.5923, 46.79], [23.5958, 46.79]])).toBeNull();
  });
  it('runs the pulses west to east, in bumps, still when t is 0', () => {
    const at = (u: number, t: number) => pulseAt(u, t, L);
    expect(at(0, 0)).toBeCloseTo(1, 6);
    expect(at(0.1, 0)).toBeLessThan(0.05);
    // a pulse at u = 0 moves towards u = 1 as time goes on (the water flows west to east)
    const k = 1 / L.pulses.count;
    expect(at(0.5 * k, (0.5 * L.pulses.seconds) / L.pulses.count)).toBeCloseTo(1, 6);
  });
  it('dissolves smoothly after its moment, and stays whole under reduced motion', () => {
    expect(blockOpacity(0, false, L)).toBe(1);
    expect(blockOpacity(L.dissolve.at + L.dissolve.seconds / 2, false, L)).toBeCloseTo(0.5, 6);
    expect(blockOpacity(99, false, L)).toBe(0);
    expect(blockOpacity(99, true, L)).toBe(1);
  });
  it('writes labels from measured heights only and says the exaggeration', () => {
    const labels = blockLabels([{ id: 'a', name: { en: 'Someș', ro: 'Someș' }, at: [23.59, 46.77], height: 336.4 }, { id: 'b', name: { en: 'Hill', ro: 'Deal' }, at: [23.6, 46.77], height: null }], 'en');
    expect(labels).toEqual([{ id: 'a', at: [23.59, 46.77], text: 'Someș 336 m' }]);
    expect(exaggerationNote(L, 'ro')).toBe('exagerare verticală x2');
  });
  it('measures along a polyline and converts back and forth', () => {
    const d = alongMetres([[23.59, 46.77], [23.59, 46.771]]);
    expect(d[1]).toBeCloseTo(111.3, 0);
    const p = fromMetres([23.59, 46.77], toMetres([23.59, 46.77], [23.6, 46.78]));
    expect(p[0]).toBeCloseTo(23.6, 9);
  });
});

// The whole route, the schematic in place, the labels and the profile from the manifest.
const piece = (order: number, hidden: boolean, coordinates: number[][]): CanalFeature => ({ geometry: { type: 'LineString', coordinates }, properties: { kind: 'canal', hidden, order } });
// a small canal across the day's cut line (lng 23.594): open, covered across the line, open, a short covered end
const ROUTE = canalRoute([
  piece(0, false, [[23.58, 46.772], [23.5923, 46.7739]]),
  piece(1, true, [[23.5923, 46.7739], [23.5941, 46.77395], [23.5958, 46.774]]),
  piece(2, false, [[23.5958, 46.774], [23.61, 46.78]]),
  piece(3, true, [[23.61, 46.78], [23.6105, 46.7802]]),
  { geometry: { type: 'Point', coordinates: [23.58, 46.772] }, properties: { kind: 'intake', z_m: 350 } },
  { geometry: { type: 'Point', coordinates: [23.6105, 46.7802] }, properties: { kind: 'outfall', z_m: 325 } },
])!;
const STATS = { total_km: 7.2, piece_m: [278.5, 51.7], z_in_m: 350, z_out_m: 325, drop_m: 25 };
const FORBIDDEN = /under the streets|sub str[ăa]zi|depth|deep|ad[âa]nc|rock|roc[ăa]|geolog|bedrock|below ground|sub p[ăa]m[âa]nt/i;

describe('the whole route, the schematic, the labels', () => {
  it('keeps the new parts off by default: the step draws as it did', () => {
    const d = fxDefaults().sectionBlock;
    expect([d.whole, d.block, d.labels, d.schematic.seconds, d.pulses.spacing, d.pulses.speed]).toEqual([false, true, false, 0, 0, 0]);
    expect(sectionOverlayOf({ sectionBlock: { enabled: true, exag: 4 } }, ROUTE, STATS, 'en', 2, false)).toBeNull();
    expect(dissolveAt(L.dissolve.at + L.dissolve.seconds / 2, false, L)).toEqual({ morph: 0, solids: 0.5, opacity: 0.5, profile: 0 });
    expect(dissolveAt(99, true, L)).toEqual({ morph: 0, solids: 1, opacity: 1, profile: 0 });
  });
  it('takes the tube\'s path from the whole route, the step\'s own points, or the covered stretch the line crosses', () => {
    const whole = tubePath({ ...L, whole: true }, ROUTE)!;
    expect(whole.points).toBe(ROUTE.points);
    expect(whole.hidden).toBe(ROUTE.hidden);
    expect(tubePath({ ...L, whole: true }, null)).toBeNull();
    const own = tubePath({ ...L, tube: [[23.5923, 46.7739], [23.5958, 46.774]] }, null)!;
    expect(own.points).toHaveLength(2);
    expect(own.hidden).toEqual([[0, Infinity]]);
    const crossed = tubePath(L, ROUTE)!;
    expect(crossed.points[0]).toEqual([23.5923, 46.7739]);
    expect(crossed.points[crossed.points.length - 1][0]).toBeCloseTo(23.5958, 9);
    expect(crossing(L, crossed.points)).not.toBeNull();
    // a line that crosses an open stretch only: no tube made up
    expect(tubePath({ ...L, line: [[23.585, 46.781], [23.585, 46.766]] }, ROUTE)).toBeNull();
    expect(tubePath(L, null)).toBeNull();
  });
  it('runs the pulses west to east along the whole route, at one spacing and one speed whatever its length', () => {
    const look = { pulses: { ...L.pulses, spacing: 240, speed: 60 } };
    const long = pulseTiming(7200, look), short = pulseTiming(480, look);
    expect(long.count).toBe(30);
    expect(short.count).toBe(2);
    expect(long.seconds).toBe(120);
    expect(short.seconds).toBe(8);
    // the same bump in metres on both
    expect(long.width * 7200).toBeCloseTo(short.width * 480, 9);
    expect(long.width * 7200).toBeCloseTo(L.pulses.width * L.pulses.count * 240, 9);
    // without a spacing: the look's own numbers
    expect(pulseTiming(7200, L)).toEqual({ count: L.pulses.count, seconds: L.pulses.seconds, width: L.pulses.width });
    // the crest that is at the west end at t = 0 is further east a second later, by the speed: u grows with time
    const timed = { pulses: { ...look.pulses, ...long } };
    const crest = (t: number) => { let best = 0, at = 0; for (let i = 0; i <= 2000; i++) { const u = (i / 2000) / long.count, k = pulseAt(u, t, timed); if (k > best) { best = k; at = u; } } return at; };
    expect(crest(0)).toBeCloseTo(0, 3);
    expect(crest(1) * 7200).toBeCloseTo(60, 0);
    expect(crest(2) * 7200).toBeCloseTo(120, 0);
    expect(crest(2)).toBeGreaterThan(crest(1));
  });
  it('closes the gaps in the heights with the nearest answered one, never with zero', () => {
    expect(fillHeights([null, 340, null, null, 350, null])).toEqual([340, 340, 340, 350, 350, 350]);
    expect(fillHeights([342, 343])).toEqual([342, 343]);
    expect(fillHeights([null, NaN as unknown as number])).toBeNull();
    expect(fillHeights([])).toBeNull();
  });
  it('evens the surface model\'s heights along the path', () => {
    const along = [0, 10, 20, 30, 40];
    expect(smoothAlong([340, 340, 370, 340, 340], along, 10)).toEqual([340, 350, 350, 350, 340]);
    expect(smoothAlong([340, 341], [0, 10], 0)).toEqual([340, 341]);
    const flat = smoothAlong([345, 345, 345], [0, 5, 9], 100);
    expect(flat).toEqual([345, 345, 345]);
  });
  it('keeps the tube at the surface: the block\'s ground on the block, the surface itself away from it', () => {
    expect(onBlock(L, fromMetres(L.line[0], [50, -500]), 60)).toBe(1);
    expect(onBlock(L, fromMetres(L.line[0], [-30, -500]), 60)).toBeCloseTo(0.5, 6);
    expect(onBlock(L, fromMetres(L.line[0], [-200, -500]), 60)).toBe(0);
    expect(onBlock(L, fromMetres(L.line[0], [400, -500]), 60)).toBe(0);
    expect(tubeZ(340, 1, L)).toBe(340 * L.exag);
    expect(tubeZ(340, 0, L)).toBe(340);
    // never under the surface it is drawn on, whatever the share
    for (const on of [0, 0.25, 0.5, 1]) expect(tubeZ(340, on, L)).toBeGreaterThanOrEqual(340);
  });
  it('turns the tube into the schematic in place while the solids go, then dissolves it as the profile comes', () => {
    const look = { dissolve: { at: 6, seconds: 2 }, schematic: { at: 3, seconds: 2 } };
    expect(dissolveAt(0, false, look)).toEqual({ morph: 0, solids: 1, opacity: 1, profile: 0 });
    const mid = dissolveAt(4, false, look);
    expect(mid.morph).toBeCloseTo(0.5, 9);
    expect(mid.solids).toBeCloseTo(0.5, 9);
    expect(mid.opacity).toBe(1);
    expect(mid.profile).toBe(0);
    expect(dissolveAt(5.5, false, look)).toEqual({ morph: 1, solids: 0, opacity: 1, profile: 0 });
    const out = dissolveAt(7, false, look);
    expect(out.opacity).toBeCloseTo(0.5, 9);
    expect(out.profile).toBeCloseTo(0.5, 9);
    expect(dissolveAt(99, false, look)).toEqual({ morph: 1, solids: 0, opacity: 0, profile: 1 });
    // each state moves one way only
    let last = dissolveAt(0, false, look);
    for (let t = 0.1; t < 9; t += 0.1) { const d = dissolveAt(t, false, look); expect(d.morph).toBeGreaterThanOrEqual(last.morph); expect(d.solids).toBeLessThanOrEqual(last.solids + 1e-12); expect(d.profile).toBeGreaterThanOrEqual(last.profile); last = d; }
    // a schematic that stays (no dissolve): the profile comes with it
    expect(dissolveAt(99, false, { dissolve: { at: 0, seconds: 0 }, schematic: { at: 3, seconds: 2 } })).toEqual({ morph: 1, solids: 0, opacity: 1, profile: 1 });
  });
  it('shows the end states as stills under reduced motion, the same at every moment', () => {
    const look = { dissolve: { at: 6, seconds: 2 }, schematic: { at: 3, seconds: 2 } };
    for (const t of [0, 4, 7, 99]) expect(dissolveAt(t, true, look)).toEqual({ morph: 1, solids: 0, opacity: 1, profile: 1 });
    // it writes into the object it is given (the layer's, every frame)
    const out = { morph: 0, solids: 0, opacity: 0, profile: 0 };
    expect(dissolveAt(4, true, look, out)).toBe(out);
  });
  it('writes the block\'s labels from the manifest: the covered stretch the line crosses, the two ends', () => {
    const en = sectionLabels(L, ROUTE, STATS, 'en'), ro = sectionLabels(L, ROUTE, STATS, 'ro');
    expect(en.map((l) => l.text)).toEqual(['Covered stretch 278.5 m', 'Intake 350 m', 'Outfall 325 m']);
    expect(ro.map((l) => l.text)).toEqual(['Bucată acoperită 278,5 m', 'Priză 350 m', 'Vărsare 325 m']);
    // the covered stretch's label stands on its middle, the ends' on the file's own points
    expect(en[0].at[0]).toBeGreaterThan(23.5923);
    expect(en[0].at[0]).toBeLessThan(23.5958);
    expect(en[1].at).toEqual(ROUTE.intake);
    expect(en[2].at).toEqual(ROUTE.outfall);
    for (const l of en) expect(Number.isFinite(l.dx) && Number.isFinite(l.dy)).toBe(true);
  });
  it('hides a label whose figure the manifest does not have, never a typed one', () => {
    expect(sectionLabels(L, ROUTE, { ...STATS, z_in_m: undefined }, 'en').map((l) => l.id)).toEqual(['covered', 'outfall']);
    expect(sectionLabels(L, ROUTE, { ...STATS, z_out_m: 'about 325' }, 'en').map((l) => l.id)).toEqual(['covered', 'intake']);
    // the pieces do not match the route's covered stretches: which is which is not known
    expect(sectionLabels(L, ROUTE, { ...STATS, piece_m: [278.5] }, 'en').map((l) => l.id)).toEqual(['intake', 'outfall']);
    expect(sectionLabels(L, ROUTE, { ...STATS, piece_m: undefined }, 'en').map((l) => l.id)).toEqual(['intake', 'outfall']);
    // a line across an open stretch: no covered stretch to name
    expect(sectionLabels({ line: [[23.585, 46.781], [23.585, 46.766]] }, ROUTE, STATS, 'en').map((l) => l.id)).toEqual(['intake', 'outfall']);
    expect(sectionLabels(L, ROUTE, undefined, 'en')).toEqual([]);
    expect(sectionLabels(L, null, STATS, 'en')).toEqual([]);
  });
  it('writes the flat profile from the manifest\'s heights and drop, and says it is schematic', () => {
    expect(canalProfile(STATS, 'en')).toEqual({ left: 'Intake 350 m', right: 'Outfall 325 m', drop: 'drop 25 m', length: '7.2 km', note: 'schematic, not to scale' });
    expect(canalProfile(STATS, 'ro')).toEqual({ left: 'Priză 350 m', right: 'Vărsare 325 m', drop: 'cădere 25 m', length: '7,2 km', note: 'schematic, nu la scară' });
    expect(canalProfile({ ...STATS, drop_m: undefined, total_km: undefined }, 'en')).toMatchObject({ drop: null, length: null });
    expect(canalProfile({ ...STATS, z_in_m: undefined }, 'en')).toBeNull();
    expect(canalProfile(undefined, 'en')).toBeNull();
  });
  it('gives the clip\'s frame the labels, the notes and the profile of the moment', () => {
    const fx = { sectionBlock: { enabled: true, labels: true, exag: 4, schematic: { at: 3, seconds: 2 }, dissolve: { at: 6, seconds: 2 } } };
    const start = sectionOverlayOf(fx, ROUTE, STATS, 'en', 1, false)!;
    expect(start.labels).toHaveLength(3);
    expect(start.labelAlpha).toBe(1);
    expect(start.notes).toEqual(['vertical exaggeration x4', 'schematic, not to scale']);
    expect(start.profile).toBeNull();
    // the schematic in place: the block's ground is gone, so is its exaggeration note
    expect(sectionOverlayOf(fx, ROUTE, STATS, 'en', 5.5, false)!.notes).toEqual(['schematic, not to scale']);
    const end = sectionOverlayOf(fx, ROUTE, STATS, 'ro', 99, false)!;
    expect(end.labelAlpha).toBe(0);
    expect(end.notes).toEqual([]);
    expect(end.profile?.drop).toBe('cădere 25 m');
    expect(end.profileAlpha).toBe(1);
    // reduced motion: the stills, the schematic on the map and the profile in the frame
    const still = sectionOverlayOf(fx, ROUTE, STATS, 'en', 0, true)!;
    expect([still.labelAlpha, still.profileAlpha, still.notes]).toEqual([1, 1, ['schematic, not to scale']]);
    // the tube alone (no block): no exaggeration to say; a missing manifest: no label and no profile, the notes still true
    expect(sectionOverlayOf({ sectionBlock: { enabled: true, labels: true, block: false, whole: true } }, ROUTE, STATS, 'en', 1, false)!.notes).toEqual(['schematic, not to scale']);
    const bare = sectionOverlayOf(fx, null, undefined, 'en', 99, false)!;
    expect([bare.labels, bare.profile]).toEqual([[], null]);
    expect(sectionOverlayOf({ sectionBlock: { enabled: false, labels: true } }, ROUTE, STATS, 'en', 1, false)).toBeNull();
  });
  it('says nothing about a depth, the rock or what is under the streets, in either language', () => {
    const fx = { sectionBlock: { enabled: true, labels: true, exag: 4, schematic: { at: 3, seconds: 2 } } };
    for (const lang of ['en', 'ro'] as const) {
      const texts = [...sectionLabels(L, ROUTE, STATS, lang).map((l) => l.text), ...Object.values(canalProfile(STATS, lang)!), schematicNote(lang), exaggerationNote(L, lang),
        ...[0, 4, 99].flatMap((t) => sectionOverlayOf(fx, ROUTE, STATS, lang, t, false)!.notes)];
      expect(texts.length).toBeGreaterThan(8);
      for (const t of texts) expect(String(t)).not.toMatch(FORBIDDEN);
    }
  });
});
