// @vitest-environment happy-dom
// On a phone the Share button opens the system's sheet with the story's title and page; on a desktop, or when the
// sheet cannot open, the panel opens as before and offers the story's own link beside this view's.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SharePanel } from './SharePanel';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
const story = { id: '01-copacii-cluj', title: 'The trees of Cluj', day: 1 };
function mount(touch: boolean, share?: (d: unknown) => Promise<void>, withStory = true) {
  const w = window as unknown as { happyDOM: { setURL(u: string): void }; matchMedia: unknown };
  w.happyDOM.setURL('https://example.org/?story=01-copacii-cluj');
  w.matchMedia = (q: string) => ({ matches: touch && q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false, onchange: null });
  vi.stubGlobal('navigator', { share, clipboard: { writeText: vi.fn() } });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(<SharePanel lang="en" place="Cluj-Napoca" href="https://example.org/" map={null as never} story={withStory ? story : undefined} />));
  return host;
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; vi.unstubAllGlobals(); });
const press = async (h: HTMLElement) => { await act(async () => { h.querySelector<HTMLButtonElement>('.share-panel-wrap > button')!.click(); await new Promise((r) => setTimeout(r, 60)); }); };

describe('Share on a phone', () => {
  it('opens the system sheet with the story\'s title and page, and not the panel', async () => {
    const share = vi.fn(async () => {});
    const h = mount(true, share);
    await press(h);
    expect(share).toHaveBeenCalledWith({ title: 'The trees of Cluj', text: 'MapTheClouds Map Stories · OpenCity', url: expect.stringMatching(/^https:\/\/example\.org\/.*zi\/01-copacii-cluj\/(en\/)?$/) });
    expect(h.querySelector('.share-panel')).toBeNull();
  });
  it('closing the sheet is not an error: no panel', async () => {
    const h = mount(true, async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); });
    await press(h);
    expect(h.querySelector('.share-panel')).toBeNull();
  });
  it('a sheet that fails to open falls back to the panel', async () => {
    const h = mount(true, async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); });
    await press(h);
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(h.querySelector('.share-panel')).not.toBeNull();
  });
});

describe('Share on a desktop', () => {
  it('opens the panel as before, with this view\'s link and the story\'s own link', async () => {
    const share = vi.fn(async () => {});
    const h = mount(false, share);
    await press(h);
    expect(share).not.toHaveBeenCalled();
    const names = [...h.querySelectorAll('.share-panel button')].map((b) => b.textContent?.trim());
    expect(names).toContain('Copy the link to this view');
    expect(names).toContain('Copy the story link');
  });
  it('without a story the panel has its one link, as before', async () => {
    const h = mount(false, undefined, false);
    await press(h);
    const names = [...h.querySelectorAll('.share-panel button')].map((b) => b.textContent?.trim());
    expect(names).toContain('Copy link');
    expect(names).not.toContain('Copy the story link');
  });
});
