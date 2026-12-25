// @vitest-environment happy-dom
// The Layers tab with layers on (CI a11y-stories, every story's step 3): its accessible name starts with its visible
// text, name then count ("Layers 3 on"), with no aria-label over it. axe in happy-dom does not see the mismatch (it
// has no layout), so the guard here is the name built from the button's own text; in Chrome, axe failed the old markup
// (aria-label over "Layers" + an aria-hidden badge) and passes this one.
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { PanelTabs } from './SimplePanels';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('the Layers tab with layers on', () => {
  for (const [lang, name] of [['en', 'Layers 3 on'], ['ro', 'Straturi 3 pornite']] as const) {
    it(`${lang}: "${name}", read from its own text`, () => {
      const host = document.createElement('div');
      document.body.append(host);
      const root = createRoot(host);
      act(() => root.render(createElement(PanelTabs, { lang, where: 'top', layerCount: 3 })));
      const tab = host.querySelector<HTMLButtonElement>('#od-tab-top-layers')!;
      expect(tab.hasAttribute('aria-label')).toBe(false);
      expect(tab.textContent!.replace(/\s+/g, ' ').trim()).toBe(name);
      act(() => root.unmount());
      host.remove();
    });
  }
});
