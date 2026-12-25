// C10b: the one license gate, level by level, profile by profile, path by path; the reasons in English and Romanian;
// the credits an allowed output carries; the adapters of each output path (outputs.ts).
import { describe, expect, it } from 'vitest';
import type { OdModule } from '../module';
import { licenseGate as oneSource } from '../profile';
import type { Place } from '../types';
import { creditLine, D_ON_PUBLIC, licenseGate, OUTPUT_PATHS, OUTPUT_PROFILES, outputProfileOf, withheldLines, type OutputPath, type OutputProfile, type OutputTier } from '@orizont3d/core/licence/output-gate';
import { placeDataSources, gateClip, gateLayers, gateModules, gateShareLink, placeSources } from './outputs';

const src = (tier: OutputTier | null, over = {}) => ({ id: `s-${tier}`, text: `Source ${tier}`, license: tier === 'B' ? 'CC BY-NC 4.0' : 'CC BY 4.0', tier, url: 'https://example.org/s', ...over });

/** The rule, written out: allowed (true), allowed with the mark ('mark') or the withheld code. */
function want(tier: OutputTier | null, profile: OutputProfile, path: OutputPath): true | 'mark' | string {
  if (profile === 'private') return tier === 'A' || tier === 'C' ? true : 'mark';
  if (tier === null || tier === 'D') return 'unconfirmed';
  if (path === 'public-repo' && (tier === 'C' || tier === 'U')) return 'not-in-repo';
  if (tier === 'B') return profile === 'public-commercial' || path === 'public-repo' ? 'non-commercial' : 'mark';
  if (tier === 'U') return 'mark';
  return true;
}

describe('the decision table: 6 levels x 3 profiles x 11 paths', () => {
  it('D is blocked on the public profiles', () => expect(D_ON_PUBLIC).toBe('blocked'));
  for (const tier of ['A', 'B', 'C', 'D', 'U', null] as const) for (const profile of OUTPUT_PROFILES) for (const path of OUTPUT_PATHS) {
    const w = want(tier, profile, path);
    it(`${tier ?? 'no tier'} / ${profile} / ${path} -> ${w}`, () => {
      const r = licenseGate([src(tier)], profile, path);
      if (w === true || w === 'mark') {
        expect(r.ok).toBe(true);
        expect(r.allowed[0].credit).toBe(creditLine(src(tier)));
        expect(r.credits).toEqual([creditLine(src(tier))]);
        expect(!!r.allowed[0].notice).toBe(w === 'mark');
      } else {
        expect(r.ok).toBe(false);
        expect(r.withheld[0].code).toBe(w);
        expect(r.credits).toEqual([]);
      }
    });
  }
});

describe('the reasons and the credits', () => {
  it('a withheld source carries its reason in English and Romanian, naming the source and the output', () => {
    const r = licenseGate([src('D', { text: 'FEMA via Esri' })], 'public-free', 'video');
    expect(r.withheld[0].reason.en).toBe('FEMA via Esri: left out of the clip, its license is not confirmed yet (level D).');
    expect(r.withheld[0].reason.ro).toBe('FEMA via Esri nu intră în clip: licența sursei nu e confirmată încă (nivel D).');
    expect(withheldLines(r, 'ro')).toEqual([r.withheld[0].reason.ro]);
    const b = licenseGate([src('B')], 'public-commercial', 'data');
    expect(b.withheld[0].reason.en).toMatch(/non-commercial use only \(level B\)/);
    expect(b.withheld[0].reason.ro).toMatch(/doar uz necomercial \(nivel B\)/);
  });
  it('a non-commercial license on tier A counts as B; a non-commercial input too', () => {
    expect(licenseGate([src('A', { license: 'CC BY-NC-SA 4.0' })], 'public-commercial').withheld[0].code).toBe('non-commercial');
    expect(licenseGate([src('A', { nonCommercial: true })], 'public-commercial').withheld[0].code).toBe('non-commercial');
    expect(licenseGate([src('A', { license: 'CC BY-NC-SA 4.0' })], 'public-free').allowed[0].notice?.en).toMatch(/Non-commercial/);
  });
  it('a private source never leaves on a public profile; on the private one it does', () => {
    expect(licenseGate([src('A', { private: true })], 'public-free', 'image').withheld[0].code).toBe('private');
    expect(licenseGate([src('A', { private: true })], 'private', 'image').ok).toBe(true);
  });
  it('a source with no name or no license does not leave (outside the panel)', () => {
    expect(licenseGate([src('A', { text: '' })], 'public-free', 'data').withheld[0].code).toBe('no-source');
    expect(licenseGate([src('A', { license: ' ' })], 'public-free', 'data').withheld[0].code).toBe('no-license');
    expect(licenseGate([src('A', { license: ' ' })], 'public-free', 'view').ok).toBe(true);
  });
  it('each source once; the credits in order; the marks per language', () => {
    const r = licenseGate([src('A'), src('B'), src('A'), src('D')], 'public-free', 'image');
    expect(r.allowed.map((a) => a.tier)).toEqual(['A', 'B']);
    expect(r.credits).toEqual(['Source A (CC BY 4.0), https://example.org/s', 'Source B (CC BY-NC 4.0), https://example.org/s']);
    expect(r.notices.en).toEqual(['Non-commercial data, source Source B']);
    expect(r.notices.ro).toEqual(['Date pentru uz necomercial, sursa Source B']);
    expect(r.withheld.map((w) => w.tier)).toEqual(['D']);
  });
  it('the build profiles and a project use map onto the gate profiles', () => {
    expect(outputProfileOf('public')).toBe('public-free');
    expect(outputProfileOf('commercial')).toBe('public-commercial');
    expect(outputProfileOf('private')).toBe('private');
    expect(outputProfileOf(undefined)).toBe('public-free');
  });
});

describe('core/profile.ts licenseGate is an adapter of the one gate (same answers)', () => {
  for (const tier of ['A', 'B', 'C', 'D', undefined] as const) for (const profile of ['public', 'commercial'] as const) {
    it(`${tier ?? 'no tier'} / ${profile}`, () => {
      const a = oneSource({ tier, license: 'L' }, profile);
      expect(a.allowed).toBe(licenseGate([{ id: 'x', tier, license: 'L' }], outputProfileOf(profile), 'view').ok);
      expect(a.allowed).toBe(profile === 'public' ? tier !== 'D' && tier !== undefined : tier === 'A' || tier === 'C');
    });
  }
});

// ---- the adapters of the output paths ----
const place = {
  id: 'p', type: 'oras', name: { en: 'P', ro: 'P' }, country: 'RO', center: [0, 0], modules: ['open', 'held', 'nc'],
  credits: { osm: { text: 'OpenStreetMap contributors', license: 'ODbL-1.0', tier: 'A' }, d: { text: 'Unconfirmed map', license: 'not stated', tier: 'D' }, b: { text: 'NC data', license: 'CC BY-NC 4.0', tier: 'B' }, sec: { text: 'Secret', license: 'own', tier: 'A' } },
  sources: { roads: { kind: 'vector', url: 'x', credit: 'osm' }, mine: { kind: 'geojson', url: 'y', credit: 'sec', private: true } },
} as unknown as Place;
const mod = (id: string, credits: string[]) => ({ id, credits: () => credits }) as unknown as OdModule;
const open = mod('open', ['osm']), held = mod('held', ['osm', 'd']), nc = mod('nc', ['b']);

describe('outputs.ts: each path asks the gate', () => {
  it('placeSources: the place text, license, tier, link from the credit itself; an unknown key has no tier', () => {
    const s = placeSources(place, ['osm', 'sec', 'nope']);
    expect(s[0]).toMatchObject({ id: 'osm', text: 'OpenStreetMap contributors', license: 'ODbL-1.0', tier: 'A' });
    expect(s[1].private).toBeUndefined();
    expect(s[2]).toEqual({ id: 'nope', tier: null });
    expect(licenseGate(s, 'public-free', 'data').withheld.map((w) => w.code)).toEqual(['no-source']);
    expect(licenseGate(s, 'public-free', 'view').withheld.map((w) => w.code)).toEqual(['unconfirmed']);
  });
  it('placeDataSources: a private data file is its own withheld source; a public file is its credit', () => {
    const s = placeDataSources(place, ['roads', 'mine', 'nope']);
    expect(s.map((x) => x.id)).toEqual(['osm', 'source:mine']);
    expect(s[1]).toMatchObject({ text: 'Secret', tier: 'A', private: true });
    expect(licenseGate(s, 'public-free', 'data').withheld.map((w) => w.code)).toEqual(['private']);
  });
  it('a public A source shared with a private module stays public: only the module that draws the private file is held', () => {
    const drawsMine = { id: 'draws-mine', credits: () => ['sec'], requires: ['mine'] } as unknown as OdModule;
    const usesSec = { id: 'uses-sec', credits: () => ['sec'], requires: [] } as unknown as OdModule;
    const free = gateModules([usesSec], place, 'public-free', 'video');
    expect(free.ok).toBe(true);
    expect(free.credits).toEqual(['Secret (own)']);
    const both = gateModules([usesSec, drawsMine], place, 'public-free', 'video');
    expect(both.heldModules).toEqual(['draws-mine']);
    expect(both.withheld.map((w) => [w.source.id, w.code])).toEqual([['source:mine', 'private']]);
    expect(gateModules([drawsMine], place, 'private', 'video').ok).toBe(true);
  });
  it('gateModules: image / print name the module that holds a withheld source', () => {
    for (const path of ['image', 'print'] as const) {
      const r = gateModules([open, held, nc], place, 'public-free', path);
      expect(r.ok).toBe(false);
      expect(r.heldModules).toEqual(['held']);
      expect(r.credits).toEqual(['OpenStreetMap contributors (ODbL-1.0)', 'NC data (CC BY-NC 4.0)']);
      expect(gateModules([open, held, nc], place, 'public-commercial', path).heldModules).toEqual(['held', 'nc']);
    }
  });
  it('gateShareLink: the link and the embed lose the held layers and the story that draws them', () => {
    const r = gateShareLink('https://x.org/?place=p&m=open,held,nc&story=s1', [open, held, nc], place, 'public-free');
    expect(new URL(r.href).searchParams.get('m')).toBe('open,nc');
    expect(new URL(r.href).searchParams.has('story')).toBe(false);
    expect(r.withheld[0].reason.en).toMatch(/left out of the shared link/);
    const e = gateShareLink('https://x.org/?story=s1&m=held', [held], place, 'public-free', 'embed');
    expect(new URL(e.href).searchParams.has('m')).toBe(false);
    expect(new URL(e.href).searchParams.get('place')).toBe('p');
    expect(e.withheld[0].reason.en).toMatch(/embed code/);
    const clean = 'https://x.org/?place=p&m=open';
    expect(gateShareLink(clean, [open], place, 'public-free').href).toBe(clean);
  });
  it('gateClip: every step and the effects of the clip', () => {
    const story = { place: 'p', modules: ['open'], steps: [{ modules: ['open'] }, { modules: ['held'] }] } as never;
    const r = gateClip(story, { p: place }, { open, held }, 'public-free');
    expect(r.path).toBe('video');
    expect(r.withheld.map((w) => w.source.id)).toEqual(['d']);
    expect(gateClip({ place: 'p', modules: ['open'], steps: [{}] } as never, { p: place }, { open }, 'public-free', ['b']).ok).toBe(true);
    expect(gateClip({ place: 'p', modules: ['open'], steps: [{}] } as never, { p: place }, { open }, 'public-commercial', ['b']).ok).toBe(false);
  });
  it('gateLayers: a data export by its layer lines', () => {
    const r = gateLayers([{ id: 'a', name: 'Trees', source: 'City', license: 'CC0', tier: 'A' }, { id: 'f', name: 'Floods', source: 'FEMA via Esri', license: '?', tier: 'D' }], 'public-free', 'qgis');
    expect(r.allowed.map((a) => a.credit)).toEqual(['City (CC0)']);
    expect(r.withheld[0].reason.en).toBe('FEMA via Esri: left out of the QGIS project, its license is not confirmed yet (level D).');
  });
});
