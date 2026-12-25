import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TacticalHud } from './TacticalHud';

const props = { title: 'Cluj-Napoca · Buildings in 3D', values: [{ label: 'Buildings in view', value: '1,204' }], telemetry: 'UTC 2026-10-20 11:00 · N46.7698 E023.5895', reducedMotion: false };

describe('TacticalHud', () => {
  it('decor only: hidden from screen readers, with the title, the real values and the telemetry', () => {
    const html = renderToStaticMarkup(<TacticalHud {...props} mode="normal" />);
    expect(html).toMatch(/^<div class="tactical-hud mode-normal" aria-hidden="true">/);
    expect(html).toContain('<dt>Buildings in view</dt><dd>1,204</dd>');
    expect(html).toContain('UTC 2026-10-20 11:00');
    expect(html).toContain('hud-reticle lock');
  });
  it('the picture modes add their overlays; reduced motion keeps the reticle still', () => {
    expect(renderToStaticMarkup(<TacticalHud {...props} mode="crt" />)).toContain('hud-scanlines');
    expect(renderToStaticMarkup(<TacticalHud {...props} mode="thermal" />)).toContain('hud-vignette');
    expect(renderToStaticMarkup(<TacticalHud {...props} mode="normal" reducedMotion />)).not.toContain('hud-reticle lock');
  });
});
