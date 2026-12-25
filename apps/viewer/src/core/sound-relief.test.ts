import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fxDefaults } from './fx';
import { FX_FAMILIES } from './fx-families';
import { cellDb, readGrid, type NoiseGrid } from './noise-volume';
import { ESTIMATE_BANDS } from './sound-legend';
import { HAZE_SHEETS, hazeBody } from './sound-relief';
import { BLANKET_BANDS } from './sound-blanket';
import { lineDotDb, LINE_DOT_SHARE, PARTICLE_CAP, PARTICLE_DEPTH, particlesPerCell, particleZ, reliefParticles, reliefSoftColour } from './sound-relief';
import { gridSize, metresPerDb, QUIET_DB, reliefBand, reliefColour, reliefHeight, reliefIndex, reliefRasters, SOUND_RELIEF, soundReliefEnd, soundReliefLook, soundReliefNote, soundReliefState, swellAt, vertexDb } from './sound-relief';
import type { Story } from './stories';
import { soundReliefAt } from './video-timeline';

function grid(rows: [number, number, number, number][]): NoiseGrid {
  const n = rows.length;
  const g: NoiseGrid = { origin: [23.47, 46.71], kx: 76253, ky: 111320, cell: 25, count: n, i: new Int16Array(n), j: new Int16Array(n), roof: new Float32Array(n), road: new Float32Array(n), other: new Float32Array(n) };
  rows.forEach(([i, j, road, other], k) => { g.i[k] = i; g.j[k] = j; g.road[k] = road; g.other[k] = other; });
  return g;
}

describe('the sea of sound as a relief (fx.soundRelief)', () => {
  it('is off by default, in the fx defaults and in the families, and a step merges over the defaults', () => {
    expect(SOUND_RELIEF.enabled).toBe(false);
    expect(fxDefaults().soundRelief).toEqual(SOUND_RELIEF);
    expect(soundReliefLook({})).toEqual(SOUND_RELIEF);
    expect(soundReliefLook({ fx: { soundRelief: { enabled: true, height: 600 } } })).toMatchObject({ enabled: true, height: 600, floorDb: 50, topDb: 75 });
    const family = FX_FAMILIES.find((f) => f.id === 'soundRelief');
    expect(family?.params.map((p) => p.path)).toEqual(expect.arrayContaining(['fx.soundRelief.enabled', 'fx.soundRelief.height', 'fx.soundRelief.seconds', 'fx.soundRelief.delay', 'fx.soundRelief.opacity', 'fx.soundRelief.linesAt']));
  });

  it('rises only above 50 dB, linearly; 70 dB stands four fifths of the height, the cap holds the rail', () => {
    const look = { ...SOUND_RELIEF, height: 500 };
    expect(reliefHeight(40, look)).toBe(0);
    expect(reliefHeight(50, look)).toBe(0);
    expect(reliefHeight(55, look)).toBeCloseTo(100);
    expect(reliefHeight(70, look)).toBeCloseTo(400);
    expect(reliefHeight(75, look)).toBeCloseTo(500);
    expect(reliefHeight(90, look)).toBeCloseTo(reliefHeight(85, look));
    expect(metresPerDb(look)).toBeCloseTo(20);
    for (let d = 40; d < 90; d += 0.5) expect(reliefHeight(d + 0.5, look)).toBeGreaterThanOrEqual(reliefHeight(d, look));
    expect(soundReliefNote('en', look)).toContain('20 m for each dB above 50');
    expect(soundReliefNote('en', look)).toContain('estimate');
    expect(soundReliefNote('ro', look)).toContain('20 m pentru fiecare dB peste 50');
  });

  it("is coloured in the legend's 5 dB bands: under 50 green, 75 and above magenta", () => {
    expect(ESTIMATE_BANDS.map(([d]) => d)).toEqual([45, 50, 55, 60, 65, 70, 75]);
    expect(reliefColour(48)).toBe('#4bd1a0');
    expect(reliefColour(49.9)).toBe(ESTIMATE_BANDS[0][1]);
    expect(reliefColour(50)).toBe(ESTIMATE_BANDS[1][1]);
    expect(reliefColour(72)).toBe(ESTIMATE_BANDS[5][1]);
    expect(reliefColour(75)).toBe('#b4186b');
    expect(reliefColour(88)).toBe('#b4186b');
    expect(reliefBand(64.9)).toBe(3);
  });

  it('builds a continuous raster from the sparse cells; the smoothing lowers the peak and adds no level', () => {
    // a street along row 3 (72 dB on it, 62 and 55 beside it), as the model spreads it
    const cells: [number, number, number, number][] = [];
    for (let x = 0; x < 8; x++) { cells.push([x, 3, 72, -99], [x, 2, 62, -99], [x, 4, 62, -99], [x, 1, 55, -99], [x, 5, 55, -99]); }
    const g = grid(cells);
    const raw = reliefRasters(g, 8, 8, 0);
    expect(raw.road[3 * 8 + 3]).toBe(72);
    expect(raw.road[7 * 8]).toBe(QUIET_DB);
    expect(raw.held.reduce((a, b) => a + b, 0)).toBe(40);
    const soft = reliefRasters(g, 8, 8, 1);
    const max = Math.max(...soft.road), min = Math.min(...soft.road);
    expect(max).toBeLessThan(72);
    expect(max).toBeCloseTo(67);
    expect(Math.max(...reliefRasters(g, 8, 8, 2).road)).toBeLessThan(max);
    expect(min).toBeGreaterThanOrEqual(QUIET_DB);
    // the crest stays on the street
    expect(Math.floor(soft.road.indexOf(max) / 8)).toBe(3);
    // the same input, the same raster
    expect(Array.from(reliefRasters(g, 8, 8, 1).road)).toEqual(Array.from(soft.road));
    // the mesh: only the quads a held cell touches, two triangles each, every index a vertex
    const idx = reliefIndex(raw.held, 8, 8);
    expect(idx.length % 6).toBe(0);
    expect(idx.length).toBeLessThan(7 * 7 * 6);
    expect(idx.length).toBeGreaterThan(0);
    expect(Math.max(...idx)).toBeLessThan(64);
    expect(reliefIndex(new Uint8Array(64), 8, 8).length).toBe(0);
    expect(reliefIndex(soft.held, 8, 8).length).toBeGreaterThan(idx.length);
    expect(gridSize(g)).toEqual({ cols: 8, rows: 6 });
    expect(gridSize({ ...g, cols: 763, rows: 490 } as NoiseGrid)).toEqual({ cols: 763, rows: 490 });
    // a vertex's level: the roads moved by the hour, the rail as it is
    expect(vertexDb(60, 65, -8)).toBeCloseTo(cellDb(60, 65, -8));
    expect(vertexDb(60, -99, -8)).toBeCloseTo(52);
  });

  it('rises after the delay, eased, then the lines; the same second gives the same frame', () => {
    const look = { ...SOUND_RELIEF, delay: 0.6, seconds: 3, linesAt: 3.4, linesFade: 0.8 };
    expect(soundReliefState(0, look)).toEqual({ rise: 0, lines: 0, time: 0 });
    expect(soundReliefState(0.6, look).rise).toBe(0);
    expect(soundReliefState(2.1, look).rise).toBeCloseTo(0.5);
    expect(soundReliefState(3.6, look).rise).toBe(1);
    expect(soundReliefState(3.39, look).lines).toBe(0);
    expect(soundReliefState(soundReliefEnd(look), look).lines).toBe(1);
    expect(soundReliefEnd(look)).toBeCloseTo(4.2);
    expect(soundReliefState(9, { ...look, linesAt: 0 }).lines).toBe(0);
    expect(soundReliefState(7.25, look)).toEqual(soundReliefState(7.25, look));
    let last = -1;
    for (let u = 0; u <= 5; u += 0.1) { const r = soundReliefState(u, look).rise; expect(r).toBeGreaterThanOrEqual(last); last = r; }
  });

  it('swells by a few metres at most, none on the flat ground, deterministic at a given second', () => {
    const look = { ...SOUND_RELIEF, wave: 9 };
    expect(swellAt(120, -340, 6.5, 0, look)).toBe(0);
    expect(swellAt(120, -340, 6.5, 300, { ...look, wave: 0 })).toBe(0);
    const a = swellAt(120, -340, 6.5, 300, look);
    expect(a).toBe(swellAt(120, -340, 6.5, 300, look));
    let most = 0, moved = false;
    for (let t = 0; t < 12; t += 0.25) for (let x = -2000; x <= 2000; x += 250) {
      const s = swellAt(x, 0.7 * x, t, 300, look);
      most = Math.max(most, Math.abs(s));
      if (Math.abs(s - swellAt(x, 0.7 * x, t + 1, 300, look)) > 0.5) moved = true;
    }
    expect(most).toBeLessThanOrEqual(9);
    expect(most).toBeGreaterThan(4);
    expect(moved).toBe(true);
    // far smaller than the relief it runs on
    expect(most).toBeLessThan(0.05 * reliefHeight(70, look));
  });

  it('stands still under reduced motion: risen, lines on, the swell frozen', () => {
    for (const u of [0, 1, 8]) expect(soundReliefState(u, SOUND_RELIEF, true)).toEqual({ rise: 1, lines: 1, time: 0 });
    expect(soundReliefState(3, { ...SOUND_RELIEF, linesAt: 0 }, true).lines).toBe(0);
  });

  it('runs on the clip clock only in the step that asks for it', () => {
    const story = { steps: [{ duration: 6 }, { duration: 8, fx: { soundRelief: { enabled: true } } }, { duration: 5 }] } as unknown as Story;
    expect(soundReliefAt(story, 3)).toBeNull();
    expect(soundReliefAt(story, 8.5)).toBeCloseTo(2.5);
    expect(soundReliefAt(story, 15)).toBeNull();
  });

  it('as haze (the default form): the same height on its top sheet, thin at the floor and denser on the crests, faded out under it', () => {
    expect(SOUND_RELIEF.form).toBe('haze');
    const family = FX_FAMILIES.find((f) => f.id === 'soundRelief');
    expect(family?.params.map((p) => p.path)).toEqual(expect.arrayContaining(['fx.soundRelief.form', 'fx.soundRelief.hazeDensity', 'fx.soundRelief.hazeNoise']));
    expect((family?.params.find((p) => p.path === 'fx.soundRelief.form') as { options?: string[] }).options).toEqual(['haze', 'surface', 'particles']);
    // the haze's colours are the blanket's eight bands (the steps before)
    expect(BLANKET_BANDS.length).toBe(8);
    // the surface sheet at full height, the body under it, the veil a few metres over it and thinner
    expect(HAZE_SHEETS.filter((s) => s.scale === 1 && s.lift === 0 && s.alpha === 1).length).toBe(1);
    for (const s of HAZE_SHEETS) { expect(s.scale).toBeLessThanOrEqual(1); expect(s.lift).toBeLessThan(10); expect(s.alpha).toBeLessThanOrEqual(1); }
    // none 3 dB under the floor, thin at it, full 20 dB over it, never thinner where louder
    expect(hazeBody(47, 50)).toBe(0);
    expect(hazeBody(44, 50)).toBe(0);
    expect(hazeBody(50, 50)).toBeGreaterThan(0.1);
    expect(hazeBody(50, 50)).toBeLessThan(0.25);
    expect(hazeBody(70, 50)).toBe(1);
    expect(hazeBody(85, 50)).toBe(1);
    for (let d = 44; d < 85; d += 0.5) expect(hazeBody(d + 0.5, 50)).toBeGreaterThanOrEqual(hazeBody(d, 50));
    expect(SOUND_RELIEF.hazeDensity).toBeGreaterThan(0);
    expect(SOUND_RELIEF.hazeNoise).toBeLessThanOrEqual(1);
  });

  it('as particles: denser on the crests, a continuous height, the same cloud every time, under the cap', () => {
    const family = FX_FAMILIES.find((f) => f.id === 'soundRelief');
    expect(family?.params.map((p) => p.path)).toEqual(expect.arrayContaining(['fx.soundRelief.form', 'fx.soundRelief.particleDensity', 'fx.soundRelief.particleSize']));
    expect(particlesPerCell(40, 1)).toBeCloseTo(0.2);
    expect(particlesPerCell(56, 1)).toBeCloseTo(1);
    expect(particlesPerCell(70, 1)).toBeCloseTo(2.4);
    expect(particlesPerCell(90, 1)).toBe(3);
    expect(particlesPerCell(56, 2)).toBeCloseTo(2);
    // rank 0 on the surface, the deepest almost on the ground, never above the surface; most near the top
    expect(particleZ(480, 0)).toBe(480);
    expect(particleZ(480, 1)).toBeCloseTo(480 * (1 - PARTICLE_DEPTH));
    expect(particleZ(480, 0.5)).toBeGreaterThan(0.75 * 480);
    // grains, not balls: a pixel or two, several to a cell
    expect(SOUND_RELIEF.particleSize).toBeLessThanOrEqual(2);
    expect(SOUND_RELIEF.particleDensity).toBeGreaterThanOrEqual(6);
    for (let v = 0; v <= 1; v += 0.1) expect(particleZ(480, v)).toBeLessThanOrEqual(480);
    // the lines' dots: only within 0.15 dB of a multiple of 5, and only some of those (sparse)
    expect(lineDotDb(60.1)).toBe(60);
    expect(lineDotDb(59.9)).toBe(60);
    expect(lineDotDb(60.3)).toBeNull();
    expect(LINE_DOT_SHARE).toBeLessThanOrEqual(0.5);
    expect(lineDotDb(61)).toBeNull();
    // the soft ramp: a band's own colour in its middle, between two bands on their edge
    const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    reliefSoftColour(57.5).forEach((v, j) => expect(v).toBeCloseTo(hex(ESTIMATE_BANDS[2][1])[j]));
    reliefSoftColour(40).forEach((v, j) => expect(v).toBeCloseTo(hex('#4bd1a0')[j]));
    reliefSoftColour(90).forEach((v, j) => expect(v).toBeCloseTo(hex('#b4186b')[j]));
    const edge = reliefSoftColour(60), a = hex(ESTIMATE_BANDS[2][1]), b = hex(ESTIMATE_BANDS[3][1]);
    edge.forEach((v, j) => expect(v).toBeCloseTo((a[j] + b[j]) / 2));

    const cells: [number, number, number, number][] = [];
    for (let x = 0; x < 40; x++) for (let y = 0; y < 40; y++) cells.push([x, y, y === 20 ? 74 : Math.abs(y - 20) < 4 ? 62 : 51, -99]);
    const g = grid(cells), r = reliefRasters(g, 40, 40, 1);
    const p = reliefParticles(r, 40, 40, 25, 1.2);
    expect(p.count).toBeGreaterThan(400);
    expect(reliefParticles(r, 40, 40, 25, SOUND_RELIEF.particleDensity).count).toBeGreaterThan(5 * p.count);
    // every particle inside the grid, its level between the rasters' extremes (read between the cells, never beyond)
    const lo = Math.min(...r.road), hi = Math.max(...r.road);
    let onCrest = 0, onEdge = 0, deep = 0, high = 0;
    for (let k = 0; k < p.count; k++) {
      expect(p.x[k]).toBeGreaterThanOrEqual(0); expect(p.x[k]).toBeLessThanOrEqual(40 * 25);
      expect(p.road[k]).toBeGreaterThanOrEqual(lo - 1e-3); expect(p.road[k]).toBeLessThanOrEqual(hi + 1e-3);
      expect(p.rank[k]).toBeGreaterThanOrEqual(0); expect(p.rank[k]).toBeLessThan(1);
      const row = Math.floor(p.y[k] / 25);
      if (row === 20) onCrest++;
      if (row === 5) onEdge++;
      if (particleZ(1, p.rank[k]) < 0.5) deep++; else high++;
    }
    expect(onCrest).toBeGreaterThan(2 * onEdge);
    // through the column, most of them in its upper half
    expect(deep).toBeGreaterThan(0.1 * p.count);
    expect(high).toBeGreaterThan(deep);
    // no grid showing: the particles of a row do not share a northing
    const ys = new Set<number>(); for (let k = 0; k < p.count; k++) if (Math.floor(p.y[k] / 25) === 20) ys.add(Math.round(p.y[k] * 10));
    expect(ys.size).toBeGreaterThan(onCrest / 2);
    // deterministic, particle for particle
    // no strings: the grains of the crest's row lie at many depths
    const depths = new Set<number>(); for (let k = 0; k < p.count; k++) if (Math.floor(p.y[k] / 25) === 20) depths.add(Math.round(p.rank[k] * 50));
    expect(depths.size).toBeGreaterThan(25);
    const again = reliefParticles(r, 40, 40, 25, 1.2);
    expect(Array.from(again.x)).toEqual(Array.from(p.x));
    expect(Array.from(again.rank)).toEqual(Array.from(p.rank));
    // more with the density, never over the cap
    expect(reliefParticles(r, 40, 40, 25, 2.4).count).toBeGreaterThan(1.7 * p.count);
    const capped = reliefParticles(r, 40, 40, 25, 3, 500);
    expect(capped.count).toBeLessThanOrEqual(540);
    expect(capped.count).toBeGreaterThan(350);
  });

  it("Cluj-Napoca's grid: one vertex per 25 m cell, about a quarter of the quads drawn, no level above the model's", () => {
    let g: (NoiseGrid & { cols?: number; rows?: number }) | null = null;
    try {
      const head = JSON.parse(readFileSync(new URL('../../../../data/cluj-napoca/noise-grid.json', import.meta.url), 'utf8'));
      const bin = readFileSync(new URL('../../../../data/cluj-napoca/noise-grid.bin', import.meta.url));
      g = readGrid(head, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer);
    } catch { return; } // the data is local (data/ is not in the repo)
    const { cols, rows } = gridSize(g);
    expect(g.cell).toBe(25);
    const r = reliefRasters(g, cols, rows, SOUND_RELIEF.blur);
    let modelMax = -99, shownMax = -99;
    for (let k = 0; k < g.count; k++) modelMax = Math.max(modelMax, cellDb(g.road[k], g.other[k], 0));
    for (let k = 0; k < r.road.length; k++) shownMax = Math.max(shownMax, vertexDb(r.road[k], r.other[k], 0));
    expect(shownMax).toBeLessThanOrEqual(modelMax + 1e-3);
    const quads = reliefIndex(r.held, cols, rows).length / 6;
    expect(quads).toBeGreaterThan(g.count);
    expect(quads).toBeLessThan((cols - 1) * (rows - 1));
    const parts = reliefParticles(r, cols, rows, g.cell, SOUND_RELIEF.particleDensity);
    expect(parts.count).toBeLessThanOrEqual(PARTICLE_CAP);
    expect(parts.count).toBeGreaterThan(5 * 158_262);
    console.info(`sound relief, Cluj-Napoca: ${parts.count} particles at density ${SOUND_RELIEF.particleDensity}; ${reliefParticles(r, cols, rows, g.cell, 15).count} at density 15 (cap ${PARTICLE_CAP})`);
    console.info(`sound relief, Cluj-Napoca: ${cols} x ${rows} vertices, ${quads} quads, model max ${modelMax.toFixed(1)} dB, shown max ${shownMax.toFixed(1)} dB`);
  });
});
