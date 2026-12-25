// The nine projections of the burst, the vertical perspective globe, the choice between a morph and a
// dissolve, the plan with a burst and the catalog.
import { describe, expect, it } from 'vitest';
import { BURST, CONIC_PARALLELS, PROJECTIONS, PROJECTION_NAME, blendOf, bounds, burstSeconds, cassiniRaw, conicEquidistantRaw, eckert3Raw, eckert5Raw, isTorn, latSamples, limbRadius, mollweideRaw, morphAt, morphPoint, outline, perspective, polyconicRaw, project, robinsonRaw, sinusoidalRaw, stagesOf, transitionOf, vanDerGrintenRaw, withPoleLadder, type MorphPlan, type Projection } from '@orizont3d/core/projection-morph';
import { CATALOG, catalogOf } from './projection-catalog';

const R = Math.PI / 180;
const PTS: [number, number][] = [[45, 45], [-120, -60], [180, 85], [23.5899, 46.7697], [-75, 10]];
const D3: Record<string, [number, number][]> = {
  vanDerGrinten: [[0.7305205041956357, 0.8542261171655077], [-1.8098208212341615, -1.3623704216783663], [1.4030156646815894, 2.8108986900540254], [0.37962493788417406, 0.8840743543675335], [-1.3054646523519775, 0.176759976251608]],
  eckert3: [[0.6188208742773055, 0.6632502140885013], [-1.543476980914969, -0.8843336187846682], [1.762482781810944, 1.2528059599449468], [0.3223722463636628, 0.6893336341745551], [-1.1019946468490018, 0.1473889364641114]],
  eckert5: [[0.5912916358228985, 0.6927412418945618], [-1.3854824837891235, -0.9236549891927489], [1.5062352387276348, 1.3085112346897279], [0.3059406219433639, 0.7199844458008019], [-1.1457984897863598, 0.1539424981987915]],
  sinusoidal: [[0.5553603672697958, 0.7853981633974483], [-1.0471975511965979, -1.0471975511965976], [0.2738078411342047, 1.4835298641951802], [0.28200139089862275, 0.816285255169992], [-1.28911033419226, 0.17453292519943295]],
  mollweide: [[0.5698625125657871, 0.8372734721038477], [-1.220225775361123, -1.0781767455494924], [0.5850444683033432, 1.3836295539366434], [0.2928093749005485, 0.8671989049986208], [-1.1674299664061476, 0.19347990565739656]],
  polyconic: [[0.5272495422822987, 0.9356876714279148], [-0.560387583276216, -1.763468984516012], [0.001045876558894191, 1.658500939597869], [0.27779084193707726, 0.8582668069900934], [-1.278038118271956, 0.32041375975096964]],
  robinson: [[0.7038738340367932, 0.887691938782104], [-1.6725839287712057, -1.1705232421994858], [1.7976193163840797, 1.5553331564265152], [0.3649972457866124, 0.921958085050757], [-1.3029755530763667, 0.19758355844369213]],
  conicEquidistant: [[0.4794496194118671, 0.8763634735977641], [-2.643559064081456, 0.3969853475602221], [0.609335012593212, 2.0511842048469933], [0.24963888115002372, 0.840901899145932], [-1.1233061242976088, 0.5374576821560624]],
};
const RAW: Record<string, (l: number, p: number) => [number, number]> = { vanDerGrinten: vanDerGrintenRaw, eckert3: eckert3Raw, eckert5: eckert5Raw, sinusoidal: sinusoidalRaw, mollweide: mollweideRaw, polyconic: polyconicRaw, robinson: robinsonRaw, conicEquidistant: conicEquidistantRaw(0, Math.PI / 3) };
/** The length of a line of lng / lat points on a map. */
const lengthOn = (p: Projection, pts: [number, number][]) => { let s = 0; for (let i = 1; i < pts.length; i++) { const a = project(p, pts[i - 1][0], pts[i - 1][1]), b = project(p, pts[i][0], pts[i][1]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const equator = (from: number, to: number, step = 0.25): [number, number][] => { const out: [number, number][] = []; for (let l = from; l <= to + 1e-9; l += step) out.push([l, 0]); return out; };

describe('the nine projections of the burst', () => {
  it('each raw function gives d3\'s own values on five points', () => {
    expect(Object.keys(D3)).toHaveLength(8);
    for (const [name, want] of Object.entries(D3)) PTS.forEach(([l, p], i) => {
      const got = RAW[name](l * R, p * R);
      expect(got[0], `${name} x at ${l}, ${p}`).toBeCloseTo(want[i][0], 9); expect(got[1], `${name} y at ${l}, ${p}`).toBeCloseTo(want[i][1], 9);
    });
  });
  it('the equidistant conic stands on the equator and 60 N, d3-geo\'s default parallels', () => {
    expect(CONIC_PARALLELS).toEqual([0, 60]);
    PTS.forEach(([l, p], i) => { const got = project('conicEquidistant', l, p); expect(got[0]).toBeCloseTo(D3.conicEquidistant[i][0], 9); expect(got[1]).toBeCloseTo(D3.conicEquidistant[i][1], 9); });
  });
  it('every map with a straight equator has it 2 pi long, the whole map scaled by one factor', () => {
    for (const p of ['vanDerGrinten', 'eckert3', 'eckert5', 'sinusoidal', 'mollweide', 'polyconic', 'robinson'] as const) {
      expect(project(p, 180, 0)[0] - project(p, -180, 0)[0], p).toBeCloseTo(2 * Math.PI, 9);
      expect(project(p, 77, 0)[1], p).toBeCloseTo(0, 12);
      // one factor for x and y: the scaled point over the raw one is the same number on both axes
      const raw = RAW[p](40 * R, 35 * R), got = project(p, 40, 35);
      expect(got[0] / raw[0], p).toBeCloseTo(got[1] / raw[1], 12);
    }
  });
  it('the equidistant conic: the equator, a standard parallel, is an arc 2 pi long; the other standard parallel and the meridians are true too', () => {
    expect(lengthOn('conicEquidistant', equator(-180, 180))).toBeCloseTo(2 * Math.PI, 4);
    const at60: [number, number][] = equator(-180, 180).map(([l]) => [l, 60]);
    expect(lengthOn('conicEquidistant', at60)).toBeCloseTo(2 * Math.PI * Math.cos(60 * R), 4);
    for (const lng of [-150, 0, 80]) { const a = project('conicEquidistant', lng, -40), b = project('conicEquidistant', lng, 70); expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(110 * R, 9); }
  });
  it('Cassini: the plate carrée turned a quarter, at the unit sphere\'s scale: the central meridian and every line across it true, the equator 2 pi in its pieces', () => {
    // along the central meridian, y is the latitude; across it at the equator, x is the longitude
    expect(project('cassini', 0, 50)).toEqual([0, expect.closeTo(50 * R, 12)]);
    expect(project('cassini', 60, 0)[0]).toBeCloseTo(60 * R, 12);
    // the same as the plate carrée of the sphere turned so that the point (90 E, 0) is its north pole
    for (const [l, p] of PTS) {
      const v = [Math.cos(p * R) * Math.cos(l * R), Math.cos(p * R) * Math.sin(l * R), Math.sin(p * R)]; // x to (0, 0), y to (90 E, 0), z north
      const [x, y] = cassiniRaw(l * R, p * R);
      expect(x).toBeCloseTo(Math.asin(v[1]), 12); expect(y).toBeCloseTo(Math.atan2(v[2], v[0]), 12);
    }
    // the equator: the near half across the middle, the far half along the cut (the top edge here), 2 pi in all
    const near = lengthOn('cassini', equator(-90, 90)), far = lengthOn('cassini', equator(-180, -90.25)) + lengthOn('cassini', equator(90.25, 180));
    expect(near).toBeCloseTo(Math.PI, 9); expect(near + far).toBeCloseTo(2 * Math.PI, 1);
    expect(bounds('cassini')).toEqual([-Math.PI / 2, Math.PI / 2, -Math.PI, Math.PI]);
    // a line across the central meridian (a great circle through the two side points) keeps its length: 30 degrees of it
    const a = project('cassini', 0, 40), b = cassiniRaw(Math.atan2(Math.sin(30 * R), Math.cos(30 * R) * Math.cos(40 * R)), Math.asin(Math.cos(30 * R) * Math.sin(40 * R)));
    expect(b[1]).toBeCloseTo(a[1], 9); expect(b[0] - a[0]).toBeCloseTo(30 * R, 9);
  });
  it('sinusoidal and Mollweide are equal-area: a strip between two parallels has the sphere\'s area times one constant', () => {
    for (const p of ['sinusoidal', 'mollweide'] as const) {
      const strip = (lat0: number, lat1: number) => {
        let a = 0;
        for (let i = 0; i < 400; i++) { const lat = lat0 + ((lat1 - lat0) * i) / 400, next = lat0 + ((lat1 - lat0) * (i + 1)) / 400; a += (project(p, 180, lat)[0] + project(p, 180, next)[0]) * (project(p, 0, next)[1] - project(p, 0, lat)[1]); }
        return a / (2 * Math.PI * (Math.sin(lat1 * R) - Math.sin(lat0 * R)));
      };
      expect(strip(0, 10), p).toBeCloseTo(strip(60, 70), 3); expect(strip(0, 10), p).toBeCloseTo(strip(75, 85), 3);
    }
  });
  it('every map is finite everywhere, the origin at the origin, inside its own box', () => {
    for (const p of BURST) {
      const b = bounds(p);
      expect(project(p, 0, 0)[0]).toBeCloseTo(0, 12); expect(project(p, 0, 0)[1]).toBeCloseTo(0, 12);
      let bad = '';
      for (let lng = -180; lng <= 180; lng += 3) for (let lat = -90; lat <= 90; lat += 3) {
        const [x, y] = project(p, lng, lat);
        if (!Number.isFinite(x) || !Number.isFinite(y)) bad ||= `${lng}, ${lat} not finite`;
        else if (x < b[0] - 1e-9 || x > b[1] + 1e-9 || y < b[2] - 1e-9 || y > b[3] + 1e-9) bad ||= `${lng}, ${lat} outside`;
      }
      expect(bad, p).toBe('');
    }
  });
});

describe('the vertical perspective globe', () => {
  const CLUJ = [23.5899, 46.7697, 4.5] as const;
  it('is Snyder\'s near-side perspective: true scale at the centre, the horizon where cos c = 1 / P, the limb sqrt((P - 1) / (P + 1))', () => {
    const c = perspective(CLUJ[0], CLUJ[1], CLUJ);
    expect(c.x).toBeCloseTo(0, 12); expect(c.y).toBeCloseTo(0, 12); expect(c.near).toBe(true);
    const near = perspective(CLUJ[0], CLUJ[1] + 0.001, CLUJ);
    expect(near.y / (0.001 * R)).toBeCloseTo(1, 5); // true scale at the centre
    // a point c degrees from the centre along its meridian: r = (P - 1) sin c / (P - cos c)
    for (const deg of [10, 40, 70]) { const o = perspective(CLUJ[0], CLUJ[1] - deg, CLUJ); expect(o.near).toBe(true); expect(Math.hypot(o.x, o.y)).toBeCloseTo((3.5 * Math.sin(deg * R)) / (4.5 - Math.cos(deg * R)), 12); }
    const horizon = Math.acos(1 / 4.5) / R;
    expect(perspective(CLUJ[0], CLUJ[1] - (horizon - 0.01), CLUJ).near).toBe(true);
    expect(perspective(CLUJ[0], CLUJ[1] - (horizon + 0.01), CLUJ).near).toBe(false);
    expect(Math.hypot(perspective(CLUJ[0], CLUJ[1] - horizon + 1e-7, CLUJ).x, perspective(CLUJ[0], CLUJ[1] - horizon + 1e-7, CLUJ).y)).toBeCloseTo(limbRadius(4.5), 6);
  });
  it('holds the hidden side on the limb, never outside it, never NaN; from very far it is the orthographic globe', () => {
    for (let lng = -180; lng <= 180; lng += 7) for (let lat = -90; lat <= 90; lat += 5) {
      const o = perspective(lng, lat, CLUJ), r = Math.hypot(o.x, o.y);
      expect(r).toBeLessThanOrEqual(limbRadius(4.5) + 1e-12);
      if (!o.near) expect(r).toBeCloseTo(limbRadius(4.5), 12);
    }
    expect(perspective(CLUJ[0] - 180, -CLUJ[1], CLUJ)).toEqual({ x: 0, y: -limbRadius(4.5), near: false });
    const farEye = project('perspective', 60, 20, [23.5899, 46.7697, 1e9]), ortho = project('orthographic', 60, 20, [23.5899, 46.7697]);
    expect(farEye[0]).toBeCloseTo(ortho[0], 7); expect(farEye[1]).toBeCloseTo(ortho[1], 7);
  });
});

describe('morph or dissolve', () => {
  const SEQ: Projection[] = ['mercator', ...BURST, 'naturalEarth', 'equalEarth', 'perspective'];
  it('decides by two measures: a map cut inside the net, or a cell of the net turned over by the blend', () => {
    // only Cassini's strip is cut inside the net (along the far half of the equator)
    expect(BURST.filter(isTorn)).toEqual(['cassini']);
    for (const p of ['mercator', 'naturalEarth', 'equalEarth', 'equirectangular'] as const) expect(isTorn(p), p).toBe(false);
    const kinds = SEQ.slice(1).map((b, i) => transitionOf(SEQ[i], b));
    expect(kinds).toEqual(['morph', 'morph', 'morph', 'morph', 'morph', 'dissolve', 'dissolve', 'dissolve', 'dissolve', 'morph', 'morph', 'morph']);
    // why: into and out of Cassini the map is torn; the conic and the polyconic fold cells over on the way
    expect(blendOf('mollweide', 'cassini').torn).toBe(true); expect(blendOf('cassini', 'conicEquidistant').torn).toBe(true);
    expect(blendOf('conicEquidistant', 'polyconic')).toMatchObject({ torn: false }); expect(blendOf('conicEquidistant', 'polyconic').folds).toBeGreaterThan(0);
    expect(blendOf('polyconic', 'robinson').folds).toBeGreaterThan(0);
    // the changes that were morphs before the burst still are, with no cell folded
    for (const [a, b] of [['mercator', 'naturalEarth'], ['naturalEarth', 'equalEarth'], ['robinson', 'naturalEarth']] as const) expect(blendOf(a, b)).toEqual({ torn: false, folds: 0 });
    expect(transitionOf('equalEarth', 'orthographic')).toBe('morph'); expect(transitionOf('cassini', 'cassini')).toBe('morph');
  });
  it('a morph turns no cell over on the way: checked on the blend itself, on a finer net than the measure\'s', () => {
    for (let i = 1; i < SEQ.length - 1; i++) {
      const a = SEQ[i - 1], b = SEQ[i];
      if (transitionOf(a, b) !== 'morph') continue;
      for (const t of [0.2, 0.5, 0.8]) {
        // every 5 degree cell keeps its side up (east to the right of north)
        let turned = 0;
        for (let lng = -180; lng < 180; lng += 5) for (let lat = -85; lat < 85; lat += 5) {
          const q = [[lng, lat], [lng + 5, lat], [lng + 5, lat + 5], [lng, lat + 5]].map(([x, y]) => morphPoint(a, b, x, y, t));
          let s = 0; for (let k = 0; k < 4; k++) s += q[k][0] * q[(k + 1) % 4][1] - q[(k + 1) % 4][0] * q[k][1];
          if (s < 0) turned++;
        }
        expect(turned, `${a} > ${b} at ${t}`).toBe(0);
      }
    }
  });
  it('samples the meridians and the land\'s edge finer near the poles, so Van der Grinten\'s outer circle is drawn round (under a third of a pixel off, on a map 600 px across)', () => {
    const ring = outline(3), px = 300 / Math.PI;
    let off = 0;
    for (let i = 1; i < ring.length; i++) {
      const u = project('vanDerGrinten', ring[i - 1][0], ring[i - 1][1]), v = project('vanDerGrinten', ring[i][0], ring[i][1]);
      expect(Math.hypot(u[0], u[1])).toBeCloseTo(Math.PI, 6); // the outline is the circle of radius pi
      off = Math.max(off, (Math.PI - Math.hypot((u[0] + v[0]) / 2, (u[1] + v[1]) / 2)) * px); // how far a chord's middle is inside it
    }
    expect(off).toBeLessThan(0.34);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(latSamples(3).filter((l) => l % 3 === 0)).toHaveLength(61);
    // the land's closing edge on the 180 meridian gets the same ladder; other edges are left as they are
    expect(withPoleLadder([180, -84.71, 180, -90, -180, -90, -180, -84.71, 0, -80])).toEqual([180, -84.71, 180, -85.5, 180, -87, 180, -88, 180, -88.8, 180, -89.4, 180, -89.7, 180, -89.9, 180, -89.97, 180, -89.99, 180, -89.999, 180, -90, -180, -90,
      -180, -89.999, -180, -89.99, -180, -89.97, -180, -89.9, -180, -89.7, -180, -89.4, -180, -88.8, -180, -88, -180, -87, -180, -85.5, -180, -84.71, 0, -80]);
  });
});

describe('the plan with a burst', () => {
  const PLAN: MorphPlan = { stages: ['mercator', 'naturalEarth', 'equalEarth', 'perspective'], lead: 4.3, tail: 1.2, moving: 0.55, burst: [...BURST], burstEach: 0.7, burstMoving: 0.6 };
  const D = 24;
  it('holds the first map, runs the nine one after another, then the named changes as before, the first leaving from the burst\'s last map', () => {
    expect(burstSeconds(PLAN)).toBeCloseTo(6.3, 12);
    expect(morphAt(0, D, PLAN, false)).toEqual({ a: 'mercator', b: 'vanDerGrinten', t: 0, stage: 0, burst: 0 });
    expect(morphAt(4.3, D, PLAN, false)).toMatchObject({ a: 'mercator', b: 'vanDerGrinten', t: 0 });
    BURST.forEach((p, i) => {
      const from = 4.3 + i * 0.7;
      expect(morphAt(from + 0.21, D, PLAN, false)).toMatchObject({ a: i ? BURST[i - 1] : 'mercator', b: p, stage: 0, burst: i });
      expect(morphAt(from + 0.21, D, PLAN, false)!.t).toBeCloseTo(0.5, 9);
      expect(morphAt(from + 0.5, D, PLAN, false)).toMatchObject({ b: p, t: 1 }); // held on arrival
    });
    const each = (D - 4.3 - 6.3 - 1.2) / 3;
    expect(morphAt(10.6 + 1e-6, D, PLAN, false)).toMatchObject({ a: 'robinson', b: 'naturalEarth', burst: -1 });
    expect(morphAt(10.6 + each * 0.8, D, PLAN, false)).toEqual({ a: 'robinson', b: 'naturalEarth', t: 1, stage: 1, burst: -1 });
    expect(morphAt(10.6 + each * 1.3, D, PLAN, false)).toMatchObject({ a: 'naturalEarth', b: 'equalEarth' });
    expect(morphAt(D, D, PLAN, false)).toEqual({ a: 'equalEarth', b: 'perspective', t: 1, stage: 3, burst: -1 });
  });
  it('goes forward only, the same second the same state; stills only under reduced motion; without a burst it is the plan as before', () => {
    const seq = ['mercator', ...BURST, 'naturalEarth', 'equalEarth', 'perspective'];
    let prev = -1;
    for (let s = 0; s <= D; s += 0.02) { const st = morphAt(s, D, PLAN, false)!, at = seq.indexOf(st.b) - 1 + st.t; expect(at).toBeGreaterThanOrEqual(prev - 1e-12); prev = at; expect(seq.indexOf(st.b) - seq.indexOf(st.a)).toBe(1); }
    for (let s = 0; s <= D; s += 0.05) expect([0, 1]).toContain(morphAt(s, D, PLAN, true)!.t);
    const plain = { ...PLAN, burst: [] };
    expect(burstSeconds(plain)).toBe(0);
    for (let s = 0; s <= 16.8; s += 0.1) expect(morphAt(s, 16.8, { ...plain, lead: 3.4 }, false)).toEqual(morphAt(s, 16.8, { stages: PLAN.stages, lead: 3.4, tail: 1.2, moving: 0.55 }, false));
  });
  it('reads every id from a list', () => { expect(stagesOf(BURST.join(','))).toEqual(BURST); expect(stagesOf('')).toEqual([]); });
});

describe('the catalog', () => {
  it('lists the thirteen, each once, with a name and a note in both languages and a credit', () => {
    expect(CATALOG.map((e) => e.id)).toEqual(['mercator', 'naturalEarth', 'equalEarth', 'perspective', ...BURST]);
    for (const e of CATALOG) {
      expect(PROJECTIONS).toContain(e.id);
      for (const lang of ['en', 'ro'] as const) { expect(e.name[lang].length).toBeGreaterThan(3); expect(e.keepsNote[lang].length).toBeGreaterThan(40); expect(e.keepsNote[lang]).not.toMatch(/[\u2013\u2014]| - /); expect(e.keepsNote[lang]).not.toMatch(/\d/); }
      expect(e.keepsNote.en).not.toMatch(/\b(centre|colour|grey|metre)\b/i);
      expect(e.keepsNote.ro).not.toMatch(/[şţ]/);
      expect(e.author.length).toBeGreaterThan(3); expect(e.credit.length).toBeGreaterThan(3);
      expect(e.year === null || (Number.isInteger(e.year) && e.year > 1500 && e.year < 2027)).toBe(true);
      expect(PROJECTION_NAME[e.id]).toBeDefined();
      expect(project(e.id, 23.5899, 46.7697).every(Number.isFinite)).toBe(true);
      expect(morphPoint('mercator', e.id, 23.5899, 46.7697, 0.5).every(Number.isFinite)).toBe(true);
      expect(catalogOf(e.id)).toBe(e);
    }
  });
  it('classes each by what it keeps', () => {
    const keeps = Object.fromEntries(CATALOG.map((e) => [e.id, e.keeps]));
    expect(keeps).toEqual({ mercator: 'conformal', naturalEarth: 'compromise', equalEarth: 'equal-area', perspective: 'perspective', vanDerGrinten: 'compromise', eckert3: 'compromise', eckert5: 'compromise',
      sinusoidal: 'equal-area', mollweide: 'equal-area', cassini: 'equidistant', conicEquidistant: 'equidistant', polyconic: 'compromise', robinson: 'compromise' });
    // the ones that are neither conformal nor equal-area say so in words
    for (const e of CATALOG) if (e.keeps !== 'conformal' && e.keeps !== 'equal-area') expect(e.keepsNote.en, e.id).toMatch(/[Nn]either conformal nor equal-area/);
    // what the notes claim, measured: the poles of Eckert III and V are half the equator; Mollweide is twice as wide as tall
    for (const p of ['eckert3', 'eckert5'] as const) expect(project(p, 180, 90)[0]).toBeCloseTo(Math.PI / 2, 9);
    const m = bounds('mollweide');
    expect((m[1] - m[0]) / (m[3] - m[2])).toBeCloseTo(2, 6);
    // sinusoidal and polyconic: every parallel at its true length, the central meridian true
    for (const p of ['sinusoidal', 'polyconic'] as const) {
      const par: [number, number][] = equator(-180, 180).map(([l]) => [l, 50]);
      expect(lengthOn(p, par), p).toBeCloseTo(2 * Math.PI * Math.cos(50 * R), 4);
      expect(project(p, 0, 65)[1], p).toBeCloseTo(65 * R, 12);
    }
  });
});
