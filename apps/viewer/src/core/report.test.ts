// The place report: one section per layer, its numbers read from the manifest, its source and licence notice.
import { describe, expect, it } from 'vitest';
import type { Manifest } from '@orizont3d/data/manifest';
import type { OdModule } from './module';
import { reportModules, reportSections } from './report';
import type { Place } from './types';

const mod = (id: string, source: string, credit = 'osm') => ({
  id, title: { ro: id.toUpperCase(), en: id }, question: { ro: 'Q?', en: 'Q?' }, requires: [source], credits: () => [credit],
} as unknown as OdModule);
const place = { credits: { osm: { text: 'OSM', license: 'ODbL-1.0', tier: 'A' }, meteo: { text: 'Open-Meteo', license: 'NC', tier: 'B' } } } as unknown as Place;
const manifest: Manifest = {
  trees: { source: 'OpenStreetMap', license: 'ODbL-1.0', extracted: '2026-10-13T10:00:00Z', count: 5881, stats: { with_species_pct: 41.6, with_height_pct: 12.2, per_km2: 3 }, series: [{ id: 's', kind: 'years', label: { ro: '', en: 'S' }, x: [2020], values: [1] }] },
  air: { source: 'sensor.community', license: 'ODbL-1.0', extracted: '2026-10-13', count: 0, stats: {} },
};

describe('reportModules', () => {
  it('the layers on the map, in their order; with none on, every offered layer that has data', () => {
    const all = [mod('copaci', 'trees'), mod('aer', 'air'), mod('vant', 'wind')];
    expect(reportModules(['aer', 'copaci'], all, manifest).map((m) => m.id)).toEqual(['aer', 'copaci']);
    expect(reportModules([], all, manifest).map((m) => m.id)).toEqual(['copaci']);
  });
});

describe('reportSections', () => {
  it('reads the count, the weakest completeness, the series and the source line from the manifest', () => {
    const [s] = reportSections([mod('copaci', 'trees')], place, manifest, 'en');
    expect(s).toMatchObject({ id: 'copaci', title: 'copaci', question: 'Q?', count: '5,881', completeness: 12, source: 'OpenStreetMap (ODbL-1.0), processed 2026-10-13', notice: null });
    expect(s.series).toHaveLength(1);
  });
  it('an entry without an extraction date names no date and does not throw', () => {
    const m = { ...manifest, trees: { ...manifest.trees, extracted: null } } as unknown as Manifest;
    const [s] = reportSections([mod('copaci', 'trees')], place, m, 'en');
    expect(s.source).toBe('OpenStreetMap (ODbL-1.0)');
  });
  it('null over wrong: no manifest entry leaves the numbers out; a zero count is said as zero', () => {
    const [none] = reportSections([mod('vant', 'wind')], place, manifest, 'ro');
    expect(none).toMatchObject({ count: null, completeness: null, source: null, series: [] });
    const [zero] = reportSections([mod('aer', 'air')], place, manifest, 'ro');
    expect(zero.count).toBe('0');
    expect(zero.source).toBe('sensor.community (ODbL-1.0), extras 2026-10-13');
  });
  it('a layer on a non-commercial source carries its notice', () => {
    const [s] = reportSections([mod('vant', 'wind', 'meteo')], place, manifest, 'ro');
    expect(s.notice).toBe('Date pentru uz necomercial, sursa Open-Meteo');
  });
});
