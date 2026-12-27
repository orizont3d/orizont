import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { expandCustomMedia } from '@orizont3d/viewer/core/breakpoints';

// On a narrow photo the status row and the attribution shared the bottom line.
describe('the narrow photo keeps its attribution clear', () => {
  const css = expandCustomMedia(readFileSync(new URL('../index.css', import.meta.url), 'utf8'));
  const narrow = css.slice(css.indexOf('@media (max-width: 1199.98px)'));
  it('hides the status row in the photo mode under 1200 px, never on the wide photo', () => {
    expect(narrow).toMatch(/\.app-shell\.is-photo \.tech-badge \{ display: none; \}/);
    expect(css.slice(0, css.indexOf('@media (max-width: 1199.98px)'))).not.toMatch(/\.app-shell\.is-photo \.tech-badge \{ display: none; \}/);
  });
});
