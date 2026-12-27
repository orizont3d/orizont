// @vitest-environment happy-dom
// The global view follows its switch. Off: no panel, nothing drawn, no request; on, on the start globe: the panel
// and the layers; a story (not the start globe) or an export link: nothing, whatever the switch says.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useGlobalView } from '@orizont3d/viewer/ui/use-global-layers';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; window.history.replaceState(null, '', '/'); vi.restoreAllMocks(); });

type View = ReturnType<typeof useGlobalView>;
function run(o: { wanted?: boolean; home: boolean }, search = '/'): View {
  window.history.replaceState(null, '', search);
  let got: View | null = null;
  const Probe = () => { got = useGlobalView({ ...o, when: null, whenText: undefined, quakes: [], reducedMotion: true, lang: 'en', onWhen: () => {} }); return null; };
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(Probe)));
  return got!;
}

describe('the global view and its switch', () => {
  it('off (the default): no panel, nothing drawn, no request', () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const v = run({ home: true });
    expect(v.panelShown).toBe(false);
    expect(v.active).toBe(false);
    expect(v.draw).toBeUndefined();
    expect(f).not.toHaveBeenCalled();
  });
  it('on, on the start globe: the panel and the layers to draw', () => {
    const v = run({ wanted: true, home: true }, '/?global=1');
    expect(v.panelShown).toBe(true);
    expect(v.draw).toBeDefined();
  });
  it('a story (not the start globe) is unaffected', () => {
    const v = run({ wanted: true, home: false }, '/?story=x&global=1');
    expect(v.panelShown).toBe(false);
    expect(v.draw).toBeUndefined();
  });
  it('an export link never turns it on (zero live requests)', () => {
    const f = vi.spyOn(globalThis, 'fetch');
    const v = run({ wanted: true, home: true }, '/?global=1&export=1');
    expect(v.panelShown).toBe(false);
    expect(v.draw).toBeUndefined();
    expect(f).not.toHaveBeenCalled();
  });
});
