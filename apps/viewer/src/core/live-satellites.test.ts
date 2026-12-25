import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { liveSource, liveSourcesFor, readLive, resetLiveReads, GIBS_TIER } from './live-source';
import { dailyImageryTiles, imageryDay } from './daily-imagery';
import { liveCurrentAt, liveState } from './live-status';
import { lodCap, parseTle, playSatellites, propagateTle, recordSatellites, satellitesSource, satPositions, spread, toElements, SATELLITES_TIER, SAT_CAPS, EARTH_OBS_CATNR } from './live-satellites';

const view = { bbox: [-180, -85, 180, 85] as [number, number, number, number] };
// The SGP4 verification case 00005 (Vallado et al., "Revisiting Spacetrack Report #3"): TEME position at the epoch.
const L1 = '1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753';
const L2 = '2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667';
const ISS = ['ISS (ZARYA)', '1 25544U 98067A   19156.50900463  .00003075  00000-0  59442-4 0  9992', '2 25544  51.6433  59.2583 0008217  16.4489 347.6017 15.49560532178208'] as const;
const GPS = ['GPS BIIR-2', '1 24876U 97035A   19156.50900463  .00000021  00000-0  00000+0 0  9990', '2 24876  55.4408 233.3562 0158128 276.2530  81.8056  2.00565440154413'] as const;
const tleText = (...s: (readonly string[])[]) => s.map((x) => x.join('\n')).join('\n') + '\n';
const epochOf = (l1: string, l2: string) => toElements([['X', l1, l2]], () => 'gnss')[0].epoch;
const issEpoch = epochOf(ISS[1], ISS[2]);
const answer = (map: Record<string, string>) => async (u: string) => {
  const set = /set=([\w-]+)/.exec(u)?.[1] ?? '';
  return map[set] !== undefined ? { ok: true, status: 200, text: async () => map[set] } : { ok: false, status: 502, text: async () => '' };
};
const good = answer({ stations: tleText(ISS), 'gps-ops': tleText(GPS), galileo: tleText(GPS) });
const proxy = 'https://proxy.example';

beforeEach(() => resetLiveReads());

describe('SGP4 (G3)', () => {
  it('puts the verification satellite where the published vector says, within 1 km, at its epoch', () => {
    const p = propagateTle(L1, L2, epochOf(L1, L2));
    expect(p).not.toBeNull();
    expect(Math.abs(p!.eci.x - 7022.46529266)).toBeLessThan(1);
    expect(Math.abs(p!.eci.y - -1400.08296755)).toBeLessThan(1);
    expect(Math.abs(p!.eci.z - 0.03995155)).toBeLessThan(1);
  });
  it('puts the ISS at about 400-430 km, inside its inclination', () => {
    for (const h of [0, 1, 3, 5]) {
      const p = propagateTle(ISS[1], ISS[2], new Date(issEpoch.getTime() + h * 3600000))!;
      expect(p.altKm).toBeGreaterThan(380);
      expect(p.altKm).toBeLessThan(440);
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(52);
      expect(Math.abs(p.lng)).toBeLessThanOrEqual(180);
    }
  });
  it('places nothing when the elements are more than three days from the moment (null over wrong)', () => {
    expect(propagateTle(ISS[1], ISS[2], new Date(issEpoch.getTime() + 3.1 * 86400000))).toBeNull();
    expect(propagateTle(ISS[1], ISS[2], new Date(issEpoch.getTime() + 2.9 * 86400000))).not.toBeNull();
    expect(propagateTle('1 garbage', '2 garbage', issEpoch)).toBeNull();
  });
  it('is deterministic for a fixed clock, whatever the order of the elements', () => {
    const items = toElements([ISS as unknown as [string, string, string], GPS as unknown as [string, string, string]], (_, id) => (id === 25544 ? 'iss' : 'gnss'));
    const when = new Date(issEpoch.getTime() + 3600000);
    const a = satPositions(items, when);
    expect(satPositions(items, when)).toEqual(a);
    expect(satPositions([...items].reverse(), when)).toEqual(a);
    expect(a.map((s) => s.group)).toEqual(['iss', 'gnss']);
  });
  it('caps by layer and by zoom, the ISS first', () => {
    expect(lodCap(1)).toBe(SAT_CAPS.iss + SAT_CAPS['earth-obs'] + SAT_CAPS.gnss);
    expect(lodCap(4)).toBeLessThan(lodCap(1));
    expect(lodCap(8)).toBeLessThan(lodCap(4));
    const many = Array.from({ length: 40 }, (_, i) => ({ ...toElements([ISS as unknown as [string, string, string]], () => 'gnss')[0], id: 100 + i }));
    expect(satPositions(many, issEpoch, 8)).toHaveLength(lodCap(8));
    expect(spread(Array.from({ length: 31 }, (_, i) => i), 4)).toEqual([0, 7, 15, 23]);
  });
  it('parses the tle format and skips what is not a set', () => {
    expect(parseTle(tleText(ISS, GPS) + 'junk\n')).toHaveLength(2);
    expect(parseTle('')).toEqual([]);
    expect(parseTle('<html>no</html>')).toEqual([]);
  });
});

describe('the satellites source (G3)', () => {
  it('is tier A, estimated, through the proxy, refreshed no more often than every 2 hours, with the CelesTrak credit', () => {
    const s = liveSource('satellites')!;
    expect(s.tier).toBe(SATELLITES_TIER);
    expect(s.tier).toBe('A');
    expect(s.kind).toBe('estimated');
    expect(s.access).toBe('proxy');
    expect(s.refreshSeconds).toBe(7200);
    expect(s.credit.text).toContain('CelesTrak');
    expect(s.credit.attribution).toMatch(/estimated/);
    expect(liveSourcesFor('commercial').map((x) => x.id)).toContain('satellites');
  });
  it('reads through the proxy only, the read time present, capped', async () => {
    const urls: string[] = [];
    const clock = new Date(issEpoch.getTime() + 1000);
    const src = satellitesSource({ proxy, now: () => clock, fetch: async (u) => { urls.push(u); return good(u); } });
    const snap = await readLive(src, view, null, () => clock);
    expect(snap?.readAt).toEqual(clock);
    expect(snap?.source).toBe('satellites');
    expect(snap!.items.length).toBeGreaterThanOrEqual(2);
    expect(snap!.items.length).toBeLessThanOrEqual(SAT_CAPS.iss + SAT_CAPS['earth-obs'] + SAT_CAPS.gnss);
    expect(urls.sort()).toEqual(['stations', 'resource', 'galileo', 'gps-ops'].map((s) => `${proxy}/live/satellites?set=${s}`).sort());
    for (const u of urls) expect(u).not.toMatch(/celestrak/);
    expect(liveCurrentAt(liveState('satellites'))).toEqual(clock);
  });
  it('answers null on a fetch failure (all four), offline, without a proxy, and with no usable elements', async () => {
    const t = new Date(issEpoch.getTime() + 1000);
    expect(await readLive(satellitesSource({ proxy, fetch: answer({}) }), view, null, () => t)).toBeNull();
    resetLiveReads();
    expect(await readLive(satellitesSource({ proxy, fetch: async () => { throw new Error('offline'); } }), view, null, () => new Date(t.getTime() + 60000))).toBeNull();
    expect(liveCurrentAt(liveState('satellites'))).toBeNull();
    resetLiveReads();
    expect(await readLive(satellitesSource({ proxy: '', fetch: good }), view, null, () => t)).toBeNull();
    resetLiveReads();
    expect(await readLive(satellitesSource({ proxy, fetch: answer({ stations: 'not tle', 'gps-ops': '', galileo: '' }) }), view, null, () => t)).toBeNull();
  });
  it('keeps what answered when one set fails, and says null for a past moment the elements do not reach', async () => {
    const t = new Date(issEpoch.getTime() + 1000);
    const part = await readLive(satellitesSource({ proxy, now: () => t, fetch: answer({ stations: tleText(ISS) }) }), view, null, () => t);
    expect(part?.items).toHaveLength(1);
    resetLiveReads();
    expect(await readLive(satellitesSource({ proxy, now: () => t, fetch: good }), view, new Date(issEpoch.getTime() - 10 * 86400000), () => t)).toBeNull();
  });
  it('plays a recorded snapshot to the same positions, with no call', async () => {
    const t = new Date(issEpoch.getTime() + 1000);
    const snap = (await readLive(satellitesSource({ proxy, now: () => t, fetch: good }), view, null, () => t))!;
    const fx = JSON.parse(JSON.stringify(recordSatellites(snap, t)));
    expect(playSatellites(fx)).toEqual(satPositions(snap.items, t).map(({ epoch, ...r }) => ({ ...r, epoch: new Date(epoch) })));
    expect(playSatellites(fx)).toEqual(playSatellites(fx));
  });
});

describe('CelesTrak sets and catalog numbers', () => {
  it('keeps the ISS from stations and only the wanted Sentinel / Landsat numbers from resource', async () => {
    const mk = (id: number) => ['SAT', `1 ${String(id).padStart(5, '0')}U 98067A   19156.50900463  .00003075  00000-0  59442-4 0  9992`, ISS[2]] as const;
    const t = new Date(issEpoch.getTime() + 1000);
    const f = answer({ stations: tleText(ISS, mk(48274)), resource: tleText(mk(40697), mk(11111), mk(39084)) });
    const snap = (await readLive(satellitesSource({ proxy, now: () => t, fetch: f }), view, null, () => t))!;
    expect(snap.items.map((i) => i.id).sort()).toEqual([25544, 39084, 40697]);
    expect(EARTH_OBS_CATNR).toContain(49260);
    expect(EARTH_OBS_CATNR).not.toContain(39634);
  });
});

describe('daily imagery (G10)', () => {
  it('is a tile source of the tier set once for GIBS, measured, with the NASA acknowledgment', () => {
    const s = liveSource('daily-imagery')!;
    expect(GIBS_TIER).toBe('A');
    expect(s.tier).toBe(GIBS_TIER);
    expect(liveSource('night-lights')!.tier).toBe(GIBS_TIER);
    expect(s.kind).toBe('measured');
    expect(s.delivery).toBe('tiles');
    expect(s.credit.attribution).toContain("NASA Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)");
    expect(liveSourcesFor('commercial').map((x) => x.id)).toEqual(expect.arrayContaining(['daily-imagery', 'night-lights']));
  });
  it('asks for the last complete UTC day, or the day of a past moment, with the GIBS path order', () => {
    expect(imageryDay(null, new Date('2026-11-18T00:30:00Z'))).toBe('2026-11-17');
    expect(imageryDay(new Date('2026-10-02T23:59:00Z'), new Date('2026-11-18T00:30:00Z'))).toBe('2026-10-02');
    const u = dailyImageryTiles('2026-11-17');
    expect(u).toMatch(/^https:\/\/gibs\.earthdata\.nasa\.gov\/wmts\/epsg3857\/best\/MODIS_Terra_CorrectedReflectance_TrueColor\/default\/2026-11-17\/GoogleMapsCompatible_Level9\/\{z\}\/\{y\}\/\{x\}\.jpg$/);
  });
});

describe('no keys (F2)', () => {
  it('has no key or token in the new files', () => {
    for (const f of ['live-satellites.ts', 'daily-imagery.ts']) {
      const t = readFileSync(join(__dirname, f), 'utf8');
      expect(t, f).not.toMatch(/[?&](api_?key|apikey|key|token|map_key|access_token)=/i);
      expect(t, f).not.toMatch(/VITE_[A-Z_]*(KEY|TOKEN|SECRET)/);
    }
  });
});
