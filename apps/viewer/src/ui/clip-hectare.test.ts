// The clip's counter and chart over the rising hectares: the epoch rising named by its range with the dataset's note,
// never a year; the built hectares by epoch grown with the columns; the same stock in the app.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Manifest, Series } from '@orizont3d/data/manifest';
import type { Story } from '../core/stories';
import ChartMore from './ChartMore';
import { clipYear, hectareRun } from './clip-overlay';

const SERIES: Series = { id: 'built_ha_by_epoch', kind: 'years', label: { ro: 'Suprafata construita, cumulat', en: 'Built-up area, cumulative' }, unit: 'ha', x: [1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020], values: [5200, 5500, 5900, 6200, 6300, 6450, 7100, 7900, 8600, 9100] };
const manifest = { growth: { series: [SERIES] } } as unknown as Manifest;
const step = (fx: object, duration = 14) => ({ cam: [23.59, 46.77, 12.6, 186, 45] as [number, number, number, number, number], duration, text: { ro: '', en: '' }, fx: { hectareRise: { enabled: true, ...fx } } });
const story = { id: 't', day: 3, challenge: 'Polygons', place: 'cluj-napoca', title: { ro: '', en: '' }, objective: { ro: '', en: '' }, theme: 'noapte', modules: ['crestere'],
  steps: [step({}, 5), step({ upTo: 1975 }, 6), step({ seconds: 10.5, at: 0.8, from: 1975 })] } as Story;

describe('the counter and the chart over the rising hectares', () => {
  it('names the epoch rising by its range, the note under it, never a year; nothing over the whole map', () => {
    // The hook: every epoch standing, no counter.
    expect(clipYear(story, 2, undefined, manifest).of('en')).toBeUndefined();
    // The rewind: one epoch on the map.
    const rew = clipYear(story, 7, undefined, manifest).of('en')!;
    expect(rew.text).toBe('before 1975');
    expect(rew.label).toBe("epoch of first built-up, 1 ha cell, not the building's year");
    expect(clipYear(story, 7, undefined, manifest).of('ro')!.text).toBe('înainte de 1975');
    expect(clipYear(story, 7, undefined, manifest).of('ro')!.label).toBe('epoca primei construiri, celulă de 1 ha, nu anul clădirii');
    // The rise: every range in turn, in order, each a span of the dataset.
    const seen: string[] = [];
    for (let t = 11; t < 25; t += 0.05) { const y = clipYear(story, t, undefined, manifest).of('en'); if (y?.text && seen[seen.length - 1] !== y.text) seen.push(y.text); }
    expect(seen).toEqual(['before 1975', '1975-1980', '1980-1985', '1985-1990', '1990-1995', '1995-2000', '2000-2005', '2005-2010', '2010-2015', '2015-2020']);
    for (const t of seen) expect(t).not.toMatch(/^\d{4}$/);
  });

  it('times the clip as the map does: the run from the manifest\'s hectares, none without a rise', () => {
    const run = hectareRun(story.steps[2], manifest)!;
    expect(run.schedule.find((x) => x.epoch === 2010)!.length).toBeGreaterThan(run.schedule.find((x) => x.epoch === 1995)!.length);
    expect(hectareRun({ ...story.steps[2], fx: {} }, manifest)).toBeNull();
  });

  it('draws the built hectares by epoch as a stock over the epochs, named by their ranges, EN and RO', () => {
    const en = renderToStaticMarkup(createElement(ChartMore, { series: { ...SERIES, form: 'stock', epochs: true, cursor: 4 }, lang: 'en' }));
    expect(en).toContain('1990-1995: 6,300 ha');
    expect(en).toContain('&lt;1975');
    expect(en).toContain('2015-20');
    expect(en).not.toContain('1 Jan');
    const ro = renderToStaticMarkup(createElement(ChartMore, { series: { ...SERIES, form: 'stock', epochs: true }, lang: 'ro' }));
    expect(ro).toContain('înainte de 1975');
    expect(ro).toContain('Epocă');
  });
});
