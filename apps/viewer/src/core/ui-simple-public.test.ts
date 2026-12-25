// The public build's top bar: Stories, Layers and Data; Analyses and Time, their keys and the `open=` link do nothing
// there. The private build keeps its five tabs.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PANEL_TABS, tabsFor } from './ui-simple';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('the tabs a build shows', () => {
  it('private: all five; public: Stories, Layers and Data', () => {
    expect(tabsFor(false)).toEqual([...PANEL_TABS]);
    expect(tabsFor(true)).toEqual(['stories', 'layers', 'data']);
    expect(tabsFor(true)).not.toContain('analyses');
    expect(tabsFor(true)).not.toContain('time');
  });

  it('in the public build Alt+Shift+1..3 open Stories, Layers and Data, 4 and 5 nothing; open= keeps only those three', async () => {
    vi.stubEnv('VITE_PUBLIC', '1');
    vi.resetModules();
    const m = await import('./ui-simple');
    const ev = (code: string) => ({ key: '!', code, altKey: true, shiftKey: true, ctrlKey: false, metaKey: false });
    expect(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].map((c) => m.panelOfKey(ev(c)))).toEqual(['stories', 'layers', 'data', null, null]);
    expect(m.initialPanels('?open=layers,time', null)).toEqual({ left: null, right: 'layers' });
    expect(m.initialPanels('?open=analyses,time', null)).toEqual({ left: null, right: null });
    expect(m.initialPanels('?open=stories,layers', null)).toEqual({ left: 'stories', right: 'layers' });
    m.resetPanels('');
    m.openPanel('layers', false);
    expect(m.getPanels()).toEqual({ left: null, right: 'layers' });
    m.resetPanels('');
    m.openPanel('time', false);
    expect(m.getPanels()).toEqual({ left: null, right: null });
    const k = await import('./key-help');
    expect(k.KEYS.filter((x) => x.id.startsWith('panel.')).map((x) => x.id)).toEqual(['panel.stories', 'panel.layers', 'panel.data']);
  });

  // A new public visit starts with the map alone, whatever this browser stored
  it('public, no storage read: a new visit opens with every panel closed', async () => {
    vi.stubEnv('VITE_PUBLIC', '1');
    vi.resetModules();
    const m = await import('./ui-simple');
    const getItem = vi.fn(() => '0');
    vi.stubGlobal('localStorage', { getItem, setItem: vi.fn() });
    try {
      expect(m.initialPanels('')).toEqual({ left: null, right: null });
      expect(getItem).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});
