// The theme's own map credit (Voyager: CARTO) reaches MapLibre's attribution through a source of ours, comes back
// after a style reload dropped the layer, and goes when a theme without one is applied.
import { describe, expect, it } from 'vitest';
import { STYLE_CREDIT, syncStyleCredit } from './style-credit';
import { mapCreditHtml } from '../core/style-credit';

function fakeMap() {
  const sources = new Map<string, { attribution?: string }>(), layers = new Map<string, unknown>();
  return {
    sources, layers,
    getLayer: (id: string) => layers.get(id) as never, removeLayer: (id: string) => { layers.delete(id); return undefined as never; },
    getSource: (id: string) => sources.get(id) as never, removeSource: (id: string) => { sources.delete(id); return undefined as never; },
    addSource: (id: string, s: { attribution?: string }) => { sources.set(id, { attribution: s.attribution }); return undefined as never; },
    addLayer: (l: { id: string }) => { layers.set(l.id, l); return undefined as never; },
  };
}
const carto = { credit: { verdict: 'A' as const, attribution: '© CARTO © OpenMapTiles © OpenStreetMap contributors', onMap: [{ text: '© CARTO', url: 'https://carto.com/' }] } };
const plain = { credit: { verdict: 'A' as const, attribution: '© OpenMapTiles © OpenStreetMap contributors' } };

describe('the style credit on the map', () => {
  it('adds a source with the attribution and a layer that draws nothing', () => {
    const m = fakeMap();
    syncStyleCredit(m as never, carto);
    expect(m.sources.get(STYLE_CREDIT)!.attribution).toContain('© CARTO');
    expect(m.layers.get(STYLE_CREDIT)).toMatchObject({ type: 'circle', paint: { 'circle-opacity': 0 } });
  });
  it('puts the layer back when a style reload kept the source and dropped the layer', () => {
    const m = fakeMap();
    syncStyleCredit(m as never, carto);
    m.layers.clear();
    syncStyleCredit(m as never, carto);
    expect(m.layers.has(STYLE_CREDIT)).toBe(true);
  });
  it('removes both for a theme that asks for nothing more, and for one without a credit', () => {
    const m = fakeMap();
    syncStyleCredit(m as never, carto);
    syncStyleCredit(m as never, plain);
    expect(m.sources.size + m.layers.size).toBe(0);
    syncStyleCredit(m as never, {});
    expect(m.sources.size).toBe(0);
  });
  it('escapes the text and refuses a link that is not https', () => {
    expect(mapCreditHtml({ credit: { verdict: 'A', attribution: 'x', onMap: [{ text: '<b>&', url: 'https://a.example/?q="1"' }, { text: 'bad', url: 'javascript:alert(1)' }] } })).toBe('<a href="https://a.example/?q=&quot;1&quot;" target="_blank" rel="noopener noreferrer">&lt;b&gt;&amp;</a>');
  });
});
