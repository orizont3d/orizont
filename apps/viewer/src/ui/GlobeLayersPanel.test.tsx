import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GlobeLayersPanel } from './GlobeLayersPanel';
import { GLOBE_LAYERS, layerRows, tableRows } from '../core/global-layers';

const NOW = new Date('2026-11-18T12:00:00Z');
const render = (o: { lang?: 'ro' | 'en'; profile?: 'public' | 'commercial'; on?: string[]; slider?: number; defaultOpen?: boolean } = {}) => {
  const lang = o.lang ?? 'en', profile = o.profile ?? 'public';
  const on = new Set((o.on ?? ['satellites', 'wind', 'quakes']) as never);
  const data = { quakes: [], sats: [], wind: [], readAt: {}, clock: NOW, imageryDay: '2026-11-17' };
  return renderToStaticMarkup(<GlobeLayersPanel lang={lang} profile={profile} rows={layerRows(profile, on as never, false, {}, NOW, lang)} table={tableRows(profile, on as never, data as never, lang)} now={NOW}
    slider={o.slider ?? 0} onSlider={() => {}} onToggle={() => {}} defaultOpen={o.defaultOpen} />);
};

describe('the layers panel renders with no network', () => {
  it('has a disclosure button, one APG switch per layer, source / tier / kind, and "No data" for what is on and empty', () => {
    const h = render();
    expect(h).toMatch(/<button[^>]*aria-expanded="true"[^>]*aria-controls=/);
    expect([...h.matchAll(/role="switch"/g)]).toHaveLength(GLOBE_LAYERS.length);
    expect(h).toContain('aria-checked="true"');
    expect(h).toContain('aria-checked="false"');
    expect(h).toContain('Orbital data: CelesTrak');
    expect(h).toContain('Tier B, non-commercial');
    expect(h).toContain('Estimated');
    expect(h).toContain('Measured');
    expect(h).toContain('No data');
  });
  it('the slider is a range with an aria-valuetext and a label; the table is a labelled, focusable region with scoped headers', () => {
    const h = render({ slider: 3 });
    expect(h).toMatch(/<input[^>]*type="range"[^>]*aria-valuetext="3 days ago, 2026-11-15 12:00 UTC"/);
    // the thumb stands 3 steps left of "Live" (the scale reads "30 days back" left, "Live" right)
    expect(h).toMatch(/<input[^>]*type="range"[^>]*value="27"/);
    expect(render({ slider: 0 })).toMatch(/<input[^>]*type="range"[^>]*aria-valuetext="Now, live"[^>]*value="30"/);
    expect(h.indexOf('30 days back')).toBeLessThan(h.indexOf('>Live<'));
    expect(h).toMatch(/<label[^>]*for=[^>]*>Time, shared by every layer<\/label>/);
    expect(h).toMatch(/role="region"[^>]*tabindex="0"/);
    expect(h).toContain('<th scope="col">Layer</th>');
    expect(h).toContain('<caption');
    expect(h).toMatch(/role="status"/);
    expect(h).toMatch(/aria-live="polite"/);
  });
  it('does not offer the wind (tier B) in the commercial profile', () => {
    expect(render({ profile: 'commercial', on: ['wind', 'satellites'] })).not.toMatch(/Wind|Open-Meteo/);
  });
  it('speaks Romanian with diacritics', () => {
    const h = render({ lang: 'ro' });
    expect(h).toContain('Sateliți');
    expect(h).toContain('Măsurat');
    expect(h).toContain('Fără date');
    expect(h).toContain('Ascunde straturile');
  });
  it('has no em or en dash in what it says', () => {
    expect(render()).not.toMatch(/[\u2013\u2014]/);
    expect(render({ lang: 'ro' })).not.toMatch(/[\u2013\u2014]/);
  });
});
