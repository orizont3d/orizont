// @vitest-environment happy-dom
// The public build asks for no music track (/__music is the dev server's; every story's track was a 404).
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../core/public-build', () => ({ PUBLIC: true }));

describe('clip music in the public build', () => {
  it('creates no audio element and shows no mute button', async () => {
    const audio = vi.fn();
    vi.stubGlobal('Audio', audio);
    const { useClipMusic } = await import('./clip-music');
    let has: boolean | null = null;
    const Probe = () => { has = useClipMusic({ file: '../music/x.mp3' } as never, 'full', { current: 0 }, true).has; return null; };
    const root = createRoot(document.createElement('div'));
    await act(async () => { root.render(createElement(Probe)); });
    expect(audio).not.toHaveBeenCalled();
    expect(has).toBe(false);
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
});
