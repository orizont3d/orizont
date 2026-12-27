// @vitest-environment happy-dom
// The step's lift doubles the terrain, so the map drew 2.6. Now one relief line in the box, the map's own number
// (scene.relief, the words of the map's foot), following the terrain as it changes; the Video's scales line is not
// drawn on the reading's map.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildLegend } from '@orizont3d/maplibre-story/layout/legend.js';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';

const here = dirname(fileURLToPath(import.meta.url));
const EX = resolve(process.env.HOME ?? '', 'suns/work/orizont3d/maplibre-story-examples');
const read = (p: string) => readFileSync(join(here, p), 'utf8');

function stage(story: { steps: unknown[] }, place: object, relief: () => string, note: string | null, fill: (x: string) => string | null = (x) => x, lang: 'en' | 'ro' = 'en') {
  const on: Record<string, ((e: { index: number }) => void)[]> = {}, mapOn: Record<string, (() => void)[]> = {};
  const player = { index: 0, on: (k: string, f: (e: { index: number }) => void) => { (on[k] ??= []).push(f); } };
  const map = { on: (k: string, f: () => void) => { (mapOn[k] ??= []).push(f); } };
  const scene = { relief, buildings: () => null, fill };
  const box = document.createElement('div'); document.body.append(box);
  buildLegend(box, map, player, story, place, lang, () => story.steps.map(() => ({ scale: note, source: null })), scene);
  return { box, go: (i: number) => { player.index = i; for (const f of on.step ?? []) f({ index: i }); }, terrain: () => { for (const f of mapOn.terrain ?? []) f(); } };
}
const reliefLines = (box: HTMLElement) => [...box.querySelectorAll('.lg-note')].map((p) => p.textContent ?? '').filter((t) => /relief ×/.test(t));
/** Every height factor the box writes, in any words ("relief ×2.6", "mean height x3", "Relief ×1.3", "înălțimea medie x3"). */
const factors = (box: HTMLElement) => (box.textContent ?? '').match(/(relief|height|înălțime\w*)\s*[x×]\s*[\d.,]+/gi) ?? [];

describe('one relief line in the legend, the number the map draws', () => {
  it('the box says the map\'s 2.6, once, not the step\'s 1.3', () => {
    let ex = 2.6;
    const story = { steps: [{ 'x-modules': ['relief'], 'x-effects': {} }] };
    const s = stage(story, { layers: {}, legends: {}, titles: { relief: 'Terrain' } }, () => `relief ×${ex}`, 'relief ×1.3');
    expect(reliefLines(s.box)).toEqual(['relief ×2.6']);
    // the lift runs on: the line follows the terrain
    ex = 1.8; s.terrain();
    expect(reliefLines(s.box)).toEqual(['relief ×1.8']);
  });
  it('the scene\'s other scales stay after the map\'s relief (day 20\'s hex board); a flat map, none', () => {
    const story = { steps: [{ 'x-modules': ['relief'], 'x-effects': {} }] };
    const s = stage(story, { layers: {}, legends: {}, titles: {} }, () => 'relief ×1.3', 'relief ×1.3  board ×4');
    expect([...s.box.querySelectorAll('.lg-scale')].map((p) => p.textContent)).toEqual(['relief ×1.3 · board ×4']);
    const flat = stage(story, { layers: {}, legends: {}, titles: {} }, () => '', 'relief ×1.3');
    expect(reliefLines(flat.box)).toEqual([]);
  });
  const days = existsSync(join(EX, 'stories')) ? ['cluj-napoca', 'floresti'].flatMap((pl) => readdirSync(join(EX, 'stories', pl)).filter((f) => f.endsWith('.story.json')).map((f) => ({ pl, f }))) : [];
  it.skipIf(!days.length)('every story, every step, both languages: one height factor at most; the map\'s unless the step\'s key writes its own', () => {
    expect(days.length).toBeGreaterThanOrEqual(30);
    for (const { pl, f } of days) {
      const story = JSON.parse(readFileSync(join(EX, 'stories', pl, f), 'utf8')) as { steps: unknown[] };
      const place = JSON.parse(readFileSync(join(EX, 'places', pl, 'layers.json'), 'utf8'));
      for (const lang of ['en', 'ro'] as const) {
        const s = stage(story, place, () => 'relief ×2.6', 'relief ×1.3', (x) => x, lang);
        story.steps.forEach((_, i) => {
          s.go(i);
          const all = factors(s.box);
          expect(all.length, `${f} ${lang} step ${i + 1}: ${all.join(' | ')}`).toBeLessThanOrEqual(1);
          for (const l of reliefLines(s.box)) expect(l, `${f} ${lang} step ${i + 1}`).toBe('relief ×2.6');
        });
        s.box.remove();
      }
    }
  });
  for (const [day, step, said] of [['20-hexagoane-cluj-stil', 0, 'height x3'], ['26-ape-cluj', 1, 'Relief ×1.3.']] as const) {
    it.skipIf(!days.length)(`day ${day.slice(0, 2)} step ${step + 1}: the key's "${said}" once, no relief line under it`, () => {
      const story = JSON.parse(readFileSync(join(EX, 'stories', 'cluj-napoca', `${day}.story.json`), 'utf8')) as { steps: unknown[] };
      const place = JSON.parse(readFileSync(join(EX, 'places', 'cluj-napoca', 'layers.json'), 'utf8'));
      const s = stage(story, place, () => (day.startsWith('20') ? 'relief ×3' : 'relief ×1.3'), day.startsWith('20') ? 'relief ×3  mean height ×3' : 'relief ×1.3');
      s.go(step);
      expect(factors(s.box)).toEqual([said]);
    });
  }
  it('one source: the box, the map\'s foot and the map\'s terrain; the Video\'s scales line is not drawn on the reading\'s map', () => {
    expect(read('scene/host.tsx')).toMatch(/relief: \(\) => reliefNote\(map\.getTerrain\(\)\?\.exaggeration/);
    expect(readFileSync(resolve(here, '../../../apps/viewer/src/map/MapView.tsx'), 'utf8')).toMatch(/reliefNote\(m\.getTerrain\(\)\?\.exaggeration, lang\)/);
    expect(read('scene/story-overlay.ts')).toMatch(/grow: !reduced, scales: false,/);
    expect(readFileSync(resolve(here, '../../../apps/viewer/src/ui/clip-overlay/draw-clip-frame.ts'), 'utf8')).toMatch(/const scale = f\.scales !== false && /);
  });
});

// Every label the box shows is filled with the place's numbers, by the reader the cards use; a label whose number has
// not come yet is left out
describe('no unfilled number in "Layers and legend"', () => {
  const ROOT = resolve(here, '../../..');
  it('the step legend\'s module labels are filled; while the numbers are missing, the entry waits', () => {
    const story = { steps: [{ 'x-modules': ['bani-orase'], 'x-effects': { stepLegend: { modules: ['bani-orase'] } } }] };
    const place = { layers: {}, titles: { 'bani-orase': 'Cities' }, legends: { 'bani-orase': [{ label: { en: '{budget_cities.b3} lei or more' }, color: '#123456', kind: 'point' }] } };
    const filled = stage(story, place, () => '', null, (x) => x.replace('{budget_cities.b3}', '250'));
    expect(filled.box.textContent).toContain('250 lei or more');
    expect(filled.box.textContent).not.toMatch(/\{budget_cities/);
    const waiting = stage(story, place, () => '', null, () => null);
    expect(waiting.box.textContent).not.toMatch(/\{budget_cities|lei or more/);
  });
  const days = existsSync(join(EX, 'stories')) ? ['cluj-napoca', 'floresti'].flatMap((pl) => readdirSync(join(EX, 'stories', pl)).filter((f) => f.endsWith('.story.json')).map((f) => ({ pl, f }))) : [];
  const mf = (pl: string) => join(ROOT, 'build/data-public/data', pl, 'manifest.json');
  it.skipIf(!days.length || !existsSync(mf('cluj-napoca')))('every story, every step, both languages: the box shows no {layer.key}', () => {
    for (const { pl, f } of days) {
      const story = JSON.parse(readFileSync(join(EX, 'stories', pl, f), 'utf8')) as { steps: unknown[] };
      const place = JSON.parse(readFileSync(join(EX, 'places', pl, 'layers.json'), 'utf8'));
      const manifest = JSON.parse(readFileSync(mf(pl), 'utf8')) as Manifest;
      for (const lang of ['en', 'ro'] as const) {
        const s = stage(story, place, () => '', null, (x) => { const o = fillNumbers(x, manifest, lang, null); return /\{[\w-]+\.[\w-]+\}/.test(o) ? null : o; }, lang);
        story.steps.forEach((_, i) => { s.go(i); expect(s.box.textContent ?? '', `${f} ${lang} step ${i + 1}`).not.toMatch(/\{[\w-]+\.[\w-]+\}/); });
        s.box.remove();
      }
    }
  });
});

describe('layers read on one scale', () => {
  it('list it once, under both titles; another scale keeps its own', () => {
    const scale = [{ label: { en: 'under 50 dB' }, color: '#2ca58d' }, { label: { en: '75 dB or more' }, color: '#a01a7d' }];
    const p = { layers: {}, legends: { streets: scale, sea: scale.map((x) => ({ ...x })), parks: [{ label: { en: 'Park' }, color: '#38c078' }] }, titles: { streets: { en: 'Street noise' }, sea: { en: 'Sea of sound' }, parks: { en: 'Parks' } } };
    const box = buildLegend(document.createElement('div'), null as never, { index: 0, on: () => {} } as never, { steps: [{ 'x-modules': ['streets', 'parks', 'sea'] }] } as never, p, 'en');
    expect([...box.querySelectorAll('.lg-mod')].map((m) => [...m.querySelectorAll('.lg-head, li')].map((x) => x.textContent))).toEqual([['Street noise', 'Sea of sound', 'under 50 dB', '75 dB or more'], ['Parks', 'Park']]);
  });
});

describe('buildings not colored by height', () => {
  it('are not in the legend, neither their classes nor a note on how they are drawn', () => {
    const p = { layers: {}, legends: { 'cladiri-3d': [{ label: { en: 'over 40 m' }, color: '#fff' }], streets: [{ label: { en: 'Street' }, color: '#123456' }] }, titles: { 'cladiri-3d': { en: 'Buildings in 3D' }, streets: { en: 'Streets' } } };
    const box = (mode: string) => buildLegend(document.createElement('div'), null as never, { index: 0, on: () => {} } as never, { steps: [{ 'x-modules': ['cladiri-3d', 'streets'], 'x-effects': { extrusion: { mode } } }] } as never, p, 'en').textContent;
    expect(box('mono')).toContain('Street'); expect(box('mono')).not.toMatch(/Buildings|height|40 m/);
    expect(box('ramp')).toContain('over 40 m');
  });
});

describe('a step with nothing to explain', () => {
  it('has no box: a drawn sheet over the map, or only buildings of one color; the next step has it again', () => {
    const p = { layers: {}, legends: { streets: [{ label: { en: 'Street' }, color: '#123456' }] }, titles: { 'cladiri-3d': { en: 'Buildings in 3D' }, streets: { en: 'Streets' } } };
    const steps = [{ 'x-modules': ['streets'], 'x-effects': { drawn: { enabled: true } } }, { 'x-modules': ['cladiri-3d'], 'x-effects': { extrusion: { mode: 'mono' } } }, { 'x-modules': ['streets'] }, { 'x-modules': [], 'x-effects': { ring: { enabled: true } } }];
    let go = (_e: { index: number }) => {};
    const player = { index: 0, on: (k: string, f: typeof go) => { if (k === 'step') go = f; } };
    const box = buildLegend(document.createElement('div'), null as never, player as never, { steps } as never, p, 'en') as HTMLElement;
    const seen = steps.map((_, index) => { go({ index }); return box.style.display === 'none' ? null : box.querySelector('.lg-body')?.textContent; });
    expect(seen).toEqual([null, null, 'StreetsStreet', 'The marks on the map are explained in the text.']);
  });
});
