// The error notice reads as a sentence and on a phone is a band under the bar instead of a box over the title. One
// notice at a time, the generic line and a reference code; never a raw message or an address.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { caughtErrors, dismissErrors, keepError } from '../core/errors';
import { ErrorNotice } from './ErrorNotice';
import { expandCustomMedia } from '@orizont3d/viewer/core/breakpoints';

afterEach(() => dismissErrors());

describe('the error notice', () => {
  it('the generic line and a code; no address, no raw message, no technical details', () => {
    keepError('data unavailable: https://data.example/v1/data/cluj-napoca/manifest.json (network error)', 1);
    const html = renderToStaticMarkup(<ErrorNotice lang="en" />);
    expect(html).toContain('<strong>Something did not load. The map still works.</strong>');
    expect(html).toContain(`Code: ${caughtErrors()[0].code}`);
    expect(caughtErrors()[0].code).toMatch(/^[2-9A-HJ-NP-Z]{5}$/);
    for (const raw of ['manifest.json', 'data.example', 'network error', 'data unavailable', '<details', 'Technical details', '<ul', '<li']) expect(html).not.toContain(raw);
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
  });
  it('a data file or a script error has no retry of its own: Close only', () => {
    keepError('boom', 1);
    const html = renderToStaticMarkup(<ErrorNotice lang="en" />);
    expect(html).toMatch(/<div class="error-notice-actions"><button[^>]*>Close<\/button><\/div>/);
    expect(html).not.toContain('Try again');
    expect(html).not.toContain('boom');
  });
  it('a part of the code that did not load (the reload was already spent): Try again and Close', () => {
    keepError('Failed to fetch dynamically imported module: https://example.org/assets/x.js', 1);
    const html = renderToStaticMarkup(<ErrorNotice lang="en" />);
    expect(html).toMatch(/>Try again<\/button><button[^>]*>Close<\/button>/);
    expect(html).not.toContain('x.js');
  });
  it('one notice at a time: three errors, one notice with the last code', () => {
    keepError('one', 1); keepError('two', 2); keepError('three', 3);
    const html = renderToStaticMarkup(<ErrorNotice lang="en" />);
    expect(html.match(/class="panel error-notice"/g)).toHaveLength(1);
    expect(html.match(/Code: /g)).toHaveLength(1);
    expect(html).toContain(`Code: ${caughtErrors()[2].code}`);
    for (const m of ['one', 'two', 'three']) expect(html).not.toContain(`>${m}<`);
  });
  it('in Romanian too', () => {
    keepError('Failed to fetch dynamically imported module: x.js', 1);
    const html = renderToStaticMarkup(<ErrorNotice lang="ro" />);
    expect(html).toContain('Ceva nu s-a încărcat. Harta merge în continuare.');
    expect(html).toContain('Cod: ');
    expect(html).toContain('>Încearcă din nou</button>');
    expect(html).toContain('>Închide</button>');
  });
  it('nothing when nothing failed', () => {
    expect(renderToStaticMarkup(<ErrorNotice lang="en" />)).toBe('');
  });
  it('is a band under the bar on a phone, with 44 px buttons; no capitals, no danger colour', () => {
    const css = expandCustomMedia(readFileSync(new URL('../index.css', import.meta.url), 'utf8'));
    expect(css).toMatch(/@media \(max-width: 599\.98px\) \{ \.error-notice \{ top: calc\(var\(--hud-height\) \+ 4px\); bottom: auto; left: var\(--space-2\); right: var\(--space-2\); width: auto;/);
    expect(css).toMatch(/\.error-notice-actions \.chip \{ min-height: 44px; \}/);
    expect(css).toMatch(/\.error-notice strong \{ font: 600 14px var\(--font-ui\); color: var\(--text-primary\); \}/);
  });
  it('on the start globe it takes the bottom left corner at the gutter, above "Map only"', () => {
    const css = expandCustomMedia(readFileSync(new URL('../index.css', import.meta.url), 'utf8'));
    expect(css).toContain('@media (min-width: 600px) { .error-notice[data-route="home"] { left: var(--gutter); bottom: calc(var(--gutter) + 96px); } }');
  });
});
