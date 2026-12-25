import { describe, expect, it } from 'vitest';
import { metresPerPixel, objectsLineOf, reliefNote, roundRatio, scaleBar, scaleCounterOf, scaleHolds, scaleRatio, scaleRatioText, tilesLineOf, tilesText, walkPaceOf, walkScaleAt, WALK_MINUTES } from './scale';
import { fxDefaults } from './fx';

describe('the cartouche scale', () => {
  it('metres per pixel: the equator at zoom 0 is the Earth over 512 px; it halves with each zoom', () => {
    expect(metresPerPixel(0, 0)).toBeCloseTo(40075016.686 / 512, 6);
    expect(metresPerPixel(46.77, 15) / metresPerPixel(46.77, 16)).toBeCloseTo(2, 9);
  });
  it('a round distance near the target length; km past 1000 m', () => {
    const b = scaleBar(46.77, 15);
    // 90 px at Cluj, zoom 15, are ~147 m: 100 m is the nearer round distance.
    expect(b.metres).toBe(100);
    expect(b.px).toBeCloseTo(100 / metresPerPixel(46.77, 15), 9);
    expect(scaleBar(46.77, 11).label).toBe('2 km');
  });
});

describe('the scale bar on a tilted view (course audit, G3)', () => {
  it('holds on a view from above or nearly, not on a tilted one', () => {
    expect(scaleHolds(0)).toBe(true);
    expect(scaleHolds(15)).toBe(true);
    expect(scaleHolds(50)).toBe(false);
  });
});


describe('the scale 1:N at the frame centre (ministudy 6a, CSS 96 dpi)', () => {
  const lat = 46.7697;
  it('gives the ministudy table: the county, the city, the map at zoom 22, 1:1,000,000 at zoom 7.66', () => {
    expect(Math.round(scaleRatio(lat, 9.2))).toBeGreaterThan(344000);
    expect(Math.round(scaleRatio(lat, 9.2))).toBeLessThan(345100);
    expect(Math.round(scaleRatio(lat, 11.8) / 100)).toBe(568);
    expect(Math.round(scaleRatio(lat, 22))).toBe(48);
    expect(Math.abs(scaleRatio(lat, 7.66) / 1e6 - 1)).toBeLessThan(0.01);
  });
  it('rounds to two significant digits, never below 1:1', () => {
    expect(roundRatio(344519)).toBe(340000);
    expect(roundRatio(8745)).toBe(8700);
    expect(roundRatio(547)).toBe(550);
    expect(roundRatio(48.4)).toBe(48);
    expect(roundRatio(0.4)).toBe(1);
  });
  it('writes the number the language\'s way, with where it holds', () => {
    expect(scaleRatioText(lat, 9.2, 'en')).toBe("1:340,000 at the frame's centre");
    expect(scaleRatioText(lat, 9.2, 'ro')).toBe('1:340.000 în centrul cadrului');
    expect(scaleRatioText(lat, 22, 'en', true)).toBe('1:48');
  });
  it('is off unless the step asks, and reads the clip camera [lng, lat, zoom, bearing, pitch]', () => {
    expect(fxDefaults().scaleCounter).toEqual({ enabled: false, bare: false, tiles: false, object: false, rail: false, dataEnds: 0 });
    expect(scaleCounterOf({}, [23.59, lat, 9.2, 0, 0], 'en')).toBe('');
    expect(scaleCounterOf({ scaleCounter: { enabled: true } }, undefined, 'en')).toBe('');
    expect(scaleCounterOf({ scaleCounter: { enabled: true } }, [23.59, lat, 22, -20, 75], 'en')).toBe("1:48 at the frame's centre");
  });
});

describe('the tiles line under the scale counter', () => {
  it('names the tiles really drawn: generalised under 12, full detail up to 16 (our buildings and streets), overzoomed past it; the objects on a line of their own', () => {
    expect(tilesText(1.2, 'en')).toBe('tiles: zoom 1 · generalised');
    expect(tilesText(12.4, 'ro')).toBe('tile-uri: zoom 12 · mai fine');
    expect(tilesText(14.2, 'ro')).toBe('tile-uri: zoom 14 · detaliu complet');
    expect(tilesText(19.5, 'en')).toBe('tiles: zoom 16 · full detail');
    expect(objectsLineOf({ scaleCounter: { enabled: true, object: true } }, 'ro')).toBe('obiecte: puncte OpenStreetMap + detalii din teren (pozele mele)');
    expect(tilesLineOf({ scaleCounter: { enabled: true } }, [0, 46.77, 10, 0, 0], 'en')).toBe('');
    expect(tilesLineOf({ scaleCounter: { enabled: true, tiles: true } }, [0, 46.77, 10, 0, 0], 'en')).toBe('tiles: zoom 10 · generalised');
  });
});

describe('the zoom rail and the scale bar', () => {
  it('the rail runs from the Earth to 1:1 and puts a step\'s level note at its zoom once reached, kept after', async () => {
    const { railMarks, railNotes, railOf, scaleBarAt } = await import('./scale');
    const r = railMarks(46.77, 'en', 130);
    expect(r.top).toBeCloseTo(27.6, 1);
    expect(r.marks.map((m) => m.label)).toEqual(['Earth', 'country', "the map's data ends (1:130)", '1:1']);
    const steps = [{ cam: [0, 46.77, 9], path: [[0, 46.77, 11]], fx: { n: '01/05 · a · mapped' } }, { cam: [0, 46.77, 11], path: [[0, 46.77, 14]], fx: { n: '02/05 · b · mapped' } }];
    const note = (fx: unknown) => (fx as { n: string }).n;
    expect(railNotes(steps, 0, 10, note)).toEqual([]);
    expect(railNotes(steps, 0, 11, note).map((m) => m.z)).toEqual([11]);
    expect(railNotes(steps, 1, 12, note).map((m) => m.label)).toEqual(['01/05 · a · mapped']);
    expect(railNotes(steps, 1, 14, note)).toHaveLength(2);
    expect(railOf({ scaleCounter: { enabled: true } }, [0, 46.77, 10], 'en')).toBeNull();
    // a named level a step's note sits on keeps its tick, its label one line under the note's
    const rail = railOf({ scaleCounter: { enabled: true, rail: true, dataEnds: 130 } }, [0, 46.77, 21], 'en', [{ z: 20.6, label: '05/05 · x', major: true }])!;
    expect(rail.marks.find((m) => m.label.startsWith("the map's data"))?.below).toBe(true);
    // the bar: a round length near the target, centimetres at 1:1, the centre named on a tilted view
    expect(scaleBarAt(46.77, 14, 110, 'en').label).toBe('500 m'); // 110 px at 3.3 m a px: 360 m, nearest 500 (log)
    expect(scaleBarAt(46.77, 27.6, 110, 'en').label).toMatch(/cm$/);
    expect(scaleBarAt(46.77, 14, 110, 'en', 40).label).toBe("500 m at the frame's centre");
  });
});

// The walk scale beside the meter bar ("5 / 10 / 15 min" at the walking model's pace).
describe('the walk scale', () => {
  it('marks the ground walked in 5, 10 and 15 minutes at the manifest\'s pace, in px of the view', () => {
    const ws = walkScaleAt(46.7697, 12.2, 4.5)!;
    const m = metresPerPixel(46.7697, 12.2);
    expect(ws.px.map((p) => Math.round(p * m))).toEqual([375, 750, 1125]);   // 4.5 km/h = 75 m a minute
    expect(ws.labels).toEqual(['5', '10', '15 min']);
    expect([...WALK_MINUTES]).toEqual([5, 10, 15]);
    expect(ws.px[2]).toBeGreaterThan(60);   // readable at the walk step's zoom on a 1080p frame
  });
  it('is not drawn without a pace or on a tilted view', () => {
    expect(walkScaleAt(46.77, 12.2, null)).toBeNull();
    expect(walkScaleAt(46.77, 12.2, 0)).toBeNull();
    expect(walkScaleAt(46.77, 12.2, 4.5, 30)).toBeNull();
  });
  it('reads the pace from the manifest key the step names, never a typed number', () => {
    const m = { 'food-access': { stats: { walk_kmh: 4.5 } } };
    expect(walkPaceOf({ scaleBar: true, walkScale: 'food-access.walk_kmh' }, m)).toBe(4.5);
    expect(walkPaceOf({ scaleBar: true }, m)).toBeNull();
    expect(walkPaceOf({ walkScale: 'food-access.missing' }, m)).toBeNull();
    expect(walkPaceOf({ walkScale: 'food-access.walk_kmh' }, null)).toBeNull();
  });
});

describe('reliefNote', () => {
  it('says nothing without terrain, at 1 or within 5 % of it', () => {
    for (const x of [undefined, null, 0, Number.NaN, 1, 1.04, 0.96]) expect(reliefNote(x as number, 'en')).toBe('');
  });
  it('states the vertical exaggeration as a printed map does, in each language\'s number format', () => {
    expect(reliefNote(1.5, 'en')).toBe('relief ×1.5');
    expect(reliefNote(1.5, 'ro')).toBe('relief ×1,5');
    expect(reliefNote(2, 'en')).toBe('relief ×2');
    expect(reliefNote(1.25, 'en')).toBe('relief ×1.3');
  });
});
