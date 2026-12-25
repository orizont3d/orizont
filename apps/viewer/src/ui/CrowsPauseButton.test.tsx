import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const state = { present: true, paused: false };
vi.mock('../map/crows', () => ({
  onCrowsChange: () => () => {},
  crowsVersion: () => 0,
  crowsOn: () => ({ ...state }),
  toggleCrowsPause: vi.fn(),
}));
import { CrowsPauseButton } from './CrowsPauseButton';

describe('CrowsPauseButton (WCAG 2.2.2)', () => {
  it('is a button named for what it does, with aria-pressed and a live status', () => {
    state.present = true; state.paused = false;
    const html = renderToStaticMarkup(<CrowsPauseButton map={{} as never} lang="en" />);
    expect(html).toContain('<button type="button" class="chip panel" aria-pressed="false">Pause the flock of crows</button>');
    expect(html).toContain('role="status"');
  });
  it('says what it will do once paused', () => {
    state.present = true; state.paused = true;
    const html = renderToStaticMarkup(<CrowsPauseButton map={{} as never} lang="en" />);
    expect(html).toContain('aria-pressed="true">Play the flock of crows');
  });
  it('is absent with no flock', () => {
    state.present = false;
    expect(renderToStaticMarkup(<CrowsPauseButton map={{} as never} lang="ro" />)).toBe('');
  });
  it('is absent under reduced motion (nothing moves)', () => {
    state.present = true;
    vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: q.includes('reduce') }) });
    expect(renderToStaticMarkup(<CrowsPauseButton map={{} as never} lang="en" />)).toBe('');
    vi.unstubAllGlobals();
  });
});
