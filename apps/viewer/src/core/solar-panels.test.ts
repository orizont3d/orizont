import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fxOf } from './fx';
import { FX_FAMILIES } from './fx-families';
import { fromLocalMetres, layoutRoof, lookLayout, moduleCam, moduleSpot, nearestModule, SHADE_FREE, shadeReach, solsticeSun, MODULE_WP, appearProgress, heroRoofOf, layoutCover, layoutModules, rectClear, ringArea, roofArea, rowAppear, rowPitch, ROW_SHARE, SOLAR_LAYOUT, SOLAR_MODULE, SOLAR_PANELS, solarPanelsAt, solarPanelsLook, solarPanelsNow, setSolarPanels, onSolarPanels, toLocalMetres, winterNoonAltitude, type Ring } from './solar-panels';
import { moduleGeometry } from '../three/solar-panels-layer';

const CLUJ = 46.77;
const rect = (w: number, h: number): Ring => [[0, 0], [w, 0], [w, h], [0, h]];
/** The distance from a point to a ring's nearest edge: the test's own measure, apart from rectClear. */
function edgeDistance(p: [number, number], rings: Ring[]): number {
  let best = Infinity;
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(ax + t * dx - p[0], ay + t * dy - p[1]));
  }
  return best;
}
const rotate = (ring: Ring, deg: number): Ring => ring.map(([x, y]) => { const a = (deg * Math.PI) / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; });

const NOON = SHADE_FREE.noon;
describe('the rows\' spacing', () => {
  it('the winter solstice\'s sun at Cluj-Napoca: 19.8 degrees high at noon, 14.7 at 10:00 solar time, 28 degrees off the south', () => {
    expect(winterNoonAltitude(CLUJ)).toBeCloseTo(19.79, 2);
    expect(solsticeSun(CLUJ, 12).altitude).toBeCloseTo(19.79, 2);
    expect(solsticeSun(CLUJ, 12).offSouth).toBeCloseTo(0, 9);
    const ten = solsticeSun(CLUJ, 10), two = solsticeSun(CLUJ, 14);
    expect(ten.altitude).toBeCloseTo(14.74, 2);
    expect(ten.offSouth).toBeCloseTo(-28.3, 1);
    expect(two.altitude).toBeCloseTo(ten.altitude, 9); expect(two.offSouth).toBeCloseTo(-ten.offSouth, 9);
  });
  it('the default rule: no shade between 10:00 and 14:00 solar time, a pitch of about 1.9 m', () => {
    const t = (12 * Math.PI) / 180, s = solsticeSun(CLUJ, 10);
    const shadow = (1.134 * Math.sin(t) * Math.cos((s.offSouth * Math.PI) / 180)) / Math.tan((s.altitude * Math.PI) / 180);
    expect(rowPitch(CLUJ)).toBeCloseTo(1.134 * Math.cos(t) + shadow, 9);
    expect(rowPitch(CLUJ)).toBeCloseTo(1.9, 1);
    expect(shadeReach(CLUJ)).toBeGreaterThan(shadeReach(CLUJ, NOON));
  });
  it('the looser rule (noon only): pitch = depth cos(tilt) + depth sin(tilt) / tan(altitude), about 1.76 m', () => {
    const t = (12 * Math.PI) / 180, a = (19.79 * Math.PI) / 180;
    expect(rowPitch(CLUJ, 12, 1.134, NOON)).toBeCloseTo(1.134 * Math.cos(t) + (1.134 * Math.sin(t)) / Math.tan(a), 6);
    expect(rowPitch(CLUJ, 12, 1.134, NOON)).toBeCloseTo(1.764, 2);
  });
  it('flat modules need no gap; a steeper tilt, a higher latitude or a longer window needs more', () => {
    expect(rowPitch(CLUJ, 0)).toBeCloseTo(SOLAR_MODULE.l, 9);
    expect(rowPitch(CLUJ, 20)).toBeGreaterThan(rowPitch(CLUJ, 12));
    expect(rowPitch(55)).toBeGreaterThan(rowPitch(CLUJ));
    expect(rowPitch(CLUJ, 12, 1.134, [9, 15])).toBeGreaterThan(rowPitch(CLUJ));
  });
});

describe('the layout on a flat roof', () => {
  const roof = [rect(40, 20)];
  const lay = layoutModules(roof, CLUJ);
  it('fills a rectangle with whole modules: the count is rows x columns', () => {
    const depth = SOLAR_MODULE.l * Math.cos((12 * Math.PI) / 180);
    const cols = Math.floor((40 - 2 * SOLAR_LAYOUT.setback - SOLAR_MODULE.w) / (SOLAR_MODULE.w + SOLAR_LAYOUT.gap)) + 1;
    const rows = Math.floor((20 - 2 * SOLAR_LAYOUT.setback - depth) / rowPitch(CLUJ)) + 1;
    expect([cols, rows]).toEqual([21, 9]);
    expect(lay.rows).toBe(rows);
    expect(lay.modules).toHaveLength(rows * cols);
    expect(lay.depth).toBeCloseTo(depth, 9);
  });
  it('the modules are real ones: 1.722 m across, 1.134 m up the slope', () => {
    for (const m of lay.modules) { expect(m.w).toBe(1.722); expect(m.d / Math.cos((lay.tilt * Math.PI) / 180)).toBeCloseTo(1.134, 9); }
  });
  it('keeps 1 m from every edge', () => {
    for (const m of lay.modules) {
      expect(m.x).toBeGreaterThanOrEqual(1 - 1e-9); expect(m.x + m.w).toBeLessThanOrEqual(39 + 1e-9);
      expect(m.y).toBeGreaterThanOrEqual(1 - 1e-9); expect(m.y + m.d).toBeLessThanOrEqual(19 + 1e-9);
    }
  });
  it('the rows are one pitch apart, south to north, and no two modules overlap', () => {
    const ys = [...new Set(lay.modules.map((m) => m.y))];
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeCloseTo(lay.pitch, 9);
    expect(lay.modules.map((m) => m.row)).toEqual([...lay.modules.map((m) => m.row)].sort((a, b) => a - b));
    for (let i = 0; i < lay.modules.length; i++) for (let j = i + 1; j < lay.modules.length; j++) {
      const a = lay.modules[i], b = lay.modules[j];
      const apart = a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.d <= b.y + 1e-9 || b.y + b.d <= a.y + 1e-9;
      expect(apart, `${i} over ${j}`).toBe(true);
    }
  });
  it('a row never stands in the shade of the one south of it from 10:00 to 14:00: the gap is that shadow', () => {
    expect(lay.pitch - lay.depth).toBeCloseTo(SOLAR_MODULE.l * Math.sin((12 * Math.PI) / 180) * shadeReach(CLUJ), 9);
    expect(lay.modules.every((m) => m.face === 'S')).toBe(true);
  });
  it('the looser rule fits more rows on the same roof', () => {
    const loose = layoutModules(roof, CLUJ, { shadeFree: NOON });
    expect(loose.rows).toBe(10);
    expect(loose.modules.length).toBeGreaterThan(lay.modules.length);
  });
  it('a maintenance aisle of 0.7 m after every 10 rows', () => {
    const tall = layoutModules([rect(20, 60)], CLUJ);
    const ys = [...new Set(tall.modules.map((m) => m.y))];
    expect(ys.length).toBeGreaterThan(21);
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeCloseTo(tall.pitch + (i % 10 === 0 ? 0.7 : 0), 9);
    // without aisles the same roof takes at least as many rows
    expect(layoutModules([rect(20, 60)], CLUJ, { aisle: 0 }).rows).toBeGreaterThanOrEqual(tall.rows);
    expect(layoutModules([rect(20, 66)], CLUJ, { aisle: 0 }).modules.length).toBeGreaterThan(layoutModules([rect(20, 66)], CLUJ).modules.length);
  });
  it('a courtyard takes its modules out, with the same setback around it', () => {
    const hole: Ring = [[15, 7], [25, 7], [25, 13], [15, 13]];
    const cut = layoutModules([rect(40, 20), hole], CLUJ);
    expect(cut.modules.length).toBeLessThan(lay.modules.length);
    for (const m of cut.modules) {
      const dx = Math.max(15 - (m.x + m.w), 0, m.x - 25), dy = Math.max(7 - (m.y + m.d), 0, m.y - 13);
      expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(1 - 1e-9);
    }
    expect(roofArea([rect(40, 20), hole])).toBeCloseTo(800 - 60, 9);
  });
  it('on a roof turned off the compass the rows still face south, every corner inside and 1 m from the edges', () => {
    const turned = [rotate(rect(60, 30), 27)];
    const l = layoutModules(turned, CLUJ);
    expect(l.modules.length).toBeGreaterThan(300);
    for (const m of l.modules) for (const c of [[m.x, m.y], [m.x + m.w, m.y], [m.x + m.w, m.y + m.d], [m.x, m.y + m.d]] as [number, number][]) {
      expect(rectClear(c[0], c[1], c[0], c[1], turned, 0)).toBe(true);
      expect(edgeDistance(c, turned)).toBeGreaterThanOrEqual(1 - 1e-9);
    }
    // fewer than the same roof square to the compass: the turned edges cost modules
    expect(l.modules.length).toBeLessThan(layoutModules([rect(60, 30)], CLUJ).modules.length);
  });
  it('a roof too small for one module with its setback carries none', () => {
    expect(layoutModules([rect(3.5, 3)], CLUJ).modules).toHaveLength(0);
    expect(layoutModules([], CLUJ).modules).toHaveLength(0);
  });
  it('is deterministic: the same roof gives the same list in the same order', () => {
    expect(layoutModules(roof, CLUJ)).toEqual(lay);
    expect(JSON.stringify(layoutModules([rotate(rect(60, 30), 27)], CLUJ))).toBe(JSON.stringify(layoutModules([rotate(rect(60, 30), 27)], CLUJ)));
  });
  it('the cover is the modules\' own area over the roof\'s, under the rows\' own share', () => {
    const cover = layoutCover(lay.modules.length, roofArea(roof));
    expect(cover).toBeCloseTo((189 * 1.722 * 1.134) / 800, 9);
    expect(cover).toBeLessThan(SOLAR_MODULE.l / lay.pitch);
    expect(ringArea(rect(40, 20))).toBe(800);
  });
});

describe('the east-west alternative', () => {
  const roof = [rect(40, 20)];
  const ew = layoutModules(roof, CLUJ, { orientation: 'east-west' });
  it('is off by default; pairs back to back at 10 degrees, the first of a pair facing west, the second east', () => {
    expect(layoutModules(roof, CLUJ).orientation).toBe('south');
    expect(ew.tilt).toBe(10);
    const xs = [...new Set(ew.modules.map((m) => m.x))].sort((a, b) => a - b);
    const faceAt = (x: number) => ew.modules.find((m) => m.x === x)!.face;
    expect(xs.slice(0, 4).map(faceAt)).toEqual(['W', 'E', 'W', 'E']);
    const depth = 1.134 * Math.cos((10 * Math.PI) / 180);
    expect(xs[1] - xs[0]).toBeCloseTo(depth + 0.02, 9);       // the ridge
    expect(xs[2] - xs[1]).toBeCloseTo(depth + 0.3, 9);        // the walking gap between two pairs
  });
  it('the modules lie with their long side north to south, inside the setback, none over another', () => {
    for (const m of ew.modules) {
      expect(m.d).toBe(1.722); expect(m.w).toBeCloseTo(1.134 * Math.cos((10 * Math.PI) / 180), 9);
      expect(m.x).toBeGreaterThanOrEqual(1 - 1e-9); expect(m.x + m.w).toBeLessThanOrEqual(39 + 1e-9);
      expect(m.y).toBeGreaterThanOrEqual(1 - 1e-9); expect(m.y + m.d).toBeLessThanOrEqual(19 + 1e-9);
    }
    for (let i = 0; i < ew.modules.length; i++) for (let j = i + 1; j < ew.modules.length; j++) {
      const a = ew.modules[i], b = ew.modules[j];
      expect(a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.d <= b.y + 1e-9 || b.y + b.d <= a.y + 1e-9, `${i} over ${j}`).toBe(true);
    }
  });
  it('carries more modules than the south rows on the same roof (no winter gap between the rows)', () => {
    expect(ew.modules.length).toBeGreaterThan(layoutModules(roof, CLUJ).modules.length);
  });
  it('a look asks for it: fx.solarPanels.orientation, spacing', () => {
    expect(lookLayout(solarPanelsLook({ fx: { solarPanels: { orientation: 'east-west', spacing: 'noon' } } }))).toEqual({ tilt: 12, shadeFree: [12, 12], orientation: 'east-west' });
    expect(lookLayout(SOLAR_PANELS)).toEqual({ tilt: 12, shadeFree: [10, 14], orientation: 'south' });
  });
});

describe('one module for a close-up', () => {
  const roof = { id: 'x', name: null, center: [23.6038647, 46.7765376] as [number, number], h: 19.2, rings: [rect(40, 20).map(([x, y]) => [x - 20, y - 10] as [number, number])], modules: null, coverPct: null };
  const lay = layoutModules(roof.rings, CLUJ);
  it('the nearest module to a point, by its centre', () => {
    const m = nearestModule(lay, [0, 0])!;
    expect(Math.abs(m.x + m.w / 2)).toBeLessThanOrEqual((1.722 + 0.02) / 2 + 1e-9);
    expect(Math.abs(m.y + m.d / 2)).toBeLessThanOrEqual(lay.pitch / 2 + 1e-9);
    expect(nearestModule(layoutModules([], CLUJ), [0, 0])).toBeNull();
    const corner = nearestModule(lay, [-100, -100])!;
    expect([corner.row, corner.col]).toEqual([0, 0]);
  });
  it('its place for a camera: lng / lat of its centre, its height over the ground (roof + lift + mount + half its rise)', () => {
    const spot = moduleSpot(roof, lay)!;
    expect(spot.lng).toBeCloseTo(23.60386, 4); expect(spot.lat).toBeCloseTo(46.77654, 4);
    expect(spot.height).toBeCloseTo(19.2 + 0.3 + 0.12 + 0.035 + (1.134 * Math.sin((12 * Math.PI) / 180)) / 2, 9);
    const far = moduleSpot(roof, lay, fromLocalMetres(-100, -100, roof.center))!;
    expect([far.row, far.col]).toEqual([0, 0]);
  });
  it('lng / lat to metres and back is the same point', () => {
    const [lng, lat] = fromLocalMetres(37.5, -12.25, roof.center);
    const [x, y] = toLocalMetres(lng, lat, roof.center);
    expect(x).toBeCloseTo(37.5, 6); expect(y).toBeCloseTo(-12.25, 6);
  });
  it('a camera that holds it in the middle of the frame: the centre moved ahead by height x tan(pitch), the zoom from the distance to the module', () => {
    const spot = moduleSpot(roof, lay)!;
    const cam = moduleCam(spot, { bearing: 0, pitch: 45, share: 0.4 });
    expect(cam.slice(3)).toEqual([0, 45]);
    // looking north at 45 degrees: the map's centre is the module's height north of it
    const [dx, dy] = toLocalMetres(cam[0], cam[1], [spot.lng, spot.lat]);
    expect(dx).toBeCloseTo(0, 1); expect(dy).toBeCloseTo(spot.height, 1);
    // the camera's distance to its centre is the distance to the module plus the slant down to the ground
    const focal = 1080 / 2 / Math.tan((36.87 / 2) * (Math.PI / 180));
    const distance = (2 * Math.PI * 6371008.8 * Math.cos((cam[1] * Math.PI) / 180) * focal) / (512 * 2 ** cam[2]);
    expect(distance - spot.height / Math.cos(Math.PI / 4)).toBeCloseTo((focal * 1.722) / (0.4 * (16 / 9) * 1080), 0);
    expect(cam[2]).toBeLessThanOrEqual(22);
    // a wider framing is a lower zoom; the same call twice is the same camera
    expect(moduleCam(spot, { bearing: 0, pitch: 45, share: 0.2 })[2]).toBeLessThan(cam[2]);
    expect(moduleCam(spot, { bearing: 0, pitch: 45, share: 0.4 })).toEqual(cam);
  });
  it('the cells are 18 x 6 half-cells, and a module is assumed at 430 Wp', () => {
    expect([SOLAR_MODULE.cellsAcross, SOLAR_MODULE.cellsUp, SOLAR_MODULE.cellsAcross * SOLAR_MODULE.cellsUp]).toEqual([18, 6, 108]);
    expect(MODULE_WP).toBe(430);
  });
});

describe('the local frame', () => {
  it('is metres around the centre: 0.001 degrees of longitude at Cluj-Napoca is about 76 m, of latitude about 111 m', () => {
    const c: [number, number] = [23.6, 46.77];
    expect(toLocalMetres(23.6, 46.77, c)).toEqual([0, 0]);
    expect(toLocalMetres(23.601, 46.77, c)[0]).toBeCloseTo(76.2, 0);
    expect(toLocalMetres(23.6, 46.771, c)[1]).toBeCloseTo(111.2, 0);
  });
  it('reads a roof file: the rings open, in metres around its centre', () => {
    const fc = { features: [{ geometry: { type: 'Polygon', coordinates: [[[23.6, 46.77], [23.601, 46.77], [23.601, 46.771], [23.6, 46.771], [23.6, 46.77]]] }, properties: { id: 'ov/x', name: 'A roof', h: 12, center: [23.6005, 46.7705], modules: 10, cover_pct: 50 } }] };
    const r = heroRoofOf(fc)!;
    expect(r.rings[0]).toHaveLength(4);
    expect(Math.abs(ringArea(r.rings[0]))).toBeCloseTo(76.2 * 111.2, -2);
    expect([r.id, r.name, r.h, r.modules, r.coverPct]).toEqual(['ov/x', 'A roof', 12, 10, 50]);
    expect(heroRoofOf({ features: [] })).toBeNull();
    expect(heroRoofOf(null)).toBeNull();
  });
});

describe('the rows\' entrance', () => {
  const look = { delay: 0.5, seconds: 2 };
  it('nothing before the delay, everything after delay + seconds, linear between', () => {
    expect(appearProgress(0.2, look)).toBe(0);
    expect(appearProgress(1.5, look)).toBeCloseTo(0.5, 9);
    expect(appearProgress(9, look)).toBe(1);
  });
  it('is frozen fully shown under reduced motion, and with no duration', () => {
    expect(appearProgress(0, look, true)).toBe(1);
    expect(appearProgress(0, { delay: 1, seconds: 0 })).toBe(1);
  });
  it('the rows come one after another: the first is standing before the last starts', () => {
    expect(rowAppear(0, 0)).toBe(0);
    expect(rowAppear(ROW_SHARE, 0)).toBe(1);
    expect(rowAppear(ROW_SHARE, 1)).toBe(0);
    expect(rowAppear(1 - ROW_SHARE, 1)).toBe(0);
    expect(rowAppear(1, 1)).toBe(1);
    for (let k = 0; k < 1; k += 0.05) expect(rowAppear(k, 0.2)).toBeGreaterThanOrEqual(rowAppear(k, 0.6));
    for (let k = 0.05; k <= 1; k += 0.05) expect(rowAppear(k, 0.5)).toBeGreaterThanOrEqual(rowAppear(k - 0.05, 0.5));
  });
  it('on the clip\'s clock: the seconds into the step that shows the panels, null on the others', () => {
    const story = { steps: [{ duration: 4 }, { duration: 5, fx: { solarPanels: { enabled: true } } }, { duration: 3 }] } as never;
    expect(solarPanelsAt(story, 2)).toBeNull();
    expect(solarPanelsAt(story, 4)).toBe(0);
    expect(solarPanelsAt(story, 6.5)).toBe(2.5);
    expect(solarPanelsAt(story, 9.5)).toBeNull();
    // the same frame twice is the same moment
    expect(solarPanelsAt(story, 6.5)).toBe(solarPanelsAt(story, 6.5));
  });
  it('a clip\'s frame reaches the layer through the store', () => {
    const got: number[] = [];
    onSolarPanels((u) => got.push(u));
    setSolarPanels(1.25); setSolarPanels(1.25); setSolarPanels(1.5);
    expect(got).toEqual([1.25, 1.5]);
    expect(solarPanelsNow()).toBe(1.5);
    setSolarPanels(null); onSolarPanels(null);
    expect(solarPanelsNow()).toBeNull();
  });
});

describe('fx.solarPanels', () => {
  it('is off by default, with the mounting\'s tilt', () => {
    expect(fxOf({}).solarPanels).toEqual(SOLAR_PANELS);
    expect(SOLAR_PANELS.enabled).toBe(false);
    expect(SOLAR_PANELS.tilt).toBe(12);
  });
  it('a step turns it on and tunes it; the values are kept in range', () => {
    const l = solarPanelsLook({ fx: { solarPanels: { enabled: true, seconds: 3, reflection: 4, tilt: -5 } } });
    expect(l).toEqual({ enabled: true, delay: SOLAR_PANELS.delay, seconds: 3, tilt: 0, reflection: 1, glint: 1, spacing: 'window', orientation: 'south' });
    expect(solarPanelsLook({ fx: { solarPanels: { glint: 9, spacing: 'noon', orientation: 'sideways' } } })).toMatchObject({ glint: 2, spacing: 'noon', orientation: 'south' });
  });
  it('has its folder in the tuning panel', () => {
    const f = FX_FAMILIES.find((x) => x.id === 'solarPanels')!;
    expect(f.params.map((p) => p.path)).toEqual(['fx.solarPanels.enabled', 'fx.solarPanels.delay', 'fx.solarPanels.seconds', 'fx.solarPanels.tilt', 'fx.solarPanels.reflection', 'fx.solarPanels.glint', 'fx.solarPanels.spacing', 'fx.solarPanels.orientation']);
  });
});

describe('one module\'s mesh', () => {
  const g = moduleGeometry(12);
  it('is triangles, every vertex with its normal, its uv and its part', () => {
    const n = g.position.length / 3;
    expect(n % 3).toBe(0);
    expect(g.normal).toHaveLength(n * 3); expect(g.uv).toHaveLength(n * 2); expect(g.part).toHaveLength(n);
  });
  it('the glass is 1.722 x 1.134 m, tilted 12 degrees, facing south', () => {
    const glass = g.part.map((p, i) => (p === 0 ? i : -1)).filter((i) => i >= 0);
    expect(glass).toHaveLength(6);
    const xs = glass.map((i) => g.position[i * 3]), ys = glass.map((i) => g.position[i * 3 + 1]), zs = glass.map((i) => g.position[i * 3 + 2]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1.722, 6);
    expect(Math.hypot(Math.max(...ys) - Math.min(...ys), Math.max(...zs) - Math.min(...zs))).toBeCloseTo(1.134, 6);
    expect((Math.atan2(Math.max(...zs) - Math.min(...zs), Math.max(...ys) - Math.min(...ys)) * 180) / Math.PI).toBeCloseTo(12, 6);
    // its low edge to the south, its normal up and to the south
    const low = glass.reduce((a, i) => (g.position[i * 3 + 2] < g.position[a * 3 + 2] ? i : a), glass[0]);
    expect(g.position[low * 3 + 1]).toBeLessThan(0);
    const i0 = glass[0];
    expect(g.normal[i0 * 3 + 1]).toBeLessThan(0); expect(g.normal[i0 * 3 + 2]).toBeGreaterThan(0.9);
    // its uv are its own metres
    expect(Math.max(...glass.map((i) => g.uv[i * 2]))).toBeCloseTo(1.722, 6);
    expect(Math.max(...glass.map((i) => g.uv[i * 2 + 1]))).toBeCloseTo(1.134, 6);
  });
  it('stands on the roof: nothing under it, the mount inside the module\'s own row', () => {
    const zs = g.position.filter((_, i) => i % 3 === 2), ys = g.position.filter((_, i) => i % 3 === 1);
    expect(Math.min(...zs)).toBe(0);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(rowPitch(CLUJ));
  });
});

// The place's own file (git-ignored; written by `python pipeline/run.py --place cluj-napoca --steps hero-roof`): the
// count the pipeline wrote is the count this layout draws.
const file = fileURLToPath(new URL('../../../../data/cluj-napoca/hero-roof.geojson', import.meta.url));
describe.skipIf(!existsSync(file))('the hero roof of Cluj-Napoca', () => {
  it('the pipeline\'s count and cover are the layout\'s own', () => {
    const fc = JSON.parse(readFileSync(file, 'utf8'));
    const roof = heroRoofOf(fc)!, p = fc.features[0].properties;
    const lay = layoutRoof(roof); // In the prudent fields
    expect(lay.modules.length).toBe(p.modules);
    expect(lay.rows).toBe(p.rows);
    expect(Math.round(1000 * layoutCover(lay.modules.length, roofArea(roof.rings))) / 10).toBe(p.cover_pct);
    expect(Math.round(roofArea(roof.rings))).toBe(p.area_m2);
    expect(lay.pitch).toBeCloseTo(p.layout.row_pitch, 3);
    // the module for the close-up is the same one, at the same height
    const spot = moduleSpot(roof, lay)!;
    expect(spot.lng).toBeCloseTo(p.hero_module.center[0], 6); expect(spot.lat).toBeCloseTo(p.hero_module.center[1], 6);
    expect(spot.height).toBeCloseTo(p.hero_module.height, 2);
    // the power is the count at the assumed 430 Wp
    expect(p.energy.hero_kwp).toBe(Math.round((p.modules * MODULE_WP) / 1000));
  });
});

describe('13:40: the panels fade with the zoom, never cut', () => {
  it('1 while close, 0 far, monotone between', async () => {
    const { panelFade, PANEL_FADE } = await import('./solar-panels');
    expect(panelFade(PANEL_FADE[1] + 0.1)).toBe(1);
    expect(panelFade(PANEL_FADE[0] - 0.1)).toBe(0);
    let prev = -1;
    for (let z = 14; z <= 18; z += 0.05) { const a = panelFade(z); expect(a).toBeGreaterThanOrEqual(prev); prev = a; }
  });
});
