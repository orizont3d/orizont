import { describe, expect, it } from 'vitest';
import { effectSources, methodLine } from './sources';
import { fxSources } from '../core/fx-sources';
import { fxDefaults } from '../core/fx';

const place = { sources: { lamps: { url: 'x' }, buildings: { url: 'y' } } } as never;

describe('The lot\'s method line and sources', () => {
  it('says nothing when nothing is on', () => {
    expect(methodLine({}, 'en')).toBe('');
    expect(effectSources(fxDefaults() as never, place)).toEqual([]);
  });
  it('is one line, drawings first, then models, each named once', () => {
    const l = methodLine({ bokeh: { enabled: true }, filmLens: { enabled: true }, lightsOn: { enabled: true } }, 'en');
    expect(l).toBe('Illustrative: bokeh, lens fringe and grain · Model: windows coming on');
    expect(l.split('\n')).toHaveLength(1);
    expect(methodLine({ lightsOn: { enabled: true } }, 'ro')).toBe('Model: ferestrele care se aprind');
  });
  it('credits OSM where an effect reads its data, and joins the effects\' sources', () => {
    const s = effectSources({ lightMap: { enabled: true }, filmLens: { enabled: true } }, place);
    expect(s.map((x) => x.credit)).toEqual(['osm', '']);
    expect(effectSources({ lightMap: { enabled: true } }, { sources: {} } as never)).toEqual([]);
    const d = fxDefaults();
    const fx = Object.assign({}, d, { bokeh: { enabled: true } });
    expect(fxSources(fx as never, { sources: { lamps: { url: 'x' } }, credits: {} } as never).some((x) => x.key === 'fx-bokeh')).toBe(true);
  });
});
