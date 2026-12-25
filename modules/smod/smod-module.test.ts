import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import smod, { COLOURS, OPACITY } from './index';
import { contrast, okDistance, parseHex, simulateCvd, type Deficiency } from '../../apps/viewer/src/core/color';
import { resolveTheme } from '../../apps/viewer/src/core/config';
import type { Row } from '../../apps/viewer/src/core/module';

const TERRAIN = '#efe3c8'; // teren-cald's background
const blend = (fill: string, bg: string, a: number) => '#' + parseHex(fill)!.map((v, i) => Math.round(a * v + (1 - a) * parseHex(bg)![i]).toString(16).padStart(2, '0')).join('');
const t = resolveTheme('teren-cald');

describe('the SMOD module', () => {
  it('draws the cells by group, the outline apart, on the smod source', () => {
    const ls = smod.layers(t);
    expect(ls.map((l) => l.id)).toEqual(['smod', 'smod-contur', 'smod-hotar']);
    expect(ls.every((l) => (l as { source: string }).source === 'smod')).toBe(true);
    const fill = ls[0] as { paint: Record<string, unknown>; filter: unknown };
    expect(JSON.stringify(fill.paint['fill-color'])).toContain('"urban_cluster","' + COLOURS.cluster + '"');
    expect(JSON.stringify(fill.filter)).toContain('outline');
    expect(smod.requires).toEqual(['smod']);
    expect(smod.credits({} as never)).toEqual(['degurba-model']);
  });

  it('labels every class as the model, in both languages', () => {
    const lg = smod.legend(t);
    expect(lg.slice(0, 3).map((l) => l.label.en)).toEqual(['urban centre (model, JRC GHS-SMOD)', 'urban cluster (model, JRC GHS-SMOD)', 'rural (model, JRC GHS-SMOD)']);
    expect(lg[1].label.ro).toBe('cluster urban (model, JRC GHS-SMOD)');
    expect(lg.slice(0, 3).map((l) => l.color)).toEqual([COLOURS.centre, COLOURS.cluster, COLOURS.rural]);
  });

  it('holds 3:1 on the warm terrain: the cluster and the centre at their opacity, the rural cells by their outline', () => {
    expect(t.palette.ramp?.[0]).toBe(TERRAIN);
    expect(contrast(blend(COLOURS.cluster, TERRAIN, OPACITY.urban), TERRAIN)).toBeGreaterThanOrEqual(3);
    expect(contrast(blend(COLOURS.centre, TERRAIN, OPACITY.urban), TERRAIN)).toBeGreaterThanOrEqual(3);
    expect(contrast(COLOURS.ruralLine, TERRAIN)).toBeGreaterThanOrEqual(3);
    expect(contrast(COLOURS.ruralLine, blend(COLOURS.rural, TERRAIN, OPACITY.rural))).toBeGreaterThanOrEqual(3);
    expect(contrast(blend(COLOURS.cluster, TERRAIN, OPACITY.urban), blend(COLOURS.rural, TERRAIN, OPACITY.rural))).toBeGreaterThanOrEqual(3);
  });

  it('keeps the three groups apart for the three colour vision deficiencies', () => {
    const [ce, cl, ru] = [blend(COLOURS.centre, TERRAIN, OPACITY.urban), blend(COLOURS.cluster, TERRAIN, OPACITY.urban), blend(COLOURS.rural, TERRAIN, OPACITY.rural)];
    for (const d of ['protanopia', 'deuteranopia', 'tritanopia'] as Deficiency[]) {
      expect(okDistance(simulateCvd(cl, d)!, simulateCvd(ru, d)!), `${d} cluster / rural`).toBeGreaterThan(0.2);
      expect(okDistance(simulateCvd(cl, d)!, simulateCvd(ce, d)!), `${d} cluster / centre`).toBeGreaterThan(0.1);
      expect(okDistance(simulateCvd(ce, d)!, simulateCvd(ru, d)!), `${d} centre / rural`).toBeGreaterThan(0.2);
    }
  });

  it('turns the rows into the shares of the residents in view', () => {
    const rows: Row[] = [
      { id: 'a', smod: 23, group: 'cluster', residents: 80, in_place: 1 },
      { id: 'b', smod: 11, group: 'rural', residents: 15, in_place: 1 },
      { id: 'c', smod: 30, group: 'centre', residents: 5, in_place: 1 },
    ];
    expect(smod.stats(rows).map((s) => s.value)).toEqual([100, 80]);
    expect(smod.distribution!(rows, t, 'en').map((d) => [d.label, d.value])).toEqual([['urban centre', 5], ['urban cluster', 80], ['rural', 15]]);
    expect(smod.listView(rows, 'ro').rows[0].class_label).toBe('cluster urban dens (23)');
  });
});

// The figure on the screen (89.7 % for Florești) recomputed from the cells file, as pipeline/sources/smod_ghsl.py
// `shares` does: water and no data left out of the total, one decimal. SMOD_CELLS points at another build of the file.
const root = new URL('../../', import.meta.url);
const cellsPath = process.env.SMOD_CELLS ?? new URL('data/floresti/smod-cells.geojson', root).pathname;
const manifestPath = new URL('data/floresti/manifest.json', root).pathname;
const built = existsSync(cellsPath) && existsSync(manifestPath);

describe.skipIf(!built)('the cells give the manifest\'s shares (Florești)', () => {
  it('urban centre, urban cluster and rural as in manifest.smod.stats', () => {
    const fc = JSON.parse(readFileSync(cellsPath, 'utf8')) as { features: { properties: Record<string, unknown> }[] };
    const stats = (JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, { stats: Record<string, number> }>).smod.stats;
    const cells = fc.features.filter((f) => f.properties.kind !== 'outline');
    const sum = (g: string) => cells.filter((f) => f.properties.group === g).reduce((s, f) => s + Number(f.properties.residents), 0);
    const total = sum('urban_centre') + sum('urban_cluster') + sum('rural');
    const pct = (g: string) => Math.round(1000 * sum(g) / total) / 10;
    expect([pct('urban_centre'), pct('urban_cluster'), pct('rural')]).toEqual([stats.urban_centre_pct, stats.urban_cluster_pct, stats.rural_pct]);
    expect(Math.round(total)).toBe(stats.residents);
    expect(fc.features.filter((f) => f.properties.kind === 'outline')).toHaveLength(1);
  });
});
