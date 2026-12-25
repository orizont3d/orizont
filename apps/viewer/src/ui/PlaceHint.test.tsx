// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; });

async function mount(buildings: boolean, lang: 'en' | 'ro' = 'en', fresh = true) {
  if (fresh) vi.resetModules();
  const { PlaceHint } = await import('./PlaceHint');
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(PlaceHint, { lang, buildings })));
  return host;
}

describe('PlaceHint', () => {
  it('names a building where the place has buildings, Stories otherwise, in a status line', async () => {
    let h = await mount(true);
    expect(h.querySelector('.place-hint[role="status"]')?.textContent).toBe('Click a building, or open Stories');
    act(() => root!.unmount()); host!.remove();
    h = await mount(false, 'ro');
    expect(h.querySelector('.place-hint')?.textContent).toBe('Deschide Povești ca să pornești poveștile acestui loc');
  });
  it('goes at the first click and stays gone for the visit', async () => {
    const h = await mount(true);
    expect(h.querySelector('.place-hint')).not.toBeNull();
    act(() => { document.body.click(); });
    expect(h.querySelector('.place-hint')).toBeNull();
    act(() => root!.unmount()); host!.remove();
    const h2 = await mount(true, 'en', false);
    expect(h2.querySelector('.place-hint')).toBeNull();
  });
});
